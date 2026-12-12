import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { cacheDelPattern, cacheGet, cacheSet } from '../config/redis';
import { notFound, AppError } from '../utils/errors';
import { sanitizeSlug } from '../utils/sanitize';
import { getRecommendations } from '../services/recommendation.service';

export async function listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      search,
      category,
      minPrice,
      maxPrice,
      sort = 'newest',
      featured,
      bestSeller,
      page = 1,
      limit = 12,
    } = req.query as unknown as {
      search?: string;
      category?: string;
      minPrice?: number;
      maxPrice?: number;
      sort: string;
      featured?: boolean;
      bestSeller?: boolean;
      page: number;
      limit: number;
    };

    const cacheKey = `products:list:${JSON.stringify(req.query)}`;
    const cached = await cacheGet<unknown>(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const where: Prisma.ProductWhereInput = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { tags: { has: search.toLowerCase() } },
        { category: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    if (category) {
      where.category = {
        OR: [{ id: category }, { slug: category }],
      };
    }

    if (featured !== undefined) {
      where.isFeatured = featured;
    }
    if (bestSeller !== undefined) {
      where.isBestSeller = bestSeller;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {
        ...(minPrice !== undefined ? { gte: minPrice } : {}),
        ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
      };
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
    switch (sort) {
      case 'price_asc':
        orderBy = { price: 'asc' };
        break;
      case 'price_desc':
        orderBy = { price: 'desc' };
        break;
      case 'rating':
        orderBy = { averageRating: 'desc' };
        break;
      case 'bestselling':
        orderBy = { salesCount: 'desc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          inventory: { select: { sku: true, quantity: true, lowStockThreshold: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    const payload = {
      products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };

    await cacheSet(cacheKey, payload, 60);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
}

export async function searchSuggestions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length < 2) {
      res.json({ success: true, data: { suggestions: [] } });
      return;
    }

    const suggestions = await prisma.product.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { tags: { has: q.toLowerCase() } },
          { category: { name: { contains: q, mode: 'insensitive' } } },
        ],
      },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        discountPrice: true,
        images: true,
        category: { select: { name: true } },
      },
      take: 6,
      orderBy: { salesCount: 'desc' },
    });

    res.json({ success: true, data: { suggestions } });
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idOrSlug = String(req.params.id);
    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        category: true,
        inventory: true,
        reviews: {
          include: {
            user: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!product) {
      return next(notFound('Product not found'));
    }

    // Track recently viewed for authenticated users
    if (req.user) {
      await prisma.recentlyViewed
        .upsert({
          where: {
            userId_productId: { userId: req.user.id, productId: product.id },
          },
          update: { viewedAt: new Date() },
          create: { userId: req.user.id, productId: product.id },
        })
        .catch(() => undefined);
    }

    const [relatedProducts, recommendations] = await Promise.all([
      prisma.product.findMany({
        where: {
          categoryId: product.categoryId,
          id: { not: product.id },
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          inventory: { select: { quantity: true, lowStockThreshold: true } },
        },
        take: 4,
        orderBy: { salesCount: 'desc' },
      }),
      getRecommendations({ userId: req.user?.id, productId: product.id, limit: 4 }),
    ]);

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({
      success: true,
      data: {
        product,
        relatedProducts,
        recommendations,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getProductRecommendations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined;
    const limit = req.query.limit ? Math.min(Number(req.query.limit) || 6, 12) : 6;
    const recommendations = await getRecommendations({
      userId: req.user?.id,
      productId,
      limit,
    });
    res.json({ success: true, data: { products: recommendations } });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      name,
      slug,
      description,
      specifications,
      price,
      discountPrice,
      images,
      categoryId,
      isFeatured,
      isBestSeller,
      tags,
      sku,
      stockQuantity,
      lowStockThreshold,
    } = req.body;

    if (discountPrice !== undefined && discountPrice !== null && discountPrice >= price) {
      return next(new AppError('Discount price must be lower than regular price', 400, 'INVALID_DISCOUNT'));
    }

    const finalSlug = slug ? sanitizeSlug(slug) : `${sanitizeSlug(name)}-${Date.now().toString(36)}`;
    const finalSku = sku || `CH-${finalSlug.slice(0, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`;

    const product = await prisma.product.create({
      data: {
        name,
        slug: finalSlug,
        description,
        specifications,
        price,
        discountPrice: discountPrice ?? null,
        images,
        categoryId,
        isFeatured: Boolean(isFeatured),
        isBestSeller: Boolean(isBestSeller),
        tags: (tags || []).map((t: string) => t.toLowerCase()),
        inventory: {
          create: {
            sku: finalSku,
            quantity: stockQuantity ?? 0,
            lowStockThreshold: lowStockThreshold ?? 10,
          },
        },
      },
      include: {
        category: true,
        inventory: true,
      },
    });

    await cacheDelPattern('products:*');
    await cacheDelPattern('rec:*');

    res.status(201).json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id }, include: { inventory: true } });
    if (!existing) {
      return next(notFound('Product not found'));
    }

    const {
      name,
      slug,
      description,
      specifications,
      price,
      discountPrice,
      images,
      categoryId,
      isFeatured,
      isBestSeller,
      tags,
      stockQuantity,
      lowStockThreshold,
    } = req.body;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(slug !== undefined ? { slug: sanitizeSlug(slug) } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(specifications !== undefined ? { specifications } : {}),
        ...(price !== undefined ? { price } : {}),
        ...(discountPrice !== undefined ? { discountPrice } : {}),
        ...(images !== undefined ? { images } : {}),
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(isFeatured !== undefined ? { isFeatured } : {}),
        ...(isBestSeller !== undefined ? { isBestSeller } : {}),
        ...(tags !== undefined ? { tags: tags.map((t: string) => t.toLowerCase()) } : {}),
        ...(stockQuantity !== undefined || lowStockThreshold !== undefined
          ? {
              inventory: {
                update: {
                  ...(stockQuantity !== undefined ? { quantity: stockQuantity } : {}),
                  ...(lowStockThreshold !== undefined ? { lowStockThreshold } : {}),
                },
              },
            }
          : {}),
      },
      include: {
        category: true,
        inventory: true,
      },
    });

    await cacheDelPattern('products:*');
    await cacheDelPattern('rec:*');

    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return next(notFound('Product not found'));
    }

    await prisma.product.delete({ where: { id } });
    await cacheDelPattern('products:*');
    await cacheDelPattern('rec:*');

    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (err) {
    next(err);
  }
}
