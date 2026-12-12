import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { cacheDelPattern, cacheGet, cacheSet } from '../config/redis';
import { AppError, notFound } from '../utils/errors';
import { sanitizeSlug } from '../utils/sanitize';

export async function listCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cached = await cacheGet<unknown>('categories:all');
    if (cached) {
      res.json({ success: true, data: { categories: cached } });
      return;
    }

    const categories = await prisma.category.findMany({
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { name: 'asc' },
    });

    await cacheSet('categories:all', categories, 300);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, description, image } = req.body;
    const slug = sanitizeSlug(name);

    const category = await prisma.category.create({
      data: {
        name,
        slug,
        description: description || null,
        image: image || null,
      },
    });

    await cacheDelPattern('categories:*');
    res.status(201).json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { name, description, image } = req.body;

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) return next(notFound('Category not found'));

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(name ? { name, slug: sanitizeSlug(name) } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(image !== undefined ? { image: image || null } : {}),
      },
    });

    await cacheDelPattern('categories:*');
    res.json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const count = await prisma.product.count({ where: { categoryId: id } });
    if (count > 0) {
      return next(
        new AppError(
          'Cannot delete category that still has products. Reassign products first.',
          400,
          'CATEGORY_IN_USE'
        )
      );
    }

    await prisma.category.delete({ where: { id } });
    await cacheDelPattern('categories:*');
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
}
