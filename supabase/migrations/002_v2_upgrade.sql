-- =============================================================================
-- Migration: 002_v2_upgrade.sql
-- Adds server-side customer_sessions, pending_claims, idempotency support,
-- extended company_settings, and atomic redeem_pending_claim() RPC.
-- Safe to run on top of 001_initial_schema.sql (idempotent).
-- =============================================================================

-- 1. Extend company_settings with branding & printing fields
ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS brand_name text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS website_name text DEFAULT 'Loyalty Rewards',
  ADD COLUMN IF NOT EXISTS success_message text DEFAULT 'Congratulations! Your reward points have been added to your account.',
  ADD COLUMN IF NOT EXISTS print_settings jsonb NOT NULL DEFAULT '{
    "layout": "A4",
    "labelWidthMm": 63.5,
    "labelHeightMm": 33.9,
    "cols": 3,
    "rows": 8,
    "marginMm": 6,
    "fontSizePt": 11,
    "showCompanyName": true,
    "showProductName": false,
    "showSerial": true,
    "showInstruction": true,
    "showPoints": false,
    "includeCommonQr": false,
    "codeOnly": false
  }'::jsonb;

-- 2. Extend products ruling_type to support new notebook types + custom values
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_ruling_type_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_ruling_type_check CHECK (char_length(trim(ruling_type)) >= 1 AND char_length(trim(ruling_type)) <= 60);

-- 3. Extend points_transactions with optional idempotency_key
ALTER TABLE public.points_transactions
  ADD COLUMN IF NOT EXISTS idempotency_key text UNIQUE;

-- 4. Server-side pending_claims table (stores validated scratch code BEFORE redemption)
CREATE TABLE IF NOT EXISTS public.pending_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  scratch_code_id uuid NOT NULL REFERENCES public.scratch_codes(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  code_masked text NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  points_snapshot integer NOT NULL CHECK (points_snapshot > 0),
  mobile_number text,
  ip_address text,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '20 minutes'),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pending_claims_token_hash ON public.pending_claims (token_hash);
CREATE INDEX IF NOT EXISTS idx_pending_claims_expires_at ON public.pending_claims (expires_at);

-- 5. Server-side customer_sessions table (revokable HTTP-only sessions)
CREATE TABLE IF NOT EXISTS public.customer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  ip_address text,
  user_agent text,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_sessions_token_hash ON public.customer_sessions (token_hash);
CREATE INDEX IF NOT EXISTS idx_customer_sessions_customer_id ON public.customer_sessions (customer_id);

-- Enable RLS on new tables (server-only via service_role)
ALTER TABLE public.pending_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY pending_claims_admin_read ON public.pending_claims
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY customer_sessions_admin_read ON public.customer_sessions
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 6. Enhanced atomic redemption RPC with idempotency & pending_claim cleanup
CREATE OR REPLACE FUNCTION public.redeem_scratch_code_atomic(
  p_customer_id uuid,
  p_code_hash text,
  p_idempotency_key text DEFAULT NULL,
  p_pending_claim_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_tx public.points_transactions%ROWTYPE;
  v_customer public.customers%ROWTYPE;
  v_code public.scratch_codes%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_balance_before integer;
  v_balance_after integer;
  v_tx public.points_transactions%ROWTYPE;
BEGIN
  -- 0. Idempotency check: safe retry returns prior result without double credit
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_tx
    FROM public.points_transactions
    WHERE idempotency_key = p_idempotency_key;

    IF FOUND THEN
      SELECT * INTO v_product FROM public.products WHERE id = v_existing_tx.product_id;
      RETURN jsonb_build_object(
        'success', true,
        'idempotent_replay', true,
        'transaction_id', v_existing_tx.transaction_code,
        'product_name', COALESCE(v_product.product_name, 'Notebook'),
        'masked_code', v_existing_tx.masked_code,
        'points_earned', v_existing_tx.points_credited,
        'previous_balance', v_existing_tx.balance_before,
        'total_balance', v_existing_tx.balance_after,
        'redeemed_at', v_existing_tx.created_at
      );
    END IF;
  END IF;

  -- 1. Lock customer row
  SELECT * INTO v_customer
  FROM public.customers
  WHERE id = p_customer_id AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'CUSTOMER_NOT_FOUND',
      'message', 'Customer account not found or inactive.'
    );
  END IF;

  -- 2. Lock scratch code row by SHA-256 hash
  SELECT * INTO v_code
  FROM public.scratch_codes
  WHERE code_hash = p_code_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_CODE',
      'message', 'Invalid scratch code. Please check and try again.'
    );
  END IF;

  -- 3. Reject already redeemed code
  IF v_code.status = 'REDEEMED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_REDEEMED',
      'message', 'This scratch code has already been redeemed.'
    );
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = v_code.product_id;

  v_balance_before := v_customer.points_balance;
  v_balance_after := v_balance_before + v_code.points_snapshot;

  -- 4. Mark code redeemed
  UPDATE public.scratch_codes
  SET
    status = 'REDEEMED',
    redeemed_by_customer_id = v_customer.id,
    redeemed_at = now()
  WHERE id = v_code.id AND status = 'AVAILABLE';

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_REDEEMED',
      'message', 'This scratch code has already been redeemed.'
    );
  END IF;

  -- 5. Update batch redeemed counter
  UPDATE public.scratch_batches
  SET redeemed_count = redeemed_count + 1
  WHERE id = v_code.batch_id;

  -- 6. Increment customer balance atomically
  UPDATE public.customers
  SET
    points_balance = v_balance_after,
    total_points_earned = total_points_earned + v_code.points_snapshot,
    total_claims = total_claims + 1,
    last_redeemed_at = now()
  WHERE id = v_customer.id;

  -- 7. Insert immutable transaction (UNIQUE scratch_code_id double-guards race conditions)
  INSERT INTO public.points_transactions (
    customer_id,
    scratch_code_id,
    product_id,
    batch_id,
    masked_code,
    points_credited,
    balance_before,
    balance_after,
    idempotency_key
  ) VALUES (
    v_customer.id,
    v_code.id,
    v_code.product_id,
    v_code.batch_id,
    v_code.code_masked,
    v_code.points_snapshot,
    v_balance_before,
    v_balance_after,
    p_idempotency_key
  )
  RETURNING * INTO v_tx;

  -- 8. Consume pending claim inside same transaction
  IF p_pending_claim_id IS NOT NULL THEN
    UPDATE public.pending_claims
    SET consumed_at = now()
    WHERE id = p_pending_claim_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_tx.transaction_code,
    'product_name', COALESCE(v_product.product_name, 'Notebook'),
    'masked_code', v_code.code_masked,
    'points_earned', v_code.points_snapshot,
    'previous_balance', v_balance_before,
    'total_balance', v_balance_after,
    'redeemed_at', v_tx.created_at
  );

EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_REDEEMED',
      'message', 'This scratch code has already been redeemed.'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_scratch_code_atomic(uuid, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_scratch_code_atomic(uuid, text, text, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.redeem_scratch_code_atomic(uuid, text, text, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_scratch_code_atomic(uuid, text, text, uuid) TO service_role;

-- 7. Today's points issued helper inside get_admin_dashboard_stats
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_start timestamptz;
  v_month_start timestamptz;
  v_range_start timestamptz;
  v_result jsonb;
BEGIN
  v_today_start := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_month_start := (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_range_start := (date_trunc('day', (now() AT TIME ZONE 'Asia/Kolkata') - make_interval(days => GREATEST(p_days - 1, 0))) AT TIME ZONE 'Asia/Kolkata');

  SELECT jsonb_build_object(
    'total_customers', (SELECT count(*) FROM public.customers),
    'total_products', (SELECT count(*) FROM public.products),
    'active_products', (SELECT count(*) FROM public.products WHERE is_active = true),
    'total_codes_generated', (SELECT count(*) FROM public.scratch_codes),
    'available_codes', (SELECT count(*) FROM public.scratch_codes WHERE status = 'AVAILABLE'),
    'redeemed_codes', (SELECT count(*) FROM public.scratch_codes WHERE status = 'REDEEMED'),
    'total_points_issued', (SELECT COALESCE(sum(points_credited), 0) FROM public.points_transactions),
    'todays_registrations', (SELECT count(*) FROM public.customers WHERE created_at >= v_today_start),
    'todays_redemptions', (SELECT count(*) FROM public.points_transactions WHERE created_at >= v_today_start),
    'todays_points_issued', (SELECT COALESCE(sum(points_credited), 0) FROM public.points_transactions WHERE created_at >= v_today_start),
    'months_redemptions', (SELECT count(*) FROM public.points_transactions WHERE created_at >= v_month_start),
    'daily_trend', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.day)
      FROM (
        SELECT
          to_char(d.day, 'YYYY-MM-DD') AS day,
          COALESCE(r.redemptions, 0) AS redemptions,
          COALESCE(r.points, 0) AS points,
          COALESCE(c.registrations, 0) AS registrations
        FROM generate_series(
          (now() AT TIME ZONE 'Asia/Kolkata')::date - (GREATEST(p_days, 1) - 1),
          (now() AT TIME ZONE 'Asia/Kolkata')::date,
          interval '1 day'
        ) AS d(day)
        LEFT JOIN (
          SELECT
            (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
            count(*) AS redemptions,
            sum(points_credited) AS points
          FROM public.points_transactions
          WHERE created_at >= v_range_start
          GROUP BY 1
        ) r ON r.day = d.day::date
        LEFT JOIN (
          SELECT
            (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
            count(*) AS registrations
          FROM public.customers
          WHERE created_at >= v_range_start
          GROUP BY 1
        ) c ON c.day = d.day::date
      ) t
    ), '[]'::jsonb),
    'top_products', COALESCE((
      SELECT jsonb_agg(row_to_json(p))
      FROM (
        SELECT
          pr.id AS product_id,
          pr.product_name,
          count(pt.id) AS redemptions,
          COALESCE(sum(pt.points_credited), 0) AS points
        FROM public.points_transactions pt
        JOIN public.products pr ON pr.id = pt.product_id
        WHERE pt.created_at >= v_range_start
        GROUP BY pr.id, pr.product_name
        ORDER BY redemptions DESC
        LIMIT 8
      ) p
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats(integer) FROM anon;
REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats(integer) TO service_role;
