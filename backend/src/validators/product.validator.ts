import { z } from 'zod';
import { sanitizeString } from '../utils/sanitize';

const cleanText = (min = 1, max = 5000) =>
  z.string().transform(sanitizeString).pipe(z.string().min(min).max(max));

export const productQuerySchema = z.object({
  search: z.string().optional().transform((v) => (v ? sanitizeString(v) : undefined)),
  category: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z
    .enum(['newest', 'price_asc', 'price_desc', 'rating', 'bestselling'])
    .optional()
    .default('newest'),
  featured: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  bestSeller: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createProductSchema = z.object({
  name: cleanText(2, 200),
  slug: z.string().min(2).max(200).optional(),
  description: cleanText(10, 5000),
  specifications: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  price: z.coerce.number().positive('Price must be positive'),
  discountPrice: z.coerce.number().positive().nullable().optional(),
  images: z.array(z.string().url('Each image must be a valid URL')).min(1, 'At least one image URL is required'),
  categoryId: z.string().min(1, 'Category is required'),
  isFeatured: z.boolean().optional().default(false),
  isBestSeller: z.boolean().optional().default(false),
  tags: z.array(z.string().transform(sanitizeString)).optional().default([]),
  sku: z.string().min(2).max(64).optional(),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(1).default(10),
});

export const updateProductSchema = createProductSchema.partial();

export const categorySchema = z.object({
  name: cleanText(2, 100),
  description: z.string().transform(sanitizeString).optional(),
  image: z.string().url().optional().or(z.literal('')),
});
