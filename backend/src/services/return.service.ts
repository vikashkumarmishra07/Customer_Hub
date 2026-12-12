import crypto from 'crypto';
import { OrderStatus, PaymentStatus, RefundStatus, ReturnStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, notFound } from '../utils/errors';
import { notifyOrderLifecycle } from './notification.service';

export async function getReturnWindowDays(): Promise<number> {
  const setting = await prisma.storeSetting.findUnique({ where: { key: 'store_policy' } });
  const val = setting?.value as { returnWindowDays?: number } | undefined;
  return typeof val?.returnWindowDays === 'number' && val.returnWindowDays > 0
    ? val.returnWindowDays
    : 7;
}

export async function createCustomerReturnRequest(input: {
  orderId: string;
  userId: string;
  userEmail: string;
  userName: string;
  reason: string;
  details?: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: input.orderId, userId: input.userId },
    include: { returnRequests: true },
  });

  if (!order) throw notFound('Order not found');

  if (order.status !== OrderStatus.DELIVERED) {
    throw new AppError(
      'Returns can only be requested for delivered orders',
      400,
      'RETURN_NOT_ELIGIBLE'
    );
  }

  const hasActiveReturn = order.returnRequests.some(
    (r) => r.status !== ReturnStatus.REJECTED
  );
  if (hasActiveReturn) {
    throw new AppError(
      'A return request already exists for this order',
      409,
      'RETURN_ALREADY_EXISTS'
    );
  }

  const returnDays = await getReturnWindowDays();
  const deliveredDate = order.deliveredAt ?? order.updatedAt;
  const elapsedDays = (Date.now() - deliveredDate.getTime()) / (1000 * 60 * 60 * 24);
  if (elapsedDays > returnDays) {
    throw new AppError(
      `Return window of ${returnDays} days after delivery has expired`,
      400,
      'RETURN_WINDOW_EXPIRED'
    );
  }

  const returnNumber = `RET-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  const returnReq = await prisma.$transaction(async (tx) => {
    const created = await tx.returnRequest.create({
      data: {
        returnNumber,
        orderId: order.id,
        userId: input.userId,
        reason: input.reason,
        details: input.details || null,
        status: ReturnStatus.REQUESTED,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.RETURN_REQUESTED },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: OrderStatus.RETURN_REQUESTED,
        note: `Customer requested return (${input.reason})`,
        changedById: input.userId,
        changedByRole: Role.CUSTOMER,
      },
    });

    return created;
  });

  await notifyOrderLifecycle({
    userId: input.userId,
    userEmail: input.userEmail,
    userName: input.userName,
    orderNumber: order.orderNumber,
    event: 'RETURN_REQUESTED',
  });

  return returnReq;
}

export async function reviewReturnRequestAdmin(input: {
  returnId: string;
  status: ReturnStatus;
  adminNote?: string;
  actorId: string;
  actorRole: Role;
}) {
  const existing = await prisma.returnRequest.findUnique({
    where: { id: input.returnId },
    include: {
      order: { include: { items: true } },
      user: { select: { id: true, name: true, email: true } },
      refund: true,
    },
  });

  if (!existing) throw notFound('Return request not found');

  const updated = await prisma.$transaction(async (tx) => {
    const reqRecord = await tx.returnRequest.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        adminNote: input.adminNote ?? existing.adminNote,
        reviewedById: input.actorId,
        reviewedAt: new Date(),
      },
      include: { refund: true, order: true, user: { select: { id: true, name: true, email: true } } },
    });

    if (input.status === ReturnStatus.REJECTED) {
      await tx.order.update({
        where: { id: existing.orderId },
        data: { status: OrderStatus.DELIVERED },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: OrderStatus.DELIVERED,
          note: input.adminNote || 'Return request rejected',
          changedById: input.actorId,
          changedByRole: input.actorRole,
        },
      });
    } else if (input.status === ReturnStatus.RECEIVED || input.status === ReturnStatus.COMPLETED) {
      // Restore inventory once returned goods are received
      if (existing.order.status !== OrderStatus.RETURNED && existing.order.status !== OrderStatus.REFUNDED) {
        for (const item of existing.order.items) {
          await tx.inventory.updateMany({
            where: { productId: item.productId },
            data: { quantity: { increment: item.quantity } },
          });
        }
      }
      await tx.order.update({
        where: { id: existing.orderId },
        data: { status: OrderStatus.RETURNED },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: OrderStatus.RETURNED,
          note: input.adminNote || `Return marked ${input.status}`,
          changedById: input.actorId,
          changedByRole: input.actorRole,
        },
      });
    }

    await tx.adminActivityLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'REVIEW_RETURN',
        entityType: 'ReturnRequest',
        entityId: existing.id,
        metadata: { status: input.status },
      },
    });

    return reqRecord;
  });

  if (input.status === ReturnStatus.APPROVED) {
    await notifyOrderLifecycle({
      userId: existing.user.id,
      userEmail: existing.user.email,
      userName: existing.user.name,
      orderNumber: existing.order.orderNumber,
      event: 'RETURN_APPROVED',
    });
  } else if (input.status === ReturnStatus.REJECTED) {
    await notifyOrderLifecycle({
      userId: existing.user.id,
      userEmail: existing.user.email,
      userName: existing.user.name,
      orderNumber: existing.order.orderNumber,
      event: 'RETURN_REJECTED',
      extraMessage: input.adminNote,
    });
  }

  return updated;
}

export async function processRefundAdmin(input: {
  returnId: string;
  referenceId?: string;
  notes?: string;
  completeImmediately?: boolean;
  actorId: string;
  actorRole: Role;
}) {
  const returnReq = await prisma.returnRequest.findUnique({
    where: { id: input.returnId },
    include: {
      order: { include: { payment: true } },
      user: { select: { id: true, name: true, email: true } },
      refund: true,
    },
  });

  if (!returnReq) throw notFound('Return request not found');
  if (returnReq.status === ReturnStatus.REJECTED) {
    throw new AppError('Cannot refund a rejected return request', 400, 'INVALID_REFUND_STATE');
  }

  const refundStatus = input.completeImmediately !== false ? RefundStatus.COMPLETED : RefundStatus.PROCESSING;
  const orderStatus =
    refundStatus === RefundStatus.COMPLETED ? OrderStatus.REFUNDED : OrderStatus.REFUND_PROCESSING;

  const refund = await prisma.$transaction(async (tx) => {
    const savedRefund = await tx.refund.upsert({
      where: { returnRequestId: returnReq.id },
      update: {
        status: refundStatus,
        referenceId: input.referenceId ?? returnReq.refund?.referenceId,
        notes: input.notes ?? returnReq.refund?.notes,
        processedById: input.actorId,
        processedAt: refundStatus === RefundStatus.COMPLETED ? new Date() : null,
      },
      create: {
        returnRequestId: returnReq.id,
        orderId: returnReq.orderId,
        amount: returnReq.order.totalAmount,
        method: returnReq.order.paymentMethod === 'RAZORPAY' ? 'RAZORPAY_ORIGINAL' : 'BANK_TRANSFER',
        status: refundStatus,
        referenceId:
          input.referenceId || `RFND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        notes: input.notes || null,
        processedById: input.actorId,
        processedAt: refundStatus === RefundStatus.COMPLETED ? new Date() : null,
      },
    });

    if (refundStatus === RefundStatus.COMPLETED) {
      await tx.returnRequest.update({
        where: { id: returnReq.id },
        data: { status: ReturnStatus.COMPLETED },
      });
      if (returnReq.order.payment) {
        await tx.payment.update({
          where: { id: returnReq.order.payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });
      }
    }

    await tx.order.update({
      where: { id: returnReq.orderId },
      data: {
        status: orderStatus,
        ...(refundStatus === RefundStatus.COMPLETED ? { paymentStatus: PaymentStatus.REFUNDED } : {}),
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: returnReq.orderId,
        fromStatus: returnReq.order.status,
        toStatus: orderStatus,
        note: `Refund ${refundStatus.toLowerCase()} (Ref: ${savedRefund.referenceId})`,
        changedById: input.actorId,
        changedByRole: input.actorRole,
      },
    });

    await tx.adminActivityLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'PROCESS_REFUND',
        entityType: 'Refund',
        entityId: savedRefund.id,
        metadata: { amount: Number(savedRefund.amount), status: refundStatus },
      },
    });

    return savedRefund;
  });

  await notifyOrderLifecycle({
    userId: returnReq.user.id,
    userEmail: returnReq.user.email,
    userName: returnReq.user.name,
    orderNumber: returnReq.order.orderNumber,
    event: refundStatus === RefundStatus.COMPLETED ? 'REFUNDED' : 'REFUND_PROCESSING',
    extraMessage: `Amount: ₹${Number(refund.amount).toFixed(2)} | Ref: ${refund.referenceId}`,
  });

  return refund;
}
