import { Router } from 'express';
import { createOrUpdateReview, deleteReview, getRecentReviews } from '../controllers/review.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { reviewSchema } from '../validators/order.validator';

const router = Router();

router.get('/recent', getRecentReviews);
router.post('/', requireAuth, validateBody(reviewSchema), createOrUpdateReview);
router.delete('/:id', requireAuth, deleteReview);

export default router;
