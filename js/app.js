import { registerRoute, startRouter, navigate } from "./router.js";
import { initTheme, toast } from "./ui.js";
import { checkSupabaseHealth } from "./supabase.js";
import { isSupabaseConfigured } from "./config.js";
import { signIn, signOut, requireAdmin } from "./auth.js";
import { listClients, renderClientsView } from "./clients.js";
import { listSessions, renderCalendarView } from "./calendar.js";
import { listGalleries, renderGalleriesView } from "./galleries.js";
import { renderClientGalleryView } from "./client-gallery.js";
import { formatWibDateTime } from "./logic.js";

function setAdminChrome(isLoggedIn) {
  document.getElementById("adminNav").hidden = !isLoggedIn;
  document.getElementById("logoutBtn").hidden = !isLoggedIn;
}

async function runHealthCheck() {
  const banner = document.getElementById("supabaseBanner");
  const text = document.getElementById("supabaseBannerText");
  const res = await checkSupabaseHealth();
  if (!res.ok) {
    text.textContent = res.reason;
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
}

registerRoute("/", async ({ app }) => {
  const user = await requireAdmin();
  setAdminChrome(Boolean(user));

  const el = document.createElement("div");
  el.className = "hero-split";
  el.innerHTML = `
    <section class="glass-panel hero-card">
      <div>
        <span class="mono muted">Studio Operations · Indramayu, Jawa Barat</span>
        <h1 class="display-title" style="margin-top:14px">Ruang kerja fotografi dalam kaca monokrom.</h1>
        <p class="muted" style="max-width:46ch;font-size:1rem;line-height:1.55">
          Photo proofing berbasis PIN 6 digit, penjadwalan sesi WIB anti-bentrok, manajemen klien, hingga daftar file siap edit untuk 26_frame.
        </p>
      </div>
      <div class="row-gap" style="margin-top:24px">
        <a href="${user ? "#/dashboard" : "#/login"}" class="btn-solid">${user ? "Buka Dashboard" : "Masuk Admin"}</a>
        <a href="#/g/NADIA26" class="btn-ghost">Coba Portal Klien</a>
      </div>
    </section>

    <aside class="glass-panel hero-card" style="justify-content:center;gap:14px">
      <span class="mono muted">Akses Cepat Klien</span>
      <h2 class="section-title">Buka Galeri Proofing</h2>
      <p class="muted" style="margin:0;font-size:0.88rem">Sudah punya kode galeri dari 26_frame? Masukkan kode Anda untuk memilih foto.</p>
      <form id="quickCodeForm" class="field" style="margin-top:6px">
        <input class="input mono" name="code" placeholder="CONTOH: NADIA26" required style="text-transform:uppercase" />
        <button type="submit" class="btn-solid" style="margin-top:6px">Lanjut ke PIN</button>
      </form>
    </aside>
  `;
  app.appendChild(el);

  el.querySelector("#quickCodeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = new FormData(e.target).get("code").trim().toUpperCase();
    navigate(`/g/${code}`);
  });
});

registerRoute("/login", async ({ app }) => {
  const user = await requireAdmin();
  if (user) return navigate("/dashboard");
  setAdminChrome(false);

  const el = document.createElement("div");
  el.style.cssText = "display:flex;justify-content:center;padding:34px 0";
  el.innerHTML = `
    <div class="glass-panel" style="width:min(420px,100%);padding:34px 28px">
      <span class="mono muted">Autentikasi Admin</span>
      <h1 class="section-title" style="margin:6px 0 8px">Masuk 26_frame</h1>
      <p class="muted" style="font-size:0.86rem;margin:0 0 20px">
        ${isSupabaseConfigured() ? "Gunakan akun admin tunggal Supabase Anda." : "Mode demo lokal aktif: isi email apa saja dan kata sandi min. 6 karakter."}
      </p>
      <form id="loginForm">
        <div class="field"><label>Email</label><input class="input" type="email" name="email" required placeholder="admin@26frame.id" /></div>
        <div class="field"><label>Kata Sandi</label><input class="input" type="password" name="password" required placeholder="••••••••" /></div>
        <button type="submit" class="btn-solid" style="width:100%;margin-top:8px">Masuk</button>
      </form>
    </div>
  `;
  app.appendChild(el);

  el.querySelector("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await signIn(fd.get("email"), fd.get("password"));
      toast("Selamat datang kembali.");
      navigate("/dashboard");
    } catch (err) {
      toast(err.message || "Gagal masuk.");
    }
  });
});

