import test from "node:test";
import assert from "node:assert/strict";
import { hasOverlap, isValidSessionRange, fitSize, fileList, toWibDateKey } from "../js/logic.js";

test("hasOverlap mendeteksi bentrok jadwal dengan benar", () => {
  const sessions = [
    { id: "1", start_at: "2026-12-26T02:00:00Z", end_at: "2026-12-26T03:00:00Z" }, // 09.00-10.00 WIB
  ];
  assert.equal(hasOverlap(sessions, { start_at: "2026-12-26T02:30:00Z", end_at: "2026-12-26T03:30:00Z" }), true);
  assert.equal(hasOverlap(sessions, { start_at: "2026-12-26T03:00:00Z", end_at: "2026-12-26T04:00:00Z" }), false);
  // Sesi yang sedang diubah tidak bentrok dengan dirinya sendiri
  assert.equal(hasOverlap(sessions, { id: "1", start_at: "2026-12-26T02:00:00Z", end_at: "2026-12-26T03:00:00Z" }), false);
});

test("isValidSessionRange menolak jam selesai sebelum jam mulai", () => {
  assert.equal(isValidSessionRange("2026-12-26T04:00:00Z", "2026-12-26T03:00:00Z"), false);
  assert.equal(isValidSessionRange("2026-12-26T03:00:00Z", "2026-12-26T03:00:00Z"), false);
  assert.equal(isValidSessionRange("2026-12-26T02:00:00Z", "2026-12-26T03:00:00Z"), true);
});

test("fitSize mengecilkan proporsional tanpa memperbesar foto kecil", () => {
  assert.deepEqual(fitSize(6000, 4000, 1600), { width: 1600, height: 1067 });
  assert.deepEqual(fitSize(800, 600, 1600), { width: 800, height: 600 });
});

test("fileList mengurutkan secara alami satu nama per baris", () => {
  const out = fileList(["IMG_10.jpg", "IMG_2.jpg", "IMG_1.jpg"]);
  assert.equal(out, "IMG_1.jpg\nIMG_2.jpg\nIMG_10.jpg");
});

test("toWibDateKey menampilkan sesi malam pada tanggal WIB yang benar", () => {
  // 2026-12-26 17:30 UTC = 2026-12-27 00:30 WIB
  assert.equal(toWibDateKey("2026-12-26T17:30:00Z"), "2026-12-27");
});
