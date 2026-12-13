-- ============================================================================
-- FreshLedger Grocery Shop Management System
-- Migration 002: Row Level Security (RLS) Helper Functions & Policies
-- Idempotent: Safe to re-run in Supabase SQL Editor
-- ============================================================================

-- Helper: Is current user an active member of p_shop_id?
CREATE OR REPLACE FUNCTION public.is_shop_member(p_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_memberships
    WHERE shop_id = p_shop_id
      AND user_id = auth.uid()
      AND is_active = true
  );
$$;

-- Helper: Is current user an active OWNER of p_shop_id?
CREATE OR REPLACE FUNCTION public.is_shop_owner(p_shop_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shop_memberships
    WHERE shop_id = p_shop_id
      AND user_id = auth.uid()
      AND role = 'owner'
      AND is_active = true
  );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subcategories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Profiles
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_self_or_shop_mate" ON public.profiles;
CREATE POLICY "profiles_select_self_or_shop_mate" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.shop_memberships m1
      JOIN public.shop_memberships m2 ON m1.shop_id = m2.shop_id
      WHERE m1.user_id = auth.uid()
        AND m2.user_id = profiles.id
        AND m1.is_active = true
    )
  );

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- Shops
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "shops_select_member" ON public.shops;
CREATE POLICY "shops_select_member" ON public.shops
  FOR SELECT TO authenticated
  USING (public.is_shop_member(id));

DROP POLICY IF EXISTS "shops_insert_owner" ON public.shops;
CREATE POLICY "shops_insert_owner" ON public.shops
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "shops_update_owner" ON public.shops;
CREATE POLICY "shops_update_owner" ON public.shops
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(id))
  WITH CHECK (public.is_shop_owner(id));

DROP POLICY IF EXISTS "shops_delete_owner" ON public.shops;
CREATE POLICY "shops_delete_owner" ON public.shops
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Shop Settings (Members can read receipt/tax config; only Owners can modify)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "shop_settings_select_member" ON public.shop_settings;
CREATE POLICY "shop_settings_select_member" ON public.shop_settings
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "shop_settings_insert_owner" ON public.shop_settings;
CREATE POLICY "shop_settings_insert_owner" ON public.shop_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "shop_settings_update_owner" ON public.shop_settings;
CREATE POLICY "shop_settings_update_owner" ON public.shop_settings
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Shop Memberships (Only owners can add/edit/remove members; workers can read own)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "memberships_select_member" ON public.shop_memberships;
CREATE POLICY "memberships_select_member" ON public.shop_memberships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "memberships_insert_owner" ON public.shop_memberships;
CREATE POLICY "memberships_insert_owner" ON public.shop_memberships
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "memberships_update_owner" ON public.shop_memberships;
CREATE POLICY "memberships_update_owner" ON public.shop_memberships
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "memberships_delete_owner" ON public.shop_memberships;
CREATE POLICY "memberships_delete_owner" ON public.shop_memberships
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id) AND user_id <> auth.uid());

-- ----------------------------------------------------------------------------
-- Categories & Subcategories (Members read; Owners write)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_select_member" ON public.categories;
CREATE POLICY "categories_select_member" ON public.categories
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "categories_insert_owner" ON public.categories;
CREATE POLICY "categories_insert_owner" ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "categories_update_owner" ON public.categories;
CREATE POLICY "categories_update_owner" ON public.categories
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "categories_delete_owner" ON public.categories;
CREATE POLICY "categories_delete_owner" ON public.categories
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "subcategories_select_member" ON public.subcategories;
CREATE POLICY "subcategories_select_member" ON public.subcategories
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "subcategories_insert_owner" ON public.subcategories;
CREATE POLICY "subcategories_insert_owner" ON public.subcategories
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "subcategories_update_owner" ON public.subcategories;
CREATE POLICY "subcategories_update_owner" ON public.subcategories
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "subcategories_delete_owner" ON public.subcategories;
CREATE POLICY "subcategories_delete_owner" ON public.subcategories
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Products & Variants (Members read; Owners write)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "products_select_member" ON public.products;
CREATE POLICY "products_select_member" ON public.products
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "products_insert_owner" ON public.products;
CREATE POLICY "products_insert_owner" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "products_update_owner" ON public.products;
CREATE POLICY "products_update_owner" ON public.products
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "products_delete_owner" ON public.products;
CREATE POLICY "products_delete_owner" ON public.products
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "variants_select_member" ON public.product_variants;
CREATE POLICY "variants_select_member" ON public.product_variants
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "variants_write_owner" ON public.product_variants;
CREATE POLICY "variants_write_owner" ON public.product_variants
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Product Costs (STRICTLY OWNER-ONLY)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "product_costs_owner_only" ON public.product_costs;
CREATE POLICY "product_costs_owner_only" ON public.product_costs
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Favourites (Per-user within their shop)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "favourites_select_own" ON public.favourites;
CREATE POLICY "favourites_select_own" ON public.favourites
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "favourites_insert_own" ON public.favourites;
CREATE POLICY "favourites_insert_own" ON public.favourites
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "favourites_delete_own" ON public.favourites;
CREATE POLICY "favourites_delete_own" ON public.favourites
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND public.is_shop_member(shop_id));

