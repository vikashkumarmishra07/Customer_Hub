import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { sendEmail } from './email.service';

export type OrderNotificationEvent =
  | 'ORDER_PLACED'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILED'
  | 'ORDER_CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'READY_FOR_DISPATCH'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURN_REQUESTED'
  | 'RETURN_APPROVED'
  | 'RETURN_REJECTED'
  | 'REFUND_PROCESSING'
  | 'REFUNDED';

interface NotifyInput {
  userId: string;
  userEmail: string;
  userName: string;
  orderNumber: string;
  event: OrderNotificationEvent;
  extraMessage?: string;
}

const EVENT_COPY: Record<
  OrderNotificationEvent,
  { title: (orderNumber: string) => string; body: (orderNumber: string, extra?: string) => string; type: string }
> = {
  ORDER_PLACED: {
    title: (n) => `Order #${n} placed`,
    body: (n, extra) => `We have received your order #${n}.${extra ? ` ${extra}` : ''}`,
    type: 'ORDER',
  },
  PAYMENT_SUCCESS: {
    title: (n) => `Payment received for #${n}`,
    body: (n, extra) => `Your payment for order #${n} was verified successfully.${extra ? ` ${extra}` : ''}`,
    type: 'PAYMENT',
  },
  PAYMENT_FAILED: {
    title: (n) => `Payment failed for #${n}`,
    body: (n) => `The payment attempt for order #${n} did not complete. Please retry from your account.`,
    type: 'PAYMENT',
  },
  ORDER_CONFIRMED: {
    title: (n) => `Order #${n} confirmed`,
    body: (n) => `Your order #${n} has been confirmed and queued for fulfillment.`,
    type: 'ORDER',
  },
  PROCESSING: {
    title: (n) => `Order #${n} is processing`,
    body: (n) => `Our fulfillment team is preparing the items for order #${n}.`,
    type: 'ORDER',
  },
  PACKED: {
    title: (n) => `Order #${n} packed`,
    body: (n) => `Good news! Order #${n} is packed and undergoing final quality check.`,
    type: 'ORDER',
  },
  READY_FOR_DISPATCH: {
    title: (n) => `Order #${n} ready for dispatch`,
    body: (n) => `Order #${n} is sealed and awaiting courier pickup.`,
    type: 'DISPATCH',
  },
  DISPATCHED: {
    title: (n) => `Order #${n} dispatched`,
    body: (n, extra) => `Order #${n} has been handed over to our courier partner.${extra ? ` ${extra}` : ''}`,
    type: 'DISPATCH',
  },
  OUT_FOR_DELIVERY: {
    title: (n) => `Order #${n} out for delivery`,
    body: (n, extra) => `Order #${n} is out for delivery today.${extra ? ` ${extra}` : ''}`,
    type: 'DISPATCH',
  },
  DELIVERED: {
    title: (n) => `Order #${n} delivered`,
    body: (n) => `Your order #${n} has been delivered. Thank you for shopping direct with ConsumerHub!`,
    type: 'ORDER',
  },
  CANCELLED: {
    title: (n) => `Order #${n} cancelled`,
    body: (n, extra) => `Order #${n} has been cancelled.${extra ? ` ${extra}` : ''}`,
    type: 'ORDER',
  },
  RETURN_REQUESTED: {
    title: (n) => `Return requested for #${n}`,
    body: (n) => `We received your return request for order #${n} and will review it shortly.`,
    type: 'RETURN',
  },
  RETURN_APPROVED: {
    title: (n) => `Return approved for #${n}`,
    body: (n) => `Your return request for order #${n} has been approved.`,
    type: 'RETURN',
  },
  RETURN_REJECTED: {
    title: (n) => `Return update for #${n}`,
    body: (n, extra) => `Your return request for order #${n} could not be approved.${extra ? ` ${extra}` : ''}`,
    type: 'RETURN',
  },
  REFUND_PROCESSING: {
    title: (n) => `Refund processing for #${n}`,
    body: (n) => `Your refund for order #${n} is currently being processed.`,
    type: 'REFUND',
  },
  REFUNDED: {
    title: (n) => `Refund completed for #${n}`,
    body: (n, extra) => `Your refund for order #${n} has been completed.${extra ? ` ${extra}` : ''}`,
    type: 'REFUND',
  },
};

export function mapOrderStatusToEvent(status: OrderStatus): OrderNotificationEvent | null {
  switch (status) {
    case OrderStatus.ORDER_PLACED:
      return 'ORDER_PLACED';
    case OrderStatus.ORDER_CONFIRMED:
      return 'ORDER_CONFIRMED';
    case OrderStatus.PROCESSING:
      return 'PROCESSING';
    case OrderStatus.PACKED:
      return 'PACKED';
    case OrderStatus.READY_FOR_DISPATCH:
      return 'READY_FOR_DISPATCH';
    case OrderStatus.DISPATCHED:
      return 'DISPATCHED';
    case OrderStatus.OUT_FOR_DELIVERY:
      return 'OUT_FOR_DELIVERY';
    case OrderStatus.DELIVERED:
      return 'DELIVERED';
    case OrderStatus.CANCELLED:
      return 'CANCELLED';
    case OrderStatus.RETURN_REQUESTED:
      return 'RETURN_REQUESTED';
    case OrderStatus.REFUND_PROCESSING:
      return 'REFUND_PROCESSING';
    case OrderStatus.REFUNDED:
      return 'REFUNDED';
    default:
      return null;
  }
}

/**
 * Records an in-app notification (safe against PII exposure) and dispatches an email notification.
 */
export async function createInAppNotification(
  input: Omit<NotifyInput, 'userEmail' | 'userName'>,
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<void> {
  const copy = EVENT_COPY[input.event];
  await tx.notification.create({
    data: {
      userId: input.userId,
      title: copy.title(input.orderNumber),
      message: copy.body(input.orderNumber, input.extraMessage),
      type: copy.type,
    },
  });
}

export async function notifyOrderLifecycle(input: NotifyInput): Promise<void> {
  const copy = EVENT_COPY[input.event];
  const title = copy.title(input.orderNumber);
  const message = copy.body(input.orderNumber, input.extraMessage);

  await prisma.notification.create({
    data: {
      userId: input.userId,
      title,
      message,
      type: copy.type,
    },
  });

  await sendEmail({
    to: input.userEmail,
    subject: `ConsumerHub — ${title}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
        <h2 style="color: #4f46e5;">${title}</h2>
        <p>Hi ${input.userName},</p>
        <p>${message}</p>
        <p>You can view live shipment milestones anytime in your ConsumerHub account under <strong>My Orders</strong>.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 12px; color: #64748b;">Direct-to-Consumer by ConsumerHub</p>
      </div>
    `,
  });
}
