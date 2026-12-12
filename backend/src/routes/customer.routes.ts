import { Router } from 'express';
import {
  addToWishlist,
  changePassword,
  createAddress,
  deleteAddress,
  getNotifications,
  getProfile,
  getRecentlyViewed,
  getWishlist,
  listAddresses,
  markNotificationRead,
  removeFromWishlist,
  subscribeNewsletter,
  updateAddress,
  updateProfile,
  validateCoupon,
} from '../controllers/customer.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { changePasswordSchema, updateProfileSchema } from '../validators/auth.validator';
import {
  addressSchema,
  couponValidateSchema,
  newsletterSchema,
} from '../validators/order.validator';

const router = Router();

router.post('/newsletter', validateBody(newsletterSchema), subscribeNewsletter);
router.post('/coupons/validate', requireAuth, validateBody(couponValidateSchema), validateCoupon);

// Authenticated customer profile & resources
router.get('/users/profile', requireAuth, getProfile);
router.put('/users/profile', requireAuth, validateBody(updateProfileSchema), updateProfile);
router.put('/users/password', requireAuth, validateBody(changePasswordSchema), changePassword);

router.get('/addresses', requireAuth, listAddresses);
router.post('/addresses', requireAuth, validateBody(addressSchema), createAddress);
router.put('/addresses/:id', requireAuth, validateBody(addressSchema), updateAddress);
router.delete('/addresses/:id', requireAuth, deleteAddress);

router.get('/wishlist', requireAuth, getWishlist);
router.post('/wishlist', requireAuth, addToWishlist);
router.delete('/wishlist/:productId', requireAuth, removeFromWishlist);

router.get('/recently-viewed', requireAuth, getRecentlyViewed);
router.get('/notifications', requireAuth, getNotifications);
router.put('/notifications/:id/read', requireAuth, markNotificationRead);

export default router;
