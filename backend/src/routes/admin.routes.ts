import { Router } from 'express';
import multer from 'multer';
import {
  addOrderTrackingEvent,
  createAdminCoupon,
  createOrderDispatch,
  deleteAdminCoupon,
  exportCustomersCsv,
  exportTransactionsCsv,
  getAdminAnalytics,
  getAdminCustomers,
  getAdminDashboard,
  getAdminInventory,
  getAdminOrderById,
  getAdminOrders,
  getStoreSettings,
  listAllStaffAndUsers,
  listAdminCoupons,
  listAdminPayments,
  listAdminReturns,
  listAdminReviews,
  listDispatches,
  listPerformanceSnapshots,
  markAdminAlertRead,
  processAdminRefund,
  reviewAdminReturn,
  streamAdminEvents,
  toggleAdminCoupon,
  toggleCustomerStatus,
  triggerPerformanceAudit,
  updateAdminInventory,
  updateAdminOrderStatus,
  updateDispatchStatus,
  updateOrderInternalNotes,
  updateStoreSettings,
  updateUserRole,
  uploadProductImage,
} from '../controllers/admin.controller';
import { deleteReview } from '../controllers/review.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  addTrackingEventSchema,
  assignDispatchSchema,
  createCouponSchema,
  processRefundSchema,
  reviewReturnSchema,
  runPerformanceSchema,
  storePolicySchema,
  updateDispatchStatusSchema,
  updateInventorySchema,
  updateOrderNotesSchema,
  updateOrderStatusSchema,
  updateRoleSchema,
} from '../validators/order.validator';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image uploads are allowed'));
    }
  },
});

const router = Router();

// All operational routes require authenticated staff (ADMIN, ORDER_MANAGER, or DISPATCH_MANAGER)
router.use(requireAuth, requireRole('ADMIN', 'ORDER_MANAGER', 'DISPATCH_MANAGER'));

// Shared operational overview & order viewing
router.get('/events', streamAdminEvents);
router.get('/dashboard', getAdminDashboard);
router.put('/alerts/:id/read', markAdminAlertRead);
router.get('/orders', getAdminOrders);
router.get('/orders/:id', getAdminOrderById);

// Order Processing (ADMIN & ORDER_MANAGER & DISPATCH_MANAGER with backend transition guards)
router.put('/orders/:id/status', validateBody(updateOrderStatusSchema), updateAdminOrderStatus);
router.patch('/orders/:id/status', validateBody(updateOrderStatusSchema), updateAdminOrderStatus);
router.post(
  '/orders/:id/dispatch',
  requireRole('ADMIN', 'DISPATCH_MANAGER'),
  validateBody(assignDispatchSchema),
  createOrderDispatch
);
router.put(
  '/orders/:id/notes',
  requireRole('ADMIN', 'ORDER_MANAGER'),
  validateBody(updateOrderNotesSchema),
  updateOrderInternalNotes
);

// Dispatch & Delivery Tracking (ADMIN & DISPATCH_MANAGER)
router.get('/dispatches', requireRole('ADMIN', 'DISPATCH_MANAGER', 'ORDER_MANAGER'), listDispatches);
router.post(
  '/dispatches/:orderId',
  requireRole('ADMIN', 'DISPATCH_MANAGER'),
  validateBody(assignDispatchSchema),
  createOrderDispatch
);
router.put(
  '/dispatches/:id/status',
  requireRole('ADMIN', 'DISPATCH_MANAGER'),
  validateBody(updateDispatchStatusSchema),
  updateDispatchStatus
);
router.post(
  '/tracking/:orderId',
  requireRole('ADMIN', 'DISPATCH_MANAGER'),
  validateBody(addTrackingEventSchema),
  addOrderTrackingEvent
);

// Admin-only routes
router.get('/analytics', requireRole('ADMIN'), getAdminAnalytics);
router.get('/payments', requireRole('ADMIN'), listAdminPayments);

router.get('/returns', requireRole('ADMIN'), listAdminReturns);
router.put('/returns/:id', requireRole('ADMIN'), validateBody(reviewReturnSchema), reviewAdminReturn);
router.post(
  '/returns/:id/refund',
  requireRole('ADMIN'),
  validateBody(processRefundSchema),
  processAdminRefund
);

router.get('/performance', requireRole('ADMIN'), listPerformanceSnapshots);
router.post(
  '/performance/run',
  requireRole('ADMIN'),
  validateBody(runPerformanceSchema),
  triggerPerformanceAudit
);

router.get('/customers', requireRole('ADMIN'), getAdminCustomers);
router.put('/customers/:id/status', requireRole('ADMIN'), toggleCustomerStatus);

router.get('/staff', requireRole('ADMIN'), listAllStaffAndUsers);
router.put('/staff/:id/role', requireRole('ADMIN'), validateBody(updateRoleSchema), updateUserRole);

router.get('/settings', requireRole('ADMIN'), getStoreSettings);
router.put('/settings', requireRole('ADMIN'), validateBody(storePolicySchema), updateStoreSettings);

router.get('/inventory', requireRole('ADMIN', 'ORDER_MANAGER'), getAdminInventory);
router.put(
  '/inventory/:productId',
  requireRole('ADMIN', 'ORDER_MANAGER'),
  validateBody(updateInventorySchema),
  updateAdminInventory
);

router.get('/coupons', requireRole('ADMIN'), listAdminCoupons);
router.post('/coupons', requireRole('ADMIN'), validateBody(createCouponSchema), createAdminCoupon);
router.put('/coupons/:id/toggle', requireRole('ADMIN'), toggleAdminCoupon);
router.delete('/coupons/:id', requireRole('ADMIN'), deleteAdminCoupon);

router.get('/reviews', requireRole('ADMIN'), listAdminReviews);
router.delete('/reviews/:id', requireRole('ADMIN'), deleteReview);

router.get('/export/customers.csv', requireRole('ADMIN'), exportCustomersCsv);
router.get('/export/transactions.csv', requireRole('ADMIN'), exportTransactionsCsv);

router.post('/upload', requireRole('ADMIN'), upload.single('image'), uploadProductImage);

export default router;
