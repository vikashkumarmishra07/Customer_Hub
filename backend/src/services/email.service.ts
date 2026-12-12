import nodemailer from 'nodemailer';
import { env } from '../config/env';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (transporter) return transporter;
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT || 587,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    return transporter;
  }
  return null;
}

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: EmailOptions): Promise<void> {
  const client = getTransporter();
  if (!client) {
    if (env.NODE_ENV !== 'test') {
      console.log(`[Email Preview] To: ${to} | Subject: ${subject}`);
    }
    return;
  }

  try {
    await client.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      html,
    });
  } catch (err) {
    console.error('Failed to send email:', err);
  }
}

export async function sendOrderConfirmationEmail(
  to: string,
  customerName: string,
  orderNumber: string,
  totalAmount: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `ConsumerHub Order Confirmed — #${orderNumber}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
        <h2 style="color: #4f46e5;">Thank you for your order, ${customerName}!</h2>
        <p>Your ConsumerHub order <strong>#${orderNumber}</strong> has been received.</p>
        <p><strong>Total Amount:</strong> ₹${totalAmount}</p>
        <p>You can track your order anytime from your CustomerHub Dashboard.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 12px; color: #64748b;">Direct-to-Consumer by ConsumerHub</p>
      </div>
    `,
  });
}

export async function sendOrderStatusEmail(
  to: string,
  customerName: string,
  orderNumber: string,
  status: string,
  trackingNumber?: string | null
): Promise<void> {
  await sendEmail({
    to,
    subject: `Order #${orderNumber} is now ${status}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
        <h2 style="color: #4f46e5;">Order Status Update</h2>
        <p>Hi ${customerName},</p>
        <p>Your order <strong>#${orderNumber}</strong> status has been updated to <strong>${status}</strong>.</p>
        ${trackingNumber ? `<p><strong>Tracking Number:</strong> ${trackingNumber}</p>` : ''}
        <p>Visit your ConsumerHub Dashboard for live tracking details.</p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: 'Reset your ConsumerHub password',
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
        <h2>Password Reset Request</h2>
        <p>Click the button below to set a new password. This link expires in 30 minutes.</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;">Reset Password</a></p>
        <p style="font-size:12px;color:#64748b;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}
