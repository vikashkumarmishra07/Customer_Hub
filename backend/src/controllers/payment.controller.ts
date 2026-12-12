import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { OrderStatus, PaymentStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { isRazorpayLiveTestConfigured, razorpayClient } from '../config/razorpay';
import { encryptSensitive, verifyHmacSha256 } from '../utils/crypto';
import { AppError, notFound } from '../utils/errors';
import { sendOrderConfirmationEmail } from '../services/email.service';
import { notifyOrderLifecycle } from '../services/notification.service';
import { emitAdminEvent, emitCustomerEvent } from '../services/events.service';

export async function createPaymentOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { orderId } = req.body;
    const userId = req.user!.id;

    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { payment: true },
    });

    if (!order) {
      return next(notFound('Order not found'));
    }

    if (order.paymentStatus === PaymentStatus.PAID) {
      return next(new AppError('Order has already been paid', 400, 'ALREADY_PAID'));
    }

    const amountPaise = Math.round(Number(order.totalAmount) * 100);
    let razorpayOrderId: string;
    let isTestSimulation = false;

    if (razorpayClient && isRazorpayLiveTestConfigured) {
      const rzpOrder = await razorpayClient.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: {
          orderId: order.id,
          userId,
        },
      });
      razorpayOrderId = rzpOrder.id;
    } else {
      razorpayOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
      isTestSimulation = true;
    }

    const payment = await prisma.payment.upsert({
      where: { orderId: order.id },
      update: {
        razorpayOrderId,
        amount: order.totalAmount,
        currency: 'INR',
        status: PaymentStatus.PENDING,
      },
      create: {
        orderId: order.id,
        provider: 'RAZORPAY',
        razorpayOrderId,
        amount: order.totalAmount,
        currency: 'INR',
        status: PaymentStatus.PENDING,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        paymentId: payment.id,
        razorpayOrderId,
        razorpayKeyId: env.RAZORPAY_KEY_ID,
        amount: amountPaise,
        currency: 'INR',
        orderNumber: order.orderNumber,
        isTestSimulation,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function simulateTestPaymentSignature(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (isRazorpayLiveTestConfigured) {
      return next(
        new AppError('Simulation endpoint disabled when live Razorpay keys are active', 403, 'FORBIDDEN')
      );
    }

    const { razorpayOrderId } = req.body as { razorpayOrderId: string };
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId },
      include: { order: true },
    });

    if (!payment || payment.order.userId !== req.user!.id) {
      return next(notFound('Payment order not found'));
    }

    const razorpayPaymentId = `pay_test_${crypto.randomBytes(8).toString('hex')}`;
    const razorpaySignature = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    res.json({
      success: true,
      data: { razorpayOrderId, razorpayPaymentId, razorpaySignature },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    const user = req.user!;

    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
      include: { payment: true },
    });

    if (!order || !order.payment || order.payment.razorpayOrderId !== razorpayOrderId) {
      return next(notFound('Payment record mismatch or order not found'));
    }

    // Idempotency guard: if already verified & paid, return existing order cleanly
    if (order.paymentStatus === PaymentStatus.PAID) {
      res.json({ success: true, data: { order } });
      return;
    }

    const expectedPayload = `${razorpayOrderId}|${razorpayPaymentId}`;
    const isValidSignature = verifyHmacSha256(
      expectedPayload,
      razorpaySignature,
      env.RAZORPAY_KEY_SECRET
    );

    if (!isValidSignature) {
      await prisma.$transaction([
        prisma.payment.update({
          where: { id: order.payment.id },
          data: { status: PaymentStatus.FAILED },
        }),
        prisma.order.update({
          where: { id: order.id },
          data: { paymentStatus: PaymentStatus.FAILED },
        }),
        prisma.deliveryTracking.create({
          data: {
            orderId: order.id,
            status: 'PAYMENT_FAILED',
            description: 'Payment signature verification failed.',
            recordedById: user.id,
          },
        }),
      ]);

      await notifyOrderLifecycle({
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        orderNumber: order.orderNumber,
        event: 'PAYMENT_FAILED',
      });

      return next(new AppError('Payment signature verification failed', 400, 'INVALID_SIGNATURE'));
    }

    const encryptedMeta = encryptSensitive(
      JSON.stringify({
        verifiedAt: new Date().toISOString(),
        razorpayPaymentId,
      })
    );

    const nextStatus =
      order.status === OrderStatus.ORDER_PLACED ? OrderStatus.ORDER_CONFIRMED : order.status;

    const [updatedOrder] = await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: PaymentStatus.PAID,
          status: nextStatus,
        },
        include: {
          items: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          trackingEvents: { orderBy: { createdAt: 'asc' } },
        },
      }),
      prisma.payment.update({
        where: { id: order.payment.id },
        data: {
          razorpayPaymentId,
          razorpaySignature,
          status: PaymentStatus.PAID,
          method: 'razorpay',
          metadataEncrypted: encryptedMeta,
        },
      }),
      prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: nextStatus,
          note: `Razorpay payment verified (${razorpayPaymentId})`,
          changedById: user.id,
          changedByRole: Role.CUSTOMER,
        },
      }),
      prisma.deliveryTracking.create({
        data: {
          orderId: order.id,
          status: nextStatus,
          location: 'ConsumerHub Payment Gateway',
          description: 'Payment verified and order confirmed for processing.',
          recordedById: user.id,
        },
      }),
    ]);

    await notifyOrderLifecycle({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      orderNumber: order.orderNumber,
      event: 'PAYMENT_SUCCESS',
      extraMessage: `Amount: ₹${Number(order.totalAmount).toFixed(2)}.`,
    });

    await sendOrderConfirmationEmail(
      user.email,
      user.name,
      order.orderNumber,
      Number(order.totalAmount).toFixed(2)
    );

    emitAdminEvent('PAYMENT_VERIFIED', { orderId: order.id, orderNumber: order.orderNumber });
    emitCustomerEvent(user.id, 'ORDER_STATUS_UPDATED', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: nextStatus,
    });

    res.json({ success: true, data: { order: updatedOrder } });
  } catch (err) {
    next(err);
  }
}

