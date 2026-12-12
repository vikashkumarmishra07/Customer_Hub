import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { notFound } from '../utils/errors';
import { createOrderFromCart } from '../services/order.service';
import { createCustomerReturnRequest } from '../services/return.service';
import { attachSseStream } from '../services/events.service';
import { buildCsv } from '../utils/csv';

export async function streamCustomerEvents(req: Request, res: Response): Promise<void> {
  attachSseStream(res, `customer:${req.user!.id}`);
}

export async function createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = req.user!;
    const { addressId, shippingAddress, couponCode, paymentMethod, notes } = req.body;

    const order = await createOrderFromCart({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      addressId,
      shippingAddress,
      couponCode,
      paymentMethod,
      notes,
    });

    res.status(201).json({ success: true, data: { order } });
  } catch (err) {
    next(err);
  }
}

export async function getMyOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      include: {
        items: true,
        dispatch: {
          select: {
            dispatchNumber: true,
            courierPartner: true,
            trackingNumber: true,
            dispatchDate: true,
            estimatedDeliveryDate: true,
            actualDeliveryDate: true,
            status: true,
          },
        },
        returnRequests: {
          include: { refund: true },
          orderBy: { createdAt: 'desc' },
        },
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

export async function getOrderById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const isStaff = req.user!.role !== 'CUSTOMER';

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id }, { orderNumber: id }],
        ...(isStaff ? {} : { userId: req.user!.id }),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, slug: true, images: true } },
          },
        },
        dispatch: {
          include: {
            assignedBy: { select: { id: true, name: true, role: true } },
          },
        },
        statusHistory: {
          include: {
            changedBy: { select: { id: true, name: true, role: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        trackingEvents: {
          orderBy: { createdAt: 'asc' },
        },
        returnRequests: {
          include: { refund: true },
          orderBy: { createdAt: 'desc' },
        },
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

    if (!order) {
      return next(notFound('Order not found'));
    }

    // Never expose internal staff notes to customers
    if (!isStaff) {
      const sanitizedOrder = { ...order, internalNotes: undefined };
      res.json({ success: true, data: { order: sanitizedOrder } });
      return;
    }

    res.json({ success: true, data: { order } });
  } catch (err) {
    next(err);
  }
}

export async function getOrderInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const isStaff = req.user!.role !== 'CUSTOMER';

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id }, { orderNumber: id }],
        ...(isStaff ? {} : { userId: req.user!.id }),
      },
      include: {
        user: { select: { name: true, email: true } },
        items: true,
        payment: true,
      },
    });

    if (!order) return next(notFound('Order not found'));

    const snap = order.shippingSnapshot as Record<string, string>;
    const itemsRows = order.items
      .map(
        (i) =>
          `<tr>
            <td style="padding:10px;border-bottom:1px solid #e2e8f0;">${i.productName}</td>
            <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:center;">${i.quantity}</td>
            <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(i.unitPrice).toFixed(2)}</td>
            <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(i.totalPrice).toFixed(2)}</td>
          </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice #${order.orderNumber} — ConsumerHub</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:32px auto;padding:24px;color:#0f172a;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:16px;">
    <div>
      <h1 style="margin:0;color:#4f46e5;">ConsumerHub Direct</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#64748b;">Tax Invoice / Direct-to-Consumer Receipt</p>
    </div>
    <div style="text-align:right;font-size:13px;">
      <strong>Invoice #${order.orderNumber}</strong><br/>
      Date: ${order.createdAt.toISOString().slice(0, 10)}<br/>
      Payment: ${order.paymentMethod} (${order.paymentStatus})
    </div>
  </div>
  <div style="margin:24px 0;font-size:13px;">
    <strong>Billed &amp; Shipped To:</strong><br/>
    ${snap?.fullName || order.user.name}<br/>
    ${snap?.addressLine1 || ''} ${snap?.addressLine2 || ''}<br/>
    ${snap?.city || ''}, ${snap?.state || ''} - ${snap?.postalCode || ''}<br/>
    Email: ${order.user.email}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead>
      <tr style="background:#f8fafc;text-align:left;">
        <th style="padding:10px;border-bottom:2px solid #cbd5e1;">Product</th>
        <th style="padding:10px;border-bottom:2px solid #cbd5e1;text-align:center;">Qty</th>
        <th style="padding:10px;border-bottom:2px solid #cbd5e1;text-align:right;">Unit Price</th>
        <th style="padding:10px;border-bottom:2px solid #cbd5e1;text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>
  <div style="margin-top:20px;margin-left:auto;max-width:280px;font-size:13px;">
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Subtotal:</span><span>₹${Number(order.subtotal).toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Discount:</span><span>-₹${Number(order.discountAmount).toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Shipping:</span><span>₹${Number(order.shippingCharge).toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;padding:8px 0;border-top:2px solid #0f172a;font-weight:bold;font-size:15px;"><span>Grand Total:</span><span>₹${Number(order.totalAmount).toFixed(2)}</span></div>
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${order.orderNumber}.html"`
    );
    res.send(html);
  } catch (err) {
    next(err);
  }
}

