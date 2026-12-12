export type Role = 'CUSTOMER' | 'ADMIN' | 'ORDER_MANAGER' | 'DISPATCH_MANAGER';

export type OrderStatus =
  | 'ORDER_PLACED'
  | 'ORDER_CONFIRMED'
  | 'PROCESSING'
  | 'PACKED'
  | 'READY_FOR_DISPATCH'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURN_REQUESTED'
  | 'RETURNED'
  | 'REFUND_PROCESSING'
  | 'REFUNDED';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export type DispatchStatus =
  | 'PENDING'
  | 'READY_FOR_DISPATCH'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'RETURNED';

export type ReturnStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'PICKED_UP'
  | 'RECEIVED'
  | 'COMPLETED';

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phoneLast4?: string | null;
  isActive?: boolean;
  createdAt?: string;
  totalSpent?: number;
  _count?: {
    orders: number;
    wishlist: number;
    addresses: number;
    reviews: number;
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  _count?: { products: number };
}

export interface InventoryInfo {
  sku?: string;
  quantity: number;
  lowStockThreshold: number;
}

export interface Review {
  id: string;
  userId: string;
  productId: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  user: { id: string; name: string };
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  specifications: Record<string, string | number | boolean>;
  price: string | number;
  discountPrice?: string | number | null;
  images: string[];
  isFeatured: boolean;
  isBestSeller: boolean;
  averageRating: number;
  reviewCount: number;
  salesCount: number;
  tags: string[];
  categoryId: string;
  category: { id: string; name: string; slug: string };
  inventory?: InventoryInfo | null;
  reviews?: Review[];
}

export interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  product: Product;
}

export interface CartResponse {
  id: string;
  items: CartItem[];
  summary: {
    totalQuantity: number;
    originalSubtotal: number;
    productSavings: number;
    subtotal: number;
    shippingCharge: number;
    freeShippingThreshold: number;
    totalAmount: number;
  };
}

export interface Address {
  id: string;
  fullName: string;
  phoneLast4: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  productImage?: string | null;
  quantity: number;
  unitPrice: string | number;
  totalPrice: string | number;
  product?: { id: string; slug: string; images: string[] };
}

export interface PaymentRecord {
  id: string;
  provider: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  amount: string | number;
  currency: string;
  status: PaymentStatus;
  method?: string | null;
  createdAt?: string;
  order?: {
    id: string;
    orderNumber: string;
    paymentMethod: string;
    status: OrderStatus;
    user?: { name: string; email: string };
  };
}

export interface OrderStatusHistoryItem {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note?: string | null;
  changedByRole?: Role | null;
  changedBy?: { id: string; name: string; role: Role } | null;
  createdAt: string;
}

export interface DeliveryTrackingEvent {
  id: string;
  status: string;
  location?: string | null;
  description: string;
  createdAt: string;
}

export interface DispatchRecord {
  id: string;
  dispatchNumber: string;
  orderId: string;
  courierPartner: string;
  courierContact?: string | null;
  trackingNumber: string;
  providerType: string;
  dispatchDate: string;
  estimatedDeliveryDate?: string | null;
  actualDeliveryDate?: string | null;
  status: DispatchStatus;
  notes?: string | null;
  assignedBy?: { id: string; name: string; role: Role } | null;
  order?: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    totalAmount: string | number;
    shippingSnapshot?: Order['shippingSnapshot'];
    user?: { name: string; email: string };
  };
  trackingEvents?: DeliveryTrackingEvent[];
}

export interface RefundRecord {
  id: string;
  returnRequestId: string;
  orderId: string;
  amount: string | number;
  method: string;
  status: RefundStatus;
  referenceId?: string | null;
  notes?: string | null;
  processedAt?: string | null;
  processedBy?: { id: string; name: string } | null;
}

export interface ReturnRequestRecord {
  id: string;
  returnNumber: string;
  orderId: string;
  reason: string;
  details?: string | null;
  status: ReturnStatus;
  adminNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  order?: { id?: string; orderNumber: string; totalAmount: string | number; paymentMethod?: string; status?: OrderStatus };
  user?: { id: string; name: string; email: string };
  reviewedBy?: { id: string; name: string } | null;
  refund?: RefundRecord | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  subtotal: string | number;
  discountAmount: string | number;
  shippingCharge: string | number;
  totalAmount: string | number;
  couponCode?: string | null;
  trackingNumber?: string | null;
  notes?: string | null;
  internalNotes?: string | null;
  deliveredAt?: string | null;
  shippingSnapshot: {
    fullName: string;
    phoneMasked?: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  createdAt: string;
  items: OrderItem[];
  payment?: PaymentRecord | null;
  dispatch?: DispatchRecord | null;
  statusHistory?: OrderStatusHistoryItem[];
  trackingEvents?: DeliveryTrackingEvent[];
  returnRequests?: ReturnRequestRecord[];
  user?: { id: string; name: string; email: string };
}

export interface Coupon {
  id: string;
  code: string;
  description?: string | null;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: string | number;
  minOrderAmount?: string | number | null;
  maxDiscountAmount?: string | number | null;
  usageLimit?: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt?: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface PerformanceSnapshot {
  id: string;
  url: string;
  strategy: 'mobile' | 'desktop';
  source: string;
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
  fcpMs: number | null;
  ttfbMs: number | null;
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  createdAt: string;
}
