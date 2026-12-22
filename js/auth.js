import { getSupabase } from "./supabase.js";
import { isSupabaseConfigured } from "./config.js";

const DEMO_SESSION_KEY = "26f_demo_admin";

export async function signIn(email, password) {
  const sb = await getSupabase();
  if (!sb) {
    // Mode demo lokal bila Supabase belum dihubungkan
    if (email && password && password.length >= 6) {
      const demo = { id: "demo-admin", email, demo: true };
      localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demo));
      return { user: demo, demo: true };
    }
    throw new Error("Masukkan email dan kata sandi minimal 6 karakter.");
  }

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;

  const isAdmin = await checkAdminRow(sb, data.user.id);
  if (!isAdmin) {
    await sb.auth.signOut();
    throw new Error("Akun ini tidak terdaftar sebagai admin 26_frame.");
  }
  return { user: data.user, demo: false };
}

export async function signOut() {
  localStorage.removeItem(DEMO_SESSION_KEY);
  const sb = await getSupabase();
  if (sb) await sb.auth.signOut();
}

export async function getCurrentUser() {
  if (!isSupabaseConfigured()) {
    const raw = localStorage.getItem(DEMO_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  }
  const sb = await getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  if (!data?.user) return null;
  const isAdmin = await checkAdminRow(sb, data.user.id);
  return isAdmin ? data.user : null;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  return user || null;
}

async function checkAdminRow(sb, userId) {
  const { data, error } = await sb.from("admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) return false;
  return Boolean(data?.user_id);
}
