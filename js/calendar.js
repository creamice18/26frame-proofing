import { getSupabase } from "./supabase.js";
import { isSupabaseConfigured } from "./config.js";
import { listClients } from "./clients.js";
import { hasOverlap, isValidSessionRange, toWibDateKey, formatWibTime } from "./logic.js";
import { escapeHtml, openModal, closeModal, toast } from "./ui.js";

const STORE_SESSIONS = "26f_sessions";

function loadDemoSessions() {
  const raw = localStorage.getItem(STORE_SESSIONS);
  if (raw) return JSON.parse(raw);
  const seed = [
    {
      id: "ses-1",
      client_id: "cl-1",
      title: "Wisuda Nadia Putri",
      location: "Al-Zaytun",
      start_at: "2026-12-26T02:00:00.000Z", // 09:00 WIB
      end_at: "2026-12-26T03:00:00.000Z",   // 10:00 WIB
      notes: "Bawa Sony A6000 + baterai cadangan",
    },
  ];
  localStorage.setItem(STORE_SESSIONS, JSON.stringify(seed));
  return seed;
}

export async function listSessions() {
  if (!isSupabaseConfigured()) return loadDemoSessions();
  const sb = await getSupabase();
  const { data, error } = await sb.from("sessions").select("*").order("start_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function saveSession(payload, allSessions) {
  if (!isValidSessionRange(payload.start_at, payload.end_at)) {
    throw new Error("Jam selesai harus setelah jam mulai.");
  }
  if (hasOverlap(allSessions, payload)) {
    throw new Error("Jadwal bentrok dengan sesi lain di rentang waktu tersebut.");
  }

  if (!isSupabaseConfigured()) {
    const list = loadDemoSessions();
    if (payload.id) {
      const idx = list.findIndex((s) => s.id === payload.id);
      if (idx >= 0) list[idx] = { ...list[idx], ...payload };
    } else {
      payload.id = `ses-${Date.now()}`;
      list.push(payload);
    }
    localStorage.setItem(STORE_SESSIONS, JSON.stringify(list));
    return payload;
  }

  const sb = await getSupabase();
  if (payload.id) {
    const { data, error } = await sb.from("sessions").update(payload).eq("id", payload.id).select().single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await sb.from("sessions").insert(payload).select().single();
  if (error) throw error;
  return data;
}

function toLocalWibInputs(iso) {
  const date = toWibDateKey(iso);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  return { date, time };
}

export async function renderCalendarView({ app }) {
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();

  const [sessions, clients] = await Promise.all([listSessions(), listClients()]);

  const root = document.createElement("div");
  root.className = "bento-grid";

  const draw = () => {
    const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
      new Date(viewYear, viewMonth, 1)
    );
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayKey = toWibDateKey(new Date().toISOString());

    const cells = [];
    for (let i = 0; i < startWeekday; i++) {
      const d = new Date(viewYear, viewMonth, -startWeekday + i + 1);
      cells.push({ date: d, other: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(viewYear, viewMonth, d), other: false });
    }
    while (cells.length % 7 !== 0) {
      const next = cells.length - startWeekday - daysInMonth + 1;
      cells.push({ date: new Date(viewYear, viewMonth + 1, next), other: true });
    }

    root.innerHTML = `
      <div class="col-12 row-between">
        <div>
          <span class="mono muted">Waktu dalam WIB (Asia/Jakarta)</span>
          <h1 class="section-title">${escapeHtml(monthLabel)}</h1>
        </div>
        <div class="row-gap">
          <button type="button" class="btn-ghost btn-sm" id="prevMonth">←</button>
          <button type="button" class="btn-ghost btn-sm" id="nextMonth">→</button>
          <button type="button" class="btn-solid btn-sm" id="addSessionBtn">+ Sesi Baru</button>
        </div>
      </div>

      <div class="col-12 glass-panel">
        <div class="cal-grid">
          ${["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((h) => `<div class="cal-head">${h}</div>`).join("")}
          ${cells.map(({ date, other }) => {
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
            const daySessions = sessions.filter((s) => toWibDateKey(s.start_at) === key);
            return `
              <div class="cal-day ${other ? "is-other" : ""} ${key === todayKey ? "is-today" : ""}" data-date="${key}">
                <span class="cal-num">${date.getDate()}</span>
                ${daySessions.map((s) => `<span class="cal-chip" data-session="${escapeHtml(s.id)}">${escapeHtml(formatWibTime(s.start_at).replace(" WIB", ""))} ${escapeHtml(s.title)}</span>`).join("")}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    root.querySelector("#prevMonth").addEventListener("click", () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      draw();
    });
    root.querySelector("#nextMonth").addEventListener("click", () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      draw();
    });
    root.querySelector("#addSessionBtn").addEventListener("click", () => openSessionForm(todayKey, null));
    root.querySelectorAll(".cal-day").forEach((el) => {
      el.addEventListener("click", (e) => {
        const chip = e.target.closest("[data-session]");
        if (chip) {
          const existing = sessions.find((s) => s.id === chip.dataset.session);
          openSessionForm(el.dataset.date, existing);
        } else {
          openSessionForm(el.dataset.date, null);
        }
      });
    });
  };

  const openSessionForm = (dateKey, existing) => {
    const startWib = existing ? toLocalWibInputs(existing.start_at) : { date: dateKey, time: "09:00" };
    const endWib = existing ? toLocalWibInputs(existing.end_at) : { date: dateKey, time: "10:00" };

    const body = openModal(
      existing ? "Ubah Jadwal Sesi" : "Tambah Jadwal Sesi",
      `
      <form id="sessionForm">
        <div class="field"><label>Judul Sesi</label><input class="input" name="title" required value="${escapeHtml(existing?.title || "")}" placeholder="Wisuda Personal — Nadia" /></div>
        <div class="field">
          <label>Klien</label>
          <select class="select" name="client_id">
            <option value="">— Tanpa tautan klien —</option>
            ${clients.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.client_id === c.id ? "selected" : ""}>${escapeHtml(c.name)} (${escapeHtml(c.package_tier)})</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>Tanggal (WIB)</label><input class="input" type="date" name="date" required value="${startWib.date}" /></div>
        <div class="bento-grid" style="gap:10px">
          <div class="col-6 field"><label>Mulai (WIB)</label><input class="input" type="time" name="start_time" required value="${startWib.time}" /></div>
          <div class="col-6 field"><label>Selesai (WIB)</label><input class="input" type="time" name="end_time" required value="${endWib.time}" /></div>
        </div>
        <div class="field"><label>Lokasi</label><input class="input" name="location" value="${escapeHtml(existing?.location || "")}" /></div>
        <div class="field"><label>Catatan</label><textarea class="textarea" name="notes">${escapeHtml(existing?.notes || "")}</textarea></div>
        <div class="row-between" style="margin-top:14px">
          <span class="muted" style="font-size:0.78rem">Otomatis cek bentrok &amp; zona WIB.</span>
          <button type="submit" class="btn-solid">Simpan Jadwal</button>
        </div>
      </form>
      `
    );

    body.querySelector("#sessionForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const dateStr = fd.get("date");
      const startIso = new Date(`${dateStr}T${fd.get("start_time")}:00+07:00`).toISOString();
      const endIso = new Date(`${dateStr}T${fd.get("end_time")}:00+07:00`).toISOString();
      try {
        await saveSession(
          {
            id: existing?.id,
            title: fd.get("title"),
            client_id: fd.get("client_id") || null,
            location: fd.get("location"),
            notes: fd.get("notes"),
            start_at: startIso,
            end_at: endIso,
          },
          sessions
        );
        closeModal();
        toast("Jadwal berhasil disimpan.");
        app.innerHTML = "";
        renderCalendarView({ app });
      } catch (err) {
        toast(err.message);
      }
    });
  };

  app.appendChild(root);
  draw();
}
