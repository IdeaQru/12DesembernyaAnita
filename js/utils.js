/* ==========================================================================
   UTILS — fungsi bantu umum (DOM, matematika, animasi, toast, pemuat skrip)
   ========================================================================== */
const Utils = (() => {
  'use strict';

  /* ---- Preferensi gerak: hormati "prefers-reduced-motion" ---- */
  const mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const mqCoarse = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;

  /* ---- Pembantu DOM ---- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---- Matematika ---- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  /** Menunggu sejumlah milidetik (dipakai bersama await). */
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  /** Menunggu frame berikutnya. */
  const nextFrame = () => new Promise((res) => requestAnimationFrame(() => res()));

  /**
   * Efek hitung naik (count-up) untuk angka.
   * Jika pengguna memilih kurangi gerak, angka langsung tampil.
   */
  function countUp(el, to, duration = 1600) {
    if (!el) return;
    if (U.reducedMotion || to <= 0) { el.textContent = String(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const p = clamp((now - t0) / duration, 0, 1);
      el.textContent = String(Math.round(to * easeOutCubic(p)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /**
   * Efek mengetik (typewriter). Mengembalikan Promise yang selesai saat teks tuntas.
   * `isCancelled` dipanggil tiap huruf agar bisa dibatalkan (mis. saat "Tiup Lagi").
   */
  async function typewrite(el, text, speed = 36, isCancelled = () => false) {
    el.textContent = '';
    if (U.reducedMotion) { el.textContent = text; return; }
    const chars = Array.from(text); // aman untuk emoji
    for (let i = 0; i < chars.length; i++) {
      if (isCancelled()) return;
      el.textContent += chars[i];
      const ch = chars[i];
      await wait(speed + (/[,.!?]/.test(ch) ? 160 : 0));
    }
  }

  /**
   * Memuat skrip eksternal (lazy-load) dengan beberapa alamat cadangan.
   * `urls` boleh string atau array; dicoba berurutan sampai ada yang berhasil.
   */
  function loadScript(urls, integrity) {
    const list = Array.isArray(urls) ? urls.slice() : [urls];
    const tryOne = (src) => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      const timer = setTimeout(() => { s.remove(); reject(new Error('timeout ' + src)); }, 12000);
      s.onload = () => { clearTimeout(timer); resolve(); };
      s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('gagal ' + src)); };
      document.head.appendChild(s);
    });
    return list.reduce((p, src) => p.catch(() => tryOne(src)), Promise.reject());
  }

  /** Toast kecil di bawah layar. */
  let toastTimer = 0;
  function toast(message, ms = 3200) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), ms);
  }

  /** Efek riak (ripple) pada tombol — micro-interaction. */
  function attachRipple(root = document) {
    root.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest && e.target.closest('.btn');
      if (!btn || btn.disabled || U.reducedMotion) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      const r = document.createElement('span');
      r.className = 'ripple';
      r.style.width = r.style.height = size + 'px';
      r.style.left = (e.clientX - rect.left - size / 2) + 'px';
      r.style.top = (e.clientY - rect.top - size / 2) + 'px';
      btn.appendChild(r);
      r.addEventListener('animationend', () => r.remove(), { once: true });
    }, { passive: true });
  }

  const U = {
    get reducedMotion() { return !!(mqReduce && mqReduce.matches); },
    get isCoarse() { return !!(mqCoarse && mqCoarse.matches); },
    $, $$, clamp, lerp, rand, pick, easeOutCubic,
    wait, nextFrame, countUp, typewrite, loadScript, toast, attachRipple
  };
  return U;
})();
