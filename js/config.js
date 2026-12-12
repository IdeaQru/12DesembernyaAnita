/* ==========================================================================
   CONFIG — nilai bawaan + pemuat config.json
   --------------------------------------------------------------------------
   ★ Yang perlu kamu edit adalah  config.json  (di folder utama), BUKAN berkas ini.
   Berkas ini hanya berisi:
     1) CONFIG  → nilai bawaan/cadangan, dipakai bila config.json tidak terbaca
                  atau ada kolom yang kosong/salah tipe.
     2) ConfigLoader → membaca config.json lalu menimpa nilai bawaan.

   Urutan prioritas (yang terakhir menang):
     nilai bawaan di sini  <  config.json  <  parameter URL (?nama=Budi&tgl=2000-12-25)

   Catatan: browser tidak mengizinkan membaca config.json bila index.html dibuka
   dengan klik dua kali (file://). Jalankan  jalankan.bat  atau unggah ke hosting.
   ========================================================================== */
const CONFIG = {
  nama: "Nama Panggilan",
  namaLengkap: "Nama Lengkap",
  tanggalLahir: "2000-12-25",       // format YYYY-MM-DD
  umur: "auto",                     // "auto" = dihitung dari tanggalLahir, atau angka manual
  judul: "Selamat Ulang Tahun",
  pesanUtama: "Semoga hari ini penuh tawa, cinta, dan semua hal indah.",
  pesanTambahan: ["Doa 1", "Doa 2", "Doa 3"],
  dariSiapa: "Dari: Seseorang yang sayang kamu",
  musik: "assets/selamat-ulang-tahun.mp3",
  musikMulaiDetik: 14,              // musik mulai dari detik ini setelah lilin ditiup (0 = dari awal lagu)
  autoplayMusik: true,
  jumlahLilin: "auto",              // "auto" = sesuai umur (maksimal 10), atau angka 1–15
  loopMusik: true,
  volumeAwal: 0.6
};

const ConfigLoader = (() => {
  'use strict';

  const FILE = 'config.json';

  const isStr = (v) => typeof v === 'string';
  const isBool = (v) => typeof v === 'boolean';
  const isAutoOrNum = (v) => v === 'auto' || (typeof v === 'number' && isFinite(v)) ||
    (isStr(v) && /^\s*\d{1,3}\s*$/.test(v));

  /** Menyalin kolom dari JSON ke CONFIG hanya bila tipenya benar; kolom lain diabaikan. */
  function apply(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;

    // teks wajib terisi (kosong → pakai bawaan)
    ['nama', 'tanggalLahir', 'judul', 'pesanUtama', 'dariSiapa', 'musik'].forEach((k) => {
      if (isStr(data[k]) && data[k].trim()) CONFIG[k] = data[k].trim();
    });
    // nama lengkap boleh dikosongkan ("") untuk menyembunyikannya
    if (isStr(data.namaLengkap)) CONFIG.namaLengkap = data.namaLengkap.trim();

    if (isAutoOrNum(data.umur)) CONFIG.umur = data.umur;
    if (isAutoOrNum(data.jumlahLilin)) CONFIG.jumlahLilin = data.jumlahLilin;

    if (Array.isArray(data.pesanTambahan)) {
      CONFIG.pesanTambahan = data.pesanTambahan
        .filter((s) => isStr(s) && s.trim()).map((s) => s.trim());
    }
    ['autoplayMusik', 'loopMusik'].forEach((k) => {
      if (isBool(data[k])) CONFIG[k] = data[k];
    });
    if (typeof data.musikMulaiDetik === 'number' && isFinite(data.musikMulaiDetik)) {
      CONFIG.musikMulaiDetik = Math.max(0, data.musikMulaiDetik);
    }
    if (typeof data.volumeAwal === 'number' && isFinite(data.volumeAwal)) {
      CONFIG.volumeAwal = Math.min(1, Math.max(0, data.volumeAwal));
    }
  }

  /**
   * Memuat config.json. Selalu mengembalikan objek status (tidak pernah melempar):
   *   { ok: true }
   *   { ok: false, reason: 'file' | 'notfound' | 'invalid' | 'network', message }
   * Bila gagal, nilai bawaan di atas tetap dipakai.
   */
  async function load() {
    let res;
    try {
      res = await fetch(FILE, { cache: 'no-store' });   // no-store: hasil edit langsung terlihat saat refresh
    } catch (err) {
      return { ok: false, reason: window.location.protocol === 'file:' ? 'file' : 'network', message: String(err && err.message || err) };
    }
    if (!res.ok) return { ok: false, reason: 'notfound', message: 'HTTP ' + res.status };

    let data;
    try {
      data = JSON.parse((await res.text()).replace(/^﻿/, ''));   // buang BOM bawaan Notepad
    } catch (err) {
      return { ok: false, reason: 'invalid', message: String(err && err.message || err) };
    }
    apply(data);
    return { ok: true };
  }

  /** Teks peringatan ramah untuk pemilik website bila config.json gagal dibaca. */
  function explain(status) {
    switch (status.reason) {
      case 'file':
        return 'config.json tidak bisa dibaca karena halaman dibuka langsung dari berkas (file://). ' +
          'Yang tampil sekarang adalah data bawaan. Buka lewat jalankan.bat atau unggah ke hosting.';
      case 'notfound':
        return 'config.json tidak ditemukan di folder yang sama dengan index.html. Menampilkan data bawaan.';
      case 'invalid':
        return 'config.json tidak valid — periksa tanda koma dan tanda kutip. Detail: ' + status.message;
      default:
        return 'config.json gagal dimuat. Menampilkan data bawaan.';
    }
  }

  return { load, explain };
})();
