-- ============================================================================
-- FreshLedger Grocery Shop Management System
-- Migration 003: Transactional RPCs & Realtime Publication
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Create Shop with Owner (Atomic onboarding)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_shop_with_owner(
  p_name TEXT,
  p_address TEXT DEFAULT '',
  p_phone TEXT DEFAULT '',
  p_gst_number TEXT DEFAULT '',
  p_currency_symbol TEXT DEFAULT '₹'
)
RETURNS public.shops
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_shop public.shops;
  v_code TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(trim(COALESCE(p_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Shop name must be at least 2 characters';
  END IF;

  -- Ensure profile exists even if trigger didn't run
  INSERT INTO public.profiles (id, email, full_name)
  SELECT u.id, COALESCE(u.email, ''), COALESCE(u.raw_user_meta_data->>'full_name', split_part(COALESCE(u.email, ''), '@', 1))
  FROM auth.users u
  WHERE u.id = v_user_id
  ON CONFLICT (id) DO NOTHING;

  v_code := upper(regexp_replace(left(trim(p_name), 4), '[^A-Za-z0-9]', '', 'g'));
  IF char_length(v_code) < 2 THEN
    v_code := 'SHOP';
  END IF;
  v_code := v_code || '-' || substr(md5(gen_random_uuid()::text), 1, 6);

  INSERT INTO public.shops (name, code, address, phone, gst_number, currency_symbol, owner_id)
  VALUES (trim(p_name), v_code, COALESCE(p_address, ''), COALESCE(p_phone, ''), COALESCE(p_gst_number, ''), COALESCE(NULLIF(trim(p_currency_symbol), ''), '₹'), v_user_id)
  RETURNING * INTO v_shop;

  INSERT INTO public.shop_memberships (shop_id, user_id, role, is_active)
  VALUES (v_shop.id, v_user_id, 'owner', true);

  INSERT INTO public.shop_settings (shop_id)
  VALUES (v_shop.id);

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (v_shop.id, v_user_id, 'CREATE_SHOP', 'shop', v_shop.id, jsonb_build_object('name', v_shop.name));

  RETURN v_shop;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Create Bill Transaction (Atomic POS Billing + Stock Deduction)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_bill_transaction(
  p_shop_id UUID,
  p_idempotency_key UUID,
  p_customer_id UUID DEFAULT NULL,
  p_customer_name TEXT DEFAULT 'Walk-in Customer',
  p_discount_amount NUMERIC DEFAULT 0,
  p_tax_amount NUMERIC DEFAULT 0,
  p_payment_method TEXT DEFAULT 'cash',
  p_notes TEXT DEFAULT '',
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS public.bills
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_bill public.bills;
  v_settings public.shop_settings;
  v_bill public.bills;
  v_bill_number TEXT;
  v_seq INT;
  v_subtotal NUMERIC(12,2) := 0;
  v_final_amount NUMERIC(12,2) := 0;
  v_item JSONB;
  v_product public.products;
  v_qty NUMERIC(12,3);
  v_unit_price NUMERIC(12,2);
  v_line_total NUMERIC(12,2);
  v_stock_after NUMERIC(12,3);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_shop_member(p_shop_id) THEN
    RAISE EXCEPTION 'Access denied: not an active member of this shop';
  END IF;

  -- Idempotency check: prevent duplicate bill submissions
  SELECT * INTO v_existing_bill
  FROM public.bills
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN v_existing_bill;
  END IF;

  IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Cannot create an empty bill';
  END IF;

  SELECT * INTO v_settings
  FROM public.shop_settings
  WHERE shop_id = p_shop_id;

  -- Generate unique sequential bill number for today
  SELECT COUNT(*) + 1 INTO v_seq
  FROM public.bills
  WHERE shop_id = p_shop_id
    AND created_at::date = CURRENT_DATE;

  v_bill_number := COALESCE(v_settings.bill_prefix, 'INV')
    || '-' || to_char(CURRENT_DATE, 'YYYYMMDD')
    || '-' || lpad(v_seq::text, 4, '0');

  -- Ensure uniqueness even under concurrent billing
  WHILE EXISTS (SELECT 1 FROM public.bills WHERE shop_id = p_shop_id AND bill_number = v_bill_number) LOOP
    v_seq := v_seq + 1;
    v_bill_number := COALESCE(v_settings.bill_prefix, 'INV')
      || '-' || to_char(CURRENT_DATE, 'YYYYMMDD')
      || '-' || lpad(v_seq::text, 4, '0');
  END LOOP;

  -- First pass: lock products, validate stock, compute subtotal
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::UUID
      AND shop_id = p_shop_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found in this shop';
    END IF;

    IF NOT COALESCE(v_settings.allow_negative_stock, false) AND v_product.available_stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%": available %, requested %',
        v_product.name, v_product.available_stock, v_qty;
    END IF;

    v_unit_price := COALESCE((v_item->>'unit_price')::NUMERIC(12,2), v_product.selling_price);
    v_line_total := round(v_qty * v_unit_price, 2);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  v_final_amount := GREATEST(0, round(v_subtotal - COALESCE(p_discount_amount, 0) + COALESCE(p_tax_amount, 0), 2));

  INSERT INTO public.bills (
    shop_id, bill_number, idempotency_key, customer_id, customer_name_snapshot,
    cashier_id, subtotal, discount_amount, tax_amount, final_amount, payment_method, notes
  )
  VALUES (
    p_shop_id, v_bill_number, p_idempotency_key, p_customer_id,
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Walk-in Customer'),
    v_user_id, v_subtotal, COALESCE(p_discount_amount, 0), COALESCE(p_tax_amount, 0),
    v_final_amount, p_payment_method, COALESCE(p_notes, '')
  )
  RETURNING * INTO v_bill;

  -- Second pass: insert bill_items, deduct stock, log stock_movements
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::UUID
      AND shop_id = p_shop_id;

    v_unit_price := COALESCE((v_item->>'unit_price')::NUMERIC(12,2), v_product.selling_price);
    v_line_total := round(v_qty * v_unit_price, 2);
    v_stock_after := v_product.available_stock - v_qty;

    INSERT INTO public.bill_items (
      shop_id, bill_id, product_id, product_name_snapshot, unit_snapshot,
      quantity, unit_price, line_total
    )
    VALUES (
      p_shop_id, v_bill.id, v_product.id, v_product.name, v_product.unit,
      v_qty, v_unit_price, v_line_total
    );

    UPDATE public.products
    SET available_stock = v_stock_after
    WHERE id = v_product.id;

    INSERT INTO public.stock_movements (
      shop_id, product_id, movement_type, quantity_change,
      stock_before, stock_after, reference_id, reason, created_by
    )
    VALUES (
      p_shop_id, v_product.id, 'sale', -v_qty,
      v_product.available_stock, v_stock_after, v_bill.id,
      'Bill ' || v_bill.bill_number, v_user_id
    );
  END LOOP;

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'CREATE_BILL', 'bill', v_bill.id,
    jsonb_build_object('bill_number', v_bill.bill_number, 'final_amount', v_bill.final_amount, 'payment_method', v_bill.payment_method)
  );

  RETURN v_bill;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Record Purchase Transaction (Owner-Only, Increases Stock)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_purchase_transaction(
  p_shop_id UUID,
  p_supplier_id UUID,
  p_purchase_date DATE,
  p_invoice_number TEXT DEFAULT '',
  p_paid_amount NUMERIC DEFAULT 0,
  p_payment_status TEXT DEFAULT 'paid',
  p_notes TEXT DEFAULT '',
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS public.purchases
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_purchase public.purchases;
  v_total_amount NUMERIC(12,2) := 0;
  v_item JSONB;
  v_product public.products;
  v_qty NUMERIC(12,3);
  v_cost NUMERIC(12,2);
  v_line_total NUMERIC(12,2);
  v_stock_after NUMERIC(12,3);
  v_pending_add NUMERIC(12,2);
BEGIN
  IF NOT public.is_shop_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only shop owners can record purchases';
  END IF;

  IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Purchase must include at least one item';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_cost := (v_item->>'purchase_price')::NUMERIC(12,2);
    IF v_qty <= 0 OR v_cost < 0 THEN
      RAISE EXCEPTION 'Invalid quantity or purchase price';
    END IF;
    v_total_amount := v_total_amount + round(v_qty * v_cost, 2);
  END LOOP;

  INSERT INTO public.purchases (
    shop_id, supplier_id, purchase_date, invoice_number,
    total_amount, paid_amount, payment_status, notes, created_by
  )
  VALUES (
    p_shop_id, p_supplier_id, COALESCE(p_purchase_date, CURRENT_DATE), COALESCE(p_invoice_number, ''),
    v_total_amount, COALESCE(p_paid_amount, 0), p_payment_status, COALESCE(p_notes, ''), v_user_id
  )
  RETURNING * INTO v_purchase;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_cost := (v_item->>'purchase_price')::NUMERIC(12,2);
    v_line_total := round(v_qty * v_cost, 2);

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::UUID
      AND shop_id = p_shop_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found in this shop';
    END IF;

    v_stock_after := v_product.available_stock + v_qty;

    INSERT INTO public.purchase_items (
      shop_id, purchase_id, product_id, quantity, purchase_price, line_total
    )
    VALUES (
      p_shop_id, v_purchase.id, v_product.id, v_qty, v_cost, v_line_total
    );

    UPDATE public.products
    SET available_stock = v_stock_after
    WHERE id = v_product.id;

    INSERT INTO public.product_costs (shop_id, product_id, purchase_price)
    VALUES (p_shop_id, v_product.id, v_cost)
    ON CONFLICT (product_id) DO UPDATE
      SET purchase_price = EXCLUDED.purchase_price;

    INSERT INTO public.stock_movements (
      shop_id, product_id, movement_type, quantity_change,
      stock_before, stock_after, reference_id, reason, created_by
    )
    VALUES (
      p_shop_id, v_product.id, 'purchase', v_qty,
      v_product.available_stock, v_stock_after, v_purchase.id,
      'Purchase ' || COALESCE(NULLIF(p_invoice_number, ''), v_purchase.id::text), v_user_id
    );
  END LOOP;

  v_pending_add := GREATEST(0, v_total_amount - COALESCE(p_paid_amount, 0));
  IF v_pending_add > 0 THEN
    UPDATE public.suppliers
    SET pending_balance = pending_balance + v_pending_add
    WHERE id = p_supplier_id AND shop_id = p_shop_id;
  END IF;

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'RECORD_PURCHASE', 'purchase', v_purchase.id,
    jsonb_build_object('total_amount', v_total_amount, 'payment_status', p_payment_status)
  );

  RETURN v_purchase;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Process Return Transaction (Prevents Over-Returns, Conditional Restock)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_return_transaction(
  p_shop_id UUID,
  p_bill_id UUID,
  p_reason TEXT DEFAULT '',
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS public.returns
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_bill public.bills;
  v_return public.returns;
  v_return_number TEXT;
  v_seq INT;
  v_total_refund NUMERIC(12,2) := 0;
  v_item JSONB;
  v_bill_item public.bill_items;
  v_already_returned NUMERIC(12,3);
  v_qty NUMERIC(12,3);
  v_refund NUMERIC(12,2);
  v_condition TEXT;
  v_product public.products;
  v_stock_after NUMERIC(12,3);
BEGIN
  IF NOT public.is_shop_owner(p_shop_id) THEN
    -- Check if worker has explicit return permission
    IF NOT EXISTS (
      SELECT 1 FROM public.shop_memberships
      WHERE shop_id = p_shop_id AND user_id = v_user_id AND is_active = true
        AND COALESCE((permissions->>'can_process_returns')::boolean, false) = true
    ) THEN
      RAISE EXCEPTION 'Not authorized to process returns';
    END IF;
  END IF;

  SELECT * INTO v_bill FROM public.bills WHERE id = p_bill_id AND shop_id = p_shop_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original bill not found';
  END IF;

  IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Return must include at least one item';
  END IF;

  SELECT COUNT(*) + 1 INTO v_seq
  FROM public.returns
  WHERE shop_id = p_shop_id AND created_at::date = CURRENT_DATE;
  v_return_number := 'RET-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_refund := COALESCE((v_item->>'refund_amount')::NUMERIC(12,2), 0);

    SELECT * INTO v_bill_item
    FROM public.bill_items
    WHERE id = (v_item->>'bill_item_id')::UUID
      AND bill_id = p_bill_id
      AND shop_id = p_shop_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Bill item not found';
    END IF;

    SELECT COALESCE(SUM(quantity), 0) INTO v_already_returned
    FROM public.return_items
    WHERE bill_item_id = v_bill_item.id;

    IF v_qty <= 0 OR (v_already_returned + v_qty) > v_bill_item.quantity THEN
      RAISE EXCEPTION 'Return quantity exceeds remaining returnable quantity for "%"', v_bill_item.product_name_snapshot;
    END IF;

    v_total_refund := v_total_refund + v_refund;
  END LOOP;

  INSERT INTO public.returns (shop_id, bill_id, return_number, total_refund, reason, processed_by)
  VALUES (p_shop_id, p_bill_id, v_return_number, v_total_refund, COALESCE(p_reason, ''), v_user_id)
  RETURNING * INTO v_return;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    v_refund := COALESCE((v_item->>'refund_amount')::NUMERIC(12,2), 0);
    v_condition := COALESCE(v_item->>'condition', 'resellable');

    SELECT * INTO v_bill_item FROM public.bill_items WHERE id = (v_item->>'bill_item_id')::UUID;

    INSERT INTO public.return_items (
      shop_id, return_id, bill_item_id, product_id, quantity, refund_amount, condition
    )
    VALUES (
      p_shop_id, v_return.id, v_bill_item.id, v_bill_item.product_id, v_qty, v_refund, v_condition
    );

    IF v_condition = 'resellable' AND v_bill_item.product_id IS NOT NULL THEN
      SELECT * INTO v_product FROM public.products WHERE id = v_bill_item.product_id FOR UPDATE;
      IF FOUND THEN
        v_stock_after := v_product.available_stock + v_qty;
        UPDATE public.products SET available_stock = v_stock_after WHERE id = v_product.id;

        INSERT INTO public.stock_movements (
          shop_id, product_id, movement_type, quantity_change,
          stock_before, stock_after, reference_id, reason, created_by
        )
        VALUES (
          p_shop_id, v_product.id, 'return', v_qty,
          v_product.available_stock, v_stock_after, v_return.id,
          'Return ' || v_return.return_number, v_user_id
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.bills
  SET payment_status = CASE WHEN v_total_refund >= v_bill.final_amount THEN 'refunded' ELSE 'partial_refund' END
  WHERE id = p_bill_id;

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'PROCESS_RETURN', 'return', v_return.id,
    jsonb_build_object('return_number', v_return.return_number, 'total_refund', v_total_refund)
  );

  RETURN v_return;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Adjust Stock Transaction (Owner-Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_stock_transaction(
  p_shop_id UUID,
  p_product_id UUID,
  p_quantity_change NUMERIC,
  p_reason TEXT DEFAULT 'Manual stock adjustment'
)
RETURNS public.products
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_product public.products;
  v_stock_after NUMERIC(12,3);
BEGIN
  IF NOT public.is_shop_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only shop owners can manually adjust stock';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = p_product_id AND shop_id = p_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  v_stock_after := v_product.available_stock + p_quantity_change;

  UPDATE public.products
  SET available_stock = v_stock_after
  WHERE id = v_product.id
  RETURNING * INTO v_product;

  INSERT INTO public.stock_movements (
    shop_id, product_id, movement_type, quantity_change,
    stock_before, stock_after, reason, created_by
  )
  VALUES (
    p_shop_id, v_product.id, 'adjustment', p_quantity_change,
    v_product.available_stock - p_quantity_change, v_stock_after,
    COALESCE(NULLIF(trim(p_reason), ''), 'Manual stock adjustment'), v_user_id
  );

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'ADJUST_STOCK', 'product', v_product.id,
    jsonb_build_object('change', p_quantity_change, 'new_stock', v_stock_after, 'reason', p_reason)
  );

  RETURN v_product;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Add Shop Worker by Email (Owner-Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_shop_worker_by_email(
  p_shop_id UUID,
  p_email TEXT,
  p_role TEXT DEFAULT 'worker',
  p_permissions JSONB DEFAULT '{"can_create_bills": true, "can_view_stock": true, "can_manage_customers": true, "can_process_returns": false}'::jsonb
)
RETURNS public.shop_memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_target_user UUID;
  v_membership public.shop_memberships;
BEGIN
  IF NOT public.is_shop_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only shop owners can add workers';
  END IF;

  IF p_role NOT IN ('owner', 'worker') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  SELECT id INTO v_target_user
  FROM public.profiles
  WHERE lower(email) = lower(trim(p_email))
  LIMIT 1;

  IF v_target_user IS NULL THEN
    RAISE EXCEPTION 'No registered user found with email "%". Ask them to sign up first.', p_email;
  END IF;

  INSERT INTO public.shop_memberships (shop_id, user_id, role, permissions, is_active, invited_by)
  VALUES (p_shop_id, v_target_user, p_role, p_permissions, true, v_user_id)
  ON CONFLICT (shop_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        permissions = EXCLUDED.permissions,
        is_active = true
  RETURNING * INTO v_membership;

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'ADD_MEMBER', 'shop_membership', v_membership.id,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role)
  );

  RETURN v_membership;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Realtime Publication Setup
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'products', 'categories', 'subcategories', 'bills',
    'stock_movements', 'favourites', 'shop_settings'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END;
$$;
