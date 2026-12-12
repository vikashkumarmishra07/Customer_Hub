import crypto from 'crypto';
import { OrderStatus, PaymentStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { encryptSensitive } from '../utils/crypto';
import { maskPhone, sanitizeString } from '../utils/sanitize';
import { AppError, forbidden } from '../utils/errors';
import { validateAndCalculateCoupon } from './coupon.service';
import { sendOrderConfirmationEmail } from './email.service';
import { mapOrderStatusToEvent, notifyOrderLifecycle } from './notification.service';
import { emitAdminEvent, emitCustomerEvent } from './events.service';
import { cacheDelPattern } from '../config/redis';

const FREE_SHIPPING_THRESHOLD = 999;
const STANDARD_SHIPPING_FEE = 79;

export interface ShippingAddressInput {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault?: boolean;
}

export interface CreateOrderInput {
  userId: string;
  userEmail: string;
  userName: string;
  addressId?: string;
  shippingAddress?: ShippingAddressInput;
  couponCode?: string;
  paymentMethod: 'RAZORPAY' | 'COD';
  notes?: string;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CH-${datePart}-${randPart}`;
}

export async function createOrderFromCart(input: CreateOrderInput) {
  const { userId, addressId, shippingAddress, couponCode, paymentMethod, notes } = input;

  let resolvedAddressId: string | null = null;
  let shippingSnapshot: Prisma.InputJsonValue;

  if (addressId) {
    const saved = await prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!saved) {
      throw new AppError('Selected delivery address not found', 404, 'ADDRESS_NOT_FOUND');
    }
    resolvedAddressId = saved.id;
    shippingSnapshot = {
      fullName: saved.fullName,
      phoneMasked: `******${saved.phoneLast4}`,
      addressLine1: saved.addressLine1,
      addressLine2: saved.addressLine2 || '',
      city: saved.city,
      state: saved.state,
      postalCode: saved.postalCode,
      country: saved.country,
    };
  } else if (shippingAddress) {
    const cleanPhone = shippingAddress.phone.replace(/\s+/g, '');
    const digits = cleanPhone.replace(/\D/g, '');
    const phoneLast4 = digits.slice(-4);
    const createdAddr = await prisma.address.create({
      data: {
        userId,
        fullName: sanitizeString(shippingAddress.fullName),
        phoneEncrypted: encryptSensitive(cleanPhone),
        phoneLast4,
        addressLine1: sanitizeString(shippingAddress.addressLine1),
        addressLine2: shippingAddress.addressLine2 ? sanitizeString(shippingAddress.addressLine2) : null,
        city: sanitizeString(shippingAddress.city),
        state: sanitizeString(shippingAddress.state),
        postalCode: shippingAddress.postalCode,
        country: shippingAddress.country || 'India',
        isDefault: Boolean(shippingAddress.isDefault),
      },
    });
    resolvedAddressId = createdAddr.id;
    shippingSnapshot = {
      fullName: createdAddr.fullName,
      phoneMasked: `******${phoneLast4}`,
      addressLine1: createdAddr.addressLine1,
      addressLine2: createdAddr.addressLine2 || '',
      city: createdAddr.city,
      state: createdAddr.state,
      postalCode: createdAddr.postalCode,
      country: createdAddr.country,
    };
  } else {
    throw new AppError('Delivery address is required', 400, 'ADDRESS_REQUIRED');
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { userId },
        include: {
          items: {
            include: {
              product: {
                include: { inventory: true },
              },
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new AppError('Your shopping cart is empty', 400, 'EMPTY_CART');
      }

      let subtotal = 0;
      const orderItemsData: Array<{
        productId: string;
        productName: string;
        productImage: string | null;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }> = [];

      const lowStockAlerts: Array<{ productName: string; remaining: number; sku: string }> = [];

      for (const item of cart.items) {
        const inv = item.product.inventory;
        if (!inv || inv.quantity < item.quantity) {
          throw new AppError(
            `Insufficient stock for "${item.product.name}". Available: ${inv?.quantity ?? 0}`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }

        const updatedInv = await tx.inventory.updateMany({
          where: {
            productId: item.productId,
            quantity: { gte: item.quantity },
          },
          data: {
            quantity: { decrement: item.quantity },
          },
        });

        if (updatedInv.count === 0) {
          throw new AppError(
            `Stock changed while processing "${item.product.name}". Please retry.`,
            409,
            'STOCK_CONFLICT'
          );
        }

        const remaining = inv.quantity - item.quantity;
        if (remaining <= inv.lowStockThreshold) {
          lowStockAlerts.push({
            productName: item.product.name,
            remaining,
            sku: inv.sku,
          });
        }

        const unitPrice = Number(item.product.discountPrice ?? item.product.price);
        const totalPrice = Math.round(unitPrice * item.quantity * 100) / 100;
        subtotal += totalPrice;

        orderItemsData.push({
          productId: item.productId,
          productName: item.product.name,
          productImage: item.product.images[0] ?? null,
          quantity: item.quantity,
          unitPrice,
          totalPrice,
        });

        await tx.product.update({
          where: { id: item.productId },
          data: { salesCount: { increment: item.quantity } },
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;

      let discountAmount = 0;
      let couponId: string | null = null;
      let appliedCouponCode: string | null = null;

      if (couponCode && couponCode.trim()) {
        const couponEval = await validateAndCalculateCoupon(couponCode, subtotal, tx);
        discountAmount = couponEval.discountAmount;
        couponId = couponEval.coupon.id;
        appliedCouponCode = couponEval.coupon.code;

        await tx.coupon.update({
          where: { id: couponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      const netSubtotal = Math.max(0, subtotal - discountAmount);
      const shippingCharge =
        netSubtotal >= FREE_SHIPPING_THRESHOLD || netSubtotal === 0 ? 0 : STANDARD_SHIPPING_FEE;
      const totalAmount = Math.round((netSubtotal + shippingCharge) * 100) / 100;

      const initialStatus =
        paymentMethod === 'COD' ? OrderStatus.ORDER_CONFIRMED : OrderStatus.ORDER_PLACED;

      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          userId,
          addressId: resolvedAddressId,
          shippingSnapshot,
          status: initialStatus,
          paymentStatus: PaymentStatus.PENDING,
          paymentMethod,
          subtotal,
          discountAmount,
          shippingCharge,
          totalAmount,
          couponId,
          couponCode: appliedCouponCode,
          notes: notes ? sanitizeString(notes) : null,
          items: {
            create: orderItemsData,
          },
          statusHistory: {
            create:
              paymentMethod === 'COD'
                ? [
                    {
                      fromStatus: null,
                      toStatus: OrderStatus.ORDER_PLACED,
                      note: 'Order placed by customer (COD)',
                      changedById: userId,
                      changedByRole: Role.CUSTOMER,
                    },
                    {
                      fromStatus: OrderStatus.ORDER_PLACED,
                      toStatus: OrderStatus.ORDER_CONFIRMED,
                      note: 'Cash on Delivery order automatically confirmed',
                      changedById: userId,
                      changedByRole: Role.CUSTOMER,
                    },
                  ]
                : [
                    {
                      fromStatus: null,
                      toStatus: OrderStatus.ORDER_PLACED,
                      note: 'Order placed, awaiting online payment verification',
                      changedById: userId,
                      changedByRole: Role.CUSTOMER,
                    },
                  ],
          },
          trackingEvents: {
            create: {
              status: initialStatus,
              location: 'ConsumerHub Online',
              description:
                paymentMethod === 'COD'
                  ? 'Order placed and confirmed for Cash on Delivery.'
                  : 'Order placed. Waiting for payment verification.',
              recordedById: userId,
            },
          },
        },
        include: {
          items: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          trackingEvents: { orderBy: { createdAt: 'asc' } },
        },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      // Real-time admin order alert stored in PostgreSQL
      const staffUsers = await tx.user.findMany({
        where: { role: { in: [Role.ADMIN, Role.ORDER_MANAGER] }, isActive: true },
        select: { id: true },
      });
      if (staffUsers.length > 0) {
        const itemsSummary = orderItemsData.map((i) => `${i.productName} ×${i.quantity}`).join(', ');
        await tx.notification.createMany({
          data: staffUsers.map((staff) => ({
            userId: staff.id,
            title: `New Order #${order.orderNumber}`,
            message: `${input.userName} placed an order (${itemsSummary}) for ₹${totalAmount.toFixed(2)} via ${paymentMethod}.`,
            type: 'NEW_ORDER',
          })),
        });
      }

      if (lowStockAlerts.length > 0) {
        const admins = await tx.user.findMany({
          where: { role: { in: [Role.ADMIN, Role.ORDER_MANAGER] } },
          select: { id: true },
        });
        if (admins.length > 0) {
          const alertText = lowStockAlerts
            .map((a) => `${a.productName} (${a.sku}): ${a.remaining} left`)
            .join('; ');
          await tx.notification.createMany({
            data: admins.map((admin) => ({
              userId: admin.id,
              title: 'Low Stock Alert',
              message: alertText,
              type: 'INVENTORY',
            })),
          });
        }
      }

      return order;
    },
    { maxWait: 10000, timeout: 15000 }
  );

  await cacheDelPattern('rec:*');
  await cacheDelPattern('products:*');

  emitAdminEvent('NEW_ORDER', {
    orderId: result.id,
    orderNumber: result.orderNumber,
    customerName: input.userName,
    totalAmount: Number(result.totalAmount),
    status: result.status,
  });

  await notifyOrderLifecycle({
    userId,
    userEmail: input.userEmail,
    userName: input.userName,
    orderNumber: result.orderNumber,
    event: paymentMethod === 'COD' ? 'ORDER_CONFIRMED' : 'ORDER_PLACED',
    extraMessage: `Total: ₹${Number(result.totalAmount).toFixed(2)}.`,
  });

  if (paymentMethod === 'COD') {
    await sendOrderConfirmationEmail(
      input.userEmail,
      input.userName,
      result.orderNumber,
      Number(result.totalAmount).toFixed(2)
    );
  }

  return result;
}

