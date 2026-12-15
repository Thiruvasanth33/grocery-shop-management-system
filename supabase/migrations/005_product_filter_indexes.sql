-- ============================================================================
-- FreshLedger Grocery Shop Management System
-- Migration 005: Product Filter Indexes for Category, Subcategory, Brand & Size
-- Idempotent: Safe to run multiple times in Supabase SQL Editor
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_products_shop_subcategory
  ON public.products(shop_id, subcategory_id);

CREATE INDEX IF NOT EXISTS idx_products_shop_brand
  ON public.products(shop_id, lower(brand));

CREATE INDEX IF NOT EXISTS idx_products_shop_size_unit
  ON public.products(shop_id, unit, lower(size_quantity));
