import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { AppError, notFound } from '../utils/errors';

const FREE_SHIPPING_THRESHOLD = 999;
const STANDARD_SHIPPING_FEE = 79;

async function buildCartResponse(userId: string) {
  let cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: {
            include: {
              category: { select: { id: true, name: true, slug: true } },
              inventory: { select: { quantity: true, lowStockThreshold: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                category: { select: { id: true, name: true, slug: true } },
                inventory: { select: { quantity: true, lowStockThreshold: true } },
              },
            },
          },
        },
      },
    });
  }

  let subtotal = 0;
  let originalSubtotal = 0;
  let totalQuantity = 0;

  for (const item of cart.items) {
    const unitPrice = Number(item.product.discountPrice ?? item.product.price);
    const regularPrice = Number(item.product.price);
    subtotal += unitPrice * item.quantity;
    originalSubtotal += regularPrice * item.quantity;
    totalQuantity += item.quantity;
  }

  subtotal = Math.round(subtotal * 100) / 100;
  originalSubtotal = Math.round(originalSubtotal * 100) / 100;
  const productSavings = Math.round((originalSubtotal - subtotal) * 100) / 100;
  const shippingCharge = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const totalAmount = Math.round((subtotal + shippingCharge) * 100) / 100;

  return {
    id: cart.id,
    items: cart.items,
    summary: {
      totalQuantity,
      originalSubtotal,
      productSavings,
      subtotal,
      shippingCharge,
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      totalAmount,
    },
  };
}

export async function getCart(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await buildCartResponse(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function addToCart(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { productId, quantity } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { inventory: true },
    });

    if (!product) {
      return next(notFound('Product not found'));
    }

    const available = product.inventory?.quantity ?? 0;
    if (available < quantity) {
      return next(new AppError(`Only ${available} units available in stock`, 400, 'INSUFFICIENT_STOCK'));
    }

    const cart = await prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    const existingItem = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
    });

    const newQuantity = (existingItem?.quantity ?? 0) + quantity;
    if (newQuantity > available) {
      return next(
        new AppError(
          `Cannot add more than available stock (${available} units)`,
          400,
          'INSUFFICIENT_STOCK'
        )
      );
    }

    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      update: { quantity: newQuantity },
      create: { cartId: cart.id, productId, quantity },
    });

    const data = await buildCartResponse(userId);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateCartItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const { quantity } = req.body;

    const item = await prisma.cartItem.findFirst({
      where: {
        OR: [{ id }, { productId: id }],
        cart: { userId },
      },
      include: { product: { include: { inventory: true } } },
    });

    if (!item) {
      return next(notFound('Cart item not found'));
    }

    const available = item.product.inventory?.quantity ?? 0;
    if (quantity > available) {
      return next(new AppError(`Only ${available} units available`, 400, 'INSUFFICIENT_STOCK'));
    }

    await prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity },
    });

    const data = await buildCartResponse(userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function removeCartItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const id = String(req.params.id);

    const item = await prisma.cartItem.findFirst({
      where: {
        OR: [{ id }, { productId: id }],
        cart: { userId },
      },
    });

    if (!item) {
      return next(notFound('Cart item not found'));
    }

    await prisma.cartItem.delete({ where: { id: item.id } });
    const data = await buildCartResponse(userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function clearCart(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const cart = await prisma.cart.findUnique({ where: { userId } });
    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    const data = await buildCartResponse(userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
