import { prisma } from '../config/prisma';
import { cacheGet, cacheSet } from '../config/redis';

export interface RecommendationContext {
  userId?: string;
  productId?: string;
  limit?: number;
}

/**
 * Hybrid D2C Recommendation Engine (ML-ready interface).
 * Combines:
 *  1. Category & tag similarity (when productId is given)
 *  2. User purchase history & recently viewed category affinity (when userId is given)
 *  3. Popularity (salesCount) & customer rating scores
 */
export async function getRecommendations({
  userId,
  productId,
  limit = 6,
}: RecommendationContext) {
  const cacheKey = `rec:${userId || 'anon'}:${productId || 'home'}:${limit}`;
  const cached = await cacheGet<unknown[]>(cacheKey);
  if (cached) return cached;

  const affinityCategoryIds = new Set<string>();
  const excludedProductIds = new Set<string>();

  if (productId) {
    excludedProductIds.add(productId);
    const target = await prisma.product.findUnique({
      where: { id: productId },
      select: { categoryId: true },
    });
    if (target) {
      affinityCategoryIds.add(target.categoryId);
    }
  }

  if (userId) {
    const [recentOrders, recentViews] = await Promise.all([
      prisma.orderItem.findMany({
        where: { order: { userId } },
        select: { productId: true, product: { select: { categoryId: true } } },
        take: 10,
        orderBy: { order: { createdAt: 'desc' } },
      }),
      prisma.recentlyViewed.findMany({
        where: { userId },
        select: { productId: true, product: { select: { categoryId: true } } },
        take: 8,
        orderBy: { viewedAt: 'desc' },
      }),
    ]);

    for (const item of recentOrders) {
      affinityCategoryIds.add(item.product.categoryId);
      excludedProductIds.add(item.productId);
    }
    for (const view of recentViews) {
      affinityCategoryIds.add(view.product.categoryId);
    }
  }

  const candidates = await prisma.product.findMany({
    where: {
      id: { notIn: Array.from(excludedProductIds) },
      inventory: { quantity: { gt: 0 } },
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      inventory: { select: { quantity: true, lowStockThreshold: true } },
    },
    take: 40,
    orderBy: [{ salesCount: 'desc' }, { averageRating: 'desc' }],
  });

  // Score candidates
  const scored = candidates.map((p) => {
    let score = 0;
    if (affinityCategoryIds.has(p.categoryId)) score += 50;
    if (p.isBestSeller) score += 20;
    if (p.isFeatured) score += 10;
    score += Math.min(p.salesCount * 0.4, 25);
    score += p.averageRating * 4;
    if (p.discountPrice && Number(p.discountPrice) < Number(p.price)) score += 5;
    return { product: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const results = scored.slice(0, limit).map((s) => s.product);

  await cacheSet(cacheKey, results, 90);
  return results;
}
