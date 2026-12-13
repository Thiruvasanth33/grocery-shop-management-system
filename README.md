# FreshLedger — Grocery Shop Management System

A complete, multi-tenant **Grocery Shop Management System & Point of Sale (POS)** built with **React, TypeScript, Vite, Tailwind CSS, Lucide Icons, PostgreSQL, and Supabase**.

Each grocery shop operates in strict isolation using PostgreSQL Row Level Security (RLS), supporting multiple independent shops, owner and worker roles, real-time inventory sync, POS billing with A4/80mm/58mm printing, and financial analytics.

---

## Features

- **Multi-Shop Isolation**: Independent shops with strict Row Level Security (`shop_id` isolation at the database level).
- **Role-Based Access Control (Owner & Worker)**:
  - **Owners**: Full shop management, product/category CRUD, purchase prices, suppliers, purchases, expenses, profit reports, worker management, audit logs, and shop settings.
  - **Workers**: Product catalog (without purchase cost visibility), POS billing, bill history, customer management, and optional return processing.
- **Home Dashboard**: Live KPIs (total products, categories, stock units, low-stock & out-of-stock alerts, today's sales, total bills, recent transactions, daily/weekly/monthly/yearly summaries).
- **Product & Category Management**: Clean text-based catalog (no product images), variants, units (`kg`, `g`, `litre`, `ml`, `packet`, `piece`, `box`, `dozen`), stock adjustments, CSV import (with validation and duplicate protection) & CSV export.
- **POS Billing & Printing**: Fast cart billing, walk-in or saved customers, discounts, configurable tax, Cash/UPI/Card/Other payments, idempotency keys to prevent duplicate bills, atomic stock deduction, and **A4 / 80 mm / 58 mm** thermal receipt printing & PDF export.
- **Global & Voice Search**: Search products, categories, bills, customers, and suppliers with **Web Speech API** voice recognition in **English (`en-IN`)** and **Tamil (`ta-IN`)**.
- **Inventory, Suppliers, Purchases, Expenses & Returns**: Complete stock movement ledger, supplier pending balances, restock purchases, operating expenses, and quantity-validated returns/refunds.
- **Realtime & PWA**: Live updates across devices via Supabase Realtime, offline status detection, and Progressive Web App installability.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Backend**: Supabase (PostgreSQL, Auth, Realtime, Row Level Security)
- **Testing & CI**: Vitest, ESLint, TypeScript, GitHub Actions

---

## Installation & Local Development

1. **Clone the repository**:
   ```bash
   git clone <YOUR_GITHUB_REPOSITORY_URL>
   cd grocery-shop-management-system
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your Supabase project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   ```
   > **Security Note**: Never put `service_role` or `sb_secret_*` keys or database passwords in `.env` or frontend code.

4. **Start the development server**:
   ```bash
   npm run dev
   ```

---

## Supabase & SQL Migration Setup

Run the three SQL files in `supabase/migrations/` in order inside your **Supabase Dashboard &rarr; SQL Editor**:

1. `supabase/migrations/001_initial_schema.sql` — Creates all 19 tables, constraints, indexes, triggers, and explicit minimum grants.
2. `supabase/migrations/002_rls_policies.sql` — Enables RLS on all tables and enforces shop isolation and owner/worker role boundaries (including keeping `product_costs`, `suppliers`, `purchases`, `expenses`, and `audit_logs` strictly owner-only).
3. `supabase/migrations/003_functions_and_rpcs.sql` — Creates transactional RPCs (`create_shop_with_owner`, `create_bill_transaction`, `record_purchase_transaction`, `process_return_transaction`, `adjust_stock_transaction`, `add_shop_worker_by_email`) and enables Supabase Realtime.

### Supabase Dashboard Settings

- **Data API**: Ensure Data API is enabled.
- **Automatic Grants**: Keep automatic API grants disabled for newly created tables.
- **Auth URLs**: Under **Authentication &rarr; URL Configuration**, add `http://localhost:5173` and your production deployment URL to **Site URL** and **Redirect URLs**.

---

## Testing & Verification

```bash
# TypeScript check + production build
npm run build

# ESLint
npm run lint

# Unit tests
npm test
```

---

## Deployment (Vercel / Netlify Free Tier)

Both `vercel.json` and `netlify.toml` are pre-configured for SPA routing.

1. Connect your private GitHub repository to **Vercel** or **Netlify**.
2. Set the build command to `npm run build` and output directory to `dist`.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the hosting dashboard.
4. Add your deployed URL to Supabase **Authentication &rarr; URL Configuration**.

---

## Backup & Data Recovery

> **Important**: Supabase Free Plan does not include automatic daily backups.

1. **Application CSV Exports**: Export Products, Categories, Bills, and Financial Reports regularly from the UI.
2. **PostgreSQL Database Dump** (store backup files outside this Git repository):
   ```bash
   supabase db dump --db-url "postgresql://postgres:[DB_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres" -f backup-YYYY-MM-DD.sql
   ```
3. **Restore Backup**:
   ```bash
   psql "postgresql://postgres:[DB_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres" -f backup-YYYY-MM-DD.sql
   ```
4. **Verify Restoration**: Test restoration on a separate staging project or local Supabase instance (`supabase start`) and verify row counts and RLS policies.
