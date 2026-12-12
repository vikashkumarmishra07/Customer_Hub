import { Router } from 'express';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../controllers/category.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { categorySchema } from '../validators/product.validator';

const router = Router();

router.get('/', listCategories);
router.post('/', requireAuth, requireRole('ADMIN'), validateBody(categorySchema), createCategory);
router.put('/:id', requireAuth, requireRole('ADMIN'), validateBody(categorySchema), updateCategory);
router.delete('/:id', requireAuth, requireRole('ADMIN'), deleteCategory);

export default router;
