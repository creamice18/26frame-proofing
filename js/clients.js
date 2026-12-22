import { getSupabase } from "./supabase.js";
import { isSupabaseConfigured } from "./config.js";
import { escapeHtml, openModal, closeModal, toast, formatRupiah } from "./ui.js";
import { getPackageLimit } from "./logic.js";

const STORE_CLIENTS = "26f_clients";

function loadDemoClients() {
  const raw = localStorage.getItem(STORE_CLIENTS);
  if (raw) return JSON.parse(raw);
  const seed = [
    {
      id: "cl-1",
      name: "Nadia Putri",
      whatsapp: "081234567890",
      package_tier: "basic",
      photo_limit: 20,
      price: 250000,
      status: "proofing",
      drive_url: "",
      location: "Al-Zaytun, Indramayu",
      notes: "Graduation Session-Personal Basic (1 jam).",
    },
    {
      id: "cl-2",
      name: "Bagas Pratama",
      whatsapp: "085712341234",
      package_tier: "premium",
      photo_limit: 30,
      price: 400000,
      status: "booking",
      drive_url: "",
      location: "Haurgeulis",
      notes: "Graduation Session-Personal Premium (2 jam).",
    },
  ];
  localStorage.setItem(STORE_CLIENTS, JSON.stringify(seed));
  return seed;
}

function saveDemoClients(list) {
  localStorage.setItem(STORE_CLIENTS, JSON.stringify(list));
}

export async function listClients() {
  if (!isSupabaseConfigured()) return loadDemoClients();
  const sb = await getSupabase();
  const { data, error } = await sb.from("clients").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function upsertClient(payload) {
  const clean = {
    ...payload,
    photo_limit: getPackageLimit(payload.package_tier, payload.photo_limit ? Number(payload.photo_limit) : null),
    price: Number(payload.price) || (payload.package_tier === "premium" ? 400000 : 250000),
  };

  if (!isSupabaseConfigured()) {
    const list = loadDemoClients();
    if (clean.id) {
      const idx = list.findIndex((c) => c.id === clean.id);
      if (idx >= 0) list[idx] = { ...list[idx], ...clean };
    } else {
      clean.id = `cl-${Date.now()}`;
      list.unshift(clean);
    }
    saveDemoClients(list);
    return clean;
  }

  const sb = await getSupabase();
  if (clean.id) {
    const { data, error } = await sb.from("clients").update(clean).eq("id", clean.id).select().single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await sb.from("clients").insert(clean).select().single();
  if (error) throw error;
  return data;
}

export async function renderClientsView({ app }) {
  const clients = await listClients();
  const root = document.createElement("div");
  root.className = "bento-grid";

  root.innerHTML = `
    <div class="col-12 row-between">
      <div>
        <span class="mono muted">Direktori Studio</span>
        <h1 class="section-title">Klien &amp; Paket</h1>
      </div>
      <button type="button" class="btn-solid" id="addClientBtn">+ Tambah Klien</button>
    </div>

    <div class="col-12 glass-panel">
      <div class="table-wrap">
        <table class="glass-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Paket / Batas</th>
              <th>Lokasi</th>
              <th>Harga</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${clients.length === 0 ? `<tr><td colspan="6" class="muted">Belum ada klien.</td></tr>` : clients.map((c) => `
              <tr>
                <td>
                  <strong>${escapeHtml(c.name)}</strong><br/>
                  <span class="muted" style="font-size:0.78rem">${escapeHtml(c.whatsapp)}</span>
                </td>
                <td><span class="badge">${escapeHtml(c.package_tier)} · ${escapeHtml(c.photo_limit)}</span></td>
                <td>${escapeHtml(c.location || "-")}</td>
                <td>${formatRupiah(c.price)}</td>
                <td><span class="badge">${escapeHtml(c.status)}</span></td>
                <td>
                  <button type="button" class="btn-ghost btn-sm" data-edit="${escapeHtml(c.id)}">Ubah</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  app.appendChild(root);

  const openForm = (existing = null) => {
    const formHtml = `
      <form id="clientForm">
        <div class="field"><label>Nama Klien</label><input class="input" name="name" required value="${escapeHtml(existing?.name || "")}" /></div>
        <div class="field"><label>WhatsApp</label><input class="input" name="whatsapp" placeholder="08..." required value="${escapeHtml(existing?.whatsapp || "")}" /></div>
        <div class="bento-grid" style="gap:10px">
          <div class="col-6 field">
            <label>Paket</label>
            <select class="select" name="package_tier" id="pkgTier">
              <option value="basic" ${existing?.package_tier === "basic" ? "selected" : ""}>Basic (20 foto)</option>
              <option value="premium" ${existing?.package_tier === "premium" ? "selected" : ""}>Premium (30 foto)</option>
            </select>
          </div>
          <div class="col-6 field">
            <label>Batas Foto (opsional custom)</label>
            <input class="input" type="number" min="1" name="photo_limit" id="pkgLimit" value="${escapeHtml(existing?.photo_limit || 20)}" />
          </div>
        </div>
        <div class="bento-grid" style="gap:10px">
          <div class="col-6 field">
            <label>Harga (Rp)</label>
            <input class="input" type="number" min="0" name="price" id="pkgPrice" value="${escapeHtml(existing?.price ?? 250000)}" />
          </div>
          <div class="col-6 field">
            <label>Status</label>
            <select class="select" name="status">
              ${["booking", "sesi", "proofing", "terkunci", "editing", "selesai"].map((s) => `<option value="${s}" ${existing?.status === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="field"><label>Lokasi Sesi</label><input class="input" name="location" value="${escapeHtml(existing?.location || "")}" placeholder="Indramayu / Haurgeulis / Gantar" /></div>
        <div class="field"><label>Tautan Google Drive Hasil</label><input class="input" name="drive_url" value="${escapeHtml(existing?.drive_url || "")}" placeholder="https://drive.google.com/..." /></div>
        <div class="field"><label>Catatan</label><textarea class="textarea" name="notes">${escapeHtml(existing?.notes || "")}</textarea></div>
        <div class="row-between" style="margin-top:16px">
          <span class="muted" style="font-size:0.78rem">Dapat diubah per klien kapan saja.</span>
          <button type="submit" class="btn-solid">Simpan Klien</button>
        </div>
      </form>
    `;
    const body = openModal(existing ? "Ubah Klien" : "Tambah Klien Baru", formHtml);
    const tierEl = body.querySelector("#pkgTier");
    const limitEl = body.querySelector("#pkgLimit");
    const priceEl = body.querySelector("#pkgPrice");
    tierEl?.addEventListener("change", () => {
      limitEl.value = tierEl.value === "premium" ? "30" : "20";
      priceEl.value = tierEl.value === "premium" ? "400000" : "250000";
    });
    body.querySelector("#clientForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await upsertClient({
          id: existing?.id,
          name: fd.get("name"),
          whatsapp: fd.get("whatsapp"),
          package_tier: fd.get("package_tier"),
          photo_limit: Number(fd.get("photo_limit")),
          price: Number(fd.get("price")),
          status: fd.get("status"),
          location: fd.get("location"),
          drive_url: fd.get("drive_url"),
          notes: fd.get("notes"),
        });
        closeModal();
        toast("Data klien tersimpan.");
        app.innerHTML = "";
        renderClientsView({ app });
      } catch (err) {
        toast(`Gagal menyimpan: ${err.message}`);
      }
    });
  };

  root.querySelector("#addClientBtn").addEventListener("click", () => openForm(null));
  root.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = clients.find((x) => x.id === btn.dataset.edit);
      if (c) openForm(c);
    });
  });
}
