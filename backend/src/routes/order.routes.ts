import { Router } from 'express';
import {
  createOrder,
  exportMyDataCsv,
  getMyOrders,
  getMyReturns,
  getOrderById,
  getOrderInvoice,
  requestReturn,
  streamCustomerEvents,
} from '../controllers/order.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createOrderSchema, createReturnSchema } from '../validators/order.validator';

const router = Router();

router.use(requireAuth);
router.get('/events', streamCustomerEvents);
router.post('/', validateBody(createOrderSchema), createOrder);
router.get('/', getMyOrders);
router.get('/returns/mine', getMyReturns);
router.get('/export/my-data.csv', exportMyDataCsv);
router.get('/:id/invoice', getOrderInvoice);
router.post('/:id/return', validateBody(createReturnSchema), requestReturn);
router.get('/:id', getOrderById);

export default router;
