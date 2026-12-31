-- =============================================================================
-- Notebook Manufacturer Customer Loyalty & Scratch Card Reward Management
-- Migration: 001_initial_schema.sql
-- =============================================================================
-- NOTE: No SMS/OTP/Phone Auth required for customers.
-- Customer sessions are managed via secure HTTP-only server-side cookies.
-- Admin authentication uses Supabase Auth (email & password) + admin_roles.
-- All timestamps are stored in UTC (timestamptz) and displayed in Asia/Kolkata.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. SEQUENCES (Never generate IDs using COUNT(*))
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.customer_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.product_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.batch_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.tx_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.scratch_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE;

-- -----------------------------------------------------------------------------
-- 2. HELPER FUNCTIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. ADMIN ROLES (Protected by Supabase Auth)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT 'Administrator',
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'operator')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_admin_roles_updated_at
  BEFORE UPDATE ON public.admin_roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid()
      AND is_active = true
  );
$$;

-- -----------------------------------------------------------------------------
-- 4. COMPANY SETTINGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name text NOT NULL DEFAULT 'Apex Notebooks Pvt. Ltd.',
  tagline text NOT NULL DEFAULT 'Quality Craftsmanship. Rewarding Every Page.',
  welcome_message text NOT NULL DEFAULT 'Thank you for choosing our notebooks! Enter your mobile number to claim your scratch card reward points.',
  logo_url text,
  support_email text,
  support_phone text,
  primary_color text NOT NULL DEFAULT '#065F46',
  production_domain text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_company_settings_updated_at
  BEFORE UPDATE ON public.company_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Ensure singleton row exists
INSERT INTO public.company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. CUSTOMERS (No password, no OTP, no auth.uid dependency)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code text NOT NULL UNIQUE DEFAULT ('CUS' || lpad(nextval('public.customer_code_seq')::text, 6, '0')),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2 AND char_length(trim(full_name)) <= 120),
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  mobile text NOT NULL UNIQUE CHECK (mobile ~ '^\+91[6-9][0-9]{9}$'),
  city text NOT NULL CHECK (char_length(trim(city)) >= 2 AND char_length(trim(city)) <= 100),
  consent_accepted boolean NOT NULL DEFAULT true CHECK (consent_accepted = true),
  consent_accepted_at timestamptz NOT NULL DEFAULT now(),
  points_balance integer NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  total_points_earned integer NOT NULL DEFAULT 0 CHECK (total_points_earned >= 0),
  total_claims integer NOT NULL DEFAULT 0 CHECK (total_claims >= 0),
  last_redeemed_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_mobile ON public.customers (mobile);
CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers (lower(email));
CREATE INDEX IF NOT EXISTS idx_customers_city ON public.customers (lower(city));
CREATE INDEX IF NOT EXISTS idx_customers_created_at ON public.customers (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_customer_code ON public.customers (customer_code);

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. PRODUCTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code text NOT NULL UNIQUE DEFAULT ('PRD' || lpad(nextval('public.product_code_seq')::text, 4, '0')),
  product_name text NOT NULL CHECK (char_length(trim(product_name)) >= 2 AND char_length(trim(product_name)) <= 150),
  brand_name text NOT NULL CHECK (char_length(trim(brand_name)) >= 1 AND char_length(trim(brand_name)) <= 100),
  pages integer NOT NULL CHECK (pages > 0 AND pages <= 5000),
  notebook_size text NOT NULL CHECK (char_length(trim(notebook_size)) >= 1 AND char_length(trim(notebook_size)) <= 50),
  ruling_type text NOT NULL CHECK (ruling_type IN ('Ruled', 'Unruled', 'Single Line', 'Four Line', 'Square', 'Dot Grid', 'Interleaf')),
  mrp numeric(10, 2) NOT NULL CHECK (mrp >= 0),
  reward_points integer NOT NULL CHECK (reward_points > 0 AND reward_points <= 100000),
  image_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_is_active ON public.products (is_active);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products (created_at DESC);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. SCRATCH BATCHES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scratch_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code text NOT NULL UNIQUE DEFAULT ('BAT' || lpad(nextval('public.batch_code_seq')::text, 5, '0')),
  batch_name text NOT NULL CHECK (char_length(trim(batch_name)) >= 2 AND char_length(trim(batch_name)) <= 150),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  points_per_card integer NOT NULL CHECK (points_per_card > 0 AND points_per_card <= 100000),
  total_quantity integer NOT NULL CHECK (total_quantity > 0 AND total_quantity <= 500000),
  generated_count integer NOT NULL DEFAULT 0 CHECK (generated_count >= 0),
  redeemed_count integer NOT NULL DEFAULT 0 CHECK (redeemed_count >= 0),
  manufacturing_ref text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batches_product_id ON public.scratch_batches (product_id);
CREATE INDEX IF NOT EXISTS idx_batches_created_at ON public.scratch_batches (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_batches_status ON public.scratch_batches (status);

CREATE TRIGGER trg_scratch_batches_updated_at
  BEFORE UPDATE ON public.scratch_batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. SCRATCH CODES (No expiry date! Points snapshot preserved per code)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scratch_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_number bigint NOT NULL UNIQUE DEFAULT nextval('public.scratch_serial_seq'),
  batch_id uuid NOT NULL REFERENCES public.scratch_batches(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  code_hash text NOT NULL UNIQUE,
  code_encrypted text NOT NULL,
  code_masked text NOT NULL,
  points_snapshot integer NOT NULL CHECK (points_snapshot > 0),
  status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'REDEEMED')),
  redeemed_by_customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  redeemed_at timestamptz,
  print_count integer NOT NULL DEFAULT 0 CHECK (print_count >= 0),
  last_printed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_redeemed_consistency CHECK (
    (status = 'AVAILABLE' AND redeemed_by_customer_id IS NULL AND redeemed_at IS NULL)
    OR
    (status = 'REDEEMED' AND redeemed_by_customer_id IS NOT NULL AND redeemed_at IS NOT NULL)
  )
);

