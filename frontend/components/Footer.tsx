'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Truck, Sparkles } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useStoreExtras } from '@/hooks/useStoreExtras';

export function Footer() {
  const { showToast } = useStoreExtras();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showToast(res.message || 'Subscribed to ConsumerHub!');
      setEmail('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Subscription failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-slate-950 text-slate-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {/* Trust strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-12 border-b border-slate-800">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Zero Marketplace Markups</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Every item ships directly from our design studio &amp; fulfillment center.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Pan-India Express Delivery</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Complimentary shipping on orders above ₹999 with real-time tracking.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Encrypted Razorpay Checkout</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                PCI-compliant payment verification with zero stored card credentials.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 py-12">
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-lg">
                C
              </div>
              <span className="text-lg font-extrabold text-white">ConsumerHub</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Modern Direct-to-Consumer essentials engineered for everyday clarity—across studio
              audio, home objects, carry gear, and clean skincare.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-white">Catalog</h5>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/products" className="hover:text-white transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link href="/products?category=audio-tech" className="hover:text-white">
                  Audio &amp; Tech
                </Link>
              </li>
              <li>
                <Link href="/products?category=home-living" className="hover:text-white">
                  Home &amp; Living
                </Link>
              </li>
              <li>
                <Link href="/products?category=everyday-carry" className="hover:text-white">
                  Everyday Carry
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-white">Account</h5>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/dashboard" className="hover:text-white">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link href="/cart" className="hover:text-white">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-white">
                  Compare Products
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-white">
                  Admin Portal
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-white">
              Join the Direct Drop List
            </h5>
            <p className="text-sm text-slate-400">
              Get early access to new product launches and private member coupons.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors disabled:opacity-60"
              >
                {submitting ? '...' : 'Join'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} ConsumerHub Direct Pvt. Ltd. All rights reserved.</p>
          <p>Secured with Argon2id • AES-256-GCM • Razorpay Verification</p>
        </div>
      </div>
    </footer>
  );
}
