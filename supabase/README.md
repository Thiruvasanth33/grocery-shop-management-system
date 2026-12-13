# Supabase Database Setup Guide

Run the SQL migration scripts in order inside your Supabase Dashboard (**SQL Editor**):

1. `supabase/migrations/001_initial_schema.sql` — Creates all 19 tables, constraints, indexes, triggers, and explicit minimum grants.
2. `supabase/migrations/002_rls_policies.sql` — Enables Row Level Security (RLS) on every table and creates shop-isolated, role-aware policies (`owner` vs `worker`).
3. `supabase/migrations/003_functions_and_rpcs.sql` — Creates atomic transactional RPCs (`create_shop_with_owner`, `create_bill_transaction`, `record_purchase_transaction`, `process_return_transaction`, `adjust_stock_transaction`, `add_shop_worker_by_email`) and enables Supabase Realtime on core tables.
4. `supabase/migrations/004_worker_invitations.sql` — Creates `shop_invitations` table, RLS policies, `invite_shop_worker` and `accept_my_pending_invitations` RPCs, and auto-accept trigger on signup.

## Required Supabase Dashboard Settings

1. **Data API**: Enabled (Settings -> Data API).
2. **Automatic API grants**: Keep disabled on newly created tables; explicit grants are handled in `001_initial_schema.sql`.
3. **Authentication URLs**: Under **Authentication -> URL Configuration**, set your Site URL and Redirect URLs (e.g. `http://localhost:5173` for local dev and your Vercel/Netlify URL for production).
4. **Never** expose `service_role` or `sb_secret_*` keys in frontend `.env` files.
