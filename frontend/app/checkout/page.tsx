'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Tag,
  ShieldCheck,
  CreditCard,
  Truck,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { apiRequest, formatINR } from '@/services/api';
import dynamic from 'next/dynamic';
import { Address, Order } from '@/types';

const RazorpayCheckoutModal = dynamic(
  () => import('@/components/RazorpayCheckoutModal').then((m) => m.RazorpayCheckoutModal),
  { ssr: false }
);

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { cart, refreshCart } = useCart();
  const { showToast } = useStoreExtras();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [useNewAddress, setUseNewAddress] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    isDefault: true,
  });

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    description?: string;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'COD'>('RAZORPAY');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Razorpay test modal state
  const [rzpModal, setRzpModal] = useState<{
    open: boolean;
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, fullName: user.name }));
    apiRequest<{ addresses: Address[] }>('/addresses')
      .then((d) => {
        setAddresses(d.addresses);
        if (d.addresses.length > 0) {
          const def = d.addresses.find((a) => a.isDefault) || d.addresses[0];
          setSelectedAddressId(def.id);
        } else {
          setUseNewAddress(true);
        }
      })
      .catch(() => setUseNewAddress(true));
  }, [user]);

  if (authLoading) {
    return <div className="max-w-5xl mx-auto px-4 py-16">Loading checkout...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Sign in to Checkout</h1>
        <p className="text-sm text-slate-500">Please sign in to place your direct order.</p>
        <Link
          href="/login"
          className="inline-block rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const subtotal = cart?.summary.subtotal ?? 0;
  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const netSubtotal = Math.max(0, subtotal - discount);
  const shippingCharge = netSubtotal === 0 || netSubtotal >= 999 ? 0 : 79;
  const totalAmount = Math.round((netSubtotal + shippingCharge) * 100) / 100;

  if (items.length === 0 && !rzpModal?.open) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Your cart is empty</h1>
        <Link
          href="/products"
          className="inline-block rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white"
        >
          Shop Products
        </Link>
      </div>
    );
  }

  const handleApplyCoupon = async () => {
    setCouponError(null);
    if (!couponInput.trim()) return;
    try {
      const res = await apiRequest<{
        code: string;
        discountAmount: number;
        description?: string;
      }>('/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim(), subtotal }),
      });
      setAppliedCoupon(res);
      showToast(`Coupon ${res.code} applied (-${formatINR(res.discountAmount)})`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlacingOrder(true);
    try {
      const orderPayload = {
        ...(useNewAddress || !selectedAddressId
          ? { shippingAddress: form }
          : { addressId: selectedAddressId }),
        couponCode: appliedCoupon?.code || undefined,
        paymentMethod,
        notes: notes || undefined,
      };

      const { order } = await apiRequest<{ order: Order }>('/orders', {
        method: 'POST',
        body: JSON.stringify(orderPayload),
      });

      if (paymentMethod === 'COD') {
        await refreshCart();
        showToast(`Order #${order.orderNumber} confirmed!`);
        router.push(`/orders/${order.id}`);
        return;
      }

      // Create Razorpay order on backend
      const paymentInit = await apiRequest<{
        razorpayOrderId: string;
        razorpayKeyId: string;
        amount: number;
        currency: string;
        orderNumber: string;
        isTestSimulation: boolean;
      }>('/payments/create', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id }),
      });

      if (paymentInit.isTestSimulation) {
        setRzpModal({
          open: true,
          orderId: order.id,
          orderNumber: order.orderNumber,
          razorpayOrderId: paymentInit.razorpayOrderId,
          amountPaise: paymentInit.amount,
        });
        setPlacingOrder(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout SDK');
      }

      const rzp = new window.Razorpay({
        key: paymentInit.razorpayKeyId,
        amount: paymentInit.amount,
        currency: paymentInit.currency,
        name: 'ConsumerHub Direct',
        description: `Order #${order.orderNumber}`,
        order_id: paymentInit.razorpayOrderId,
        prefill: {
          name: user.name,
          email: user.email,
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiRequest('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                orderId: order.id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            await refreshCart();
            showToast('Payment verified & order confirmed!');
            router.push(`/orders/${order.id}`);
          } catch (verifyErr) {
            showToast(
              verifyErr instanceof Error ? verifyErr.message : 'Verification failed',
              'error'
            );
          }
        },
      });
      rzp.open();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Checkout failed', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-extrabold text-slate-900 pb-6 border-b border-slate-200">
        Secure D2C Checkout
      </h1>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-8">
        <div className="lg:col-span-7 space-y-8">
          {/* Customer Details */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
            <h2 className="text-base font-bold text-slate-900">1. Customer Information</h2>
            <p className="text-sm text-slate-600">
              Ordering as <span className="font-semibold text-slate-900">{user.name}</span> (
              {user.email})
            </p>
          </div>

          {/* Delivery Address */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-indigo-600" /> 2. Delivery Address
              </h2>
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUseNewAddress((v) => !v)}
                  className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {useNewAddress ? 'Use Saved Address' : 'Add New Address'}
                </button>
              )}
            </div>

            {!useNewAddress && addresses.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                      selectedAddressId === addr.id
                        ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={selectedAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                      className="sr-only"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{addr.fullName}</span>
                      {addr.isDefault && (
                        <span className="text-[10px] font-bold uppercase bg-slate-900 text-white px-2 py-0.5 rounded-full">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {addr.addressLine1}
                      {addr.addressLine2 ? `, ${addr.addressLine2}` : ''}
                    </p>
                    <p className="text-xs text-slate-600">
                      {addr.city}, {addr.state} - {addr.postalCode}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">Phone: ******{addr.phoneLast4}</p>
                  </label>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Phone Number
                  </label>
                  <input
                    required
                    placeholder="+91 9876543210"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Address Line 1
                  </label>
                  <input
                    required
                    placeholder="House / Flat / Street"
                    value={form.addressLine1}
                    onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Landmark / Locality (Optional)
                  </label>
                  <input
                    value={form.addressLine2}
                    onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
                  <input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">State</label>
                  <input
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    PIN Code
                  </label>
                  <input
                    required
                    value={form.postalCode}
                    onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Country
                  </label>
                  <input
                    required
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-indigo-600" /> 3. Payment Method
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`cursor-pointer rounded-2xl border p-4 flex items-start gap-3 ${
                  paymentMethod === 'RAZORPAY'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15'
                    : 'border-slate-200'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'RAZORPAY'}
                  onChange={() => setPaymentMethod('RAZORPAY')}
                  className="mt-1"
                />
                <div>
                  <p className="text-sm font-bold text-slate-900">Razorpay Online Payment</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    UPI, Cards, Netbanking &amp; Wallets (Test Mode)
                  </p>
                </div>
              </label>

              <label
                className={`cursor-pointer rounded-2xl border p-4 flex items-start gap-3 ${
                  paymentMethod === 'COD'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15'
                    : 'border-slate-200'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1"
                />
                <div>
                  <p className="text-sm font-bold text-slate-900">Cash on Delivery</p>
                  <p className="text-xs text-slate-500 mt-0.5">Pay via UPI or cash at doorstep</p>
                </div>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Delivery Instructions (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Call upon arrival, leave with security, etc."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Order Summary & Coupon */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 space-y-5 sticky top-24">
            <h2 className="text-lg font-extrabold text-slate-900">Order Summary</h2>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.id} className="flex items-center gap-3">
                  <img
                    src={item.product.images[0]}
                    alt={item.product.name}
                    className="h-14 w-14 rounded-xl object-cover bg-white border border-slate-200"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.product.name}
                    </p>
                    <p className="text-xs text-slate-500">Qty: {item.quantity}</p>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {formatINR(
                      Number(item.product.discountPrice ?? item.product.price) * item.quantity
                    )}
                  </span>
                </div>
              ))}
            </div>

            {/* Coupon Code */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1">
                <Tag className="h-3.5 w-3.5" /> Coupon Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="WELCOME15 or SAVE500"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm uppercase"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600"
                >
                  Apply
                </button>
              </div>
              {couponError && <p className="text-xs text-rose-600 font-medium">{couponError}</p>}
              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  <span className="font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {appliedCoupon.code} applied
                  </span>
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(null)}
                    className="underline font-bold"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Coupon Discount</span>
                  <span>-{formatINR(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5" /> Shipping
                </span>
                <span>{shippingCharge === 0 ? 'FREE' : formatINR(shippingCharge)}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-base font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-extrabold text-slate-900">
                {formatINR(totalAmount)}
              </span>
            </div>

            <button
              type="submit"
              disabled={placingOrder}
              className="w-full rounded-2xl bg-indigo-600 py-4 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {placingOrder
                ? 'Creating Order...'
                : paymentMethod === 'RAZORPAY'
                  ? `Place Order & Pay ${formatINR(totalAmount)}`
                  : `Place COD Order (${formatINR(totalAmount)})`}
            </button>

            <p className="text-[11px] text-center text-slate-500 inline-flex items-center justify-center gap-1 w-full">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Signature-verified checkout. Card details are never stored.
            </p>
          </div>
        </div>
      </form>

      {rzpModal && (
        <RazorpayCheckoutModal
          open={rzpModal.open}
          orderId={rzpModal.orderId}
          orderNumber={rzpModal.orderNumber}
          razorpayOrderId={rzpModal.razorpayOrderId}
          amountPaise={rzpModal.amountPaise}
          customerName={user.name}
          customerEmail={user.email}
          onSuccess={async () => {
            await refreshCart();
            showToast('Razorpay payment verified! Order confirmed.');
            const targetId = rzpModal.orderId;
            setRzpModal(null);
            router.push(`/orders/${targetId}`);
          }}
          onClose={() => {
            setRzpModal(null);
            refreshCart();
            router.push(`/orders/${rzpModal.orderId}`);
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
}
