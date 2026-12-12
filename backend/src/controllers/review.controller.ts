import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { AppError, forbidden, notFound } from '../utils/errors';

async function recomputeProductRating(productId: string) {
  const agg = await prisma.review.aggregate({
    where: { productId },
    _avg: { rating: true },
    _count: { rating: true },
  });

  await prisma.product.update({
    where: { id: productId },
    data: {
      averageRating: Math.round((agg._avg.rating ?? 0) * 10) / 10,
      reviewCount: agg._count.rating,
    },
  });
}

export async function createOrUpdateReview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { productId, rating, title, comment } = req.body;

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      return next(notFound('Product not found'));
    }

    const purchased = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: { userId, status: { not: 'CANCELLED' } },
      },
    });

    const review = await prisma.review.upsert({
      where: { userId_productId: { userId, productId } },
      update: {
        rating,
        title: title ?? null,
        comment,
        isVerifiedPurchase: Boolean(purchased),
      },
      create: {
        userId,
        productId,
        rating,
        title: title ?? null,
        comment,
        isVerifiedPurchase: Boolean(purchased),
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    await recomputeProductRating(productId);
    res.status(201).json({ success: true, data: { review } });
  } catch (err) {
    next(err);
  }
}

export async function getProductReviews(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const productId = String(req.params.id);
    const product = await prisma.product.findFirst({
      where: { OR: [{ id: productId }, { slug: productId }] },
      select: { id: true, averageRating: true, reviewCount: true },
    });

    if (!product) {
      return next(notFound('Product not found'));
    }

    const reviews = await prisma.review.findMany({
      where: { productId: product.id },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        averageRating: product.averageRating,
        reviewCount: product.reviewCount,
        reviews,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecentReviews(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reviews = await prisma.review.findMany({
      where: { rating: { gte: 4 } },
      include: {
        user: { select: { name: true } },
        product: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 3,
    });
    res.json({ success: true, data: { reviews } });
  } catch (err) {
    next(err);
  }
}

export async function deleteReview(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review) {
      return next(notFound('Review not found'));
    }

    if (review.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      return next(forbidden('Cannot delete another user review'));
    }

    await prisma.review.delete({ where: { id } });
    await recomputeProductRating(review.productId);

    res.json({ success: true, message: 'Review deleted' });
  } catch (err) {
    next(err);
  }
}
