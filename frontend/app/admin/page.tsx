'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Layers,
  Users,
  ShoppingCart,
  ClipboardCheck,
  Truck,
  MapPin,
  Boxes,
  CreditCard,
  RotateCcw,
  Tag,
  MessageSquare,
  BarChart3,
  Gauge,
  Settings,
  Plus,
  Trash2,
  Edit3,
  Upload,
  IndianRupee,
  ShieldCheck,
  Download,
  Search,
  FileDown,
  X,
  Menu,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Bell,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { apiRequest, formatINR } from '@/services/api';
import { formatOrderStatus, getOrderStatusBadgeClass } from '@/services/statusColors';
import {
  Category,
  Coupon,
  DispatchRecord,
  DispatchStatus,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentRecord,
  PerformanceSnapshot,
  Product,
  ReturnRequestRecord,
  Role,
  User,
} from '@/types';
import type { AdminAnalyticsPayload } from '@/components/admin/AdminChartsPanel';

const AdminChartsPanel = dynamic(
  () => import('@/components/admin/AdminChartsPanel').then((m) => m.AdminChartsPanel),
  { ssr: false, loading: () => <div className="p-8 text-sm text-slate-400">Loading charts...</div> }
);

const AdminPerformancePanel = dynamic(
  () => import('@/components/admin/AdminPerformancePanel').then((m) => m.AdminPerformancePanel),
  { ssr: false, loading: () => <div className="p-8 text-sm text-slate-400">Loading monitor...</div> }
);

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'customers'
  | 'orders'
  | 'processing'
  | 'dispatch'
  | 'tracking'
  | 'inventory'
  | 'payments'
  | 'returns'
  | 'coupons'
  | 'reviews'
  | 'analytics'
  | 'performance'
  | 'settings';

interface AdminMetrics {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  processingOrders: number;
  dispatchedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalCustomers: number;
  totalProducts: number;
  inStockProducts: number;
  lowStockCount: number;
}

interface AdminReviewItem {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  createdAt: string;
  user: { name: string; email: string };
  product: { name: string; slug: string };
}

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

interface ActivityLogItem {
  id: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor?: { name: string; email: string; role: Role } | null;
}

