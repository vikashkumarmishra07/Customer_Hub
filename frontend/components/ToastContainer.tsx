'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useStoreExtras } from '@/hooks/useStoreExtras';

export function ToastContainer() {
  const { toasts, dismissToast } = useStoreExtras();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg shadow-slate-900/10 animate-fade-up"
        >
          {t.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
          {t.type === 'error' && <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />}
          {t.type === 'info' && <Info className="h-5 w-5 text-indigo-600 shrink-0" />}
          <p className="text-sm font-medium text-slate-800 flex-1">{t.text}</p>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Close notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
