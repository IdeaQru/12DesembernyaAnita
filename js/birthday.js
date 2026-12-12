/* ==========================================================================
   BIRTHDAY — logika tanggal & penggabungan CONFIG dengan parameter URL
   --------------------------------------------------------------------------
   • Format tanggal Indonesia ("25 Desember 2000")
   • Hitung umur & hitung mundur ke ulang tahun berikutnya
   • Parameter URL (?nama=Budi&tgl=2000-12-25) menimpa CONFIG
   Semua nilai dari URL diperlakukan sebagai teks biasa (tidak pernah HTML).
   ========================================================================== */
const Birthday = (() => {
  'use strict';

  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

  /**
   * Membaca tanggal lahir → {y, m, d}; mengembalikan null bila tidak valid.
   * Format yang diterima:
   *   2000-12-25  /  25/12/2000  /  25-12-2000     → lengkap dengan tahun
   *   --12-25  /  -12-25  /  12-25                  → TANPA tahun (y = null): umur tidak
   *                                                   dihitung, tanggal & hitung mundur tetap jalan
   */
  function parseDate(str) {
    const s = String(str == null ? '' : str).trim();
    let m, y = null, mo, d;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) {
      y = +m[1]; mo = +m[2]; d = +m[3];
    } else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) {
      d = +m[1]; mo = +m[2]; y = +m[3];
    } else if ((m = /^-{0,2}(\d{1,2})-(\d{1,2})$/.exec(s))) {
      mo = +m[1]; d = +m[2];
      if (mo > 12 && d <= 12) { const t = mo; mo = d; d = t; }   // "25-12" → 25 Desember
    } else {
      return null;
    }
    if (y !== null && y < 1900) return null;
    const probe = new Date(y === null ? 2000 : y, mo - 1, d);     // 2000 = tahun kabisat (29 Feb sah)
    if (probe.getMonth() !== mo - 1 || probe.getDate() !== d) return null;
    return { y, m: mo, d };
  }

  /** {y,m,d} → "25 Desember 2000" (atau "25 Desember" bila tanpa tahun) */
  function formatID(b) {
    return `${b.d} ${BULAN[b.m - 1]}` + (b.y != null ? ` ${b.y}` : '');
  }

  /** Nilai atribut datetime untuk <time>: "2000-12-25" atau "12-25" (tanpa tahun). */
  function toDatetimeAttr(b) {
    const p = (n) => String(n).padStart(2, '0');
    return (b.y != null ? b.y + '-' : '') + p(b.m) + '-' + p(b.d);
  }

  /** Tanggal ulang tahun pada tahun tertentu (29 Feb di tahun biasa → 28 Feb). */
  function birthdayInYear(b, year) {
    let d = b.d;
    if (b.m === 2 && d === 29 && !isLeap(year)) d = 28;
    return new Date(year, b.m - 1, d);
  }

  /** Umur (tahun penuh) pada waktu `now`. */
  function ageAt(b, now) {
    let age = now.getFullYear() - b.y;
    if (now < birthdayInYear(b, now.getFullYear())) age--;
    return Math.max(0, age);
  }

  /**
   * Info hitung mundur ke ulang tahun berikutnya.
   * isToday = true bila hari ini tepat hari ulang tahunnya.
   */
  function countdown(b, now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let target = birthdayInYear(b, now.getFullYear());
    const isToday = target.getTime() === today.getTime();
    if (!isToday && target < today) target = birthdayInYear(b, now.getFullYear() + 1);
    const diff = isToday ? 0 : Math.max(0, target - now);
    const sec = Math.floor(diff / 1000);
    return {
      isToday,
      target,
      days: Math.floor(sec / 86400),
      hours: Math.floor((sec % 86400) / 3600),
      minutes: Math.floor((sec % 3600) / 60),
      seconds: sec % 60
    };
  }

  /**
   * Menggabungkan CONFIG + parameter URL, lalu menghitung nilai turunan:
   *   tanggalTeks, umurAkhir, lilinAkhir, lahir (objek {y,m,d} atau null)
   */
  function resolve(search = window.location.search) {
    const cfg = Object.assign({}, CONFIG);
    cfg.pesanTambahan = Array.isArray(CONFIG.pesanTambahan) ? CONFIG.pesanTambahan.slice() : [];

    const q = new URLSearchParams(search);
    // Ambil teks dari URL: dipangkas & dibatasi panjangnya agar tampilan tetap rapi.
    const text = (key, max) => {
      const v = q.get(key);
      return v && v.trim() ? v.trim().slice(0, max) : null;
    };

    const nama = text('nama', 40);
    if (nama) {
      cfg.nama = nama;
      cfg.namaLengkap = ''; // nama lengkap milik orang lain → jangan ikut tampil
    }
    const lengkap = text('lengkap', 80);
    if (lengkap) cfg.namaLengkap = lengkap;

    const tgl = text('tgl', 10);
    if (tgl && parseDate(tgl)) {
      cfg.tanggalLahir = tgl;
      cfg.umur = 'auto'; // umur manual milik orang lain → hitung ulang dari tanggal baru
    }
    const umur = text('umur', 3);
    if (umur && /^\d{1,3}$/.test(umur)) cfg.umur = parseInt(umur, 10);

    const judul = text('judul', 60);
    if (judul) cfg.judul = judul;
    const pesan = text('pesan', 300);
    if (pesan) cfg.pesanUtama = pesan;
    const doa = text('doa', 600);
    if (doa) {
      const list = doa.split('|').map((s) => s.trim().slice(0, 140)).filter(Boolean).slice(0, 8);
      if (list.length) cfg.pesanTambahan = list;
    }
    const dari = text('dari', 60);
    if (dari) cfg.dariSiapa = /^dari\b/i.test(dari) ? dari : 'Dari: ' + dari;
    const lilin = text('lilin', 2);
    if (lilin && /^\d{1,2}$/.test(lilin)) cfg.jumlahLilin = parseInt(lilin, 10);

    // ---- Nilai turunan ----
    const now = new Date();
    const lahir = parseDate(cfg.tanggalLahir);
    cfg.lahir = lahir;
    cfg.tanggalTeks = lahir ? formatID(lahir) : '';
    cfg.tanggalAttr = lahir ? toDatetimeAttr(lahir) : '';

    // umur otomatis hanya bisa dihitung bila tahun lahir diketahui
    const autoAge = lahir && lahir.y != null ? ageAt(lahir, now) : null;
    let umurAkhir = null;
    if (cfg.umur === 'auto' || cfg.umur == null || cfg.umur === '') {
      umurAkhir = autoAge;
    } else {
      const n = parseInt(cfg.umur, 10);
      umurAkhir = Number.isFinite(n) && n >= 0 ? n : autoAge;
    }
    cfg.umurAkhir = umurAkhir;

    let lilinAkhir;
    if (cfg.jumlahLilin === 'auto' || cfg.jumlahLilin == null || cfg.jumlahLilin === '') {
      lilinAkhir = Math.min(10, umurAkhir == null ? 5 : umurAkhir);
    } else {
      const n = parseInt(cfg.jumlahLilin, 10);
      lilinAkhir = Number.isFinite(n) ? n : 5;
    }
    cfg.lilinAkhir = Math.max(1, Math.min(15, lilinAkhir));

    return cfg;
  }

  return { parseDate, formatID, ageAt, countdown, resolve };
})();
