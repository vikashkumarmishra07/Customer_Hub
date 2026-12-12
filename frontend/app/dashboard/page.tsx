'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Package,
  Heart,
  MapPin,
  User as UserIcon,
  Bell,
  Trash2,
  Plus,
  ExternalLink,
  Check,
  Download,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { apiRequest, formatINR } from '@/services/api';
import { formatOrderStatus, getOrderStatusBadgeClass } from '@/services/statusColors';
import { Address, NotificationItem, Order, Product, ReturnRequestRecord } from '@/types';
import { ProductCard } from '@/components/ProductCard';

type Tab = 'orders' | 'returns' | 'wishlist' | 'addresses' | 'profile' | 'notifications';

function CustomerDashboardContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { showToast, toggleWishlist } = useStoreExtras();

  const initialTab = (params.get('tab') as Tab) || 'orders';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequestRecord[]>([]);
  const [wishlistItems, setWishlistItems] = useState<Array<{ id: string; product: Product }>>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Profile form
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // New Address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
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

  const loadDashboardData = async () => {
    try {
      const [ordRes, retRes, wishRes, addrRes, notifRes] = await Promise.all([
        apiRequest<{ orders: Order[] }>('/customer/orders'),
        apiRequest<{ returns: ReturnRequestRecord[] }>('/customer/orders/returns/mine'),
        apiRequest<{ items: Array<{ id: string; product: Product }> }>('/wishlist'),
        apiRequest<{ addresses: Address[] }>('/addresses'),
        apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
      ]);
      setOrders(ordRes.orders);
      setReturns(retRes.returns);
      setWishlistItems(wishRes.items);
      setAddresses(addrRes.addresses);
      setNotifications(notifRes.notifications);
    } catch {
      // handled cleanly
    }
  };

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
      return;
    }
    if (user) {
      setProfileName(user.name);
      loadDashboardData();

      // Real-time SSE + polling sync so Admin status changes reflect immediately in My Orders
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
      let es: EventSource | null = null;
      try {
        es = new EventSource(`${apiBase}/customer/orders/events`, { withCredentials: true });
        es.addEventListener('ORDER_STATUS_UPDATED', () => {
          loadDashboardData();
        });
      } catch {
        // fallback polling handles updates
      }
      const timer = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          loadDashboardData();
        }
      }, 45000);
      return () => {
        es?.close();
        clearInterval(timer);
      };
    }
  }, [user, authLoading]);

  if (authLoading || !user) {
    return <div className="max-w-6xl mx-auto px-4 py-16">Loading dashboard...</div>;
  }

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/users/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      await refreshUser();
      showToast('Profile updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      setShowAddrForm(false);
      setAddrForm({
        fullName: user.name,
        phone: '',
        addressLine1: '',
        addressLine2: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'India',
        isDefault: false,
      });
      await loadDashboardData();
      showToast('Address saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save address', 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await apiRequest(`/addresses/${id}`, { method: 'DELETE' });
    await loadDashboardData();
    showToast('Address removed', 'info');
  };

  const handleMarkNotifRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PUT' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            Customer Hub
          </p>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Welcome, {user.name}</h1>
          <p className="text-sm text-slate-500">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              try {
                const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
                const res = await fetch(`${apiBase}/orders/export/my-data.csv`, {
                  credentials: 'include',
                });
                if (!res.ok) throw new Error('Export failed');
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'my-consumerhub-data.csv';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast('Downloaded my-consumerhub-data.csv');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Download failed', 'error');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-600 transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> Download My Data (.CSV)
          </button>
          <Link
            href="/products"
            className="inline-flex items-center justify-center rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
          >
            Continue Shopping
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'orders', label: `My Orders (${orders.length})`, icon: Package },
            { id: 'returns', label: `Returns (${returns.length})`, icon: ExternalLink },
            { id: 'wishlist', label: `Wishlist (${wishlistItems.length})`, icon: Heart },
            { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
            { id: 'notifications', label: `Alerts (${unreadNotifs})`, icon: Bell },
            { id: 'profile', label: 'Profile Settings', icon: UserIcon },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center space-y-3">
              <p className="font-bold text-slate-900">You have not placed any orders yet.</p>
              <Link
                href="/products"
                className="inline-block rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
              >
                Explore Products
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">
                      Order #{order.orderNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()} • {order.paymentMethod} (
                      {order.paymentStatus})
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${getOrderStatusBadgeClass(order.status)}`}
                    >
                      {formatOrderStatus(order.status)}
                    </span>
                    <span className="text-base font-extrabold text-slate-900">
                      {formatINR(order.totalAmount)}
                    </span>
                    <Link
                      href={`/orders/${order.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-600"
                    >
                      Track <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                    >
                      {item.productImage && (
                        <img
                          src={item.productImage}
                          alt={item.productName}
                          className="h-9 w-9 rounded-lg object-cover"
                        />
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{item.productName}</p>
                        <p className="text-slate-500">
                          Qty {item.quantity} • {formatINR(item.totalPrice)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Returns & Refunds Tab */}
      {tab === 'returns' && (
        <div className="space-y-4">
          {returns.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
              No return requests yet. You can request a return on any delivered order within the return window.
            </div>
          ) : (
            returns.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {r.returnNumber} • Order #{r.order?.orderNumber}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">Reason: {r.reason}</p>
                  {r.adminNote && <p className="text-xs text-slate-500 mt-0.5">Note: {r.adminNote}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">
                    {r.status}
                  </span>
                  {r.refund && (
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                      Refund: {r.refund.status} ({formatINR(r.refund.amount)})
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Wishlist Tab */}
      {tab === 'wishlist' && (
        <div>
          {wishlistItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
              Your wishlist is empty. Click the heart icon on any product to save it here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlistItems.map((w) => (
                <div key={w.id} className="space-y-2">
                  <ProductCard product={w.product} />
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleWishlist(w.product.id);
                      await loadDashboardData();
                    }}
                    className="w-full text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Remove from Wishlist
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Addresses Tab */}
      {tab === 'addresses' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">Saved Delivery Addresses</h2>
            <button
              type="button"
              onClick={() => setShowAddrForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Address
            </button>
          </div>

          {showAddrForm && (
            <form
              onSubmit={handleAddAddress}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <input
                required
                placeholder="Full Name"
                value={addrForm.fullName}
                onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="Phone (+91 9876543210)"
                value={addrForm.phone}
                onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="Address Line 1"
                value={addrForm.addressLine1}
                onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="City"
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="State"
                value={addrForm.state}
                onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="PIN Code"
                value={addrForm.postalCode}
                onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white"
              >
                Save Address
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {addresses.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 relative"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{a.fullName}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(a.id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-600">{a.addressLine1}</p>
                <p className="text-xs text-slate-600">
                  {a.city}, {a.state} - {a.postalCode}
                </p>
                <p className="text-xs text-slate-400">Phone: ******{a.phoneLast4}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {tab === 'notifications' && (
        <div className="space-y-3 max-w-2xl">
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-indigo-200 bg-indigo-50/40'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotifRead(n.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" /> Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Profile Tab */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-slate-900">Account Profile</h2>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Full Name
            </label>
            <input
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Email (Read Only)
            </label>
            <input
              disabled
              value={user.email}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Update Phone (Saved encrypted with AES-256-GCM)
            </label>
            <input
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              placeholder={user.phoneLast4 ? `Current: ******${user.phoneLast4}` : '+91 9876543210'}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function CustomerDashboardPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading dashboard...</div>}>
      <CustomerDashboardContent />
    </Suspense>
  );
}
