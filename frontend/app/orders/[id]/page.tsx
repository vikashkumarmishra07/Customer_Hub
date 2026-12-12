'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Package,
  Truck,
  ArrowLeft,
  ShieldCheck,
  FileDown,
  RotateCcw,
  MapPin,
  Clock,
} from 'lucide-react';
import { apiRequest, formatINR } from '@/services/api';
import { formatOrderStatus, getOrderStatusBadgeClass } from '@/services/statusColors';
import { Order, OrderStatus } from '@/types';
import { useStoreExtras } from '@/hooks/useStoreExtras';

const LIFECYCLE_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'ORDER_PLACED', label: 'Order Placed' },
  { key: 'ORDER_CONFIRMED', label: 'Order Confirmed' },
  { key: 'PROCESSING', label: 'Processing' },
  { key: 'PACKED', label: 'Packed' },
  { key: 'READY_FOR_DISPATCH', label: 'Ready for Dispatch' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useStoreExtras();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Return request modal/form state
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState('Defective or damaged product');
  const [returnDetails, setReturnDetails] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadOrder = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const d = await apiRequest<{ order: Order }>(`/orders/${id}`);
      setOrder(d.order);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${apiBase}/customer/orders/events`, { withCredentials: true });
      es.addEventListener('ORDER_STATUS_UPDATED', () => {
        loadOrder();
      });
    } catch {
      // fallback polling handles updates
    }
    const timer = setInterval(() => loadOrder(), 8000);
    return () => {
      es?.close();
      clearInterval(timer);
    };
  }, [id]);

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSubmittingReturn(true);
    try {
      await apiRequest(`/orders/${order.id}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason: returnReason, details: returnDetails }),
      });
      showToast('Return request submitted successfully!');
      setShowReturnForm(false);
      await loadOrder();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return request failed', 'error');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleDownloadInvoice = () => {
    if (!order) return;
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
    window.open(`${apiBase}/orders/${order.id}/invoice`, '_blank');
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 space-y-4 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 rounded-xl" />
        <div className="h-72 bg-slate-100 rounded-3xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-rose-600 font-semibold">{error || 'Order not found'}</p>
        <Link href="/dashboard" className="text-indigo-600 font-bold underline">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const activeIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === order.status);
  const canRequestReturn =
    order.status === 'DELIVERED' &&
    (!order.returnRequests || order.returnRequests.every((r) => r.status === 'REJECTED'));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Orders
        </Link>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-600"
          >
            <FileDown className="h-4 w-4" /> Download Invoice
          </button>
          {canRequestReturn && (
            <button
              type="button"
              onClick={() => setShowReturnForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Request Return
            </button>
          )}
        </div>
      </div>

      {/* Return Form */}
      {showReturnForm && (
        <form
          onSubmit={handleReturnSubmit}
          className="rounded-2xl border border-rose-200 bg-rose-50/50 p-6 space-y-4"
        >
          <h2 className="text-base font-extrabold text-slate-900">
            Request Return for Order #{order.orderNumber}
          </h2>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Return Reason
            </label>
            <select
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
            >
              <option>Defective or damaged product</option>
              <option>Wrong item received</option>
              <option>Quality not as expected</option>
              <option>Missing accessories</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Additional Details
            </label>
            <textarea
              rows={2}
              value={returnDetails}
              onChange={(e) => setReturnDetails(e.target.value)}
              placeholder="Share details so our team can review quickly..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submittingReturn}
              className="rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
            </button>
            <button
              type="button"
              onClick={() => setShowReturnForm(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-8 shadow-sm">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full text-xs font-bold">
                <CheckCircle2 className="h-3.5 w-3.5" /> Order #{order.orderNumber}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${getOrderStatusBadgeClass(order.status)}`}
              >
                {formatOrderStatus(order.status)}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {formatOrderStatus(order.status)}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Placed on {new Date(order.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Grand Total</p>
            <p className="text-2xl font-extrabold text-slate-900">
              {formatINR(order.totalAmount)}
            </p>
            <p className="text-xs font-semibold text-indigo-600 mt-0.5">
              Payment: {order.paymentStatus} ({order.paymentMethod})
            </p>
          </div>
        </div>

        {/* 8-Step Visual Tracking Timeline */}
        {order.status !== 'CANCELLED' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase text-slate-400">
              <span>Live Shipment Timeline</span>
              {order.dispatch?.trackingNumber && (
                <span className="text-indigo-600">
                  {order.dispatch.courierPartner} • Tracking: {order.dispatch.trackingNumber}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const done = activeIdx >= idx || (activeIdx === -1 && ['RETURN_REQUESTED', 'RETURNED', 'REFUND_PROCESSING', 'REFUNDED'].includes(order.status));
                return (
                  <div key={step.key} className="space-y-2">
                    <div
                      className={`h-2.5 rounded-full transition-colors ${
                        done ? 'bg-indigo-600' : 'bg-slate-200'
                      }`}
                    />
                    <p
                      className={`text-[11px] font-bold leading-tight ${
                        done ? 'text-indigo-700' : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Courier & Dispatch Details */}
        {order.dispatch && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="font-bold uppercase text-slate-400">Courier Partner</p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {order.dispatch.courierPartner}
              </p>
            </div>
            <div>
              <p className="font-bold uppercase text-slate-400">Tracking Number</p>
              <p className="text-sm font-mono font-bold text-indigo-700 mt-0.5">
                {order.dispatch.trackingNumber}
              </p>
            </div>
            <div>
              <p className="font-bold uppercase text-slate-400">Expected Delivery</p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {order.dispatch.estimatedDeliveryDate
                  ? new Date(order.dispatch.estimatedDeliveryDate).toLocaleDateString()
                  : '2–4 Business Days'}
              </p>
            </div>
            <div>
              <p className="font-bold uppercase text-slate-400">Shipment Status</p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {formatOrderStatus(order.dispatch.status)}
              </p>
            </div>
          </div>
        )}

        {/* Return & Refund Info if any */}
        {order.returnRequests && order.returnRequests.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 space-y-2 text-xs">
            <p className="font-bold uppercase text-rose-700">Return &amp; Refund Status</p>
            {order.returnRequests.map((ret) => (
              <div key={ret.id} className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{ret.returnNumber}</span> — {ret.reason}
                  {ret.adminNote && <p className="text-slate-600 mt-0.5">Note: {ret.adminNote}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white border border-rose-200 px-2.5 py-0.5 font-bold text-rose-700">
                    Return: {ret.status}
                  </span>
                  {ret.refund && (
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-bold">
                      Refund: {ret.refund.status} ({formatINR(ret.refund.amount)})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Shipping + Payment Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1 text-sm">
            <p className="text-xs font-bold uppercase text-slate-400 inline-flex items-center gap-1">
              <Truck className="h-3.5 w-3.5" /> Shipping To
            </p>
            <p className="font-bold text-slate-900">{order.shippingSnapshot.fullName}</p>
            <p className="text-slate-600">{order.shippingSnapshot.addressLine1}</p>
            <p className="text-slate-600">
              {order.shippingSnapshot.city}, {order.shippingSnapshot.state} -{' '}
              {order.shippingSnapshot.postalCode}
            </p>
            {order.shippingSnapshot.phoneMasked && (
              <p className="text-slate-500 text-xs">Phone: {order.shippingSnapshot.phoneMasked}</p>
            )}
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 space-y-1 text-sm">
            <p className="text-xs font-bold uppercase text-slate-400 inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Payment Breakdown
            </p>
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatINR(order.subtotal)}</span>
            </div>
            {Number(order.discountAmount) > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount ({order.couponCode})</span>
                <span>-{formatINR(order.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span>
                {Number(order.shippingCharge) === 0 ? 'FREE' : formatINR(order.shippingCharge)}
              </span>
            </div>
            {order.payment?.razorpayPaymentId && (
              <p className="text-[11px] font-mono text-slate-400 pt-1">
                RZP ID: {order.payment.razorpayPaymentId}
              </p>
            )}
          </div>
        </div>

        {/* Complete Order History & Delivery Tracking Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {order.statusHistory && order.statusHistory.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase text-slate-400 inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Complete Order Status History
              </p>
              <div className="space-y-2.5 border-l-2 border-indigo-200 pl-4">
                {order.statusHistory.map((h) => (
                  <div key={h.id} className="text-xs space-y-0.5">
                    <p className="font-bold text-slate-900">{formatOrderStatus(h.toStatus)}</p>
                    {h.note && <p className="text-slate-600">{h.note}</p>}
                    <p className="text-[11px] text-slate-400">
                      {new Date(h.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order.trackingEvents && order.trackingEvents.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase text-slate-400 inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> Shipment Tracking Events
              </p>
              <div className="space-y-2.5 border-l-2 border-amber-200 pl-4">
                {order.trackingEvents.map((ev) => (
                  <div key={ev.id} className="text-xs space-y-0.5">
                    <p className="font-bold text-slate-900">
                      {formatOrderStatus(ev.status)}
                      {ev.location ? ` — ${ev.location}` : ''}
                    </p>
                    <p className="text-slate-600">{ev.description}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(ev.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Order Items */}
        <div className="space-y-3 pt-2">
          <p className="text-xs font-bold uppercase text-slate-400 inline-flex items-center gap-1">
            <Package className="h-3.5 w-3.5" /> Items ({order.items.length})
          </p>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center gap-4 p-4 bg-white">
                {item.productImage && (
                  <img
                    src={item.productImage}
                    alt={item.productName}
                    className="h-14 w-14 rounded-xl object-cover bg-slate-100"
                  />
                )}
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-900">{item.productName}</p>
                  <p className="text-xs text-slate-500">
                    {formatINR(item.unitPrice)} × {item.quantity}
                  </p>
                </div>
                <p className="text-sm font-extrabold text-slate-900">
                  {formatINR(item.totalPrice)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