registerRoute("/dashboard", async ({ app }) => {
  const user = await requireAdmin();
  if (!user) return navigate("/login");
  setAdminChrome(true);

  const [clients, sessions, galleries] = await Promise.all([
    listClients(),
    listSessions(),
    listGalleries(),
  ]);
  const lockedCount = galleries.filter((g) => g.locked).length;
  const nextSession = sessions.sort((a, b) => new Date(a.start_at) - new Date(b.start_at))[0];

  const el = document.createElement("div");
  el.className = "bento-grid";
  el.innerHTML = `
    <div class="col-12 row-between">
      <div>
        <span class="mono muted">Ringkasan Studio</span>
        <h1 class="section-title">Halo, Rama.</h1>
      </div>
      <span class="badge">${isSupabaseConfigured() ? "Supabase Terhubung" : "Mode Demo Lokal"}</span>
    </div>

    <div class="col-4 glass-panel">
      <span class="mono muted">Total Klien</span>
      <div class="metric-value">${clients.length}</div>
      <a href="#/clients" class="muted" style="font-size:0.84rem">Kelola klien →</a>
    </div>
    <div class="col-4 glass-panel">
      <span class="mono muted">Galeri Proofing</span>
      <div class="metric-value">${galleries.length}</div>
      <span class="muted" style="font-size:0.84rem">${lockedCount} sudah terkunci</span>
    </div>
    <div class="col-4 glass-panel">
      <span class="mono muted">Sesi Terjadwal</span>
      <div class="metric-value">${sessions.length}</div>
      <a href="#/calendar" class="muted" style="font-size:0.84rem">Buka kalender →</a>
    </div>

    <div class="col-8 glass-panel">
      <span class="mono muted">Sesi Berikutnya (WIB)</span>
      ${nextSession ? `
        <h3 style="font-family:var(--font-serif);font-size:1.8rem;font-weight:400;margin:10px 0 4px">${nextSession.title}</h3>
        <p class="muted" style="margin:0">${formatWibDateTime(nextSession.start_at)} · ${nextSession.location || "Lokasi menyusul"}</p>
      ` : `<p class="muted">Belum ada jadwal sesi.</p>`}
    </div>
    <div class="col-4 glass-panel" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <span class="mono muted">Aksi Cepat</span>
      <a href="#/galleries" class="btn-solid">Buat / Kelola Galeri</a>
      <a href="#/calendar" class="btn-ghost">Tambah Jadwal Sesi</a>
    </div>
  `;
  app.appendChild(el);
});

registerRoute("/clients", async ({ app }) => {
  if (!(await requireAdmin())) return navigate("/login");
  setAdminChrome(true);
  await renderClientsView({ app });
});

registerRoute("/calendar", async ({ app }) => {
  if (!(await requireAdmin())) return navigate("/login");
  setAdminChrome(true);
  await renderCalendarView({ app });
});

registerRoute("/galleries", async ({ app }) => {
  if (!(await requireAdmin())) return navigate("/login");
  setAdminChrome(true);
  await renderGalleriesView({ app });
});

registerRoute("/g", async (ctx) => {
  setAdminChrome(Boolean(await requireAdmin()));
  await renderClientGalleryView(ctx);
});

initTheme();
document.getElementById("logoutBtn").addEventListener("click", async () => {
  await signOut();
  setAdminChrome(false);
  toast("Anda telah keluar.");
  navigate("/");
});
document.getElementById("retryConnectionBtn").addEventListener("click", runHealthCheck);

runHealthCheck();
startRouter();
