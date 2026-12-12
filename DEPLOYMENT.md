# ConsumerHub Production Deployment Guide

## Recommended Stack
- **Frontend (`frontend/`)**: **Vercel** (Next.js 15 App Router)
- **Backend (`backend/`)**: **Render** or **Railway** (persistent Node.js server required for SSE streams, `argon2`, and in-memory rate limiting)
- **Database**: **Neon** or **Railway PostgreSQL** (PostgreSQL 16 + Prisma ORM)
- **Images**: **Cloudinary** (optional in dev, strongly recommended in production)
- **Redis Cache**: **Upstash Redis** (optional; omit `REDIS_URL` if not used)

---

## 1. Provision PostgreSQL (Neon or Railway)
1. Create a PostgreSQL 16 database and copy the connection string (`DATABASE_URL`).
2. Run migrations and initial seed from your local `backend/` folder against the production DB:
   ```powershell
   cd backend
   $env:DATABASE_URL="postgresql://<your-production-db-url>"
   npx prisma migrate deploy
   npm run prisma:seed
   ```
3. Immediately rotate/change the seeded staff passwords (`admin@consumerhub.in`, `ordermanager@consumerhub.in`, `dispatch@consumerhub.in`) after logging in.

---

## 2. Generate Secrets
Generate three 64-char hex keys (`SESSION_SECRET`, `CSRF_SECRET`, `ENCRYPTION_KEY`):
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 3. Deploy Backend (Render or Railway)
- **Render**: Use the root `render.yaml` Blueprint (or create a Web Service with Root Directory `backend`, Build Command `npm install --include=dev && npx prisma generate && npm run build`, Start Command `npx prisma migrate deploy && npm start`, Health Check `/api/health`).
- **Railway**: Create a service from GitHub with Root Directory `backend` (`backend/railway.json` configures build, start, and `/api/health`).
- Set environment variables from `.env.example`:
  - `NODE_ENV=production`
  - `DATABASE_URL=<postgres-url>`
  - `FRONTEND_URL=https://<your-vercel-app>`
  - `CORS_ORIGINS=https://<your-vercel-app>`
  - `SESSION_SECRET`, `CSRF_SECRET`, `ENCRYPTION_KEY`
  - `COOKIE_SECURE=true`
  - `COOKIE_SAMESITE=none` (use `lax` + `COOKIE_DOMAIN=.yourdomain.com` if both frontend and backend share a custom root domain)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - Optional: `SMTP_*`, `REDIS_URL`, `PAGESPEED_API_KEY`, `STORE_PUBLIC_URL`

---

## 4. Deploy Frontend (Vercel)
1. Import this repository in Vercel with **Root Directory** set to `frontend`.
2. Add Environment Variables:
   - `NEXT_PUBLIC_API_URL=https://<your-backend-domain>/api`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID=<your-razorpay-key-id>`
3. Deploy, then ensure `FRONTEND_URL` and `CORS_ORIGINS` on the backend match the deployed Vercel URL (without a trailing slash).

---

## 5. Configure Razorpay Webhook
In the Razorpay Dashboard, set your webhook URL to:
`https://<your-backend-domain>/api/payments/webhook`
with the exact secret configured in `RAZORPAY_WEBHOOK_SECRET`.