export async function razorpayWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (typeof signature !== 'string') {
      return next(new AppError('Missing Razorpay webhook signature', 400, 'MISSING_SIGNATURE'));
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : JSON.stringify(req.body);

    const isValid = verifyHmacSha256(rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET);
    if (!isValid) {
      return next(new AppError('Invalid webhook signature', 400, 'INVALID_WEBHOOK_SIGNATURE'));
    }

    const event = Buffer.isBuffer(req.body) ? JSON.parse(rawBody) : req.body;
    const eventType = event?.event as string | undefined;
    const paymentEntity = event?.payload?.payment?.entity;

    if (paymentEntity?.order_id) {
      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: paymentEntity.order_id },
        include: { order: { include: { user: { select: { id: true, name: true, email: true } } } } },
      });

      if (payment) {
        if (eventType === 'payment.captured') {
          // Idempotent duplicate webhook guard
          if (payment.status === PaymentStatus.PAID) {
            res.json({ success: true, received: true, duplicate: true });
            return;
          }

          await prisma.$transaction([
            prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.PAID,
                razorpayPaymentId: paymentEntity.id,
                method: paymentEntity.method || 'razorpay',
              },
            }),
            prisma.order.update({
              where: { id: payment.orderId },
              data: {
                paymentStatus: PaymentStatus.PAID,
                status: OrderStatus.ORDER_CONFIRMED,
              },
            }),
            prisma.orderStatusHistory.create({
              data: {
                orderId: payment.orderId,
                fromStatus: payment.order.status,
                toStatus: OrderStatus.ORDER_CONFIRMED,
                note: `Payment captured via Razorpay webhook (${paymentEntity.id})`,
              },
            }),
          ]);

          await notifyOrderLifecycle({
            userId: payment.order.user.id,
            userEmail: payment.order.user.email,
            userName: payment.order.user.name,
            orderNumber: payment.order.orderNumber,
            event: 'PAYMENT_SUCCESS',
          });
        } else if (eventType === 'payment.failed' && payment.status !== PaymentStatus.PAID) {
          await prisma.$transaction([
            prisma.payment.update({
              where: { id: payment.id },
              data: { status: PaymentStatus.FAILED },
            }),
            prisma.order.update({
              where: { id: payment.orderId },
              data: { paymentStatus: PaymentStatus.FAILED },
            }),
          ]);
        }
      }
    }

    res.json({ success: true, received: true });
  } catch (err) {
    next(err);
  }
}