export async function requestReturn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { reason, details } = req.body;
    const ret = await createCustomerReturnRequest({
      orderId: String(req.params.id),
      userId: req.user!.id,
      userEmail: req.user!.email,
      userName: req.user!.name,
      reason,
      details,
    });
    res.status(201).json({ success: true, data: { returnRequest: ret } });
  } catch (err) {
    next(err);
  }
}

export async function getMyReturns(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const returns = await prisma.returnRequest.findMany({
      where: { userId: req.user!.id },
      include: {
        order: { select: { orderNumber: true, totalAmount: true } },
        refund: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { returns } });
  } catch (err) {
    next(err);
  }
}

export async function exportMyDataCsv(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const [user, orders] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          phoneLast4: true,
          createdAt: true,
        },
      }),
      prisma.order.findMany({
        where: { userId },
        include: {
          items: true,
          payment: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const headers = [
      'Customer Name',
      'Customer Email',
      'Account Created At',
      'Order Number',
      'Order Date',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Subtotal (INR)',
      'Discount (INR)',
      'Shipping (INR)',
      'Grand Total (INR)',
      'Shipping Name',
      'Shipping Address',
      'City',
      'State',
      'PIN Code',
      'Phone Masked',
      'Items Purchased',
    ];

    const rows =
      orders.length > 0
        ? orders.map((o) => {
            const snap = o.shippingSnapshot as Record<string, string>;
            return [
              user?.name ?? '',
              user?.email ?? '',
              user?.createdAt.toISOString() ?? '',
              o.orderNumber,
              o.createdAt.toISOString(),
              o.status,
              o.paymentMethod,
              o.paymentStatus,
              Number(o.subtotal).toFixed(2),
              Number(o.discountAmount).toFixed(2),
              Number(o.shippingCharge).toFixed(2),
              Number(o.totalAmount).toFixed(2),
              snap?.fullName ?? '',
              [snap?.addressLine1, snap?.addressLine2].filter(Boolean).join(', '),
              snap?.city ?? '',
              snap?.state ?? '',
              snap?.postalCode ?? '',
              snap?.phoneMasked ?? (user?.phoneLast4 ? `******${user.phoneLast4}` : ''),
              o.items
                .map((i) => `${i.productName} (x${i.quantity} @ ₹${Number(i.unitPrice).toFixed(0)})`)
                .join(' | '),
            ];
          })
        : [
            [
              user?.name ?? '',
              user?.email ?? '',
              user?.createdAt.toISOString() ?? '',
              '',
              '',
              'NO_ORDERS_YET',
              '',
              '',
              '0.00',
              '0.00',
              '0.00',
              '0.00',
              '',
              '',
              '',
              '',
              '',
              user?.phoneLast4 ? `******${user.phoneLast4}` : '',
              '',
            ],
          ];

    const csv = buildCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="my-consumerhub-data.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
