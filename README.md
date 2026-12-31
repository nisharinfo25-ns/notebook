# Notebook Manufacturer — Customer Loyalty & Scratch Card Reward Management

Production-ready web application built with **Next.js (TypeScript)**, **Tailwind CSS**, **Lucide React**, and **Supabase (PostgreSQL + Auth)**.

- **One permanent common QR code** printed on all notebooks → points directly to `/claim`.
- **Unique 12-character scratch code** per notebook (no expiry, globally single-use).
- **Direct mobile-number customer access** (no SMS, no OTP, no customer password). Server-side signed HTTP-only cookies manage customer sessions securely.
- **Protected Admin Portal** at `/admin/login` using Supabase Email/Password Auth + `admin_roles` verification.

---

## 1. Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit `.env.local`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://afqmpmjgbgmmbavpgoig.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
NEXT_PUBLIC_SITE_URL=https://rewards.yourdomain.com
SCRATCH_CODE_ENCRYPTION_KEY=64_hex_chars_from_openssl_rand_hex_32
SESSION_SECRET=64_hex_chars_from_openssl_rand_hex_32
```

Generate strong secrets locally with Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 2. Supabase Database Setup

1. Open your Supabase project (`https://afqmpmjgbgmmbavpgoig.supabase.co`).
2. Go to **SQL Editor** → **New Query**.
3. Run the entire contents of `supabase/migrations/001_initial_schema.sql`.
4. (Optional) Run `supabase/seed.sql` to populate sample notebook products (80, 120, 160, 192, 240 pages).

What the migration sets up:
- Tables: `customers`, `admin_roles`, `products`, `scratch_batches`, `scratch_codes`, `points_transactions`, `generation_jobs`, `print_logs`, `audit_logs`, `company_settings`, `redemption_attempts`.
- PostgreSQL sequences for `CUS000001`, `PRD0001`, `BAT00001`, `TXN0000001`, and scratch serial numbers.
- Atomic single-transaction RPC `redeem_scratch_code(p_customer_id, p_code_hash)` with `FOR UPDATE` row locking and unique constraint protection against race conditions.
- Aggregate RPC `get_admin_dashboard_stats(p_days)` with IST (`Asia/Kolkata`) day/month boundaries.
- Row Level Security enabled on all tables. RPC execution restricted strictly to `service_role`.

---

## 3. Create Your First Admin Account

Public admin registration is disabled. To create an admin user:

1. In Supabase Dashboard, go to **Authentication → Users → Add User**.
2. Create an account with your admin email and a strong password (check **Auto Confirm User**).
3. Copy the newly created user's **UUID**.
4. In **SQL Editor**, run:

```sql
INSERT INTO public.admin_roles (user_id, email, full_name, role)
VALUES ('<PASTED-USER-UUID>', 'admin@yourcompany.com', 'Factory Admin', 'super_admin');
```

5. Sign in at `/admin/login`.

---

## 4. Deploy to Vercel

1. Push this repository to GitHub: `https://github.com/nisharinfo25-ns/notebook.git`.
2. Import the repository in **Vercel**.
3. Add all environment variables from `.env.example` in **Project Settings → Environment Variables**.
   - Keep `SUPABASE_SERVICE_ROLE_KEY`, `SCRATCH_CODE_ENCRYPTION_KEY`, and `SESSION_SECRET` server-only (never prefix with `NEXT_PUBLIC_`).
4. Set `NEXT_PUBLIC_SITE_URL` to your stable production domain before printing the common QR code.
5. Deploy!

---

## 5. Key Routes

### Customer Portal
- `/claim` — Clean landing page (logo, company name, welcome message, mobile number input, Continue button).
- `/register` — New customer registration (auto-populated read-only mobile number, Full Name, Email, City, Consent).
- `/redeem` — Scratch code entry, live balance display, and instant success confirmation.
- `/history` — Paginated customer points & transaction history.

### Admin Portal
- `/admin/login` — Secure email/password login.
- `/admin/dashboard` — Real-time KPIs, trend & product charts, recent registrations & redemptions.
- `/admin/products` — Create/edit notebook products & default reward points.
- `/admin/generate-codes` — Resumable chunked bulk code generator (100 to 100,000+ codes).
- `/admin/batches` — Batch history, resume incomplete jobs, PDF / Excel / CSV / printable sticker sheet exports.
- `/admin/scratch-codes` — Masked inventory table with status, serial, and date filters.
- `/admin/customers` & `/admin/customers/[id]` — Search, city filter, Excel export, and full points history.
- `/admin/transactions` — Paginated ledger & Excel export.
- `/admin/qr-code` — Permanent common QR code generator (PNG, SVG, PDF, Print).
- `/admin/reports` — Batch summary report, print/reprint logs, and audit logs.
- `/admin/settings` — Company branding, welcome message, logo URL, and production domain.

---

## 6. Local Development & Verification

```bash
npm install
npm run typecheck
npm run build
npm run start
```