const ORDER_MANAGER_STATUSES = new Set<OrderStatus>([
  OrderStatus.ORDER_CONFIRMED,
  OrderStatus.PROCESSING,
  OrderStatus.PACKED,
  OrderStatus.READY_FOR_DISPATCH,
  OrderStatus.CANCELLED,
]);

const DISPATCH_MANAGER_STATUSES = new Set<OrderStatus>([
  OrderStatus.DISPATCHED,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.DELIVERED,
]);

const PRE_DISPATCH_CANCELLABLE = new Set<OrderStatus>([
  OrderStatus.ORDER_PLACED,
  OrderStatus.ORDER_CONFIRMED,
  OrderStatus.PROCESSING,
  OrderStatus.PACKED,
  OrderStatus.READY_FOR_DISPATCH,
]);

export async function updateOrderStatusStaff(input: {
  orderId: string;
  status: OrderStatus;
  trackingNumber?: string;
  note?: string;
  actorId: string;
  actorRole: Role;
}) {
  const { orderId, status, trackingNumber, note, actorId, actorRole } = input;

  // Enforce role-based status permissions strictly on backend
  if (actorRole === Role.ORDER_MANAGER && !ORDER_MANAGER_STATUSES.has(status)) {
    throw forbidden(
      `Order Manager cannot move orders to ${status}. Dispatch/delivery updates require Dispatch Manager or Admin.`
    );
  }
  if (actorRole === Role.DISPATCH_MANAGER && !DISPATCH_MANAGER_STATUSES.has(status)) {
    throw forbidden(
      `Dispatch Manager can only update shipment/delivery statuses (DISPATCHED, OUT_FOR_DELIVERY, DELIVERED).`
    );
  }

  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      items: true,
      dispatch: true,
    },
  });

  if (!existing) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (status === OrderStatus.CANCELLED && !PRE_DISPATCH_CANCELLABLE.has(existing.status)) {
    throw new AppError(
      `Cannot cancel order already in status ${existing.status}`,
      400,
      'CANNOT_CANCEL'
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    if (status === OrderStatus.CANCELLED && existing.status !== OrderStatus.CANCELLED) {
      for (const item of existing.items) {
        await tx.inventory.updateMany({
          where: { productId: item.productId },
          data: { quantity: { increment: item.quantity } },
        });
      }
    }

    const order = await tx.order.update({
      where: { id: orderId },
      data: {
        status,
        ...(trackingNumber !== undefined ? { trackingNumber } : {}),
        ...(status === OrderStatus.DELIVERED ? { deliveredAt: now } : {}),
      },
      include: {
        items: true,
        payment: true,
        dispatch: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        trackingEvents: { orderBy: { createdAt: 'asc' } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: existing.id,
        fromStatus: existing.status,
        toStatus: status,
        note: note || `Status updated to ${status}`,
        changedById: actorId,
        changedByRole: actorRole,
      },
    });

    await tx.deliveryTracking.create({
      data: {
        orderId: existing.id,
        dispatchId: existing.dispatch?.id ?? null,
        status,
        location:
          status === OrderStatus.DELIVERED
            ? 'Customer Delivery Address'
            : 'ConsumerHub Operations Center',
        description: note || `Order status updated to ${status.replace(/_/g, ' ')}`,
        recordedById: actorId,
      },
    });

    if (existing.dispatch && (status === OrderStatus.OUT_FOR_DELIVERY || status === OrderStatus.DELIVERED)) {
      await tx.dispatch.update({
        where: { id: existing.dispatch.id },
        data: {
          status: status === OrderStatus.DELIVERED ? 'DELIVERED' : 'OUT_FOR_DELIVERY',
          ...(status === OrderStatus.DELIVERED ? { actualDeliveryDate: now } : {}),
        },
      });
    }

    await tx.adminActivityLog.create({
      data: {
        actorId,
        actorRole,
        action: 'UPDATE_ORDER_STATUS',
        entityType: 'Order',
        entityId: existing.id,
        metadata: {
          orderNumber: existing.orderNumber,
          fromStatus: existing.status,
          toStatus: status,
        },
      },
    });

    return order;
  });

  const event = mapOrderStatusToEvent(status);
  if (event) {
    await notifyOrderLifecycle({
      userId: existing.user.id,
      userEmail: existing.user.email,
      userName: existing.user.name,
      orderNumber: existing.orderNumber,
      event,
      extraMessage: trackingNumber ? `Tracking: ${trackingNumber}` : undefined,
    });
  }

  emitAdminEvent('ORDER_UPDATED', { orderId: existing.id, status });
  emitCustomerEvent(existing.user.id, 'ORDER_STATUS_UPDATED', {
    orderId: existing.id,
    orderNumber: existing.orderNumber,
    status,
  });

  return updated;
}

export { maskPhone };
