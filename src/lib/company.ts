import 'server-only';
import { createSupabaseAdminClient } from './supabase/server';

export interface CompanySettings {
  company_name: string;
  brand_name: string | null;
  tagline: string;
  website_name: string;
  welcome_message: string;
  success_message: string;
  logo_url: string | null;
  address: string | null;
  support_email: string | null;
  support_phone: string | null;
  primary_color: string;
  production_domain: string | null;
  print_settings: {
    layout: 'A4' | 'THERMAL' | 'CUSTOM';
    labelWidthMm: number;
    labelHeightMm: number;
    cols: number;
    rows: number;
    marginMm: number;
    fontSizePt: number;
    showCompanyName: boolean;
    showProductName: boolean;
    showSerial: boolean;
    showInstruction: boolean;
    showPoints: boolean;
    includeCommonQr: boolean;
    codeOnly: boolean;
  };
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  company_name: 'Apex Notebooks Pvt. Ltd.',
  brand_name: 'Apex',
  tagline: 'Quality Craftsmanship. Rewarding Every Page.',
  website_name: 'Loyalty Rewards',
  welcome_message:
    'Scratch the silver sticker inside your notebook and enter the 12-character code below to claim your reward points.',
  success_message: 'Congratulations! Your reward points have been added to your account.',
  logo_url: null,
  address: null,
  support_email: null,
  support_phone: null,
  primary_color: '#065F46',
  production_domain: null,
  print_settings: {
    layout: 'A4',
    labelWidthMm: 63.5,
    labelHeightMm: 33.9,
    cols: 3,
    rows: 8,
    marginMm: 6,
    fontSizePt: 11,
    showCompanyName: true,
    showProductName: false,
    showSerial: true,
    showInstruction: true,
    showPoints: false,
    includeCommonQr: false,
    codeOnly: false,
  },
};

export async function getCompanySettings(): Promise<CompanySettings> {
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from('company_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_COMPANY_SETTINGS;
    }

    const row = data as Partial<CompanySettings>;
    return {
      ...DEFAULT_COMPANY_SETTINGS,
      ...row,
      print_settings: {
        ...DEFAULT_COMPANY_SETTINGS.print_settings,
        ...(row.print_settings || {}),
      },
    };
  } catch {
    return DEFAULT_COMPANY_SETTINGS;
  }
}
