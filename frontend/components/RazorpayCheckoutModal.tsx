'use client';

import React, { useState } from 'react';
import { ShieldCheck, Lock, X, CheckCircle2, CreditCard, Smartphone } from 'lucide-react';
import { apiRequest, formatINR } from '@/services/api';

interface RazorpayCheckoutModalProps {
  open: boolean;
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
  customerName: string;
  customerEmail: string;
  onSuccess: () => void;
  onClose: () => void;
  onError: (msg: string) => void;
}

export function RazorpayCheckoutModal({
  open,
  orderId,
  orderNumber,
  razorpayOrderId,
  amountPaise,
  customerName,
  customerEmail,
  onSuccess,
  onClose,
  onError,
}: RazorpayCheckoutModalProps) {
  const [method, setMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');
  const [processing, setProcessing] = useState(false);

  if (!open) return null;

  const handleTestPay = async () => {
    setProcessing(true);
    try {
      // 1. Obtain valid server-signed Razorpay test-mode payload
      const sim = await apiRequest<{
        razorpayOrderId: string;
        razorpayPaymentId: string;
        razorpaySignature: string;
      }>('/payments/test-simulate', {
        method: 'POST',
        body: JSON.stringify({ razorpayOrderId }),
      });

      // 2. Verify cryptographic HMAC-SHA256 signature on backend
      await apiRequest('/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          razorpayOrderId: sim.razorpayOrderId,
          razorpayPaymentId: sim.razorpayPaymentId,
          razorpaySignature: sim.razorpaySignature,
        }),
      });

      onSuccess();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Payment verification failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 animate-fade-up">
        <div className="bg-indigo-600 text-white p-6 flex items-start justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-200">
              Razorpay Test Mode
            </p>
            <h3 className="text-xl font-extrabold mt-1">ConsumerHub Direct</h3>
            <p className="text-xs text-indigo-100 mt-0.5">Order #{orderNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-indigo-100 hover:bg-indigo-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <div>
              <p className="text-xs text-slate-500 font-medium">Payable Amount</p>
              <p className="text-2xl font-extrabold text-slate-900">
                {formatINR(amountPaise / 100)}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
              <Lock className="h-3 w-3" /> 256-bit TLS
            </span>
          </div>

          <div className="text-xs text-slate-500 space-y-0.5">
            <p>
              <span className="font-semibold text-slate-700">Customer:</span> {customerName}
            </p>
            <p>
              <span className="font-semibold text-slate-700">Email:</span> {customerEmail}
            </p>
            <p className="font-mono text-[11px] text-slate-400">RZP Order: {razorpayOrderId}</p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Select Test Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMethod('UPI')}
                className={`rounded-xl border p-3 text-xs font-bold flex flex-col items-center gap-1.5 ${
                  method === 'UPI'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <Smartphone className="h-4 w-4" /> UPI
              </button>
              <button
                type="button"
                onClick={() => setMethod('CARD')}
                className={`rounded-xl border p-3 text-xs font-bold flex flex-col items-center gap-1.5 ${
                  method === 'CARD'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <CreditCard className="h-4 w-4" /> Test Card
              </button>
              <button
                type="button"
                onClick={() => setMethod('NETBANKING')}
                className={`rounded-xl border p-3 text-xs font-bold flex flex-col items-center gap-1.5 ${
                  method === 'NETBANKING'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <ShieldCheck className="h-4 w-4" /> Netbanking
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            Test mode active: No real money is charged. Signature verification runs strictly on the
            backend via HMAC-SHA256.
          </div>

          <button
            type="button"
            disabled={processing}
            onClick={handleTestPay}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {processing ? 'Verifying Signature...' : `Simulate Success (${formatINR(amountPaise / 100)})`}
          </button>
        </div>
      </div>
    </div>
  );
}
