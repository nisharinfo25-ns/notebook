import 'server-only';
import { createSupabaseAdminClient } from './supabase/server';

export interface CompanySettings {
  company_name: string;
  tagline: string;
  welcome_message: string;
  logo_url: string | null;
  support_email: string | null;
  support_phone: string | null;
  primary_color: string;
  production_domain: string | null;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  company_name: 'Apex Notebooks Pvt. Ltd.',
  tagline: 'Quality Craftsmanship. Rewarding Every Page.',
  welcome_message:
    'Thank you for choosing our notebooks! Enter your mobile number to claim your scratch card reward points.',
  logo_url: null,
  support_email: null,
  support_phone: null,
  primary_color: '#065F46',
  production_domain: null,
};

export async function getCompanySettings(): Promise<CompanySettings> {
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from('company_settings')
      .select(
        'company_name, tagline, welcome_message, logo_url, support_email, support_phone, primary_color, production_domain'
      )
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_COMPANY_SETTINGS;
    }

    return {
      ...DEFAULT_COMPANY_SETTINGS,
      ...(data as Partial<CompanySettings>),
    };
  } catch {
    return DEFAULT_COMPANY_SETTINGS;
  }
}
