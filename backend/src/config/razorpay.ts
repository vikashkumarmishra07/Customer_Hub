import Razorpay from 'razorpay';
import { env } from './env';

export const isRazorpayLiveTestConfigured =
  env.RAZORPAY_KEY_ID.startsWith('rzp_') &&
  !env.RAZORPAY_KEY_ID.includes('placeholder') &&
  !env.RAZORPAY_KEY_ID.includes('your_key_id') &&
  !env.RAZORPAY_KEY_SECRET.includes('placeholder') &&
  !env.RAZORPAY_KEY_SECRET.includes('your_razorpay');

export const razorpayClient = isRazorpayLiveTestConfigured
  ? new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    })
  : null;
