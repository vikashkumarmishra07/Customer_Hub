import { OrderStatus } from '@/types';

/**
 * Consistent color mapping per Module 10 UI/UX spec:
 * - Pending / Order Placed: Yellow
 * - Confirmed / Processing: Blue
 * - Packed / Ready for Dispatch: Purple
 * - Dispatched / Out for Delivery: Orange
 * - Delivered: Green
 * - Cancelled / Returned / Refund: Red / Rose
 */
export function getOrderStatusBadgeClass(status: OrderStatus | string): string {
  switch (status) {
    case 'ORDER_PLACED':
    case 'PENDING':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case 'ORDER_CONFIRMED':
    case 'PROCESSING':
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case 'PACKED':
    case 'READY_FOR_DISPATCH':
      return 'bg-purple-100 text-purple-800 border border-purple-200';
    case 'DISPATCHED':
    case 'OUT_FOR_DELIVERY':
      return 'bg-orange-100 text-orange-800 border border-orange-200';
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'CANCELLED':
    case 'RETURN_REQUESTED':
    case 'RETURNED':
    case 'REFUND_PROCESSING':
    case 'REFUNDED':
      return 'bg-rose-100 text-rose-800 border border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}

export function formatOrderStatus(status: string): string {
  return status.replace(/_/g, ' ');
}