-- ----------------------------------------------------------------------------
-- Customers (Members can read/create/update; Owners can delete)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "customers_select_member" ON public.customers;
CREATE POLICY "customers_select_member" ON public.customers
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "customers_insert_member" ON public.customers;
CREATE POLICY "customers_insert_member" ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "customers_update_member" ON public.customers;
CREATE POLICY "customers_update_member" ON public.customers
  FOR UPDATE TO authenticated
  USING (public.is_shop_member(shop_id))
  WITH CHECK (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "customers_delete_owner" ON public.customers;
CREATE POLICY "customers_delete_owner" ON public.customers
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Bills & Bill Items (Members can read/insert; no arbitrary delete/edit of history)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "bills_select_member" ON public.bills;
CREATE POLICY "bills_select_member" ON public.bills
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "bills_insert_member" ON public.bills;
CREATE POLICY "bills_insert_member" ON public.bills
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(shop_id) AND cashier_id = auth.uid());

DROP POLICY IF EXISTS "bills_update_owner" ON public.bills;
CREATE POLICY "bills_update_owner" ON public.bills
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "bill_items_select_member" ON public.bill_items;
CREATE POLICY "bill_items_select_member" ON public.bill_items
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "bill_items_insert_member" ON public.bill_items;
CREATE POLICY "bill_items_insert_member" ON public.bill_items
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(shop_id));

-- ----------------------------------------------------------------------------
-- Stock Movements (Members read; writes primarily via RPCs or Owners)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "stock_movements_select_member" ON public.stock_movements;
CREATE POLICY "stock_movements_select_member" ON public.stock_movements
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "stock_movements_insert_owner" ON public.stock_movements;
CREATE POLICY "stock_movements_insert_owner" ON public.stock_movements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Suppliers, Purchases, Purchase Items, Expenses (STRICTLY OWNER-ONLY)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "suppliers_owner_only" ON public.suppliers;
CREATE POLICY "suppliers_owner_only" ON public.suppliers
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "purchases_owner_only" ON public.purchases;
CREATE POLICY "purchases_owner_only" ON public.purchases
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "purchase_items_owner_only" ON public.purchase_items;
CREATE POLICY "purchase_items_owner_only" ON public.purchase_items
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "expenses_owner_only" ON public.expenses;
CREATE POLICY "expenses_owner_only" ON public.expenses
  FOR ALL TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Returns & Return Items (Members read; writes via RPC or Owners)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "returns_select_member" ON public.returns;
CREATE POLICY "returns_select_member" ON public.returns
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "returns_insert_owner" ON public.returns;
CREATE POLICY "returns_insert_owner" ON public.returns
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "return_items_select_member" ON public.return_items;
CREATE POLICY "return_items_select_member" ON public.return_items
  FOR SELECT TO authenticated
  USING (public.is_shop_member(shop_id));

DROP POLICY IF EXISTS "return_items_insert_owner" ON public.return_items;
CREATE POLICY "return_items_insert_owner" ON public.return_items
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

-- ----------------------------------------------------------------------------
-- Audit Logs (Owners read; members can insert; NO UPDATE/DELETE for anyone)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_logs_select_owner" ON public.audit_logs;
CREATE POLICY "audit_logs_select_owner" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "audit_logs_insert_member" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_member" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(shop_id) AND user_id = auth.uid());
