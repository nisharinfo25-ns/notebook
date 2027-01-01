import { z } from 'zod';

/**
 * Normalizes an Indian mobile number input into E.164 (+91XXXXXXXXXX).
 * Accepts: "9876543210", "+919876543210", "919876543210", "09876543210", with spaces/dashes.
 */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let national = digits;

  if (digits.length === 12 && digits.startsWith('91')) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    national = digits.slice(1);
  } else if (digits.length !== 10) {
    return null;
  }

  if (!/^[6-9]\d{9}$/.test(national)) {
    return null;
  }

  return `+91${national}`;
}

export function formatIndianMobileDisplay(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  const national = digits.length >= 10 ? digits.slice(-10) : digits;
  if (national.length !== 10) return e164;
  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`;
}

/**
 * Normalizes a scratch code: uppercase, strip spaces, dashes, and non-alphanumeric chars.
 */
export function normalizeScratchCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatScratchCode(code: string): string {
  const clean = normalizeScratchCode(code);
  if (clean.length === 12) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
  }
  return clean;
}

export function maskScratchCode(code: string): string {
  const clean = normalizeScratchCode(code);
  if (clean.length === 12) {
    return `${clean.slice(0, 4)}-****-${clean.slice(8, 12)}`;
  }
  if (clean.length >= 6) {
    return `${clean.slice(0, 2)}${'*'.repeat(clean.length - 4)}${clean.slice(-2)}`;
  }
  return '****';
}

export const mobileInputSchema = z.object({
  mobile: z.string().min(1, 'Please enter your mobile number.'),
});

export const customerRegisterWithPasswordSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name must be under 120 characters.'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.')
      .max(150),
    city: z
      .string()
      .trim()
      .min(2, 'Please enter your city.')
      .max(100, 'City name must be under 100 characters.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  city: z.string().trim().min(2, 'City must be at least 2 characters.').max(100),
});

export const redeemCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(8, 'Please enter a valid 12-character scratch code.')
    .max(32, 'Scratch code is too long.'),
});

export const productSchema = z.object({
  product_name: z.string().trim().min(2, 'Product name is required.').max(150),
  brand_name: z.string().trim().min(1, 'Brand name is required.').max(100),
  pages: z.coerce.number().int().min(1, 'Pages must be at least 1.').max(5000),
  notebook_size: z.string().trim().min(1, 'Notebook size is required.').max(50),
  ruling_type: z.string().trim().min(1, 'Notebook type is required.').max(60),
  mrp: z.coerce.number().min(0, 'MRP cannot be negative.').max(100000),
  reward_points: z.coerce.number().int().min(1, 'Points must be at least 1.').max(100000),
  image_url: z.string().trim().url('Must be a valid URL.').optional().or(z.literal('')),
  is_active: z.boolean().default(true),
});

export const createBatchSchema = z.object({
  product_id: z.string().uuid('Please select a valid product.'),
  quantity: z.coerce
    .number()
    .int()
    .min(1, 'Quantity must be at least 1.')
    .max(200000, 'Maximum 200,000 codes per batch.'),
  points_per_card: z.coerce.number().int().min(1, 'Points must be at least 1.').max(100000),
  batch_name: z.string().trim().min(2, 'Batch name is required.').max(150),
  manufacturing_ref: z.string().trim().max(100).optional().or(z.literal('')),
  chunk_size: z.coerce.number().int().min(50).max(1000).default(500),
});

export const companySettingsSchema = z.object({
  company_name: z.string().trim().min(2).max(150),
  brand_name: z.string().trim().max(100).optional().or(z.literal('')),
  tagline: z.string().trim().max(250).optional().or(z.literal('')),
  website_name: z.string().trim().max(100).optional().or(z.literal('')),
  welcome_message: z.string().trim().min(5).max(500),
  success_message: z.string().trim().max(500).optional().or(z.literal('')),
  logo_url: z.string().trim().url('Logo URL must be valid.').optional().or(z.literal('')),
  address: z.string().trim().max(500).optional().or(z.literal('')),
  support_email: z.string().trim().email('Invalid support email.').optional().or(z.literal('')),
  support_phone: z.string().trim().max(30).optional().or(z.literal('')),
  primary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use hex color like #065F46').default('#065F46'),
  production_domain: z.string().trim().max(200).optional().or(z.literal('')),
  print_settings: z.record(z.unknown()).optional(),
});
