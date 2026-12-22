import { getSupabase } from "./supabase.js";
import { CONFIG, isSupabaseConfigured } from "./config.js";
import { listClients } from "./clients.js";
import { uploadBatchPhotos } from "./upload.js";
import { fileList } from "./logic.js";
import { escapeHtml, openModal, closeModal, toast } from "./ui.js";

const STORE_GALLERIES = "26f_galleries";
const STORE_PHOTOS = "26f_photos";

export function loadDemoGalleries() {
  const raw = localStorage.getItem(STORE_GALLERIES);
  if (raw) return JSON.parse(raw);
  const seed = [
    {
      id: "gal-demo-1",
      client_id: "cl-1",
      title: "Graduation Nadia Putri",
      code: "NADIA26",
      pin_demo: "123456",
      photo_limit: 20,
      locked: false,
      selected_ids: [],
    },
  ];
  localStorage.setItem(STORE_GALLERIES, JSON.stringify(seed));
  return seed;
}

export function loadDemoPhotos(galleryId) {
  const all = JSON.parse(localStorage.getItem(STORE_PHOTOS) || "[]");
  if (!galleryId) return all;
  return all.filter((p) => p.gallery_id === galleryId);
}

export async function listGalleries() {
  if (!isSupabaseConfigured()) return loadDemoGalleries();
  const sb = await getSupabase();
  const { data, error } = await sb.from("galleries").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function renderGalleriesView({ app }) {
  const [galleries, clients] = await Promise.all([listGalleries(), listClients()]);
  const root = document.createElement("div");
  root.className = "bento-grid";

  const clientName = (id) => clients.find((c) => c.id === id)?.name || "Klien Umum";

  root.innerHTML = `
    <div class="col-12 row-between">
      <div>
        <span class="mono muted">Photo Proofing &amp; Storage</span>
        <h1 class="section-title">Galeri Klien</h1>
      </div>
      <button type="button" class="btn-solid" id="newGalleryBtn">+ Buat Galeri</button>
    </div>

    ${galleries.length === 0 ? `<div class="col-12 glass-panel muted">Belum ada galeri proofing.</div>` : galleries.map((g) => `
      <div class="col-6 glass-panel" data-gal="${escapeHtml(g.id)}">
        <div class="row-between">
          <span class="badge ${g.locked ? "badge-solid" : ""}">${g.locked ? "Terkunci" : "Terbuka"}</span>
          <span class="mono muted">Kode: ${escapeHtml(g.code)}</span>
        </div>
        <h3 style="margin:12px 0 4px;font-family:var(--font-serif);font-size:1.55rem;font-weight:400">${escapeHtml(g.title)}</h3>
        <p class="muted" style="margin:0 0 14px;font-size:0.86rem">${escapeHtml(clientName(g.client_id))} · Batas ${escapeHtml(g.photo_limit)} foto</p>
        <div class="row-gap">
          <button type="button" class="btn-solid btn-sm" data-upload="${escapeHtml(g.id)}">Unggah Foto</button>
          <button type="button" class="btn-ghost btn-sm" data-results="${escapeHtml(g.id)}">Hasil Pilihan</button>
          <button type="button" class="btn-ghost btn-sm" data-share="${escapeHtml(g.code)}">Bagikan WA</button>
          ${g.locked ? `<button type="button" class="btn-ghost btn-sm" data-unlock="${escapeHtml(g.id)}">Buka Kunci</button>` : ""}
          <button type="button" class="btn-ghost btn-sm" data-delete="${escapeHtml(g.id)}">Hapus</button>
        </div>
      </div>
    `).join("")}
  `;

  app.appendChild(root);

  root.querySelector("#newGalleryBtn").addEventListener("click", () => {
    const body = openModal(
      "Buat Galeri Baru",
      `
      <form id="galForm">
        <div class="field">
          <label>Klien</label>
          <select class="select" name="client_id" required>
            ${clients.map((c) => `<option value="${escapeHtml(c.id)}" data-limit="${c.photo_limit}">${escapeHtml(c.name)} (${escapeHtml(c.package_tier)} · ${c.photo_limit})</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>Judul Galeri</label><input class="input" name="title" required placeholder="Graduation Nadia Putri" /></div>
        <div class="field"><label>PIN 6 Digit Klien</label><input class="input pin-input" name="pin" maxlength="6" pattern="\d{6}" required value="${Math.floor(100000 + Math.random() * 900000)}" /></div>
        <div class="row-between" style="margin-top:14px">
          <span class="muted" style="font-size:0.78rem">PIN di-hash di database Supabase.</span>
          <button type="submit" class="btn-solid">Buat Galeri</button>
        </div>
      </form>
      `
    );

    body.querySelector("#galForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const clientId = fd.get("client_id");
      const pin = String(fd.get("pin"));
      const title = String(fd.get("title"));
      const selectedClient = clients.find((c) => c.id === clientId);

      try {
        if (isSupabaseConfigured()) {
          const sb = await getSupabase();
          const { data: code, error } = await sb.rpc("buat_galeri", {
            p_client_id: clientId,
            p_title: title,
            p_pin: pin,
            p_photo_limit: selectedClient?.photo_limit || 20,
          });
          if (error) throw error;
          toast(`Galeri dibuat. Kode: ${code}`);
        } else {
          const all = loadDemoGalleries();
          const code = "FR" + Math.random().toString(36).slice(2, 6).toUpperCase();
          all.unshift({
            id: `gal-${Date.now()}`,
            client_id: clientId,
            title,
            code,
            pin_demo: pin,
            photo_limit: selectedClient?.photo_limit || 20,
            locked: false,
            selected_ids: [],
          });
          localStorage.setItem(STORE_GALLERIES, JSON.stringify(all));
          toast(`Galeri dibuat (Demo). Kode: ${code} · PIN: ${pin}`);
        }
        closeModal();
        app.innerHTML = "";
        renderGalleriesView({ app });
      } catch (err) {
        toast(`Gagal membuat galeri: ${err.message}`);
      }
    });
  });

  root.querySelectorAll("[data-upload]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const gid = btn.dataset.upload;
      const body = openModal(
        "Unggah Foto (Otomatis 1600px & 400px)",
        `
        <p class="muted" style="font-size:0.84rem;margin-top:0">Orientasi potret dijaga otomatis. Bila satu file gagal, unggahan lain tetap lanjut dan yang gagal bisa diulang.</p>
        <input class="input" type="file" id="batchFiles" accept="image/*" multiple />
        <div id="uploadLog" style="margin-top:12px"></div>
        <div class="row-between" style="margin-top:14px">
          <button type="button" class="btn-ghost btn-sm" id="retryFailedBtn" hidden>Ulangi yang Gagal</button>
          <button type="button" class="btn-solid" id="startUploadBtn">Mulai Unggah</button>
        </div>
        `
      );
      let lastFailed = [];
      const logEl = body.querySelector("#uploadLog");
      const retryBtn = body.querySelector("#retryFailedBtn");

      const runUpload = async (fileListArr) => {
        logEl.innerHTML = "";
        const res = await uploadBatchPhotos({
          galleryId: gid,
          files: fileListArr,
          onProgress: ({ name, status, error }) => {
            const row = document.createElement("div");
            row.className = "upload-item";
            row.innerHTML = `<span>${escapeHtml(name)}</span><span class="badge">${status === "ok" ? "Berhasil" : escapeHtml(error)}</span>`;
            logEl.appendChild(row);
          },
        });
        if (!isSupabaseConfigured() && res.succeeded.length) {
          const all = loadDemoPhotos();
          localStorage.setItem(STORE_PHOTOS, JSON.stringify([...all, ...res.succeeded]));
        }
        lastFailed = res.failed.map((f) => f.file);
        retryBtn.hidden = lastFailed.length === 0;
        toast(`Selesai: ${res.succeeded.length} berhasil, ${res.failed.length} gagal.`);
      };

      body.querySelector("#startUploadBtn").addEventListener("click", () => {
        const files = [...(body.querySelector("#batchFiles").files || [])];
        if (!files.length) return toast("Pilih minimal satu foto.");
        runUpload(files);
      });
      retryBtn.addEventListener("click", () => runUpload(lastFailed));
    });
  });

  root.querySelectorAll("[data-results]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const gid = btn.dataset.results;
      let names = [];
      if (isSupabaseConfigured()) {
        const sb = await getSupabase();
        const { data } = await sb
          .from("selections")
          .select("photos(original_name)")
          .eq("gallery_id", gid);
        names = (data || []).map((r) => r.photos?.original_name).filter(Boolean);
      } else {
        const g = loadDemoGalleries().find((x) => x.id === gid);
        const photos = loadDemoPhotos(gid);
        names = photos.filter((p) => (g?.selected_ids || []).includes(p.id)).map((p) => p.original_name);
      }
      const formatted = fileList(names);
      const body = openModal(
        "Daftar File Pilihan Klien",
        `
        <p class="muted" style="font-size:0.84rem;margin-top:0">Urut alami (IMG_2 sebelum IMG_10), siap dicari di folder RAW.</p>
        <textarea class="textarea mono" id="fileListArea" readonly style="min-height:180px;text-transform:none">${escapeHtml(formatted || "Belum ada foto yang dipilih.")}</textarea>
        <div class="row-between" style="margin-top:14px">
          <span class="badge">${names.length} file</span>
          <button type="button" class="btn-solid btn-sm" id="copyListBtn">Salin Daftar</button>
        </div>
        `
      );
      body.querySelector("#copyListBtn").addEventListener("click", async () => {
        await navigator.clipboard.writeText(formatted);
        toast("Daftar nama file disalin.");
      });
    });
  });

  root.querySelectorAll("[data-share]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.share;
      const g = galleries.find((x) => x.code === code);
      const link = `${location.origin}${location.pathname}#/g/${code}`;
      const pinInfo = g?.pin_demo ? `PIN: ${g.pin_demo}` : "PIN: (lihat catatan saat membuat galeri)";
      const text = `Halo! Galeri pemilihan foto 26_frame sudah siap:%0A%0ATautan: ${encodeURIComponent(link)}%0AKode: ${code}%0A${encodeURIComponent(pinInfo)}%0ABatas pilihan: ${g?.photo_limit || 20} foto.`;
      window.open(`https://wa.me/?text=${text}`, "_blank", "noopener");
    });
  });

  root.querySelectorAll("[data-unlock]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const gid = btn.dataset.unlock;
      if (isSupabaseConfigured()) {
        const sb = await getSupabase();
        await sb.from("galleries").update({ locked: false }).eq("id", gid);
      } else {
        const all = loadDemoGalleries();
        const g = all.find((x) => x.id === gid);
        if (g) g.locked = false;
        localStorage.setItem(STORE_GALLERIES, JSON.stringify(all));
      }
      toast("Galeri dibuka kembali.");
      app.innerHTML = "";
      renderGalleriesView({ app });
    });
  });

  root.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Hapus galeri beserta seluruh berkas fotonya?")) return;
      const gid = btn.dataset.delete;
      if (isSupabaseConfigured()) {
        const sb = await getSupabase();
        const { data: phs } = await sb.from("photos").select("preview_path,thumb_path").eq("gallery_id", gid);
        const paths = (phs || []).flatMap((p) => [p.preview_path, p.thumb_path]).filter(Boolean);
        if (paths.length) await sb.storage.from(CONFIG.BUCKET_NAME).remove(paths);
        await sb.from("galleries").delete().eq("id", gid);
      } else {
        localStorage.setItem(STORE_GALLERIES, JSON.stringify(loadDemoGalleries().filter((x) => x.id !== gid)));
        localStorage.setItem(STORE_PHOTOS, JSON.stringify(loadDemoPhotos().filter((p) => p.gallery_id !== gid)));
      }
      toast("Galeri dan berkas telah dihapus.");
      app.innerHTML = "";
      renderGalleriesView({ app });
    });
  });
}
