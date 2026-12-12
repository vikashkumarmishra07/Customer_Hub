# ConsumerHub — Direct-to-Consumer (D2C) E-Commerce Platform

ConsumerHub is a full-stack Direct-to-Consumer (D2C) e-commerce platform built with Next.js (React + TypeScript + Tailwind CSS), Node.js + Express.js (TypeScript), Prisma ORM, and PostgreSQL.

## Architecture & Key Features

- **Frontend (`frontend/`)**: Next.js App Router, TypeScript, Tailwind CSS, Lucide React icons, responsive mobile/tablet/desktop layouts, loading skeletons, smart debounced search, product comparison, wishlist, recently viewed tracker, AI-powered recommendations, Razorpay test-mode checkout, customer dashboard, and separate Admin Portal.
- **Backend (`backend/`)**: REST API with Express.js, Zod input validation & sanitization, Prisma ORM with atomic database transactions for order creation & inventory updates, Argon2id password hashing, HTTP-only session cookies, CSRF double-submit token protection, AES-256-GCM encryption for sensitive stored fields (phone numbers & payment metadata), rate limiting, Helmet security headers, Razorpay backend order & HMAC-SHA256 signature/webhook verification, Cloudinary image uploads, Nodemailer notifications, and optional Redis caching.
- **Database (`backend/prisma/schema.prisma`)**: PostgreSQL schema with `User`, `Session`, `PasswordResetToken`, `Category`, `Product`, `Inventory`, `Cart`, `CartItem`, `Address`, `Coupon`, `Order`, `OrderItem`, `Payment`, `Review`, `Wishlist`, `RecentlyViewed`, `Notification`, and `NewsletterSubscriber`.

---

## Project Structure

```text
ConsumerHub/
  frontend/
    app/            # Next.js App Router pages (Home, Products, Cart, Checkout, Auth, Dashboard, Admin)
    components/     # Reusable UI components (Navbar, Footer, ProductCard, RazorpayCheckoutModal, Skeletons)
    hooks/          # Auth, Cart, Wishlist/Compare/Toast contexts
    services/       # API client with automatic CSRF & credential handling
    types/          # Shared TypeScript interfaces
    public/
  backend/
    src/
      config/       # Env validation, Prisma client, Redis, Cloudinary, Razorpay
      controllers/  # Route handlers for Auth, Products, Categories, Cart, Orders, Payments, Reviews, Admin
      middleware/   # Auth, RBAC, CSRF, Rate Limiting, Zod validation, Error handling
      routes/       # Express REST API routers
      services/     # Order transactions, Coupon engine, AI Recommendation engine, Email service
      utils/        # Argon2id, AES-256-GCM, HMAC-SHA256, XSS sanitization
    prisma/
      schema.prisma
      seed.ts
  docker-compose.yml
  .env.example
  README.md
```

---

## Windows PowerShell Setup Instructions

### 1. Start PostgreSQL & Redis (Option A: Docker Desktop)

If you have Docker Desktop running, start PostgreSQL 16 and Redis 7 from the project root:

```powershell
docker compose up -d
```

> **Option B (Local PostgreSQL)**: Create a PostgreSQL database named `consumerhub` and update `DATABASE_URL` in `backend\.env`.

### 2. Configure Environment Variables

Copy `.env.example` into `backend\.env` and `frontend\.env.local`:

```powershell
Copy-Item .env.example backend\.env
```

Edit `backend\.env` with your PostgreSQL `DATABASE_URL`, strong 64-char hex keys for `SESSION_SECRET`, `CSRF_SECRET`, `ENCRYPTION_KEY`, and optional Razorpay/Cloudinary/SMTP/Redis credentials.

In `frontend\.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_your_key_id
```

### 3. Install Dependencies

```powershell
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ..\frontend
npm install
```

### 4. Run Prisma Migrations & Seed Data

From the `backend` folder:

```powershell
cd backend
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
```

### 5. Start the Backend & Frontend Servers

Open two PowerShell terminals:

**Terminal 1 — Backend API (`http://localhost:5000`)**:
```powershell
cd backend
npm run dev
```

**Terminal 2 — Frontend App (`http://localhost:3000`)**:
```powershell
cd frontend
npm run dev
```

---

## Demo Accounts (Seeded)

| Role | Email | Password | Portal |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@consumerhub.in` | `Admin@123` | `http://localhost:3000/admin/login` |
| **Customer** | `customer@consumerhub.in` | `Customer@123` | `http://localhost:3000/login` |

### Seeded Test Coupons
- `WELCOME15` — 15% off orders above ₹999 (max ₹1,500)
- `SAVE500` — Flat ₹500 off orders above ₹3,999

---

## Security Practices Implemented

1. **Passwords**: Hashed exclusively with **Argon2id** (`memoryCost: 65536`, `timeCost: 3`). Plain-text passwords are never stored.
2. **Sessions & Cookies**: Opaque cryptographic session tokens hashed via HMAC-SHA256 in PostgreSQL `Session` table, transmitted via **HTTP-only, SameSite=Lax** cookies (`Secure` in production).
3. **AES-256-GCM Encryption**: Sensitive phone numbers and payment verification metadata are encrypted at rest using authenticated AES-256-GCM (`iv:authTag:ciphertext`).
4. **CSRF Protection**: Double-submit HMAC-signed CSRF token (`ch_csrf` cookie + `X-CSRF-Token` header) plus Origin validation on all state-changing routes.
5. **Razorpay Verification**: Payment orders are created on the backend; payment success and webhooks are cryptographically verified using HMAC-SHA256 before updating order status. Card numbers and CVVs are never collected or stored.
6. **Input Validation & Rate Limiting**: Strict Zod schemas with HTML/script sanitization and `express-rate-limit` on API, auth, and payment routes.
