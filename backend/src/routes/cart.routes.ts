import { Router } from 'express';
import {
  addToCart,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from '../controllers/cart.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { addToCartSchema, updateCartItemSchema } from '../validators/order.validator';

const router = Router();

router.use(requireAuth);
router.get('/', getCart);
router.post('/', validateBody(addToCartSchema), addToCart);
router.put('/:id', validateBody(updateCartItemSchema), updateCartItem);
router.delete('/:id', removeCartItem);
router.delete('/', clearCart);

export default router;
