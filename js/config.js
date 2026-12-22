// Konfigurasi Supabase & aturan tetap 26_frame
// Ganti SUPABASE_URL dan SUPABASE_ANON_KEY dengan kredensial proyek Supabase Anda.
export const CONFIG = {
  APP_NAME: "26_frame",
  TIMEZONE: "Asia/Jakarta",
  LOCALE: "id-ID",
  WHATSAPP_ADMIN: "6283171177819",
  SUPABASE_URL: "https://kdeozlpxfofmixfquime.supabase.co", // contoh: "https://xxxx.supabase.co"
  SUPABASE_ANON_KEY: "sb_publishable_RwnaaSYN8UbM4g0SCq1WjA_31_NKhW8", // anon public key (JANGAN taruh service_role di sini!)
  SUPABASE_CDN: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm",
  BUCKET_NAME: "galeri-privat",
  PREVIEW_MAX_PX: 1600,
  THUMB_MAX_PX: 400,
  JPEG_QUALITY_PREVIEW: 0.84,
  JPEG_QUALITY_THUMB: 0.76,
  PACKAGE_LIMITS: {
    basic: 20,
    premium: 30,
  },
  MAX_PIN_ATTEMPTS: 5,
  PIN_LOCK_MINUTES: 15,
  SIGNED_URL_TTL_SECONDS: 3600,
};

export function isSupabaseConfigured() {
  return Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
}
