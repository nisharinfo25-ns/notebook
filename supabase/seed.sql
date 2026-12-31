-- =============================================================================
-- Optional Seed Data for Products & Company Settings
-- Run after 001_initial_schema.sql
-- =============================================================================

INSERT INTO public.products (product_name, brand_name, pages, notebook_size, ruling_type, mrp, reward_points, is_active)
VALUES
  ('Classic 80 Pages Notebook', 'Apex', 80, 'A5', 'Ruled', 35.00, 5, true),
  ('Scholar 120 Pages Notebook', 'Apex', 120, 'A4', 'Single Line', 55.00, 10, true),
  ('Prime 160 Pages Notebook', 'Apex', 160, 'A4', 'Ruled', 75.00, 15, true),
  ('Executive 192 Pages Notebook', 'Apex', 192, 'A4', 'Single Line', 95.00, 20, true),
  ('Master 240 Pages Notebook', 'Apex', 240, 'A4', 'Unruled', 120.00, 25, true)
ON CONFLICT DO NOTHING;

-- To create your first admin user:
-- 1. Create a user in Supabase Dashboard -> Authentication -> Users (email + strong password)
-- 2. Copy the user's UUID and run:
-- INSERT INTO public.admin_roles (user_id, email, full_name, role)
-- VALUES ('<AUTH-USER-UUID>', 'admin@yourcompany.com', 'Factory Admin', 'super_admin');
