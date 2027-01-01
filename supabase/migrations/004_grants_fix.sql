-- =============================================================================
-- Migration: 004_grants_fix.sql
-- Ensures service_role and authenticated/anon roles have required schema,
-- table, sequence, and function privileges in public schema.
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO service_role;

-- Authenticated role permissions (protected by RLS policies)
GRANT SELECT ON public.company_settings TO anon, authenticated;
GRANT SELECT ON public.admin_roles TO authenticated;
GRANT SELECT ON public.customers TO authenticated;
GRANT SELECT ON public.points_transactions TO authenticated;
