import { Request, Response, NextFunction } from 'express';
import { OrderStatus, PaymentStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary';
import { AppError, notFound } from '../utils/errors';
import { updateOrderStatusStaff } from '../services/order.service';
import { assignDispatch, updateDispatchAndTracking } from '../services/dispatch.service';
import { processRefundAdmin, reviewReturnRequestAdmin } from '../services/return.service';
import { runRealPerformanceAudit } from '../services/performance.service';
import { attachSseStream } from '../services/events.service';
import { cacheDelPattern } from '../config/redis';
import { buildCsv } from '../utils/csv';

export async function streamAdminEvents(req: Request, res: Response): Promise<void> {
  attachSseStream(res, 'admin');
}

export async function getAdminDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [
      revenueAgg,
      totalOrders,
      pendingOrders,
      processingOrders,
      dispatchedOrders,
      deliveredOrders,
      cancelledOrders,
      totalCustomers,
      totalProducts,
      inStockProducts,
      lowStockItems,
      recentOrders,
      adminAlerts,
    ] = await Promise.all([
      // Total revenue strictly from successfully PAID non-cancelled/non-refunded orders
      prisma.order.aggregate({
        where: {
          paymentStatus: PaymentStatus.PAID,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        },
        _sum: { totalAmount: true },
      }),
      prisma.order.count(),
      prisma.order.count({ where: { status: OrderStatus.ORDER_PLACED } }),
      prisma.order.count({
        where: {
          status: {
            in: [
              OrderStatus.ORDER_CONFIRMED,
              OrderStatus.PROCESSING,
              OrderStatus.PACKED,
              OrderStatus.READY_FOR_DISPATCH,
            ],
          },
        },
      }),
      prisma.order.count({
        where: { status: { in: [OrderStatus.DISPATCHED, OrderStatus.OUT_FOR_DELIVERY] } },
      }),
      prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
      prisma.user.count({ where: { role: Role.CUSTOMER } }),
      prisma.product.count(),
      prisma.inventory.count({ where: { quantity: { gt: 0 } } }),
      prisma.inventory.findMany({
        include: {
          product: {
            select: { id: true, name: true, slug: true, price: true, images: true },
          },
        },
        orderBy: { quantity: 'asc' },
      }),
      prisma.order.findMany({
        take: 15,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: true,
          payment: {
            select: {
              razorpayOrderId: true,
              razorpayPaymentId: true,
              status: true,
              method: true,
            },
          },
          dispatch: { select: { id: true, trackingNumber: true, courierPartner: true, status: true } },
        },
      }),
      prisma.notification.findMany({
        where: { userId: req.user!.id, isRead: false },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    const filteredLowStock = lowStockItems.filter((item) => item.quantity <= item.lowStockThreshold);

    res.json({
      success: true,
      data: {
        metrics: {
          totalRevenue: Number(revenueAgg._sum.totalAmount ?? 0),
          totalOrders,
          pendingOrders,
          processingOrders,
          dispatchedOrders,
          deliveredOrders,
          cancelledOrders,
          totalCustomers,
          totalProducts,
          inStockProducts,
          lowStockCount: filteredLowStock.length,
        },
        lowStockItems: filteredLowStock,
        recentOrders,
        adminAlerts,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function markAdminAlertRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { isRead: true },
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getAdminAnalytics(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const [orders, monthlyOrders, customers, categoryStats, topProducts, orderStatusCounts] =
      await Promise.all([
        prisma.order.findMany({
          where: {
            createdAt: { gte: thirtyDaysAgo },
            status: { not: OrderStatus.CANCELLED },
          },
          select: { createdAt: true, totalAmount: true },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.order.findMany({
          where: {
            createdAt: { gte: sixMonthsAgo },
            status: { not: OrderStatus.CANCELLED },
          },
          select: { createdAt: true, totalAmount: true },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.user.findMany({
          where: { role: Role.CUSTOMER, createdAt: { gte: sixMonthsAgo } },
          select: { createdAt: true },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.category.findMany({
          include: {
            products: {
              select: { salesCount: true, price: true, discountPrice: true },
            },
          },
        }),
        prisma.product.findMany({
          take: 6,
          orderBy: { salesCount: 'desc' },
          select: {
            id: true,
            name: true,
            salesCount: true,
            averageRating: true,
            price: true,
            discountPrice: true,
          },
        }),
        prisma.order.groupBy({
          by: ['status'],
          _count: { status: true },
        }),
      ]);

    const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
    for (const o of orders) {
      const dateKey = o.createdAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(dateKey) || { date: dateKey, revenue: 0, orders: 0 };
      entry.revenue = Math.round((entry.revenue + Number(o.totalAmount)) * 100) / 100;
      entry.orders += 1;
      dailyMap.set(dateKey, entry);
    }

    const monthlyMap = new Map<string, { month: string; revenue: number; orders: number }>();
    for (const o of monthlyOrders) {
      const monthKey = o.createdAt.toISOString().slice(0, 7);
      const entry = monthlyMap.get(monthKey) || { month: monthKey, revenue: 0, orders: 0 };
      entry.revenue = Math.round((entry.revenue + Number(o.totalAmount)) * 100) / 100;
      entry.orders += 1;
      monthlyMap.set(monthKey, entry);
    }

    const growthMap = new Map<string, { date: string; newCustomers: number }>();
    for (const c of customers) {
      const dateKey = c.createdAt.toISOString().slice(0, 10);
      const entry = growthMap.get(dateKey) || { date: dateKey, newCustomers: 0 };
      entry.newCustomers += 1;
      growthMap.set(dateKey, entry);
    }

    const categoryBreakdown = categoryStats.map((c) => {
      const unitsSold = c.products.reduce((acc, p) => acc + p.salesCount, 0);
      const estimatedRevenue = c.products.reduce(
        (acc, p) => acc + p.salesCount * Number(p.discountPrice ?? p.price),
        0
      );
      return {
        name: c.name,
        unitsSold,
        estimatedRevenue: Math.round(estimatedRevenue),
      };
    });

    res.json({
      success: true,
      data: {
        dailyRevenue: Array.from(dailyMap.values()),
        monthlyRevenue: Array.from(monthlyMap.values()),
        customerGrowth: Array.from(growthMap.values()),
        categoryBreakdown,
        topProducts,
        orderStatusBreakdown: orderStatusCounts.map((s) => ({
          status: s.status,
          count: s._count.status,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status =
      typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const paymentStatus =
      typeof req.query.paymentStatus === 'string' && req.query.paymentStatus
        ? req.query.paymentStatus
        : undefined;
    const search =
      typeof req.query.search === 'string' && req.query.search.trim()
        ? req.query.search.trim()
        : undefined;

    const where: Prisma.OrderWhereInput = {
      ...(status ? { status: status as OrderStatus } : {}),
      ...(paymentStatus ? { paymentStatus: paymentStatus as PaymentStatus } : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' } },
              { trackingNumber: { contains: search, mode: 'insensitive' } },
              { user: { name: { contains: search, mode: 'insensitive' } } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const orders = await prisma.order.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        items: true,
        dispatch: {
          include: {
            assignedBy: { select: { id: true, name: true, role: true } },
          },
        },
        statusHistory: {
          include: { changedBy: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
        trackingEvents: { orderBy: { createdAt: 'asc' } },
        payment: {
          select: {
            provider: true,
            razorpayOrderId: true,
            razorpayPaymentId: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: { orders } });
  } catch (err) {
    next(err);
  }
}

export async function getAdminOrderById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const order = await prisma.order.findFirst({
      where: { OR: [{ id }, { orderNumber: id }] },
      include: {
        user: { select: { id: true, name: true, email: true, phoneLast4: true } },
        items: { include: { product: { select: { id: true, slug: true, images: true } } } },
        dispatch: { include: { assignedBy: { select: { id: true, name: true, role: true } } } },
        statusHistory: {
          include: { changedBy: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
        trackingEvents: { orderBy: { createdAt: 'asc' } },
        returnRequests: { include: { refund: true }, orderBy: { createdAt: 'desc' } },
        payment: {
          select: {
            id: true,
            provider: true,
            razorpayOrderId: true,
            razorpayPaymentId: true,
            amount: true,
            currency: true,
            status: true,
            method: true,
            createdAt: true,
          },
        },
      },
    });
    if (!order) return next(notFound('Order not found'));
    res.json({ success: true, data: { order } });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminOrderStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { status, trackingNumber, note } = req.body;
    const order = await updateOrderStatusStaff({
      orderId: String(req.params.id),
      status,
      trackingNumber,
      note,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });
    res.json({ success: true, data: { order } });
  } catch (err) {
    next(err);
  }
}

export async function updateOrderInternalNotes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const { internalNotes } = req.body;
    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing) return next(notFound('Order not found'));

    const order = await prisma.order.update({
      where: { id },
      data: { internalNotes },
    });

    await prisma.adminActivityLog.create({
      data: {
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'UPDATE_INTERNAL_NOTES',
        entityType: 'Order',
        entityId: id,
      },
    });

    res.json({ success: true, data: { order } });
  } catch (err) {
    next(err);
  }
}

// --- Dispatch & Delivery Tracking ---
export async function listDispatches(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [dispatches, readyOrders] = await Promise.all([
      prisma.dispatch.findMany({
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              totalAmount: true,
              shippingSnapshot: true,
              user: { select: { name: true, email: true } },
            },
          },
          assignedBy: { select: { id: true, name: true, role: true } },
          trackingEvents: { orderBy: { createdAt: 'desc' }, take: 3 },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.order.findMany({
        where: {
          dispatch: null,
          status: {
            in: [
              OrderStatus.ORDER_CONFIRMED,
              OrderStatus.PROCESSING,
              OrderStatus.PACKED,
              OrderStatus.READY_FOR_DISPATCH,
            ],
          },
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    res.json({ success: true, data: { dispatches, readyOrders } });
  } catch (err) {
    next(err);
  }
}

export async function createOrderDispatch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orderId = String(req.params.orderId || req.params.id);
    const dispatch = await assignDispatch({
      orderId,
      ...req.body,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });
    res.status(201).json({ success: true, data: { dispatch } });
  } catch (err) {
    next(err);
  }
}

export async function updateDispatchStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const dispatch = await updateDispatchAndTracking({
      dispatchId: String(req.params.id),
      ...req.body,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });
    res.json({ success: true, data: { dispatch } });
  } catch (err) {
    next(err);
  }
}

export async function addOrderTrackingEvent(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orderId = String(req.params.orderId);
    const { status, location, description } = req.body;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { dispatch: true },
    });
    if (!order) return next(notFound('Order not found'));

    const event = await prisma.deliveryTracking.create({
      data: {
        orderId,
        dispatchId: order.dispatch?.id ?? null,
        status,
        location: location || null,
        description,
        recordedById: req.user!.id,
      },
    });
    res.status(201).json({ success: true, data: { event } });
  } catch (err) {
    next(err);
  }
}

// --- Payments ---
export async function listAdminPayments(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const payments = await prisma.payment.findMany({
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            paymentMethod: true,
            status: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { payments } });
  } catch (err) {
    next(err);
  }
}

// --- Returns & Refunds ---
export async function listAdminReturns(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const returns = await prisma.returnRequest.findMany({
      include: {
        order: {
          select: { id: true, orderNumber: true, totalAmount: true, paymentMethod: true, status: true },
        },
        user: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true } },
        refund: {
          include: { processedBy: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { returns } });
  } catch (err) {
    next(err);
  }
}

export async function reviewAdminReturn(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const updated = await reviewReturnRequestAdmin({
      returnId: String(req.params.id),
      status: req.body.status,
      adminNote: req.body.adminNote,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });
    res.json({ success: true, data: { returnRequest: updated } });
  } catch (err) {
    next(err);
  }
}

export async function processAdminRefund(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const refund = await processRefundAdmin({
      returnId: String(req.params.id),
      referenceId: req.body.referenceId,
      notes: req.body.notes,
      completeImmediately: req.body.completeImmediately,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });
    res.json({ success: true, data: { refund } });
  } catch (err) {
    next(err);
  }
}

// --- Website Performance (Core Web Vitals) ---
export async function listPerformanceSnapshots(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const snapshots = await prisma.performanceSnapshot.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const pagespeedConfigured = Boolean(env.PAGESPEED_API_KEY?.trim().replace(/^['"]|['"]$/g, ''));
    res.json({ success: true, data: { snapshots, pagespeedConfigured } });
  } catch (err) {
    next(err);
  }
}

export async function triggerPerformanceAudit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { url, strategy } = req.body;
    const snapshot = await runRealPerformanceAudit(url, strategy);
    res.status(201).json({ success: true, data: { snapshot } });
  } catch (err) {
    next(err);
  }
}

// --- Customers & Staff RBAC ---
export async function getAdminCustomers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await prisma.user.findMany({
      where: { role: Role.CUSTOMER },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phoneLast4: true,
        isActive: true,
        createdAt: true,
        _count: { select: { orders: true, reviews: true } },
        orders: {
          where: { paymentStatus: PaymentStatus.PAID, status: { not: OrderStatus.CANCELLED } },
          select: { totalAmount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const customers = rows.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      role: c.role,
      phoneLast4: c.phoneLast4,
      isActive: c.isActive,
      createdAt: c.createdAt,
      _count: c._count,
      totalSpent: c.orders.reduce((sum, o) => sum + Number(o.totalAmount), 0),
    }));

    res.json({ success: true, data: { customers } });
  } catch (err) {
    next(err);
  }
}

export async function listAllStaffAndUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
}

export async function updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { role } = req.body as { role: Role };
    if (id === req.user!.id && role !== Role.ADMIN) {
      return next(new AppError('Cannot demote your own administrator account', 400, 'SELF_DEMOTE'));
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    await prisma.adminActivityLog.create({
      data: {
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'UPDATE_USER_ROLE',
        entityType: 'User',
        entityId: id,
        metadata: { role },
      },
    });

    res.json({ success: true, data: { user: updated } });
  } catch (err) {
    next(err);
  }
}

export async function toggleCustomerStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const { isActive } = req.body as { isActive: boolean };
    const customer = await prisma.user.findUnique({ where: { id } });
    if (!customer || customer.role !== Role.CUSTOMER) {
      return next(notFound('Customer not found'));
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
      select: { id: true, name: true, email: true, isActive: true },
    });

    if (!updated.isActive) {
      await prisma.session.deleteMany({ where: { userId: id } });
    }

    res.json({ success: true, data: { customer: updated } });
  } catch (err) {
    next(err);
  }
}

// --- Store Settings & Activity Logs ---
export async function getStoreSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [policy, logs] = await Promise.all([
      prisma.storeSetting.findUnique({ where: { key: 'store_policy' } }),
      prisma.adminActivityLog.findMany({
        include: { actor: { select: { name: true, email: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    res.json({
      success: true,
      data: {
        policy: policy?.value ?? {
          storeName: 'ConsumerHub Direct',
          supportEmail: 'support@consumerhub.in',
          returnWindowDays: 7,
          freeShippingThreshold: 999,
          standardShippingFee: 79,
          autoConfirmPaidOrders: true,
        },
        activityLogs: logs,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateStoreSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const saved = await prisma.storeSetting.upsert({
      where: { key: 'store_policy' },
      update: { value: req.body },
      create: { key: 'store_policy', value: req.body },
    });

    await prisma.adminActivityLog.create({
      data: {
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'UPDATE_STORE_SETTINGS',
        entityType: 'StoreSetting',
        entityId: saved.id,
      },
    });

    res.json({ success: true, data: { policy: saved.value } });
  } catch (err) {
    next(err);
  }
}

export async function getAdminInventory(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const inventory = await prisma.inventory.findMany({
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            discountPrice: true,
            images: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { quantity: 'asc' },
    });
    res.json({ success: true, data: { inventory } });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminInventory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const productId = String(req.params.productId);
    const { quantity, lowStockThreshold } = req.body;

    const updated = await prisma.inventory.update({
      where: { productId },
      data: {
        quantity,
        ...(lowStockThreshold !== undefined ? { lowStockThreshold } : {}),
      },
      include: {
        product: { select: { id: true, name: true } },
      },
    });

    await cacheDelPattern('products:*');
    res.json({ success: true, data: { inventory: updated } });
  } catch (err) {
    next(err);
  }
}

export async function listAdminCoupons(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: { coupons } });
  } catch (err) {
    next(err);
  }
}

export async function createAdminCoupon(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = req.body;
    const coupon = await prisma.coupon.create({
      data: {
        ...data,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      },
    });
    res.status(201).json({ success: true, data: { coupon } });
  } catch (err) {
    next(err);
  }
}

export async function toggleAdminCoupon(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) return next(notFound('Coupon not found'));

    const coupon = await prisma.coupon.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    res.json({ success: true, data: { coupon } });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminCoupon(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await prisma.coupon.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (err) {
    next(err);
  }
}

export async function listAdminReviews(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const reviews = await prisma.review.findMany({
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { reviews } });
  } catch (err) {
    next(err);
  }
}

export async function uploadProductImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = req.file;
    if (!file) {
      return next(new AppError('Image file is required', 400, 'FILE_REQUIRED'));
    }

    if (isCloudinaryConfigured) {
      const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'consumerhub/products',
            resource_type: 'image',
            transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto' }],
          },
          (error, uploaded) => {
            if (error || !uploaded) return reject(error || new Error('Upload failed'));
            resolve({ secure_url: uploaded.secure_url, public_id: uploaded.public_id });
          }
        );
        stream.end(file.buffer);
      });

      res.status(201).json({
        success: true,
        data: { url: result.secure_url, publicId: result.public_id, provider: 'cloudinary' },
      });
      return;
    }

    const base64 = file.buffer.toString('base64');
    const dataUrl = `data:${file.mimetype};base64,${base64}`;
    res.status(201).json({
      success: true,
      data: { url: dataUrl, provider: 'inline-dev' },
    });
  } catch (err) {
    next(err);
  }
}

export async function exportCustomersCsv(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customers = await prisma.user.findMany({
      where: { role: Role.CUSTOMER },
      select: {
        id: true,
        name: true,
        email: true,
        phoneLast4: true,
        isActive: true,
        createdAt: true,
        _count: { select: { orders: true, reviews: true } },
        orders: {
          where: {
            paymentStatus: PaymentStatus.PAID,
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
          },
          select: { totalAmount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const headers = [
      'Customer ID',
      'Name',
      'Email',
      'Phone Masked',
      'Status',
      'Total Orders',
      'Total Reviews',
      'Total Spent (INR)',
      'Registered At',
    ];

    const rows = customers.map((c) => {
      const totalSpent = c.orders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
      return [
        c.id,
        c.name,
        c.email,
        c.phoneLast4 ? `******${c.phoneLast4}` : '',
        c.isActive ? 'Active' : 'Suspended',
        c._count.orders,
        c._count.reviews,
        totalSpent.toFixed(2),
        c.createdAt.toISOString(),
      ];
    });

    const csv = buildCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="consumerhub-customers.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function exportTransactionsCsv(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orders = await prisma.order.findMany({
      include: {
        user: { select: { name: true, email: true } },
        items: { select: { productName: true, quantity: true } },
        payment: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const headers = [
      'Order ID',
      'Order Number',
      'Date',
      'Customer Name',
      'Customer Email',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Razorpay Order ID',
      'Razorpay Payment ID',
      'Subtotal (INR)',
      'Discount (INR)',
      'Coupon Code',
      'Shipping (INR)',
      'Total Amount (INR)',
      'Currency',
      'Items',
    ];

    const rows = orders.map((o) => [
      o.id,
      o.orderNumber,
      o.createdAt.toISOString(),
      o.user?.name ?? '',
      o.user?.email ?? '',
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      o.payment?.razorpayOrderId ?? '',
      o.payment?.razorpayPaymentId ?? '',
      Number(o.subtotal).toFixed(2),
      Number(o.discountAmount).toFixed(2),
      o.couponCode ?? '',
      Number(o.shippingCharge).toFixed(2),
      Number(o.totalAmount).toFixed(2),
      o.payment?.currency ?? 'INR',
      o.items.map((i) => `${i.productName} (x${i.quantity})`).join(' | '),
    ]);

    const csv = buildCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="consumerhub-transactions.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
