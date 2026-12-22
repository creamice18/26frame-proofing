import { isSupabaseConfigured } from "./config.js";
import { invokeGalleryFunction } from "./supabase.js";
import { loadDemoGalleries, loadDemoPhotos } from "./galleries.js";
import { escapeHtml, toast, openModal, closeModal } from "./ui.js";

export async function renderClientGalleryView({ app, pathname }) {
  const code = (pathname.split("/g/")[1] || "").trim().toUpperCase();
  let sessionPin = "";
  let galleryData = null;
  let selectedIds = new Set();

  const root = document.createElement("div");
  root.className = "bento-grid";
  app.appendChild(root);

  const renderPinGate = (errorMsg = "") => {
    root.innerHTML = `
      <div class="col-12" style="display:flex;justify-content:center;padding:36px 0">
        <div class="glass-panel" style="width:min(440px,100%);text-align:center;padding:36px 28px">
          <span class="mono muted">Portal Proofing Klien</span>
          <h1 class="section-title" style="margin:8px 0 6px">${escapeHtml(code || "Masukkan Kode")}</h1>
          <p class="muted" style="font-size:0.88rem;margin:0 0 22px">Masukkan PIN 6 digit yang diberikan 26_frame untuk membuka galeri Anda.</p>
          <form id="pinForm" style="display:flex;flex-direction:column;gap:12px;align-items:center">
            ${!code ? `<input class="input" name="code" placeholder="Kode Galeri" required style="text-align:center;text-transform:uppercase" />` : ""}
            <input class="input pin-input" name="pin" type="password" inputmode="numeric" maxlength="6" pattern="\d{6}" placeholder="••••••" required />
            ${errorMsg ? `<p style="font-size:0.82rem;margin:0;color:var(--ink)">${escapeHtml(errorMsg)}</p>` : ""}
            <button type="submit" class="btn-solid" style="width:100%">Buka Galeri</button>
          </form>
        </div>
      </div>
    `;

    root.querySelector("#pinForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const inputCode = (code || String(fd.get("code") || "")).toUpperCase();
      sessionPin = String(fd.get("pin"));
      await openGallery(inputCode, sessionPin);
    });
  };

  const openGallery = async (galCode, pin) => {
    try {
      if (isSupabaseConfigured()) {
        const res = await invokeGalleryFunction({ action: "buka", code: galCode, pin });
        if (res.status === 401) return renderPinGate("PIN salah. Periksa kembali 6 digit PIN Anda.");
        if (res.status === 429) return renderPinGate("Terlalu banyak percobaan salah. Coba lagi dalam 15 menit.");
        if (!res.ok) return renderPinGate(res.data?.error || "Galeri tidak dapat dibuka.");
        galleryData = res.data;
        selectedIds = new Set(res.data.selectedIds || []);
      } else {
        const g = loadDemoGalleries().find((x) => x.code === galCode);
        if (!g) return renderPinGate("Kode galeri tidak ditemukan.");
        if (g.pin_demo !== pin) return renderPinGate("PIN salah (Mode demo default NADIA26: 123456).");
        galleryData = {
          code: g.code,
          title: g.title,
          photoLimit: g.photo_limit,
          locked: g.locked,
          photos: loadDemoPhotos(g.id),
        };
        selectedIds = new Set(g.selected_ids || []);
      }
      renderGalleryGrid();
    } catch {
      renderPinGate("Koneksi terputus. Periksa sinyal Anda lalu coba lagi.");
    }
  };

  const persistSelection = async (action = "simpan") => {
    const ids = [...selectedIds];
    try {
      if (isSupabaseConfigured()) {
        const res = await invokeGalleryFunction({
          action,
          code: galleryData.code,
          pin: sessionPin,
          photoIds: ids,
        });
        if (res.status === 409) {
          toast(res.data?.error || "Batas foto terlampaui atau galeri sudah dikunci.");
          return false;
        }
        if (!res.ok) throw new Error(res.data?.error || "Gagal menyimpan.");
        if (action === "kunci") galleryData.locked = true;
      } else {
        const all = loadDemoGalleries();
        const g = all.find((x) => x.code === galleryData.code);
        if (g) {
          g.selected_ids = ids;
          if (action === "kunci") g.locked = true;
        }
        localStorage.setItem("26f_galleries", JSON.stringify(all));
        if (action === "kunci") galleryData.locked = true;
      }
      toast(action === "kunci" ? "Pilihan berhasil dikunci!" : "Pilihan tersimpan.");
      renderGalleryGrid();
      return true;
    } catch {
      // Sinyal putus: pilihan di layar tetap aman
      toast("Sinyal terputus. Pilihan Anda tetap di layar — tekan Coba Lagi.");
      return false;
    }
  };

  const renderGalleryGrid = () => {
    const limit = galleryData.photoLimit;
    const count = selectedIds.size;
    const photos = galleryData.photos || [];

    root.innerHTML = `
      <div class="col-12 row-between">
        <div>
          <span class="mono muted">${escapeHtml(galleryData.code)} · ${galleryData.locked ? "TERKUNCI" : "TERBUKA"}</span>
          <h1 class="section-title">${escapeHtml(galleryData.title)}</h1>
        </div>
        <div class="row-gap">
          <span class="badge ${count >= limit ? "badge-solid" : ""}">${count} / ${limit} dipilih</span>
          ${isSupabaseConfigured() ? `<button type="button" class="btn-ghost btn-sm" id="refreshUrlsBtn">Segarkan Tautan</button>` : ""}
        </div>
      </div>

      <div class="col-12">
        ${photos.length === 0 ? `<div class="glass-panel muted">Foto sedang disiapkan oleh fotografer.</div>` : `
          <div class="photo-grid">
            ${photos.map((p) => {
              const isSel = selectedIds.has(p.id);
              const imgUrl = p.thumb_url || p.preview_url || "";
              return `
                <article class="photo-card ${isSel ? "selected" : ""}" data-photo="${escapeHtml(p.id)}">
                  <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.original_name)}" loading="lazy" />
                  <span class="photo-check">${isSel ? "✓" : ""}</span>
                  <div class="photo-overlay">
                    <span>${escapeHtml(p.original_name)}</span>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        `}
      </div>

      ${galleryData.locked ? "" : `
        <div class="col-12 proofing-dock glass-bar">
          <span class="muted" style="font-size:0.86rem">Terpilih <strong>${count}</strong> dari <strong>${limit}</strong> foto.</span>
          <div class="row-gap">
            <button type="button" class="btn-ghost btn-sm" id="saveBtn">Simpan Sementara</button>
            <button type="button" class="btn-solid btn-sm" id="lockBtn" ${count === 0 ? "disabled" : ""}>Kunci Pilihan</button>
          </div>
        </div>
      `}
    `;

    root.querySelectorAll("[data-photo]").forEach((card) => {
      card.addEventListener("click", () => {
        if (galleryData.locked) return;
        const pid = card.dataset.photo;
        if (selectedIds.has(pid)) {
          selectedIds.delete(pid);
        } else {
          if (selectedIds.size >= limit) {
            toast(`Maksimal ${limit} foto sesuai paket Anda.`);
            return;
          }
          selectedIds.add(pid);
        }
        renderGalleryGrid();
      });
    });

    root.querySelector("#saveBtn")?.addEventListener("click", () => persistSelection("simpan"));
    root.querySelector("#refreshUrlsBtn")?.addEventListener("click", () => openGallery(galleryData.code, sessionPin));
    root.querySelector("#lockBtn")?.addEventListener("click", () => {
      const body = openModal(
        "Kunci Pilihan Foto?",
        `
        <p class="muted" style="margin-top:0">Anda memilih <strong>${selectedIds.size}</strong> dari ${limit} foto. Setelah dikunci, daftar ini tidak dapat diubah kecuali fotografer membuka kunci.</p>
        <div class="row-between" style="margin-top:16px">
          <button type="button" class="btn-ghost" id="cancelLock">Batal</button>
          <button type="button" class="btn-solid" id="confirmLock">Ya, Kunci Sekarang</button>
        </div>
        `
      );
      body.querySelector("#cancelLock").addEventListener("click", closeModal);
      body.querySelector("#confirmLock").addEventListener("click", async () => {
        closeModal();
        await persistSelection("kunci");
      });
    });
  };

  renderPinGate();
}
