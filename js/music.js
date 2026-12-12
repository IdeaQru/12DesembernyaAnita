/* ==========================================================================
   MUSIC — pemutar musik latar mini (pojok kanan atas)
   --------------------------------------------------------------------------
   • Lagu dimuat dari CONFIG.musik (berkas lokal; lagu berhak cipta TIDAK disertakan)
   • Musik BARU berbunyi setelah lilin ditiup (main.js memanggil Music.start() di afterBlown),
     dimulai dari detik CONFIG.musikMulaiDetik (bawaan 14), bukan dari awal lagu. Pengulangan
     juga kembali ke detik itu.
     Saat "Buka Kejutan" ditekan hanya prime(): lagu dimuat & elemen audio dibuka kuncinya
     secara senyap (muted, langsung dijeda) supaya lolos aturan autoplay browser nanti.
   • Fade-in / fade-out volume yang halus, slider volume, loop opsional
   • Jika berkas tidak ditemukan: situs tetap jalan, muncul toast "Musik belum ditambahkan"
   ========================================================================== */
const Music = (() => {
  'use strict';

  const { clamp } = Utils;
  const audio = document.getElementById('bgm');
  const player = document.getElementById('player');
  const btn = document.getElementById('player-toggle');
  const slider = document.getElementById('player-volume');

  let cfg = null;
  let userVol = 0.6;       // volume dari slider
  let fade = 0;            // faktor fade 0..1
  let duckF = 1;           // faktor pelan sementara (1 = normal)
  let playing = false;
  let wantPlay = false;    // niat terakhir pengguna
  let fadeToken = 0;
  let lastNotice = 0;
  let sourceSet = false;
  let primed = false;

  /* ---- Volume efektif = slider × fade × duck ---- */
  function applyVolume() {
    try { audio.volume = clamp(userVol * fade * duckF, 0, 1); } catch (e) { /* iOS: volume read-only */ }
  }

  function syncUI() {
    player.classList.toggle('is-playing', playing);
    btn.setAttribute('aria-pressed', String(playing));
    btn.setAttribute('aria-label', playing ? 'Jeda musik' : 'Putar musik');
  }

  function syncSlider() {
    slider.style.setProperty('--val', String(Math.round(slider.value * 100)) + '%');
  }

  /** Transisi halus nilai fade (pakai setInterval agar tetap jalan walau tab di latar). */
  function fadeTo(target, ms) {
    const token = ++fadeToken;
    const from = fade;
    const t0 = performance.now();
    return new Promise((resolve) => {
      if (ms <= 0) { fade = target; applyVolume(); resolve(true); return; }
      const timer = setInterval(() => {
        if (token !== fadeToken) { clearInterval(timer); resolve(false); return; }
        const p = clamp((performance.now() - t0) / ms, 0, 1);
        fade = from + (target - from) * p;
        applyVolume();
        if (p >= 1) { clearInterval(timer); resolve(true); }
      }, 33);
    });
  }

  function notifyMissing() {
    const now = Date.now();
    if (now - lastNotice < 1500) return;
    lastNotice = now;
    Utils.toast('Musik belum ditambahkan');
  }

  function ensureSource() {
    if (sourceSet) return !!cfg.musik;
    sourceSet = true;
    if (!cfg.musik) return false;
    audio.preload = 'auto';   // lazy-load: baru dimuat saat dibutuhkan
    audio.src = cfg.musik;
    return true;
  }

  /** Memutar dengan fade-in. Harus dipanggil dari gestur pengguna untuk pertama kali. */
  async function play(fadeMs = 1600) {
    wantPlay = true;
    if (!ensureSource()) { playing = false; syncUI(); notifyMissing(); return false; }
    try {
      fadeToken++;          // batalkan fade-out yang sedang berjalan
      audio.muted = false;  // bisa tersisa muted dari prime()
      fade = 0;
      applyVolume();
      const p = audio.play();
      if (p && typeof p.then === 'function') await p;
      playing = true;
      syncUI();
      fadeTo(1, fadeMs);
      return true;
    } catch (err) {
      playing = false;
      syncUI();
      if (err && err.name === 'NotAllowedError') Utils.toast('Ketuk tombol putar untuk memulai musik 🎵');
      else notifyMissing();   // berkas tidak ada / format tidak didukung
      return false;
    }
  }

  /** Menjeda dengan fade-out. */
  async function pause(fadeMs = 600) {
    wantPlay = false;
    await fadeTo(0, fadeMs);
    if (wantPlay) return;       // pengguna menekan putar lagi saat fade-out
    audio.pause();
    playing = false;
    syncUI();
  }

  function toggle() { return playing ? pause() : play(1000); }

  /** Detik awal lagu setelah lilin ditiup (CONFIG.musikMulaiDetik). 0 = dari awal. */
  function startAt() {
    const t = Number(cfg.musikMulaiDetik);
    return Number.isFinite(t) && t > 0 ? t : 0;
  }

  /**
   * Lompat ke detik awal. Bila metadata lagu belum siap (currentTime akan diabaikan browser),
   * lompatannya ditunda sampai metadata terbaca. Jika lagu ternyata lebih pendek dari detik awal → dari 0.
   */
  function seekToStart() {
    const apply = () => {
      const d = audio.duration, t = startAt();
      try { audio.currentTime = (Number.isFinite(d) && t >= d) ? 0 : t; } catch (e) { /* abaikan */ }
    };
    if (audio.readyState >= 1) apply();
    else audio.addEventListener('loadedmetadata', apply, { once: true });
  }

  /** Inisialisasi: membaca CONFIG, memasang event. Tombol putar dimunculkan saat start(). */
  function init(config) {
    cfg = config;
    userVol = clamp(Number(cfg.volumeAwal), 0, 1);
    if (!Number.isFinite(userVol)) userVol = 0.6;
    audio.loop = false;       // pengulangan diatur manual (lihat 'ended') supaya kembali ke detik awal, bukan ke 0:00
    slider.value = String(userVol);
    syncSlider();
    syncUI();

    btn.addEventListener('click', toggle);
    slider.addEventListener('input', () => {
      userVol = parseFloat(slider.value);
      syncSlider();
      applyVolume();
    });
    audio.addEventListener('error', () => { playing = false; syncUI(); notifyMissing(); });
    audio.addEventListener('ended', () => {
      if (cfg.loopMusik !== false && wantPlay) {     // ulang dari detik awal (bukan dari 0:00)
        seekToStart();
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => { playing = false; syncUI(); });
        return;
      }
      playing = false;
      syncUI();
    });
  }

  /**
   * Dipanggil saat tombol "Buka Kejutan" ditekan (gestur pengguna). TIDAK ada suara yang keluar.
   * Memuat lagu dan "membuka kunci" elemen audio (play senyap lalu langsung jeda), karena beberapa
   * browser (mis. Safari/iOS) hanya mengizinkan play() di dalam gestur — padahal lagu baru dimulai
   * beberapa detik kemudian, setelah lilin ditiup.
   */
  function prime() {
    if (primed || !cfg.autoplayMusik || !ensureSource()) return;
    primed = true;
    const undo = () => {
      audio.muted = false;
      if (!wantPlay) {                       // belum ada yang meminta musik → tetap diam
        audio.pause();
        try { audio.currentTime = 0; } catch (e) { /* abaikan */ }
      }
    };
    audio.muted = true;
    let p = null;
    try { p = audio.play(); } catch (e) { /* abaikan */ }
    if (p && typeof p.then === 'function') p.then(undo, undo); else undo();
  }

  /**
   * Dipanggil saat lilin selesai ditiup: menampilkan pemutar dan, bila autoplayMusik aktif,
   * memutar lagu. Sebelum momen ini pemutar tersembunyi dan musik tidak aktif.
   */
  function start() {
    player.hidden = false;
    player.classList.add('is-visible');
    if (cfg.autoplayMusik && !playing) {
      if (ensureSource()) seekToStart();             // setiap lilin ditiup, lagu mulai dari detik awal
      return play(1800);
    }
    return Promise.resolve(false);
  }

  return { init, prime, start, toggle, pause };
})();
