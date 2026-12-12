import crypto from 'crypto';
import { DispatchStatus, OrderStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, notFound } from '../utils/errors';
import { notifyOrderLifecycle } from './notification.service';
import { emitAdminEvent, emitCustomerEvent } from './events.service';

export interface CourierCreatePayload {
  orderNumber: string;
  courierPartner: string;
  trackingNumber: string;
}

/**
 * Shiprocket-ready Courier Provider abstraction.
 * Currently uses ManualCourierProvider; external Shiprocket/Delhivery REST adapters
 * can implement createShipment/fetchTracking without modifying dispatch controllers.
 */
export interface CourierProviderAdapter {
  readonly providerType: 'MANUAL' | 'SHIPROCKET';
  createShipment(payload: CourierCreatePayload): Promise<{
    externalShipmentId: string | null;
    trackingNumber: string;
  }>;
}

class ManualCourierAdapter implements CourierProviderAdapter {
  readonly providerType = 'MANUAL' as const;
  async createShipment(payload: CourierCreatePayload) {
    return {
      externalShipmentId: null,
      trackingNumber: payload.trackingNumber,
    };
  }
}

const activeCourierAdapter: CourierProviderAdapter = new ManualCourierAdapter();

export async function assignDispatch(input: {
  orderId: string;
  courierPartner: string;
  courierContact?: string;
  trackingNumber: string;
  dispatchDate?: string;
  estimatedDeliveryDate?: string;
  notes?: string;
  actorId: string;
  actorRole: Role;
}) {
  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      dispatch: true,
    },
  });

  if (!order) throw notFound('Order not found');

  if (order.dispatch) {
    throw new AppError('Dispatch record already exists for this order', 409, 'DISPATCH_EXISTS');
  }

  const allowedPreDispatch = new Set<OrderStatus>([
    OrderStatus.ORDER_CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.PACKED,
    OrderStatus.READY_FOR_DISPATCH,
  ]);
  if (!allowedPreDispatch.has(order.status)) {
    throw new AppError(
      `Order in status ${order.status} cannot be dispatched`,
      400,
      'INVALID_DISPATCH_STATE'
    );
  }

  const courierResp = await activeCourierAdapter.createShipment({
    orderNumber: order.orderNumber,
    courierPartner: input.courierPartner,
    trackingNumber: input.trackingNumber,
  });

  const dispatchNumber = `DSP-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  const dispatchDate = input.dispatchDate ? new Date(input.dispatchDate) : new Date();
  const estimatedDeliveryDate = input.estimatedDeliveryDate
    ? new Date(input.estimatedDeliveryDate)
    : new Date(dispatchDate.getTime() + 4 * 24 * 60 * 60 * 1000);

  const dispatch = await prisma.$transaction(async (tx) => {
    const created = await tx.dispatch.create({
      data: {
        dispatchNumber,
        orderId: order.id,
        courierPartner: input.courierPartner,
        courierContact: input.courierContact || null,
        trackingNumber: courierResp.trackingNumber,
        providerType: activeCourierAdapter.providerType,
        externalShipmentId: courierResp.externalShipmentId,
        dispatchDate,
        estimatedDeliveryDate,
        status: DispatchStatus.DISPATCHED,
        notes: input.notes || null,
        assignedById: input.actorId,
      },
      include: {
        order: { select: { id: true, orderNumber: true, status: true } },
        assignedBy: { select: { id: true, name: true, role: true } },
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.DISPATCHED,
        trackingNumber: courierResp.trackingNumber,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: OrderStatus.DISPATCHED,
        note: `Dispatched via ${input.courierPartner} (Tracking: ${courierResp.trackingNumber})`,
        changedById: input.actorId,
        changedByRole: input.actorRole,
      },
    });

    await tx.deliveryTracking.create({
      data: {
        orderId: order.id,
        dispatchId: created.id,
        status: 'DISPATCHED',
        location: 'ConsumerHub Dispatch Hub',
        description: `Handed over to ${input.courierPartner}. Tracking ID: ${courierResp.trackingNumber}`,
        recordedById: input.actorId,
      },
    });

    await tx.adminActivityLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'ASSIGN_DISPATCH',
        entityType: 'Dispatch',
        entityId: created.id,
        metadata: {
          orderNumber: order.orderNumber,
          courierPartner: input.courierPartner,
          trackingNumber: courierResp.trackingNumber,
        },
      },
    });

    return created;
  });

  await notifyOrderLifecycle({
    userId: order.user.id,
    userEmail: order.user.email,
    userName: order.user.name,
    orderNumber: order.orderNumber,
    event: 'DISPATCHED',
    extraMessage: `Courier: ${input.courierPartner} | Tracking: ${courierResp.trackingNumber}`,
  });

  emitAdminEvent('DISPATCH_UPDATED', { orderId: order.id, trackingNumber: courierResp.trackingNumber });
  emitCustomerEvent(order.user.id, 'ORDER_STATUS_UPDATED', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: OrderStatus.DISPATCHED,
  });

  return dispatch;
}

export async function updateDispatchAndTracking(input: {
  dispatchId: string;
  status: DispatchStatus;
  location?: string;
  description?: string;
  estimatedDeliveryDate?: string;
  actualDeliveryDate?: string;
  notes?: string;
  actorId: string;
  actorRole: Role;
}) {
  const existing = await prisma.dispatch.findUnique({
    where: { id: input.dispatchId },
    include: {
      order: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  if (!existing) throw notFound('Dispatch record not found');

  let mappedOrderStatus: OrderStatus | null = null;
  if (input.status === DispatchStatus.OUT_FOR_DELIVERY) {
    mappedOrderStatus = OrderStatus.OUT_FOR_DELIVERY;
  } else if (input.status === DispatchStatus.DELIVERED) {
    mappedOrderStatus = OrderStatus.DELIVERED;
  } else if (input.status === DispatchStatus.DISPATCHED || input.status === DispatchStatus.IN_TRANSIT) {
    mappedOrderStatus = OrderStatus.DISPATCHED;
  }

  const now = new Date();
  const actualDelivery =
    input.status === DispatchStatus.DELIVERED
      ? input.actualDeliveryDate
        ? new Date(input.actualDeliveryDate)
        : now
      : existing.actualDeliveryDate;

  const updated = await prisma.$transaction(async (tx) => {
    const disp = await tx.dispatch.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        ...(input.estimatedDeliveryDate
          ? { estimatedDeliveryDate: new Date(input.estimatedDeliveryDate) }
          : {}),
        ...(actualDelivery ? { actualDeliveryDate: actualDelivery } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        order: { select: { id: true, orderNumber: true, status: true } },
        assignedBy: { select: { id: true, name: true, role: true } },
      },
    });

    if (mappedOrderStatus && mappedOrderStatus !== existing.order.status) {
      await tx.order.update({
        where: { id: existing.orderId },
        data: {
          status: mappedOrderStatus,
          ...(mappedOrderStatus === OrderStatus.DELIVERED ? { deliveredAt: actualDelivery ?? now } : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: mappedOrderStatus,
          note: input.description || `Shipment status updated to ${input.status}`,
          changedById: input.actorId,
          changedByRole: input.actorRole,
        },
      });
    }

    await tx.deliveryTracking.create({
      data: {
        orderId: existing.orderId,
        dispatchId: existing.id,
        status: input.status,
        location: input.location || null,
        description: input.description || `Shipment status: ${input.status}`,
        recordedById: input.actorId,
      },
    });

    await tx.adminActivityLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'UPDATE_DISPATCH_STATUS',
        entityType: 'Dispatch',
        entityId: existing.id,
        metadata: { status: input.status, location: input.location },
      },
    });

    return disp;
  });

  if (mappedOrderStatus === OrderStatus.OUT_FOR_DELIVERY) {
    await notifyOrderLifecycle({
      userId: existing.order.user.id,
      userEmail: existing.order.user.email,
      userName: existing.order.user.name,
      orderNumber: existing.order.orderNumber,
      event: 'OUT_FOR_DELIVERY',
      extraMessage: `Tracking: ${existing.trackingNumber}`,
    });
  } else if (mappedOrderStatus === OrderStatus.DELIVERED) {
    await notifyOrderLifecycle({
      userId: existing.order.user.id,
      userEmail: existing.order.user.email,
      userName: existing.order.user.name,
      orderNumber: existing.order.orderNumber,
      event: 'DELIVERED',
    });
  }

  if (mappedOrderStatus) {
    emitAdminEvent('ORDER_UPDATED', { orderId: existing.orderId, status: mappedOrderStatus });
    emitCustomerEvent(existing.order.user.id, 'ORDER_STATUS_UPDATED', {
      orderId: existing.orderId,
      orderNumber: existing.order.orderNumber,
      status: mappedOrderStatus,
    });
  }

  return updated;
}
