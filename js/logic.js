/**
 * Aturan murni 26_frame (bebas DOM & jaringan) agar mudah diuji lewat `node --test`.
 */

export const PACKAGE_LIMITS = {
  basic: 20,
  premium: 30,
};

export function getPackageLimit(tier, customLimit = null) {
  if (Number.isInteger(customLimit) && customLimit > 0) return customLimit;
  const key = String(tier || "basic").toLowerCase();
  return PACKAGE_LIMITS[key] ?? PACKAGE_LIMITS.basic;
}

/**
 * Validasi waktu sesi: jam selesai harus setelah jam mulai.
 */
export function isValidSessionRange(startIso, endIso) {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return end > start;
}

/**
 * Cek bentrok jadwal:
 * - 09.00-10.00 dan 09.30-10.30 -> true
 * - 09.00-10.00 dan 10.00-11.00 -> false (berurutan tidak bentrok)
 * - sesi yang sedang diubah (id sama) tidak bentrok dengan dirinya sendiri
 */
export function hasOverlap(sessions, candidate) {
  if (!candidate || !isValidSessionRange(candidate.start_at, candidate.end_at)) {
    return false;
  }
  const cStart = new Date(candidate.start_at).getTime();
  const cEnd = new Date(candidate.end_at).getTime();

  return (sessions || []).some((s) => {
    if (!s) return false;
    if (candidate.id && s.id === candidate.id) return false;
    const sStart = new Date(s.start_at).getTime();
    const sEnd = new Date(s.end_at).getTime();
    if (!Number.isFinite(sStart) || !Number.isFinite(sEnd)) return false;
    return cStart < sEnd && cEnd > sStart;
  });
}

/**
 * Hitung dimensi proporsional tanpa memperbesar foto kecil.
 * Contoh: fitSize(6000, 4000, 1600) -> { width: 1600, height: 1067 }
 */
export function fitSize(width, height, maxDim) {
  if (width <= 0 || height <= 0 || maxDim <= 0) {
    return { width: 0, height: 0 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDim) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDim / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

/**
 * Urutkan nama file secara alami (IMG_2 sebelum IMG_10), satu nama per baris.
 */
export function fileList(names) {
  const collator = new Intl.Collator("id-ID", { numeric: true, sensitivity: "base" });
  return [...(names || [])]
    .map((n) => String(n || "").trim())
    .filter(Boolean)
    .sort((a, b) => collator.compare(a, b))
    .join("\n");
}

/**
 * Validasi batas pilihan foto klien.
 */
export function canSelectMore(selectedCount, limit) {
  return selectedCount < limit;
}

/**
 * Format tanggal ke WIB (Asia/Jakarta) sehingga sesi malam dekat tengah malam tetap tepat hari.
 */
export function toWibDateKey(isoString) {
  const d = new Date(isoString);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function formatWibTime(isoString) {
  const d = new Date(isoString);
  if (!Number.isFinite(d.getTime())) return "-";
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d) + " WIB"
  );
}

export function formatWibDateTime(isoString) {
  const d = new Date(isoString);
  if (!Number.isFinite(d.getTime())) return "-";
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d) + " WIB"
  );
}
