import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { encryptSensitive, hashPassword, verifyPassword } from '../utils/crypto';
import { AppError, notFound } from '../utils/errors';
import { validateAndCalculateCoupon } from '../services/coupon.service';

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phoneLast4: true,
        createdAt: true,
        _count: {
          select: { orders: true, wishlist: true, addresses: true, reviews: true },
        },
      },
    });

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, phone } = req.body;
    const digits = phone ? phone.replace(/\D/g, '') : '';
    const phoneEncrypted = phone ? encryptSensitive(phone.replace(/\s+/g, '')) : undefined;
    const phoneLast4 = digits.length >= 4 ? digits.slice(-4) : undefined;

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name,
        ...(phone !== undefined
          ? {
              phoneEncrypted: phone ? phoneEncrypted : null,
              phoneLast4: phone ? phoneLast4 : null,
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phoneLast4: true,
      },
    });

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return next(notFound('User not found'));

    const valid = await verifyPassword(user.passwordHash, currentPassword);
    if (!valid) {
      return next(new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD'));
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

// --- Addresses ---
export async function listAddresses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      select: {
        id: true,
        fullName: true,
        phoneLast4: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        isDefault: true,
        createdAt: true,
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: { addresses } });
  } catch (err) {
    next(err);
  }
}

export async function createAddress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { fullName, phone, addressLine1, addressLine2, city, state, postalCode, country, isDefault } =
      req.body;

    const cleanPhone = phone.replace(/\s+/g, '');
    const phoneLast4 = cleanPhone.replace(/\D/g, '').slice(-4);

    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    const address = await prisma.address.create({
      data: {
        userId,
        fullName,
        phoneEncrypted: encryptSensitive(cleanPhone),
        phoneLast4,
        addressLine1,
        addressLine2: addressLine2 || null,
        city,
        state,
        postalCode,
        country: country || 'India',
        isDefault: Boolean(isDefault),
      },
      select: {
        id: true,
        fullName: true,
        phoneLast4: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        isDefault: true,
      },
    });

    res.status(201).json({ success: true, data: { address } });
  } catch (err) {
    next(err);
  }
}

export async function updateAddress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const id = String(req.params.id);

    const existing = await prisma.address.findFirst({ where: { id, userId } });
    if (!existing) return next(notFound('Address not found'));

    const { fullName, phone, addressLine1, addressLine2, city, state, postalCode, country, isDefault } =
      req.body;

    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    const cleanPhone = phone.replace(/\s+/g, '');
    const phoneLast4 = cleanPhone.replace(/\D/g, '').slice(-4);

    const address = await prisma.address.update({
      where: { id },
      data: {
        fullName,
        phoneEncrypted: encryptSensitive(cleanPhone),
        phoneLast4,
        addressLine1,
        addressLine2: addressLine2 || null,
        city,
        state,
        postalCode,
        country: country || 'India',
        isDefault: Boolean(isDefault),
      },
      select: {
        id: true,
        fullName: true,
        phoneLast4: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        isDefault: true,
      },
    });

    res.json({ success: true, data: { address } });
  } catch (err) {
    next(err);
  }
}

export async function deleteAddress(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await prisma.address.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) return next(notFound('Address not found'));

    await prisma.address.delete({ where: { id: existing.id } });
    res.json({ success: true, message: 'Address removed' });
  } catch (err) {
    next(err);
  }
}

// --- Wishlist ---
export async function getWishlist(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const items = await prisma.wishlist.findMany({
      where: { userId: req.user!.id },
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true, slug: true } },
            inventory: { select: { quantity: true, lowStockThreshold: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

export async function addToWishlist(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { productId } = req.body as { productId: string };
    if (!productId) return next(new AppError('productId is required', 400));

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) return next(notFound('Product not found'));

    const item = await prisma.wishlist.upsert({
      where: { userId_productId: { userId: req.user!.id, productId } },
      update: {},
      create: { userId: req.user!.id, productId },
      include: { product: true },
    });

    res.status(201).json({ success: true, data: { item } });
  } catch (err) {
    next(err);
  }
}

export async function removeFromWishlist(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const productId = String(req.params.productId);
    await prisma.wishlist.deleteMany({
      where: { userId: req.user!.id, productId },
    });
    res.json({ success: true, message: 'Removed from wishlist' });
  } catch (err) {
    next(err);
  }
}

// --- Recently Viewed ---
export async function getRecentlyViewed(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const items = await prisma.recentlyViewed.findMany({
      where: { userId: req.user!.id },
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true, slug: true } },
            inventory: { select: { quantity: true } },
          },
        },
      },
      orderBy: { viewedAt: 'desc' },
      take: 8,
    });
    res.json({ success: true, data: { products: items.map((i) => i.product) } });
  } catch (err) {
    next(err);
  }
}

// --- Notifications ---
export async function getNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    res.json({ success: true, data: { notifications } });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(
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

// --- Coupon Validation ---
export async function validateCoupon(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { code, subtotal } = req.body;
    const { coupon, discountAmount } = await validateAndCalculateCoupon(code, subtotal);
    res.json({
      success: true,
      data: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        discountAmount,
        description: coupon.description,
      },
    });
  } catch (err) {
    next(err);
  }
}

// --- Newsletter ---
export async function subscribeNewsletter(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body;
    await prisma.newsletterSubscriber.upsert({
      where: { email },
      update: {},
      create: { email },
    });
    res.status(201).json({
      success: true,
      message: 'Welcome to ConsumerHub! You are subscribed to exclusive D2C drops and offers.',
    });
  } catch (err) {
    next(err);
  }
}
