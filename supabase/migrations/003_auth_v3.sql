-- =============================================================================
-- Migration: 003_auth_v3.sql
-- Links customers to Supabase Auth (auth.users) for email+password login,
-- enforces unique email, and adds customer RLS policies.
-- =============================================================================

-- 1. Link customers to auth.users (nullable to preserve existing records)
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_customers_auth_user_id ON public.customers (auth_user_id);

-- 2. Enforce unique email (case-insensitive) if no duplicates exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'uq_customers_email_lower'
  ) THEN
    CREATE UNIQUE INDEX uq_customers_email_lower ON public.customers (lower(email));
  END IF;
END $$;

-- 3. Customer RLS policies (authenticated customer can read only their own row)
DROP POLICY IF EXISTS customers_self_read ON public.customers;
CREATE POLICY customers_self_read ON public.customers
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS points_transactions_self_read ON public.points_transactions;
CREATE POLICY points_transactions_self_read ON public.points_transactions
  FOR SELECT TO authenticated
  USING (
    customer_id IN (
      SELECT id FROM public.customers WHERE auth_user_id = auth.uid()
    )
  );
