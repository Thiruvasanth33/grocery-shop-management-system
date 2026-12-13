-- ============================================================================
-- FreshLedger Grocery Shop Management System
-- Migration 004: Worker Email Invitations & Access Management
-- Idempotent: Safe to run multiple times in Supabase SQL Editor
-- ============================================================================

-- 1. Shop Invitations Table
CREATE TABLE IF NOT EXISTS public.shop_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'worker' CHECK (role IN ('owner', 'worker')),
  permissions JSONB NOT NULL DEFAULT '{"can_create_bills": true, "can_view_stock": true, "can_manage_customers": true, "can_process_returns": false}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (shop_id, email)
);

CREATE INDEX IF NOT EXISTS idx_shop_invitations_email ON public.shop_invitations(lower(email));
CREATE INDEX IF NOT EXISTS idx_shop_invitations_shop_status ON public.shop_invitations(shop_id, status);

DROP TRIGGER IF EXISTS trg_shop_invitations_updated_at ON public.shop_invitations;
CREATE TRIGGER trg_shop_invitations_updated_at
  BEFORE UPDATE ON public.shop_invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shop_invitations TO authenticated;

-- 2. Enable RLS on shop_invitations
ALTER TABLE public.shop_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invitations_select_owner_or_invitee" ON public.shop_invitations;
CREATE POLICY "invitations_select_owner_or_invitee" ON public.shop_invitations
  FOR SELECT TO authenticated
  USING (
    public.is_shop_owner(shop_id)
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "invitations_insert_owner" ON public.shop_invitations;
CREATE POLICY "invitations_insert_owner" ON public.shop_invitations
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "invitations_update_owner" ON public.shop_invitations;
CREATE POLICY "invitations_update_owner" ON public.shop_invitations
  FOR UPDATE TO authenticated
  USING (public.is_shop_owner(shop_id))
  WITH CHECK (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS "invitations_delete_owner" ON public.shop_invitations;
CREATE POLICY "invitations_delete_owner" ON public.shop_invitations
  FOR DELETE TO authenticated
  USING (public.is_shop_owner(shop_id));

-- 3. Invite or Add Worker by Email (Supports both existing and new users)
CREATE OR REPLACE FUNCTION public.invite_shop_worker(
  p_shop_id UUID,
  p_email TEXT,
  p_role TEXT DEFAULT 'worker',
  p_permissions JSONB DEFAULT '{"can_create_bills": true, "can_view_stock": true, "can_manage_customers": true, "can_process_returns": false}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_target_user RECORD;
  v_membership public.shop_memberships;
  v_invitation public.shop_invitations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_shop_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only shop owners can invite or manage workers';
  END IF;

  IF v_clean_email = '' OR v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please enter a valid email address';
  END IF;

  IF p_role NOT IN ('owner', 'worker') THEN
    RAISE EXCEPTION 'Invalid role: must be owner or worker';
  END IF;

  -- Check auth.users directly so even pre-existing auth accounts without a profile row are found
  SELECT id, email, raw_user_meta_data
  INTO v_target_user
  FROM auth.users
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF v_target_user.id IS NOT NULL THEN
    -- Ensure profile row exists
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
      v_target_user.id,
      COALESCE(v_target_user.email, v_clean_email),
      COALESCE(v_target_user.raw_user_meta_data->>'full_name', split_part(v_clean_email, '@', 1))
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.shop_memberships (shop_id, user_id, role, permissions, is_active, invited_by)
    VALUES (p_shop_id, v_target_user.id, p_role, p_permissions, true, v_user_id)
    ON CONFLICT (shop_id, user_id) DO UPDATE
      SET role = EXCLUDED.role,
          permissions = EXCLUDED.permissions,
          is_active = true,
          invited_by = v_user_id
    RETURNING * INTO v_membership;

    INSERT INTO public.shop_invitations (
      shop_id, email, role, permissions, status, invited_by, accepted_by, accepted_at, expires_at
    )
    VALUES (
      p_shop_id, v_clean_email, p_role, p_permissions, 'accepted', v_user_id, v_target_user.id, now(), now() + interval '30 days'
    )
    ON CONFLICT (shop_id, email) DO UPDATE
      SET role = EXCLUDED.role,
          permissions = EXCLUDED.permissions,
          status = 'accepted',
          accepted_by = v_target_user.id,
          accepted_at = now();

    INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
    VALUES (
      p_shop_id, v_user_id, 'ADD_MEMBER', 'shop_membership', v_membership.id,
      jsonb_build_object('email', v_clean_email, 'role', p_role, 'status', 'immediate')
    );

    RETURN jsonb_build_object(
      'status', 'added',
      'email', v_clean_email,
      'membership_id', v_membership.id,
      'message', format('%s already has an account and now has %s access to your shop.', v_clean_email, p_role)
    );
  END IF;

  -- User is not registered yet: create or refresh pending invitation
  INSERT INTO public.shop_invitations (
    shop_id, email, role, permissions, status, invited_by, accepted_by, accepted_at, expires_at
  )
  VALUES (
    p_shop_id, v_clean_email, p_role, p_permissions, 'pending', v_user_id, NULL, NULL, now() + interval '30 days'
  )
  ON CONFLICT (shop_id, email) DO UPDATE
    SET role = EXCLUDED.role,
        permissions = EXCLUDED.permissions,
        status = 'pending',
        invited_by = v_user_id,
        accepted_by = NULL,
        accepted_at = NULL,
        expires_at = now() + interval '30 days'
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_shop_id, v_user_id, 'INVITE_MEMBER', 'shop_invitation', v_invitation.id,
    jsonb_build_object('email', v_clean_email, 'role', p_role, 'status', 'pending')
  );

  RETURN jsonb_build_object(
    'status', 'pending',
    'email', v_clean_email,
    'invitation_id', v_invitation.id,
    'message', format('Invitation saved for %s. They will automatically get %s access when they register or sign in.', v_clean_email, p_role)
  );
END;
$$;

-- 4. Accept Pending Invitations for Currently Logged-In User
CREATE OR REPLACE FUNCTION public.accept_my_pending_invitations()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT;
  v_inv RECORD;
  v_accepted_count INT := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_user_id;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN 0;
  END IF;

  -- Ensure profile exists
  INSERT INTO public.profiles (id, email, full_name)
  SELECT u.id, COALESCE(u.email, ''), COALESCE(u.raw_user_meta_data->>'full_name', split_part(COALESCE(u.email, ''), '@', 1))
  FROM auth.users u
  WHERE u.id = v_user_id
  ON CONFLICT (id) DO NOTHING;

  FOR v_inv IN
    SELECT *
    FROM public.shop_invitations
    WHERE lower(email) = v_email
      AND status = 'pending'
      AND expires_at > now()
  LOOP
    INSERT INTO public.shop_memberships (shop_id, user_id, role, permissions, is_active, invited_by)
    VALUES (v_inv.shop_id, v_user_id, v_inv.role, v_inv.permissions, true, v_inv.invited_by)
    ON CONFLICT (shop_id, user_id) DO UPDATE
      SET role = EXCLUDED.role,
          permissions = EXCLUDED.permissions,
          is_active = true;

    UPDATE public.shop_invitations
    SET status = 'accepted',
        accepted_by = v_user_id,
        accepted_at = now()
    WHERE id = v_inv.id;

    INSERT INTO public.audit_logs (shop_id, user_id, action, entity_type, entity_id, details)
    VALUES (
      v_inv.shop_id, v_user_id, 'ACCEPT_INVITATION', 'shop_invitation', v_inv.id,
      jsonb_build_object('email', v_email, 'role', v_inv.role)
    );

    v_accepted_count := v_accepted_count + 1;
  END LOOP;

  RETURN v_accepted_count;
END;
$$;

-- 5. Auto-accept pending invitations when a new user registers in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv RECORD;
  v_email TEXT := lower(COALESCE(NEW.email, ''));
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1))
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE
          WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name
          ELSE public.profiles.full_name
        END;

  IF v_email <> '' THEN
    FOR v_inv IN
      SELECT *
      FROM public.shop_invitations
      WHERE lower(email) = v_email
        AND status = 'pending'
        AND expires_at > now()
    LOOP
      INSERT INTO public.shop_memberships (shop_id, user_id, role, permissions, is_active, invited_by)
      VALUES (v_inv.shop_id, NEW.id, v_inv.role, v_inv.permissions, true, v_inv.invited_by)
      ON CONFLICT (shop_id, user_id) DO UPDATE
        SET role = EXCLUDED.role,
            permissions = EXCLUDED.permissions,
            is_active = true;

      UPDATE public.shop_invitations
      SET status = 'accepted',
          accepted_by = NEW.id,
          accepted_at = now()
      WHERE id = v_inv.id;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

-- 6. Enable Realtime on shop_memberships and shop_invitations
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['shop_memberships', 'shop_invitations']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END;
$$;
