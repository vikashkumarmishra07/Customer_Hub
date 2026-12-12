import { Coupon, DiscountType, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';

export interface CouponEvaluation {
  coupon: Coupon;
  discountAmount: number;
}

export async function validateAndCalculateCoupon(
  rawCode: string,
  subtotal: number,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<CouponEvaluation> {
  const code = rawCode.trim().toUpperCase();
  const coupon = await db.coupon.findUnique({ where: { code } });

  if (!coupon || !coupon.isActive) {
    throw new AppError('Invalid or inactive coupon code', 400, 'INVALID_COUPON');
  }

  if (coupon.expiresAt && coupon.expiresAt < new Date()) {
    throw new AppError('This coupon has expired', 400, 'COUPON_EXPIRED');
  }

  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError('This coupon has reached its usage limit', 400, 'COUPON_LIMIT_REACHED');
  }

  if (coupon.minOrderAmount !== null && subtotal < Number(coupon.minOrderAmount)) {
    throw new AppError(
      `Minimum order amount of ₹${Number(coupon.minOrderAmount).toFixed(0)} required for this coupon`,
      400,
      'COUPON_MIN_ORDER'
    );
  }

  let discountAmount = 0;
  if (coupon.discountType === DiscountType.PERCENTAGE) {
    discountAmount = (subtotal * Number(coupon.discountValue)) / 100;
    if (coupon.maxDiscountAmount !== null) {
      discountAmount = Math.min(discountAmount, Number(coupon.maxDiscountAmount));
    }
  } else {
    discountAmount = Number(coupon.discountValue);
  }

  discountAmount = Math.min(Math.round(discountAmount * 100) / 100, subtotal);
  return { coupon, discountAmount };
}
