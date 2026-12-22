# Daftar Uji Keamanan & Fungsional (26_frame)

## Tahap 1 — RLS & Autentikasi
- [ ] Tanpa login, query `select *` ke tabel `clients`, `galleries`, `photos`, `selections`, `sessions`, dan `admins` menghasilkan 0 baris atau ditolak.
- [ ] Login dengan akun bukan admin ditolak dan otomatis sign out.

## Tahap 2 — Klien & Kalender
- [ ] Jalankan `node --test tests/logic.test.mjs` dan pastikan semua lulus.
- [ ] Jadwal bentrok (09.00–10.00 vs 09.30–10.30 WIB) ditolak.
- [ ] Sesi malam pukul 23.30 WIB tampil pada tanggal WIB yang benar.

## Tahap 3 — Galeri & Unggah
- [ ] Foto potret dari HP/Sony A6000 tidak miring setelah dikecilkan ke 1600 px dan 400 px.
- [ ] Nama file sama diunggah dua kali tidak saling menimpa.
- [ ] Menghapus galeri juga menghapus seluruh berkas di bucket privat.

## Tahap 4 — Edge Function & Klien
- [ ] PIN salah mengembalikan status `401`.
- [ ] Percobaan salah ke-6 mengembalikan status `429` (blokir 15 menit).
- [ ] Foto ke-21 pada paket Basic mengembalikan status `409`.
- [ ] Simpan setelah dikunci mengembalikan status `409`.
- [ ] Foto milik galeri lain mengembalikan status `400`.
- [ ] Sinyal putus saat menyimpan tetap mempertahankan pilihan di layar.