-- Core lookup indexes for fast redemption & admin filtering
CREATE INDEX IF NOT EXISTS idx_scratch_codes_batch_id ON public.scratch_codes (batch_id);
CREATE INDEX IF NOT EXISTS idx_scratch_codes_product_id ON public.scratch_codes (product_id);
CREATE INDEX IF NOT EXISTS idx_scratch_codes_status ON public.scratch_codes (status);
CREATE INDEX IF NOT EXISTS idx_scratch_codes_redeemed_customer ON public.scratch_codes (redeemed_by_customer_id) WHERE redeemed_by_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_scratch_codes_redeemed_at ON public.scratch_codes (redeemed_at DESC) WHERE redeemed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_scratch_codes_created_at ON public.scratch_codes (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scratch_codes_batch_status ON public.scratch_codes (batch_id, status);

-- -----------------------------------------------------------------------------
-- 9. POINTS TRANSACTIONS (UNIQUE scratch_code_id prevents double credit)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.points_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_code text NOT NULL UNIQUE DEFAULT ('TXN' || lpad(nextval('public.tx_code_seq')::text, 7, '0')),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  scratch_code_id uuid NOT NULL UNIQUE REFERENCES public.scratch_codes(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.scratch_batches(id) ON DELETE RESTRICT,
  masked_code text NOT NULL,
  points_credited integer NOT NULL CHECK (points_credited > 0),
  balance_before integer NOT NULL CHECK (balance_before >= 0),
  balance_after integer NOT NULL CHECK (balance_after = balance_before + points_credited),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tx_customer_id ON public.points_transactions (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_created_at ON public.points_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_product_id ON public.points_transactions (product_id);
CREATE INDEX IF NOT EXISTS idx_tx_batch_id ON public.points_transactions (batch_id);

-- -----------------------------------------------------------------------------
-- 10. GENERATION JOBS (Resumable chunked bulk generation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL UNIQUE REFERENCES public.scratch_batches(id) ON DELETE CASCADE,
  target_quantity integer NOT NULL CHECK (target_quantity > 0),
  generated_quantity integer NOT NULL DEFAULT 0 CHECK (generated_quantity >= 0),
  chunk_size integer NOT NULL DEFAULT 500 CHECK (chunk_size >= 10 AND chunk_size <= 2000),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED')),
  last_error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_generation_jobs_updated_at
  BEFORE UPDATE ON public.generation_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. PRINT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.print_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid REFERENCES public.scratch_batches(id) ON DELETE SET NULL,
  export_format text NOT NULL CHECK (export_format IN ('PDF', 'EXCEL', 'CSV', 'PRINT_SHEET', 'QR_PNG', 'QR_SVG', 'QR_PDF')),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  options jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_reprint boolean NOT NULL DEFAULT false,
  printed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  printed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_print_logs_printed_at ON public.print_logs (printed_at DESC);
CREATE INDEX IF NOT EXISTS idx_print_logs_batch_id ON public.print_logs (batch_id);

-- -----------------------------------------------------------------------------
-- 12. AUDIT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type text NOT NULL CHECK (actor_type IN ('ADMIN', 'CUSTOMER', 'SYSTEM')),
  actor_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);

-- -----------------------------------------------------------------------------
-- 13. REDEMPTION ATTEMPTS (Rate-limiting invalid code guessing)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.redemption_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.customers(id) ON DELETE CASCADE,
  ip_address text,
  outcome text NOT NULL CHECK (outcome IN ('SUCCESS', 'INVALID', 'ALREADY_REDEEMED', 'RATE_LIMITED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attempts_customer_created ON public.redemption_attempts (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_ip_created ON public.redemption_attempts (ip_address, created_at DESC);

-- -----------------------------------------------------------------------------
-- 14. ATOMIC SCRATCH CODE REDEMPTION RPC (No auth.uid() dependency)
-- -----------------------------------------------------------------------------
-- Executes inside a single transaction with row-level lock (FOR UPDATE).
-- Guarantees only one simultaneous claim succeeds.
-- Restricted strictly to service_role.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_scratch_code(
  p_customer_id uuid,
  p_code_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer public.customers%ROWTYPE;
  v_code public.scratch_codes%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_balance_before integer;
  v_balance_after integer;
  v_tx public.points_transactions%ROWTYPE;
BEGIN
  -- 1. Lock and verify customer exists and is active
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

  -- 2. Lock and verify scratch code by SHA-256 hash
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

  -- 3. Reject already redeemed code without leaking previous customer details
  IF v_code.status = 'REDEEMED' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_REDEEMED',
      'message', 'This scratch code has already been redeemed.'
    );
  END IF;

  -- 4. Fetch product info for transaction record
  SELECT * INTO v_product
  FROM public.products
  WHERE id = v_code.product_id;

  -- 5. Compute atomic balances using stored points_snapshot
  v_balance_before := v_customer.points_balance;
  v_balance_after := v_balance_before + v_code.points_snapshot;

  -- 6. Mark scratch code as redeemed
  UPDATE public.scratch_codes
  SET
    status = 'REDEEMED',
    redeemed_by_customer_id = v_customer.id,
    redeemed_at = now()
  WHERE id = v_code.id
    AND status = 'AVAILABLE';

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_REDEEMED',
      'message', 'This scratch code has already been redeemed.'
    );
  END IF;

  -- 7. Update batch redeemed counter
  UPDATE public.scratch_batches
  SET redeemed_count = redeemed_count + 1
  WHERE id = v_code.batch_id;

  -- 8. Increment customer balance & counters atomically
  UPDATE public.customers
  SET
    points_balance = v_balance_after,
    total_points_earned = total_points_earned + v_code.points_snapshot,
    total_claims = total_claims + 1,
    last_redeemed_at = now()
  WHERE id = v_customer.id;

  -- 9. Insert immutable transaction (UNIQUE scratch_code_id double-guards race conditions)
  INSERT INTO public.points_transactions (
    customer_id,
    scratch_code_id,
    product_id,
    batch_id,
    masked_code,
    points_credited,
    balance_before,
    balance_after
  ) VALUES (
    v_customer.id,
    v_code.id,
    v_code.product_id,
    v_code.batch_id,
    v_code.code_masked,
    v_code.points_snapshot,
    v_balance_before,
    v_balance_after
  )
  RETURNING * INTO v_tx;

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

-- Lock down execute permissions on redeem_scratch_code
REVOKE ALL ON FUNCTION public.redeem_scratch_code(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_scratch_code(uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.redeem_scratch_code(uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_scratch_code(uuid, text) TO service_role;

-- -----------------------------------------------------------------------------
-- 15. ADMIN DASHBOARD AGGREGATE RPC
-- -----------------------------------------------------------------------------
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
  -- Compute day/month boundaries in Asia/Kolkata (IST = UTC+05:30)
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
          pr.product_name,
          count(pt.id) AS redemptions,
          COALESCE(sum(pt.points_credited), 0) AS points
        FROM public.points_transactions pt
        JOIN public.products pr ON pr.id = pt.product_id
        WHERE pt.created_at >= v_range_start
        GROUP BY pr.id, pr.product_name
        ORDER BY redemptions DESC
        LIMIT 6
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

-- -----------------------------------------------------------------------------
-- 16. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
-- All customer API routes run on the server using service_role after verifying
-- HTTP-only signed session cookies. Admin API routes verify Supabase Auth +
-- admin_roles server-side. Direct anon/authenticated table access is locked down.

ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scratch_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scratch_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redemption_attempts ENABLE ROW LEVEL SECURITY;

-- Admin policies (for authenticated users verified in admin_roles)
CREATE POLICY admin_roles_self_read ON public.admin_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY company_settings_public_read ON public.company_settings
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY company_settings_admin_write ON public.company_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY customers_admin_all ON public.customers
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY products_admin_all ON public.products
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY scratch_batches_admin_all ON public.scratch_batches
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY scratch_codes_admin_all ON public.scratch_codes
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY points_transactions_admin_all ON public.points_transactions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY generation_jobs_admin_all ON public.generation_jobs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY print_logs_admin_all ON public.print_logs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY redemption_attempts_admin_read ON public.redemption_attempts
  FOR SELECT TO authenticated
  USING (public.is_admin());
