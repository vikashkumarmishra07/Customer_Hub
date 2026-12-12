'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useStoreExtras } from '@/hooks/useStoreExtras';

export default function AdminLoginPage() {
  const router = useRouter();
  const { login, logout } = useAuth();
  const { showToast } = useStoreExtras();

  const [email, setEmail] = useState('admin@consumerhub.in');
  const [password, setPassword] = useState('Admin@123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await login(email, password);
      if (user.role === 'CUSTOMER') {
        await logout();
        setError('Access denied: Staff privileges (Admin, Order Manager, or Dispatch Manager) are required.');
        return;
      }
      showToast(`Authenticated as ${user.role.replace(/_/g, ' ')}`);
      router.push('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-slate-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-white shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="h-12 w-12 rounded-2xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center mx-auto">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold">ConsumerHub Admin Portal</h1>
          <p className="text-xs text-slate-400">Restricted to authorized store administrators</p>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs font-semibold text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">
              Admin Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@consumerhub.in"
                className="w-full rounded-xl border border-slate-700 bg-slate-800 pl-10 pr-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-700 bg-slate-800 pl-10 pr-4 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-500 transition-colors disabled:opacity-50"
          >
            {loading ? 'Verifying Role...' : 'Enter Admin Console'}
          </button>
        </form>

        <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-3 text-xs text-slate-300 space-y-2">
          <p className="font-bold text-slate-200">Quick Auto-Fill Staff Accounts:</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@consumerhub.in');
                setPassword('Admin@123');
              }}
              className="rounded-lg bg-indigo-600/30 border border-indigo-500/40 px-2.5 py-1 text-[11px] font-bold text-indigo-200 hover:bg-indigo-600/50"
            >
              Fill Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('ordermanager@consumerhub.in');
                setPassword('OrderMgr@123');
              }}
              className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-600"
            >
              Fill Order Mgr
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('dispatch@consumerhub.in');
                setPassword('Dispatch@123');
              }}
              className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-600"
            >
              Fill Dispatch Mgr
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Admin credentials are pre-filled. Click &ldquo;Enter Admin Console&rdquo; to sign in.
          </p>
        </div>
      </div>
    </div>
  );
}
