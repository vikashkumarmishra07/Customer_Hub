import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  getProductById,
  getProductRecommendations,
  listProducts,
  searchSuggestions,
  updateProduct,
} from '../controllers/product.controller';
import { getProductReviews } from '../controllers/review.controller';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import {
  createProductSchema,
  productQuerySchema,
  updateProductSchema,
} from '../validators/product.validator';

const router = Router();

router.get('/', validateQuery(productQuerySchema), listProducts);
router.get('/search/suggestions', searchSuggestions);
router.get('/recommendations', optionalAuth, getProductRecommendations);
router.get('/:id/reviews', getProductReviews);
router.get('/:id', optionalAuth, getProductById);

router.post('/', requireAuth, requireRole('ADMIN'), validateBody(createProductSchema), createProduct);
router.put('/:id', requireAuth, requireRole('ADMIN'), validateBody(updateProductSchema), updateProduct);
router.delete('/:id', requireAuth, requireRole('ADMIN'), deleteProduct);

export default router;