const SIDEBAR_ITEMS: Array<{
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}> = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard, roles: ['ADMIN', 'ORDER_MANAGER', 'DISPATCH_MANAGER'] },
  { id: 'products', label: 'Products', icon: Package, roles: ['ADMIN'] },
  { id: 'categories', label: 'Categories', icon: Layers, roles: ['ADMIN'] },
  { id: 'customers', label: 'Customers', icon: Users, roles: ['ADMIN'] },
  { id: 'orders', label: 'Orders', icon: ShoppingCart, roles: ['ADMIN', 'ORDER_MANAGER', 'DISPATCH_MANAGER'] },
  { id: 'processing', label: 'Order Processing', icon: ClipboardCheck, roles: ['ADMIN', 'ORDER_MANAGER'] },
  { id: 'dispatch', label: 'Dispatch Management', icon: Truck, roles: ['ADMIN', 'DISPATCH_MANAGER'] },
  { id: 'tracking', label: 'Delivery Tracking', icon: MapPin, roles: ['ADMIN', 'DISPATCH_MANAGER'] },
  { id: 'inventory', label: 'Inventory Management', icon: Boxes, roles: ['ADMIN', 'ORDER_MANAGER'] },
  { id: 'payments', label: 'Payments', icon: CreditCard, roles: ['ADMIN'] },
  { id: 'returns', label: 'Returns and Refunds', icon: RotateCcw, roles: ['ADMIN'] },
  { id: 'coupons', label: 'Coupons', icon: Tag, roles: ['ADMIN'] },
  { id: 'reviews', label: 'Reviews', icon: MessageSquare, roles: ['ADMIN'] },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, roles: ['ADMIN'] },
  { id: 'performance', label: 'Website Performance', icon: Gauge, roles: ['ADMIN'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['ADMIN'] },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useStoreExtras();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<NotificationItem[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<User[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [readyOrders, setReadyOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRequestRecord[]>([]);
  const [perfSnapshots, setPerfSnapshots] = useState<PerformanceSnapshot[]>([]);
  const [pagespeedConfigured, setPagespeedConfigured] = useState<boolean | null>(null);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [inventory, setInventory] = useState<
    Array<{
      id: string;
      productId: string;
      sku: string;
      quantity: number;
      lowStockThreshold: number;
      product: { id: string; name: string; category: { name: string } };
    }>
  >([]);

  // Order filters & detail drawer
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [internalNotesDraft, setInternalNotesDraft] = useState('');

  // Dispatch assignment modal
  const [dispatchOrderTarget, setDispatchOrderTarget] = useState<Order | null>(null);
  const [dispatchForm, setDispatchForm] = useState({
    courierPartner: 'BlueDart Express',
    courierContact: '+91 1800-123-456',
    trackingNumber: '',
    dispatchDate: new Date().toISOString().slice(0, 10),
    estimatedDeliveryDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });

  // Delivery tracking update state
  const [trackingForm, setTrackingForm] = useState<{
    dispatchId: string;
    status: DispatchStatus;
    location: string;
    description: string;
  }>({
    dispatchId: '',
    status: 'IN_TRANSIT',
    location: 'Mumbai Transit Hub',
    description: 'Shipment arrived at regional sorting facility',
  });

  // Confirmation modal
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Store policy settings
  const [policyForm, setPolicyForm] = useState({
    storeName: 'ConsumerHub Direct',
    supportEmail: 'support@consumerhub.in',
    returnWindowDays: 7,
    freeShippingThreshold: 999,
    standardShippingFee: 79,
    autoConfirmPaidOrders: true,
  });

  // Product modal/form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    description: '',
    price: '',
    discountPrice: '',
    categoryId: '',
    images:
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80',
    stockQuantity: '25',
    lowStockThreshold: '10',
    isFeatured: false,
    isBestSeller: false,
    specsText: 'Material: Anodized Aluminum\nWarranty: 1 Year Direct',
  });
  const [uploadingImg, setUploadingImg] = useState(false);

  // Category & Coupon forms
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENTAGE' as 'PERCENTAGE' | 'FIXED',
    discountValue: '15',
    minOrderAmount: '999',
  });

  const loadData = useCallback(async () => {
    if (!user || user.role === 'CUSTOMER') return;
    try {
      const ordersParams = new URLSearchParams();
      if (orderSearch.trim()) ordersParams.set('search', orderSearch.trim());
      if (orderStatusFilter) ordersParams.set('status', orderStatusFilter);
      if (paymentStatusFilter) ordersParams.set('paymentStatus', paymentStatusFilter);

      const [dashRes, ordRes] = await Promise.all([
        apiRequest<{
          metrics: AdminMetrics;
          recentOrders: Order[];
          adminAlerts: NotificationItem[];
        }>('/admin/dashboard'),
        apiRequest<{ orders: Order[] }>(`/admin/orders?${ordersParams.toString()}`),
      ]);
      setMetrics(dashRes.metrics);
      setRecentOrders(dashRes.recentOrders || []);
      setAdminAlerts(dashRes.adminAlerts || []);
      setOrders(ordRes.orders);

      if (user.role === 'ADMIN' || user.role === 'DISPATCH_MANAGER' || user.role === 'ORDER_MANAGER') {
        apiRequest<{ dispatches: DispatchRecord[]; readyOrders: Order[] }>('/admin/dispatches')
          .then((d) => {
            setDispatches(d.dispatches);
            setReadyOrders(d.readyOrders);
          })
          .catch(() => undefined);
      }

      if (user.role === 'ADMIN' || user.role === 'ORDER_MANAGER') {
        apiRequest<{ inventory: typeof inventory }>('/admin/inventory')
          .then((d) => setInventory(d.inventory))
          .catch(() => undefined);
      }

      if (user.role === 'ADMIN') {
        const [
          analRes,
          prodRes,
          catRes,
          custRes,
          coupRes,
          revRes,
          payRes,
          retRes,
          perfRes,
          staffRes,
          setRes,
        ] = await Promise.all([
          apiRequest<AdminAnalyticsPayload>('/admin/analytics'),
          apiRequest<{ products: Product[] }>('/products?limit=50'),
          apiRequest<{ categories: Category[] }>('/categories'),
          apiRequest<{ customers: User[] }>('/admin/customers'),
          apiRequest<{ coupons: Coupon[] }>('/admin/coupons'),
          apiRequest<{ reviews: AdminReviewItem[] }>('/admin/reviews'),
          apiRequest<{ payments: PaymentRecord[] }>('/admin/payments'),
          apiRequest<{ returns: ReturnRequestRecord[] }>('/admin/returns'),
          apiRequest<{ snapshots: PerformanceSnapshot[]; pagespeedConfigured?: boolean }>('/admin/performance'),
          apiRequest<{ users: StaffUser[] }>('/admin/staff'),
          apiRequest<{ policy: typeof policyForm; activityLogs: ActivityLogItem[] }>('/admin/settings'),
        ]);
        setAnalytics(analRes);
        setProducts(prodRes.products);
        setCategories(catRes.categories);
        setCustomers(custRes.customers);
        setCoupons(coupRes.coupons);
        setReviews(revRes.reviews);
        setPayments(payRes.payments);
        setReturns(retRes.returns);
        setPerfSnapshots(perfRes.snapshots);
        setPagespeedConfigured(perfRes.pagespeedConfigured ?? null);
        setStaffUsers(staffRes.users);
        setPolicyForm(setRes.policy);
        setActivityLogs(setRes.activityLogs);
        if (catRes.categories.length > 0 && !prodForm.categoryId) {
          setProdForm((p) => ({ ...p, categoryId: catRes.categories[0].id }));
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load operations data', 'error');
    }
  }, [user, orderSearch, orderStatusFilter, paymentStatusFilter]);

  useEffect(() => {
    if (!authLoading) {
      if (!user || user.role === 'CUSTOMER') {
        router.push('/admin/login');
        return;
      }
      loadData();

      // Real-time SSE stream + fallback polling so new customers & orders appear immediately
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
      let es: EventSource | null = null;
      try {
        es = new EventSource(`${apiBaseUrl}/admin/events`, { withCredentials: true });
        es.addEventListener('NEW_ORDER', (e) => {
          try {
            const payload = JSON.parse((e as MessageEvent).data);
            showToast(
              `New order #${payload.data?.orderNumber || ''} from ${payload.data?.customerName || 'customer'}!`
            );
          } catch {
            showToast('New customer order received!');
          }
          loadData();
        });
        es.addEventListener('NEW_CUSTOMER', () => loadData());
        es.addEventListener('ORDER_UPDATED', () => loadData());
        es.addEventListener('PAYMENT_VERIFIED', () => loadData());
        es.addEventListener('DISPATCH_UPDATED', () => loadData());
      } catch {
        // fallback polling handles updates
      }

      const timer = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          loadData();
        }
      }, 60000);
      return () => {
        es?.close();
        clearInterval(timer);
      };
    }
  }, [user, authLoading, loadData, router]);

  if (authLoading || !user || user.role === 'CUSTOMER') {
    return <div className="max-w-7xl mx-auto px-4 py-16">Verifying staff session...</div>;
  }

  const allowedNav = SIDEBAR_ITEMS.filter((item) => item.roles.includes(user.role));
  const canProcess = user.role === 'ADMIN' || user.role === 'ORDER_MANAGER';
  const canDispatch = user.role === 'ADMIN' || user.role === 'DISPATCH_MANAGER';
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

  const handleDownloadCsv = async (endpoint: string, filename: string) => {
    try {
      const res = await fetch(`${apiBase}${endpoint}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV export failed', 'error');
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus, note?: string) => {
    try {
      await apiRequest(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      showToast(`Order moved to ${formatOrderStatus(status)}`);
      await loadData();
      if (selectedOrder?.id === orderId) {
        const refreshed = await apiRequest<{ order: Order }>(`/admin/orders/${orderId}`);
        setSelectedOrder(refreshed.order);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleSaveInternalNotes = async () => {
    if (!selectedOrder) return;
    try {
      await apiRequest(`/admin/orders/${selectedOrder.id}/notes`, {
        method: 'PUT',
        body: JSON.stringify({ internalNotes: internalNotesDraft }),
      });
      showToast('Internal order notes saved');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save notes', 'error');
    }
  };

  const handleAssignDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchOrderTarget) return;
    try {
      await apiRequest(`/admin/orders/${dispatchOrderTarget.id}/dispatch`, {
        method: 'POST',
        body: JSON.stringify(dispatchForm),
      });
      showToast(`Courier assigned for Order #${dispatchOrderTarget.orderNumber}`);
      setDispatchOrderTarget(null);
      setDispatchForm((f) => ({ ...f, trackingNumber: '', notes: '' }));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch assignment failed', 'error');
    }
  };

  const handleUpdateTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingForm.dispatchId) return;
    try {
      await apiRequest(`/admin/dispatches/${trackingForm.dispatchId}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: trackingForm.status,
          location: trackingForm.location,
          description: trackingForm.description,
        }),
      });
      showToast('Shipment tracking updated & customer notified');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tracking update failed', 'error');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await apiRequest<{ url: string }>('/admin/upload', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setProdForm((prev) => ({
        ...prev,
        images: prev.images ? `${res.url}, ${prev.images}` : res.url,
      }));
      showToast('Image uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const specsObj: Record<string, string> = {};
      prodForm.specsText.split('\n').forEach((line) => {
        const idx = line.indexOf(':');
        if (idx > 0) specsObj[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      });

      const payload = {
        name: prodForm.name,
        description: prodForm.description,
        price: Number(prodForm.price),
        discountPrice: prodForm.discountPrice ? Number(prodForm.discountPrice) : null,
        categoryId: prodForm.categoryId,
        images: prodForm.images
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        stockQuantity: Number(prodForm.stockQuantity),
        lowStockThreshold: Number(prodForm.lowStockThreshold),
        isFeatured: prodForm.isFeatured,
        isBestSeller: prodForm.isBestSeller,
        specifications: specsObj,
      };

      if (editingProductId) {
        await apiRequest(`/products/${editingProductId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Product updated');
      } else {
        await apiRequest('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Product created');
      }
      setShowProductForm(false);
      setEditingProductId(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save product', 'error');
    }
  };

  const processingQueue = orders.filter((o) =>
    ['ORDER_PLACED', 'ORDER_CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_DISPATCH'].includes(
      o.status
    )
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-300 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold">
              C
            </div>
            <div>
              <p className="text-sm font-extrabold text-white leading-none">ConsumerHub</p>
              <p className="text-[10px] uppercase tracking-widest text-indigo-400 mt-0.5">
                {user.role.replace(/_/g, ' ')}
              </p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-500">
          Signed in: <span className="text-slate-300 font-semibold">{user.email}</span>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                {SIDEBAR_ITEMS.find((i) => i.id === tab)?.label}
              </h1>
              <p className="text-xs text-slate-500">
                Signed in as <strong>{user.name}</strong> ({user.role.replace(/_/g, ' ')}) •{' '}
                <a href="/admin/login" className="text-indigo-600 font-semibold hover:underline">
                  Switch Staff Role
                </a>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-500"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            {user.role === 'ADMIN' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadCsv('/admin/export/customers.csv', 'consumerhub-customers.csv')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-500"
                >
                  <Download className="h-3.5 w-3.5" /> Customers CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadCsv('/admin/export/transactions.csv', 'consumerhub-transactions.csv')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-600"
                >
                  <Download className="h-3.5 w-3.5" /> Transactions CSV
                </button>
              </>
            )}
          </div>
        </header>

        <main className="p-4 sm:p-8 space-y-6">
          {/* 1. OVERVIEW */}
          {tab === 'overview' && metrics && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex justify-between text-[11px] font-bold uppercase text-slate-500">
                    <span>Total Revenue</span>
                    <IndianRupee className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {formatINR(metrics.totalRevenue)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Total Orders</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{metrics.totalOrders}</p>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                  <p className="text-[11px] font-bold uppercase text-amber-700">Pending Orders</p>
                  <p className="text-2xl font-extrabold text-amber-900 mt-1.5">{metrics.pendingOrders}</p>
                </div>
                <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
                  <p className="text-[11px] font-bold uppercase text-blue-700">Processing / Packed</p>
                  <p className="text-2xl font-extrabold text-blue-900 mt-1.5">{metrics.processingOrders}</p>
                </div>
                <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-4">
                  <p className="text-[11px] font-bold uppercase text-orange-700">Dispatched</p>
                  <p className="text-2xl font-extrabold text-orange-900 mt-1.5">{metrics.dispatchedOrders}</p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <p className="text-[11px] font-bold uppercase text-emerald-700">Delivered</p>
                  <p className="text-2xl font-extrabold text-emerald-900 mt-1.5">{metrics.deliveredOrders}</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
                  <p className="text-[11px] font-bold uppercase text-rose-700">Cancelled</p>
                  <p className="text-2xl font-extrabold text-rose-900 mt-1.5">{metrics.cancelledOrders}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Total Customers</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{metrics.totalCustomers}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Products In Stock</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {metrics.inStockProducts} / {metrics.totalProducts}
                  </p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-white p-4">
                  <div className="flex justify-between text-[11px] font-bold uppercase text-rose-600">
                    <span>Low Stock Items</span>
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <p className="text-2xl font-extrabold text-rose-700 mt-1.5">{metrics.lowStockCount}</p>
                </div>
              </div>

              {/* Real-Time Admin Order Alerts */}
              {adminAlerts.length > 0 && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-indigo-700">
                    <Bell className="h-4 w-4" /> Live Order &amp; Inventory Alerts ({adminAlerts.length})
                  </div>
                  <div className="space-y-2">
                    {adminAlerts.slice(0, 5).map((alert) => (
                      <div
                        key={alert.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white border border-indigo-100 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{alert.title}</span> —{' '}
                          <span className="text-slate-600">{alert.message}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/alerts/${alert.id}/read`, { method: 'PUT' });
                            setAdminAlerts((prev) => prev.filter((a) => a.id !== alert.id));
                          }}
                          className="text-indigo-600 font-bold hover:underline shrink-0"
                        >
                          Dismiss
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {user.role === 'ADMIN' && <AdminChartsPanel analytics={analytics} />}

              {/* Live Incoming Customer Orders Feed */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Recent Customer Orders
                    </h2>
                    <p className="text-xs text-slate-500">
                      Real orders stored in PostgreSQL — verify details and proceed to delivery
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    View All Orders ({metrics.totalOrders})
                  </button>
                </div>
                {recentOrders.length === 0 ? (
                  <div className="p-10 text-center text-sm font-medium text-slate-500">
                    No orders received yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                        <tr>
                          <th className="p-3.5">Order #</th>
                          <th className="p-3.5">Customer &amp; Address</th>
                          <th className="p-3.5">Products</th>
                          <th className="p-3.5">Amount &amp; Payment</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5 text-right">Verify &amp; Deliver</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentOrders.map((o) => (
                          <tr key={o.id} className="hover:bg-slate-50/70">
                            <td className="p-3.5 font-extrabold text-slate-900">
                              {o.orderNumber}
                              <p className="text-[10px] font-normal text-slate-400">
                                {new Date(o.createdAt).toLocaleString()}
                              </p>
                            </td>
                            <td className="p-3.5">
                              <p className="font-bold text-slate-900">{o.user?.name}</p>
                              <p className="text-slate-500">{o.user?.email}</p>
                              <p className="text-[11px] text-slate-400">
                                {o.shippingSnapshot.city}, {o.shippingSnapshot.state} -{' '}
                                {o.shippingSnapshot.postalCode}
                              </p>
                            </td>
                            <td className="p-3.5 text-slate-700 max-w-[200px]">
                              {o.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                            </td>
                            <td className="p-3.5">
                              <p className="font-extrabold text-slate-900">
                                {formatINR(o.totalAmount)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {o.paymentMethod} • {o.paymentStatus}
                              </p>
                            </td>
                            <td className="p-3.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(o.status)}`}
                              >
                                {formatOrderStatus(o.status)}
                              </span>
                            </td>
                            <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                              {canProcess && o.status === 'ORDER_PLACED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOrderStatusChange(
                                      o.id,
                                      'ORDER_CONFIRMED',
                                      'Verified & confirmed'
                                    )
                                  }
                                  className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700"
                                >
                                  Verify &amp; Confirm
                                </button>
                              )}
                              {canProcess && o.status === 'ORDER_CONFIRMED' && (
                                <button
                                  type="button"
                                  onClick={() => handleOrderStatusChange(o.id, 'PROCESSING')}
                                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                                >
                                  Process
                                </button>
                              )}
                              {canProcess && o.status === 'PROCESSING' && (
                                <button
                                  type="button"
                                  onClick={() => handleOrderStatusChange(o.id, 'PACKED')}
                                  className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-purple-700"
                                >
                                  Mark Packed
                                </button>
                              )}
                              {canProcess && o.status === 'PACKED' && (
                                <button
                                  type="button"
                                  onClick={() => handleOrderStatusChange(o.id, 'READY_FOR_DISPATCH')}
                                  className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-900"
                                >
                                  Ready Dispatch
                                </button>
                              )}
                              {canDispatch &&
                                ['ORDER_CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_DISPATCH'].includes(
                                  o.status
                                ) &&
                                !o.dispatch && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDispatchOrderTarget(o);
                                      setDispatchForm((f) => ({
                                        ...f,
                                        trackingNumber: `CHTRK-${o.orderNumber.slice(-6)}`,
                                      }));
                                    }}
                                    className="rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-orange-700"
                                  >
                                    Proceed for Delivery
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(o);
                                  setInternalNotesDraft(o.internalNotes || '');
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-indigo-500"
                              >
                                Inspect
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID, tracking, customer..."
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  <option value="">All Order Statuses</option>
                  {[
                    'ORDER_PLACED',
                    'ORDER_CONFIRMED',
                    'PROCESSING',
                    'PACKED',
                    'READY_FOR_DISPATCH',
                    'DISPATCHED',
                    'OUT_FOR_DELIVERY',
                    'DELIVERED',
                    'CANCELLED',
                    'RETURN_REQUESTED',
                    'RETURNED',
                    'REFUNDED',
                  ].map((s) => (
                    <option key={s} value={s}>
                      {formatOrderStatus(s)}
                    </option>
                  ))}
                </select>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  <option value="">All Payment Statuses</option>
                  <option value="PENDING">PENDING</option>
                  <option value="PAID">PAID</option>
                  <option value="FAILED">FAILED</option>
                  <option value="REFUNDED">REFUNDED</option>
                </select>
              </div>

              {orders.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-medium text-slate-500">
                  No orders received yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                      <tr>
                        <th className="p-4">Order ID</th>
                        <th className="p-4">Customer</th>
                        <th className="p-4">Date</th>
                        <th className="p-4">Total</th>
                        <th className="p-4">Payment</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50/70">
                          <td className="p-4 font-extrabold text-slate-900">
                            {o.orderNumber}
                            {o.dispatch?.trackingNumber && (
                              <p className="text-[10px] font-mono text-indigo-600 mt-0.5">
                                {o.dispatch.trackingNumber}
                              </p>
                            )}
                          </td>
                          <td className="p-4">
                            <p className="font-bold text-slate-900">{o.user?.name}</p>
                            <p className="text-slate-500">{o.user?.email}</p>
                            <p className="text-[11px] text-slate-400">
                              {o.shippingSnapshot.city}, {o.shippingSnapshot.state} ({o.shippingSnapshot.postalCode})
                            </p>
                          </td>
                          <td className="p-4 text-slate-500">
                            {new Date(o.createdAt).toLocaleString()}
                          </td>
                          <td className="p-4 font-bold">
                            {formatINR(o.totalAmount)}
                            <p className="text-[10px] font-normal text-slate-500">
                              {o.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                            </p>
                          </td>
                          <td className="p-4">
                            {o.paymentMethod} • <span className="font-bold">{o.paymentStatus}</span>
                          </td>
                          <td className="p-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${getOrderStatusBadgeClass(o.status)}`}
                            >
                              {formatOrderStatus(o.status)}
                            </span>
                          </td>
                          <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                            {canProcess && o.status === 'ORDER_PLACED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOrderStatusChange(o.id, 'ORDER_CONFIRMED', 'Verified')
                                }
                                className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700"
                              >
                                Verify
                              </button>
                            )}
                            {canDispatch &&
                              ['ORDER_CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_DISPATCH'].includes(
                                o.status
                              ) &&
                              !o.dispatch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDispatchOrderTarget(o);
                                    setDispatchForm((f) => ({
                                      ...f,
                                      trackingNumber: `CHTRK-${o.orderNumber.slice(-6)}`,
                                    }));
                                  }}
                                  className="rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-orange-700"
                                >
                                  Deliver
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(o);
                                setInternalNotesDraft(o.internalNotes || '');
                              }}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-600"
                            >
                              Inspect
                            </button>
                            <a
                              href={`${apiBase}/orders/${o.id}/invoice`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-indigo-500"
                            >
                              <FileDown className="h-3 w-3" /> Invoice
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 6. ORDER PROCESSING */}
          {tab === 'processing' && (
            <div className="space-y-4">
              {processingQueue.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  All active orders have been packed and handed over to dispatch.
                </div>
              ) : (
                processingQueue.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-extrabold text-slate-900">
                          {o.orderNumber}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(o.status)}`}
                        >
                          {formatOrderStatus(o.status)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {o.user?.name} ({o.user?.email}) • {o.items.length} item(s) •{' '}
                        <strong>{formatINR(o.totalAmount)}</strong> • Payment: {o.paymentStatus}
                      </p>
                      <p className="text-xs text-slate-500">
                        Items: {o.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {o.status === 'ORDER_PLACED' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatusChange(o.id, 'ORDER_CONFIRMED')}
                          className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Confirm Order
                        </button>
                      )}
                      {(o.status === 'ORDER_PLACED' || o.status === 'ORDER_CONFIRMED') && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatusChange(o.id, 'PROCESSING')}
                          className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Start Processing
                        </button>
                      )}
                      {o.status === 'PROCESSING' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatusChange(o.id, 'PACKED')}
                          className="rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Mark Packed
                        </button>
                      )}
                      {(o.status === 'PACKED' || o.status === 'PROCESSING') && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatusChange(o.id, 'READY_FOR_DISPATCH')}
                          className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Ready for Dispatch
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDialog({
                            title: `Cancel Order #${o.orderNumber}?`,
                            message:
                              'Cancelling restores reserved inventory back to stock and notifies the customer.',
                            onConfirm: async () => {
                              await handleOrderStatusChange(o.id, 'CANCELLED', 'Cancelled by staff');
                            },
                          })
                        }
                        className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 7. DISPATCH MANAGEMENT */}
          {tab === 'dispatch' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-extrabold text-slate-900">
                  Orders Ready for Dispatch ({readyOrders.length})
                </h2>
                {readyOrders.length === 0 ? (
                  <p className="text-xs text-slate-500">No orders waiting for courier assignment.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {readyOrders.map((o) => (
                      <div
                        key={o.id}
                        className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{o.orderNumber}</p>
                          <p className="text-xs text-slate-500">
                            {o.user?.name} • {o.shippingSnapshot.city}, {o.shippingSnapshot.state}
                          </p>
                          <span
                            className={`inline-block mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${getOrderStatusBadgeClass(o.status)}`}
                          >
                            {formatOrderStatus(o.status)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchOrderTarget(o);
                            setDispatchForm((f) => ({
                              ...f,
                              trackingNumber: `CHTRK-${o.orderNumber.slice(-6)}`,
                            }));
                          }}
                          className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-700"
                        >
                          Assign Courier
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                    <tr>
                      <th className="p-4">Dispatch ID</th>
                      <th className="p-4">Order ID</th>
                      <th className="p-4">Courier Partner</th>
                      <th className="p-4">Tracking Number</th>
                      <th className="p-4">Dispatch Date</th>
                      <th className="p-4">Est. Delivery</th>
                      <th className="p-4">Actual Delivery</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Assigned By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dispatches.map((d) => (
                      <tr key={d.id}>
                        <td className="p-4 font-mono font-bold text-slate-900">{d.dispatchNumber}</td>
                        <td className="p-4 font-bold">{d.order?.orderNumber}</td>
                        <td className="p-4">{d.courierPartner}</td>
                        <td className="p-4 font-mono text-indigo-600 font-bold">{d.trackingNumber}</td>
                        <td className="p-4">{new Date(d.dispatchDate).toLocaleDateString()}</td>
                        <td className="p-4">
                          {d.estimatedDeliveryDate
                            ? new Date(d.estimatedDeliveryDate).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="p-4">
                          {d.actualDeliveryDate
                            ? new Date(d.actualDeliveryDate).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="p-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(d.status)}`}
                          >
                            {formatOrderStatus(d.status)}
                          </span>
                        </td>
                        <td className="p-4 text-slate-600">{d.assignedBy?.name || 'System'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. DELIVERY TRACKING */}
          {tab === 'tracking' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleUpdateTracking}
                className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4 h-fit"
              >
                <h2 className="text-base font-extrabold text-slate-900">
                  Update Shipment &amp; Delivery Milestone
                </h2>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Select Active Shipment
                  </label>
                  <select
                    required
                    value={trackingForm.dispatchId}
                    onChange={(e) => setTrackingForm({ ...trackingForm, dispatchId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    <option value="">Choose a dispatch...</option>
                    {dispatches.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.order?.orderNumber} — {d.courierPartner} ({d.trackingNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Shipment Status
                  </label>
                  <select
                    value={trackingForm.status}
                    onChange={(e) =>
                      setTrackingForm({ ...trackingForm, status: e.target.value as DispatchStatus })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    <option value="IN_TRANSIT">IN TRANSIT</option>
                    <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="FAILED">DELIVERY ATTEMPT FAILED</option>
                  </select>
                </div>

                <input
                  placeholder="Current Hub / City Location"
                  value={trackingForm.location}
                  onChange={(e) => setTrackingForm({ ...trackingForm, location: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <textarea
                  required
                  rows={2}
                  placeholder="Milestone description shown on customer timeline"
                  value={trackingForm.description}
                  onChange={(e) =>
                    setTrackingForm({ ...trackingForm, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />

                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Push Tracking Update
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                {dispatches.map((d) => (
                  <div key={d.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {d.order?.orderNumber} • {d.courierPartner}
                        </p>
                        <p className="text-xs font-mono text-indigo-600">{d.trackingNumber}</p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${getOrderStatusBadgeClass(d.status)}`}
                      >
                        {formatOrderStatus(d.status)}
                      </span>
                    </div>
                    {d.trackingEvents && d.trackingEvents.length > 0 && (
                      <div className="border-l-2 border-slate-200 pl-3 space-y-1.5 text-xs">
                        {d.trackingEvents.map((ev) => (
                          <div key={ev.id}>
                            <span className="font-bold text-slate-800">{ev.status}</span>
                            {ev.location ? ` (${ev.location})` : ''}: {ev.description}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. PAYMENTS */}
          {tab === 'payments' && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Order #</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Provider</th>
                    <th className="p-4">Razorpay Order ID</th>
                    <th className="p-4">Razorpay Payment ID</th>
                    <th className="p-4">Amount</th>
                    <th className="p-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="p-4 font-bold">{p.order?.orderNumber}</td>
                      <td className="p-4">{p.order?.user?.email}</td>
                      <td className="p-4">{p.provider}</td>
                      <td className="p-4 font-mono">{p.razorpayOrderId || '—'}</td>
                      <td className="p-4 font-mono">{p.razorpayPaymentId || '—'}</td>
                      <td className="p-4 font-bold">{formatINR(p.amount)}</td>
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            p.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'FAILED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 11. RETURNS & REFUNDS */}
          {tab === 'returns' && (
            <div className="space-y-4">
              {returns.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  No return requests submitted yet.
                </div>
              ) : (
                returns.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">{r.returnNumber}</span>
                        <span className="text-xs text-slate-500">
                          Order #{r.order?.orderNumber} • {formatINR(r.order?.totalAmount ?? 0)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-semibold">
                        Customer: {r.user?.name} ({r.user?.email}) — Reason: {r.reason}
                      </p>
                      {r.details && <p className="text-xs text-slate-500">{r.details}</p>}
                      {r.refund && (
                        <p className="text-xs font-bold text-emerald-700">
                          Refund: {r.refund.status} ({formatINR(r.refund.amount)}) • Ref:{' '}
                          {r.refund.referenceId}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {r.status === 'REQUESTED' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/returns/${r.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: 'APPROVED', adminNote: 'Approved for pickup' }),
                              });
                              showToast('Return approved');
                              await loadData();
                            }}
                            className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                          >
                            Approve Return
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/returns/${r.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: 'REJECTED', adminNote: 'Outside return criteria' }),
                              });
                              showToast('Return rejected', 'info');
                              await loadData();
                            }}
                            className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {r.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/returns/${r.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: 'RECEIVED', adminNote: 'Item received at warehouse' }),
                            });
                            showToast('Return marked received & stock restored');
                            await loadData();
                          }}
                          className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Mark Received
                        </button>
                      )}
                      {(r.status === 'APPROVED' || r.status === 'RECEIVED') && !r.refund && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/returns/${r.id}/refund`, {
                              method: 'POST',
                              body: JSON.stringify({ completeImmediately: true }),
                            });
                            showToast('Refund processed & customer notified');
                            await loadData();
                          }}
                          className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Issue Refund
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 14. ANALYTICS */}
          {tab === 'analytics' && <AdminChartsPanel analytics={analytics} />}

          {/* 15. WEBSITE PERFORMANCE */}
          {tab === 'performance' && (
            <AdminPerformancePanel
              snapshots={perfSnapshots}
              pagespeedConfigured={pagespeedConfigured}
              onRefresh={loadData}
            />
          )}

          {/* 16. SETTINGS & STAFF RBAC */}
          {tab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/settings', {
                    method: 'PUT',
                    body: JSON.stringify(policyForm),
                  });
                  showToast('Store settings saved');
                  await loadData();
                }}
                className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4 h-fit"
              >
                <h2 className="text-base font-extrabold text-slate-900">Store &amp; Return Policy</h2>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Store Name</label>
                  <input
                    value={policyForm.storeName}
                    onChange={(e) => setPolicyForm({ ...policyForm, storeName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Return Policy Window (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={policyForm.returnWindowDays}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, returnWindowDays: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Free Shipping Threshold (INR)
                  </label>
                  <input
                    type="number"
                    value={policyForm.freeShippingThreshold}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        freeShippingThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white"
                >
                  Save Settings
                </button>
              </form>

              <div className="lg:col-span-7 space-y-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Staff &amp; Role-Based Access Control
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {staffUsers.map((u) => (
                      <div key={u.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-900">{u.name}</p>
                          <p className="text-slate-500">{u.email}</p>
                        </div>
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            try {
                              await apiRequest(`/admin/staff/${u.id}/role`, {
                                method: 'PUT',
                                body: JSON.stringify({ role: e.target.value }),
                              });
                              showToast(`Updated role for ${u.name}`);
                              await loadData();
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'Role update failed',
                                'error'
                              );
                            }
                          }}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold"
                        >
                          <option value="CUSTOMER">CUSTOMER</option>
                          <option value="ORDER_MANAGER">ORDER_MANAGER</option>
                          <option value="DISPATCH_MANAGER">DISPATCH_MANAGER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                  <h2 className="text-base font-extrabold text-slate-900">Recent Admin Activity Log</h2>
                  <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                    {activityLogs.map((log) => (
                      <div key={log.id} className="flex justify-between border-b border-slate-100 pb-2">
                        <div>
                          <span className="font-bold text-slate-900">{log.action}</span> on{' '}
                          <span className="font-mono">{log.entityType}</span> by{' '}
                          <span className="text-indigo-600 font-semibold">
                            {log.actor?.name || log.actorRole}
                          </span>
                        </div>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* EXISTING MODULES PRESERVED: PRODUCTS, CATEGORIES, CUSTOMERS, INVENTORY, COUPONS, REVIEWS */}
          {tab === 'products' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-900">Catalog Management</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProductId(null);
                    setShowProductForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" /> Add Product
                </button>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSaveProduct}
                  className="rounded-2xl border border-slate-200 bg-white p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <input
                    required
                    placeholder="Product Name"
                    value={prodForm.name}
                    onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                  <select
                    required
                    value={prodForm.categoryId}
                    onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    placeholder="Price (INR)"
                    value={prodForm.price}
                    onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Discount Price (Optional)"
                    value={prodForm.discountPrice}
                    onChange={(e) => setProdForm({ ...prodForm, discountPrice: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Stock Quantity"
                    value={prodForm.stockQuantity}
                    onChange={(e) => setProdForm({ ...prodForm, stockQuantity: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                  <div className="flex items-center gap-4 text-sm font-medium">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={prodForm.isFeatured}
                        onChange={(e) => setProdForm({ ...prodForm, isFeatured: e.target.checked })}
                      />
                      Featured
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={prodForm.isBestSeller}
                        onChange={(e) =>
                          setProdForm({ ...prodForm, isBestSeller: e.target.checked })
                        }
                      />
                      Best Seller
                    </label>
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase text-slate-500">
                        Image URLs or Upload via Cloudinary
                      </label>
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingImg ? 'Uploading...' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      required
                      value={prodForm.images}
                      onChange={(e) => setProdForm({ ...prodForm, images: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    placeholder="Description"
                    value={prodForm.description}
                    onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                    className="sm:col-span-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                  <div className="sm:col-span-2 flex gap-3">
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white"
                    >
                      {editingProductId ? 'Update Product' : 'Create Product'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowProductForm(false)}
                      className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                    <tr>
                      <th className="p-4">Product</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Price</th>
                      <th className="p-4">Stock</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="p-4 font-bold text-slate-900">{p.name}</td>
                        <td className="p-4">{p.category.name}</td>
                        <td className="p-4 font-bold">{formatINR(p.discountPrice ?? p.price)}</td>
                        <td className="p-4">{p.inventory?.quantity ?? 0}</td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProductId(p.id);
                              setProdForm({
                                name: p.name,
                                description: p.description,
                                price: String(p.price),
                                discountPrice: p.discountPrice ? String(p.discountPrice) : '',
                                categoryId: p.categoryId,
                                images: p.images.join(', '),
                                stockQuantity: String(p.inventory?.quantity ?? 0),
                                lowStockThreshold: String(p.inventory?.lowStockThreshold ?? 10),
                                isFeatured: p.isFeatured,
                                isBestSeller: p.isBestSeller,
                                specsText: Object.entries(p.specifications || {})
                                  .map(([k, v]) => `${k}: ${v}`)
                                  .join('\n'),
                              });
                              setShowProductForm(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-indigo-600"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/products/${p.id}`, { method: 'DELETE' });
                                showToast('Product deleted', 'info');
                                await loadData();
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Cannot delete',
                                  'error'
                                );
                              }
                            }}
                            className="p-1.5 text-slate-500 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/categories', {
                    method: 'POST',
                    body: JSON.stringify({ name: catName, description: catDesc }),
                  });
                  setCatName('');
                  setCatDesc('');
                  showToast('Category created');
                  await loadData();
                }}
                className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-4 h-fit"
              >
                <h2 className="text-base font-bold text-slate-900">Add Category</h2>
                <input
                  required
                  placeholder="Category Name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  placeholder="Description"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white"
                >
                  Create Category
                </button>
              </form>
              <div className="lg:col-span-8 space-y-3">
                {categories.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        /{c.slug} • {c._count?.products ?? 0} products
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/categories/${c.id}`, { method: 'DELETE' });
                          await loadData();
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Cannot delete', 'error');
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'customers' &&
            (customers.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-medium text-slate-500">
                No customers registered yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                    <tr>
                      <th className="p-4">Customer ID</th>
                      <th className="p-4">Name</th>
                      <th className="p-4">Email</th>
                      <th className="p-4">Registered</th>
                      <th className="p-4">Orders</th>
                      <th className="p-4">Paid Spend</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="p-4 font-mono text-[11px] text-slate-500">{c.id}</td>
                        <td className="p-4 font-bold text-slate-900">{c.name}</td>
                        <td className="p-4">{c.email}</td>
                        <td className="p-4 text-slate-500">
                          {c.createdAt ? new Date(c.createdAt).toLocaleString() : '—'}
                        </td>
                        <td className="p-4">{c._count?.orders ?? 0}</td>
                        <td className="p-4 font-bold">{formatINR(c.totalSpent ?? 0)}</td>
                        <td className="p-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-bold ${
                              c.isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/customers/${c.id}/status`, {
                                method: 'PUT',
                                body: JSON.stringify({ isActive: !c.isActive }),
                              });
                              await loadData();
                            }}
                            className="font-bold text-indigo-600 hover:underline"
                          >
                            {c.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

          {tab === 'inventory' && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="p-4">SKU</th>
                    <th className="p-4">Product</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Quantity</th>
                    <th className="p-4 text-right">Restock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventory.map((inv) => (
                    <tr key={inv.id}>
                      <td className="p-4 font-mono">{inv.sku}</td>
                      <td className="p-4 font-bold">{inv.product.name}</td>
                      <td className="p-4">
                        {inv.quantity <= inv.lowStockThreshold ? (
                          <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 font-bold">
                            Low Stock
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-bold">
                            Healthy
                          </span>
                        )}
                      </td>
                      <td className="p-4 font-extrabold">{inv.quantity}</td>
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/inventory/${inv.productId}`, {
                              method: 'PUT',
                              body: JSON.stringify({ quantity: inv.quantity + 10 }),
                            });
                            showToast('Restocked +10 units');
                            await loadData();
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1 font-bold hover:bg-slate-50"
                        >
                          +10 Units
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'coupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/coupons', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...couponForm,
                      discountValue: Number(couponForm.discountValue),
                      minOrderAmount: couponForm.minOrderAmount
                        ? Number(couponForm.minOrderAmount)
                        : null,
                      isActive: true,
                    }),
                  });
                  setCouponForm({ ...couponForm, code: '', description: '' });
                  await loadData();
                }}
                className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-3 h-fit"
              >
                <h2 className="text-base font-bold text-slate-900">Create Coupon</h2>
                <input
                  required
                  placeholder="Code (e.g. FESTIVE20)"
                  value={couponForm.code}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
                />
                <select
                  value={couponForm.discountType}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      discountType: e.target.value as 'PERCENTAGE' | 'FIXED',
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed (INR)</option>
                </select>
                <input
                  required
                  type="number"
                  value={couponForm.discountValue}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, discountValue: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white"
                >
                  Create Coupon
                </button>
              </form>
              <div className="lg:col-span-8 space-y-3">
                {coupons.map((cp) => (
                  <div
                    key={cp.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-extrabold text-slate-900">{cp.code}</p>
                      <p className="text-xs text-slate-500">
                        {cp.discountType === 'PERCENTAGE'
                          ? `${cp.discountValue}% off`
                          : `₹${cp.discountValue} flat`}{' '}
                        • Used {cp.usedCount}x
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/coupons/${cp.id}/toggle`, { method: 'PUT' });
                        await loadData();
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        cp.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cp.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 flex justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {r.product.name} — {r.rating}★
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.user.name} ({r.user.email})
                    </p>
                    <p className="text-xs text-slate-700 mt-1">{r.comment}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/admin/reviews/${r.id}`, { method: 'DELETE' });
                      await loadData();
                    }}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase text-indigo-600">Order Details</p>
                <h2 className="text-xl font-extrabold text-slate-900">
                  #{selectedOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-full hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-2xl">
              <div>
                <p className="font-bold text-slate-400 uppercase">Customer</p>
                <p className="font-bold text-slate-900 mt-0.5">{selectedOrder.user?.name}</p>
                <p className="text-slate-600">{selectedOrder.user?.email}</p>
                {selectedOrder.shippingSnapshot.phoneMasked && (
                  <p className="text-slate-500 mt-0.5">
                    Phone: {selectedOrder.shippingSnapshot.phoneMasked}
                  </p>
                )}
              </div>
              <div>
                <p className="font-bold text-slate-400 uppercase">Shipping Address</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {selectedOrder.shippingSnapshot.fullName}
                </p>
                <p className="text-slate-700">
                  {selectedOrder.shippingSnapshot.addressLine1}
                  {selectedOrder.shippingSnapshot.addressLine2
                    ? `, ${selectedOrder.shippingSnapshot.addressLine2}`
                    : ''}
                </p>
                <p className="text-slate-700">
                  {selectedOrder.shippingSnapshot.city}, {selectedOrder.shippingSnapshot.state} -{' '}
                  {selectedOrder.shippingSnapshot.postalCode}
                </p>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-200 flex flex-wrap justify-between gap-2">
                <span>
                  Payment: <strong>{selectedOrder.paymentMethod}</strong> ({selectedOrder.paymentStatus})
                </span>
                {selectedOrder.payment?.razorpayPaymentId && (
                  <span className="font-mono text-indigo-600">
                    RZP: {selectedOrder.payment.razorpayPaymentId}
                  </span>
                )}
                <span>
                  Total: <strong>{formatINR(selectedOrder.totalAmount)}</strong>
                </span>
              </div>
            </div>

            {['ORDER_PLACED', 'ORDER_CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_DISPATCH'].includes(
              selectedOrder.status
            ) && (
              <div className="flex flex-wrap gap-2">
                {canProcess && selectedOrder.status === 'ORDER_PLACED' && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOrderStatusChange(
                        selectedOrder.id,
                        'ORDER_CONFIRMED',
                        'Order verified by staff'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify &amp; Confirm
                  </button>
                )}
                {canDispatch && !selectedOrder.dispatch && (
                  <button
                    type="button"
                    onClick={() => {
                      setDispatchOrderTarget(selectedOrder);
                      setDispatchForm((f) => ({
                        ...f,
                        trackingNumber: `CHTRK-${selectedOrder.orderNumber.slice(-6)}`,
                      }));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Truck className="h-3.5 w-3.5" /> Proceed for Delivery
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase text-slate-500">
                Update Order Status
              </label>
              <select
                value={selectedOrder.status}
                onChange={(e) =>
                  handleOrderStatusChange(selectedOrder.id, e.target.value as OrderStatus)
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold"
              >
                {[
                  'ORDER_PLACED',
                  'ORDER_CONFIRMED',
                  'PROCESSING',
                  'PACKED',
                  'READY_FOR_DISPATCH',
                  'DISPATCHED',
                  'OUT_FOR_DELIVERY',
                  'DELIVERED',
                  'CANCELLED',
                ].map((s) => (
                  <option key={s} value={s}>
                    {formatOrderStatus(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase text-slate-500">
                Internal Staff Notes
              </label>
              <textarea
                rows={2}
                value={internalNotesDraft}
                onChange={(e) => setInternalNotesDraft(e.target.value)}
                placeholder="Internal fulfillment or verification note..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <button
                type="button"
                onClick={handleSaveInternalNotes}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Save Internal Notes
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-slate-500">Items</p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="p-3 flex justify-between text-xs">
                    <span>
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-bold">{formatINR(item.totalPrice)}</span>
                  </div>
                ))}
              </div>
            </div>

            {selectedOrder.statusHistory && selectedOrder.statusHistory.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-slate-500">Audit Status History</p>
                <div className="space-y-2 border-l-2 border-indigo-200 pl-3 text-xs">
                  {selectedOrder.statusHistory.map((h) => (
                    <div key={h.id}>
                      <p className="font-bold text-slate-900">
                        {formatOrderStatus(h.toStatus)}{' '}
                        {h.changedBy?.name ? `by ${h.changedBy.name}` : ''}
                      </p>
                      {h.note && <p className="text-slate-600">{h.note}</p>}
                      <p className="text-[11px] text-slate-400">
                        {new Date(h.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assign Courier Modal */}
      {dispatchOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignDispatch}
            className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-extrabold text-slate-900">
                Assign Courier — #{dispatchOrderTarget.orderNumber}
              </h3>
              <button type="button" onClick={() => setDispatchOrderTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <input
              required
              placeholder="Courier Partner (e.g. BlueDart, Delhivery)"
              value={dispatchForm.courierPartner}
              onChange={(e) => setDispatchForm({ ...dispatchForm, courierPartner: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <input
              required
              placeholder="Tracking Number / AWB"
              value={dispatchForm.trackingNumber}
              onChange={(e) => setDispatchForm({ ...dispatchForm, trackingNumber: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Dispatch Date
                </label>
                <input
                  type="date"
                  value={dispatchForm.dispatchDate}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, dispatchDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Est. Delivery Date
                </label>
                <input
                  type="date"
                  value={dispatchForm.estimatedDeliveryDate}
                  onChange={(e) =>
                    setDispatchForm({ ...dispatchForm, estimatedDeliveryDate: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <textarea
              rows={2}
              placeholder="Dispatch notes (optional)"
              value={dispatchForm.notes}
              onChange={(e) => setDispatchForm({ ...dispatchForm, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-2xl bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700"
            >
              Confirm Dispatch &amp; Notify Customer
            </button>
          </form>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-slate-900">{confirmDialog.title}</h3>
            <p className="text-sm text-slate-600">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
              >
                Confirm Action
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
