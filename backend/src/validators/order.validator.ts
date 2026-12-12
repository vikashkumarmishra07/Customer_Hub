import { z } from 'zod';
import { sanitizeString } from '../utils/sanitize';

const cleanText = (min = 1, max = 500) =>
  z.string().transform(sanitizeString).pipe(z.string().min(min).max(max));

export const addToCartSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(20),
});

export const addressSchema = z.object({
  fullName: cleanText(2, 120),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Valid 10-digit phone number required'),
  addressLine1: cleanText(5, 250),
  addressLine2: z.string().transform(sanitizeString).optional().or(z.literal('')),
  city: cleanText(2, 100),
  state: cleanText(2, 100),
  postalCode: z.string().trim().regex(/^[0-9]{5,10}$/, 'Valid postal/PIN code required'),
  country: cleanText(2, 80).default('India'),
  isDefault: z.boolean().optional().default(false),
});

export const createOrderSchema = z.object({
  addressId: z.string().optional(),
  shippingAddress: addressSchema.optional(),
  couponCode: z.string().trim().toUpperCase().optional().or(z.literal('')),
  paymentMethod: z.enum(['RAZORPAY', 'COD']).default('RAZORPAY'),
  notes: cleanText(0, 500).optional(),
});

export const createPaymentSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const reviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  title: cleanText(0, 120).optional(),
  comment: cleanText(5, 2000),
});

export const couponValidateSchema = z.object({
  code: z.string().trim().toUpperCase().min(2),
  subtotal: z.coerce.number().positive(),
});

export const createCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(30),
  description: cleanText(0, 250).optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED']),
  discountValue: z.coerce.number().positive(),
  minOrderAmount: z.coerce.number().min(0).nullable().optional(),
  maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
  usageLimit: z.coerce.number().int().positive().nullable().optional(),
  isActive: z.boolean().optional().default(true),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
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
    'REFUND_PROCESSING',
    'REFUNDED',
  ]),
  trackingNumber: cleanText(0, 100).optional(),
  note: cleanText(0, 500).optional(),
});

export const updateOrderNotesSchema = z.object({
  internalNotes: cleanText(0, 2000),
});

export const assignDispatchSchema = z.object({
  courierPartner: cleanText(2, 120),
  courierContact: cleanText(0, 120).optional(),
  trackingNumber: cleanText(3, 120),
  dispatchDate: z.string().optional(),
  estimatedDeliveryDate: z.string().optional(),
  notes: cleanText(0, 500).optional(),
});

export const updateDispatchStatusSchema = z.object({
  status: z.enum([
    'PENDING',
    'READY_FOR_DISPATCH',
    'DISPATCHED',
    'IN_TRANSIT',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'FAILED',
    'RETURNED',
  ]),
  location: cleanText(0, 150).optional(),
  description: cleanText(0, 500).optional(),
  estimatedDeliveryDate: z.string().optional(),
  actualDeliveryDate: z.string().optional(),
  notes: cleanText(0, 500).optional(),
});

export const addTrackingEventSchema = z.object({
  status: cleanText(2, 80),
  location: cleanText(0, 150).optional(),
  description: cleanText(3, 500),
});

export const createReturnSchema = z.object({
  reason: cleanText(3, 150),
  details: cleanText(0, 1500).optional(),
});

export const reviewReturnSchema = z.object({
  status: z.enum(['REQUESTED', 'APPROVED', 'REJECTED', 'PICKED_UP', 'RECEIVED', 'COMPLETED']),
  adminNote: cleanText(0, 500).optional(),
});

export const processRefundSchema = z.object({
  referenceId: cleanText(0, 120).optional(),
  notes: cleanText(0, 500).optional(),
  completeImmediately: z.boolean().optional().default(true),
});

export const updateRoleSchema = z.object({
  role: z.enum(['CUSTOMER', 'ADMIN', 'ORDER_MANAGER', 'DISPATCH_MANAGER']),
});

export const storePolicySchema = z.object({
  storeName: cleanText(2, 120),
  supportEmail: z.string().email(),
  returnWindowDays: z.coerce.number().int().min(1).max(60),
  freeShippingThreshold: z.coerce.number().min(0),
  standardShippingFee: z.coerce.number().min(0),
  autoConfirmPaidOrders: z.boolean().default(true),
});

export const runPerformanceSchema = z.object({
  url: z.string().url().default('http://localhost:3000'),
  strategy: z.enum(['mobile', 'desktop']).default('mobile'),
});

export const updateInventorySchema = z.object({
  quantity: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(1).optional(),
});

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
});
