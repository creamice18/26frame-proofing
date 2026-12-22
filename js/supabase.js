import { CONFIG, isSupabaseConfigured } from "./config.js";

let clientInstance = null;

export async function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (clientInstance) return clientInstance;
  const mod = await import(CONFIG.SUPABASE_CDN);
  clientInstance = mod.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return clientInstance;
}

export async function checkSupabaseHealth() {
  if (!isSupabaseConfigured()) {
    return { ok: false, reason: "Belum dikonfigurasi (Mode Demo Lokal aktif). Isi js/config.js untuk koneksi Supabase." };
  }
  try {
    const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/`, {
      method: "HEAD",
      headers: { apikey: CONFIG.SUPABASE_ANON_KEY },
    });
    if (res.ok || res.status === 401 || res.status === 404) {
      return { ok: true };
    }
    return { ok: false, reason: `Supabase merespons status ${res.status}. Proyek mungkin sedang dijeda.` };
  } catch {
    return { ok: false, reason: "Supabase tidak dapat dihubungi. Proyek mungkin dijeda setelah 1 minggu tidak aktif." };
  }
}

export async function invokeGalleryFunction(payload) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/galeri`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: CONFIG.SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}
