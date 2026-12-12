'use client';

import React from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, Truck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { formatINR } from '@/services/api';

export default function CartPage() {
  const { user, loading: authLoading } = useAuth();
  const { cart, loading, updateQuantity, removeItem } = useCart();
  const { showToast } = useStoreExtras();

  if (authLoading || loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-pulse space-y-6">
        <div className="h-8 w-52 bg-slate-200 rounded-xl" />
        <div className="h-64 bg-slate-100 rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <ShoppingBag className="h-12 w-12 text-indigo-600 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">Sign in to view your cart</h1>
        <p className="text-sm text-slate-500">
          Your shopping cart syncs securely across all your devices once signed in.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/login"
            className="rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white"
          >
            Sign In
          </Link>
          <Link
            href="/products"
            className="rounded-full border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const summary = cart?.summary;

  const handleQty = async (itemId: string, nextQty: number) => {
    try {
      await updateQuantity(itemId, nextQty);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update quantity', 'error');
    }
  };

  const handleRemove = async (itemId: string, name: string) => {
    try {
      await removeItem(itemId);
      showToast(`Removed "${name}" from cart`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove item', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-extrabold text-slate-900 pb-6 border-b border-slate-200">
        Your Shopping Cart
      </h1>

      {items.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-slate-200 bg-slate-50 p-14 text-center space-y-4">
          <ShoppingBag className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Your cart is currently empty</h2>
          <p className="text-sm text-slate-500">
            Explore our direct-to-consumer studio gear, carry, and homeware.
          </p>
          <Link
            href="/products"
            className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white hover:bg-indigo-700"
          >
            Explore Products <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-8">
          {/* Items List */}
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => {
              const unitPrice = Number(item.product.discountPrice ?? item.product.price);
              const regularPrice = Number(item.product.price);
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <Link href={`/products/${item.product.slug}`} className="shrink-0">
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      className="h-24 w-24 rounded-xl object-cover bg-slate-100"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-indigo-600">
                      {item.product.category?.name}
                    </p>
                    <Link
                      href={`/products/${item.product.slug}`}
                      className="text-base font-bold text-slate-900 hover:text-indigo-600"
                    >
                      {item.product.name}
                    </Link>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-sm font-bold text-slate-900">
                        {formatINR(unitPrice)}
                      </span>
                      {unitPrice < regularPrice && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatINR(regularPrice)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 w-full sm:w-auto justify-between">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        disabled={item.quantity <= 1}
                        onClick={() => handleQty(item.id, item.quantity - 1)}
                        className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => handleQty(item.id, item.quantity + 1)}
                        className="p-2 text-slate-600 hover:text-slate-900"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="text-right min-w-[80px]">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatINR(unitPrice * item.quantity)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemove(item.id, item.product.name)}
                      className="p-2 text-slate-400 hover:text-rose-600 transition-colors"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Card */}
          <div className="lg:col-span-4">
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 space-y-5 sticky top-24">
              <h2 className="text-lg font-extrabold text-slate-900">Order Summary</h2>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>MRP Subtotal ({summary?.totalQuantity} items)</span>
                  <span>{formatINR(summary?.originalSubtotal ?? 0)}</span>
                </div>
                {(summary?.productSavings ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Direct D2C Discount</span>
                    <span>-{formatINR(summary?.productSavings ?? 0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-semibold text-slate-900">
                    {formatINR(summary?.subtotal ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>
                    {summary?.shippingCharge === 0 ? (
                      <span className="text-emerald-600 font-bold">FREE</span>
                    ) : (
                      formatINR(summary?.shippingCharge ?? 0)
                    )}
                  </span>
                </div>
              </div>

              {(summary?.shippingCharge ?? 0) > 0 && summary && (
                <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-3 text-xs text-indigo-700 flex items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0" />
                  Add {formatINR(summary.freeShippingThreshold - summary.subtotal)} more for FREE
                  express shipping!
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex justify-between items-baseline">
                <span className="text-base font-bold text-slate-900">Total Amount</span>
                <span className="text-2xl font-extrabold text-slate-900">
                  {formatINR(summary?.totalAmount ?? 0)}
                </span>
              </div>

              <Link
                href="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </Link>
              <p className="text-[11px] text-center text-slate-400">
                Apply promo codes like WELCOME15 on the checkout page.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
