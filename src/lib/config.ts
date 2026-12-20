// Public client config. Supabase URL & anon key load strictly from environment variables (.env.local / Vercel).
// Never hardcode Supabase or Groq API keys in source files.

export const APP_CONFIG = {
  SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  DEFAULT_COUNTRY_CODE: '+91',
  SUPPORT_EMAIL: 'nexaforge83@gmail.com',
  POLICY_VERSION: '2026-12',
  KG_PER_SERVING: 0.35,
  CO2E_PER_KG: 2.5,
  SERVICE_FEE_PCT: 0.1
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    APP_CONFIG.SUPABASE_URL &&
      APP_CONFIG.SUPABASE_ANON_KEY &&
      /^https?:\/\//.test(APP_CONFIG.SUPABASE_URL) &&
      !APP_CONFIG.SUPABASE_URL.includes('YOUR-PROJECT')
  );
}

export function serviceFeePercentLabel(): number {
  return Math.round(APP_CONFIG.SERVICE_FEE_PCT * 100);
}
