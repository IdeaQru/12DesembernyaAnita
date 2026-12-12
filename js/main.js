/* ==========================================================================
   MAIN — alur halaman (storytelling) dan penghubung semua modul
   --------------------------------------------------------------------------
   Urutan: splash → hero → panggung kue 3D → tiup lilin → kartu ucapan
           → penutup (hitung mundur + "Tiup Lagi")
   Semua teks personal dirender dari CONFIG (js/config.js) + parameter URL.
   ========================================================================== */
(function () {
  'use strict';

  const { $, $$, wait, clamp } = Utils;

  /**
   * Konfigurasi akhir = CONFIG bawaan + config.json + parameter URL + nilai turunan.
   * Diisi di init() setelah config.json selesai dibaca.
   */
  let cfg = null;

  const state = {
    opened: false,
    blowing: false,
    blown: false,
    micOn: false,
    micOk: false,
    cake: null,
    wishRun: 0,          // penanda proses ucapan (untuk membatalkan saat "Tiup Lagi")
    cdTimer: 0
  };

  const el = {
    splash: $('#splash'), btnOpen: $('#btn-open'), splashHint: $('#splash-hint'), cfgWarn: $('#config-warning'),
    main: $('#main'), hero: $('#hero'), title: $('#hero-title'), name: $('#hero-name'),
    splashName: $('#splash-title'), fullname: $('#hero-fullname'),
    special: $('#hero-special'), chipDate: $('#chip-date'), heroDate: $('#hero-date'),
    ageWrap: $('#age-wrap'), ageNum: $('#age-num'),
    stageTitle: $('#stage-title'), cakeStage: $('#cake-stage'), loading: $('#cake-loading'),
    btnBlow: $('#btn-blow'), btnMic: $('#btn-mic'), micLabel: $('#btn-mic-label'),
    micPanel: $('#mic-panel'), micBar: $('#mic-bar'), micNote: $('#mic-note'), status: $('#stage-status'),
    wish: $('#wish'), wishText: $('#wish-text'), wishList: $('#wish-list'),
    closing: $('#closing'), cdCard: $('#countdown-card'), cdTitle: $('.countdown__title'),
    cdGrid: $('#countdown'), cdSpecial: $('#special-today'),
    cdD: $('#cd-d'), cdH: $('#cd-h'), cdM: $('#cd-m'), cdS: $('#cd-s'),
    btnAgain: $('#btn-again')
  };

  const DEFAULT_STAGE_TITLE = el.stageTitle.textContent;
  const show = (node, on) => { node.hidden = !on; };
  const say = (msg) => { el.status.textContent = msg; };

  /* ======================================================================
     Render: isi halaman dari CONFIG
     ====================================================================== */

  /** Judul → huruf per huruf (untuk animasi muncul bergantian). Teks asli tetap tersedia untuk pembaca layar. */
  function buildTitle(h1, text) {
    h1.textContent = '';
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = text;
    const vis = document.createElement('span');
    vis.className = 'hero__letters';
    vis.setAttribute('aria-hidden', 'true');
    let i = 0;
    text.split(/(\s+)/).forEach((chunk) => {
      if (!chunk) return;
      if (/^\s+$/.test(chunk)) { vis.appendChild(document.createTextNode(' ')); return; }
      const word = document.createElement('span');
      word.className = 'word';
      Array.from(chunk).forEach((ch) => {
        const s = document.createElement('span');
        s.className = 'letter';
        s.textContent = ch;
        s.style.setProperty('--i', String(i++));
        word.appendChild(s);
      });
      vis.appendChild(word);
    });
    h1.append(sr, vis);
  }

  function render() {
    // 1) semua elemen ber-atribut data-bind diisi dari cfg (selalu lewat textContent → aman dari HTML)
    $$('[data-bind]').forEach((node) => {
      const v = cfg[node.dataset.bind];
      node.textContent = v == null ? '' : String(v);
    });
    document.title = cfg.judul + ', ' + cfg.nama + ' 🎂';

    // 2) judul huruf-per-huruf
    buildTitle(el.title, cfg.judul);

    // 3) nama panjang → ukuran font diperkecil agar tidak terpotong
    const len = Array.from(cfg.nama).length;
    const scale = clamp(1 - Math.max(0, len - 8) * 0.04, 0.5, 1);
    el.name.style.setProperty('--name-scale', scale.toFixed(2));
    el.splashName.style.setProperty('--name-scale', scale.toFixed(2));

    // 4) nama lengkap hanya tampil bila ada dan berbeda dari nama panggilan
    const full = String(cfg.namaLengkap || '').trim();
    show(el.fullname, !!full && full.toLowerCase() !== String(cfg.nama).trim().toLowerCase());

    // 5) tanggal lahir (format Indonesia) & umur
    show(el.chipDate, !!cfg.lahir);
    if (cfg.lahir) el.heroDate.setAttribute('datetime', cfg.tanggalAttr);
    show(el.ageWrap, cfg.umurAkhir != null);

    // 6) daftar doa
    cfg.pesanTambahan.forEach((text) => {
      const li = document.createElement('li');
      const ico = document.createElement('span');
      ico.className = 'wish__ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.textContent = '💗';
      const span = document.createElement('span');
      span.textContent = text;
      li.append(ico, span);
      el.wishList.appendChild(li);
    });

    // 7) petunjuk di splash hanya relevan bila musik autoplay
    show(el.splashHint, !!cfg.autoplayMusik);

    // 8) mode "hari ini hari spesial kamu"
    if (cfg.lahir && Birthday.countdown(cfg.lahir).isToday) {
      show(el.special, true);
      document.body.classList.add('is-birthday');
    }

    // 9) opsi mikrofon hanya bila diaktifkan dan didukung browser
    const micOk = cfg.tiupDenganMikrofon !== false && MicBlow.supported();
    state.micOk = micOk;
    show(el.btnMic, micOk);
    show(el.micNote, micOk);
  }

  /* ======================================================================
     Animasi muncul saat di-scroll (IntersectionObserver)
     ====================================================================== */
  let revealIO = null;
  function setupReveal() {
    if (!('IntersectionObserver' in window)) { $$('.reveal').forEach((n) => n.classList.add('in')); return; }
    revealIO = new IntersectionObserver((entries, obs) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); obs.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    $$('.reveal').forEach((n) => revealIO.observe(n));
  }

  /* ======================================================================
     Splash → buka kejutan
     ====================================================================== */
  function openSurprise() {
    if (state.opened) return;
    state.opened = true;

    Music.prime();                                   // senyap: hanya membuka kunci autoplay (harus di dalam gestur klik); musik mulai setelah lilin ditiup
    el.splash.classList.add('is-leaving');
    document.documentElement.classList.remove('is-locked');
    document.body.classList.remove('is-locked');
    el.main.removeAttribute('inert');
    FX.enableTrail();

    el.hero.classList.add('is-play');
    Sparkles.attach($('#title-sparkles'), 14);
    if (cfg.umurAkhir != null) setTimeout(() => Utils.countUp(el.ageNum, cfg.umurAkhir, 1800), 900);

    setTimeout(() => {
      el.splash.hidden = true;
      el.hero.focus({ preventScroll: true });
    }, 850);

    loadCake();                                      // lazy-load Three.js baru setelah dibuka
  }

  /* ======================================================================
     Kue 3D (dengan fallback 2D)
     ====================================================================== */
  const cakeOpts = {
    candles: 1,                                      // diisi dari cfg.lilinAkhir di init()
    onTap: () => blow(),
    onBlown: () => afterBlown(),
    onContextLost: () => swapToSvg()
  };

  async function loadCake() {
    let cake = null;
    try {
      if (!Cake3D.supported()) throw new Error('WebGL tidak didukung');
      cake = await Cake3D.create(el.cakeStage, cakeOpts);
    } catch (err) {
      console.info('[kue] memakai kue 2D:', err && err.message);
      cake = CakeSVG.create(el.cakeStage, cakeOpts);
    }
    state.cake = cake;
    el.cakeStage.classList.add('is-ready');
    el.cakeStage.setAttribute('aria-busy', 'false');
    el.loading.hidden = true;
    el.btnBlow.disabled = false;
  }

  /** Konteks WebGL hilang (jarang) → ganti ke kue 2D. */
  function swapToSvg() {
    if (!state.cake || state.cake.kind === 'svg') return;
    try { state.cake.destroy(); } catch (e) { /* abaikan */ }
    state.cake = CakeSVG.create(el.cakeStage, cakeOpts);
    if (state.blown) state.cake.blowOut && setTimeout(() => state.cake.blowOut(), 1300);
  }

  /* ======================================================================
     Tiup lilin
     ====================================================================== */
  function blow() {
    if (!state.cake || state.blowing || state.blown) return;
    if (!state.cake.blowOut()) {                     // lilin belum menyala (kue masih turun)
      Utils.toast('Sebentar ya, lilinnya sedang dinyalakan 🕯️', 2200);
      return;
    }
    state.blowing = true;
    stopMic();
    el.btnBlow.disabled = true;
    say('Lilin ditiup…');
  }

  function afterBlown() {
    state.blowing = false;
    state.blown = true;
    el.btnBlow.textContent = 'Lilin sudah padam ✨';
    el.stageTitle.textContent = 'Semoga permintaanmu terkabul 💖';
    say('Lilin sudah padam. Selamat ulang tahun, ' + cfg.nama + '!');

    FX.celebrate(state.cake.getAnchor());            // confetti
    Balloons.launch(14);                             // balon naik
    Music.start();                                   // musik baru aktif sekarang, setelah lilin padam
    revealWish();
  }

  /* ======================================================================
     Kartu ucapan: mengetik pesan utama, lalu doa satu per satu
     ====================================================================== */
  function whenVisible(node, timeout = 7000) {
    return new Promise((resolve) => {
      if (!('IntersectionObserver' in window)) { resolve(); return; }
      const io = new IntersectionObserver((es) => {
        if (es[0].isIntersecting) { io.disconnect(); resolve(); }
      }, { threshold: 0.3 });
      io.observe(node);
      setTimeout(() => { io.disconnect(); resolve(); }, timeout);
    });
  }

  async function revealWish() {
    const run = ++state.wishRun;
    const cancelled = () => run !== state.wishRun;

    show(el.wish, true);
    show(el.closing, true);
    startCountdown();
    await Utils.nextFrame();
    await Utils.nextFrame();
    el.wish.classList.add('is-open');

    // setelah perayaan berjalan, gulir halus ke kartu (batal bila pengguna menggulir sendiri)
    let userMoved = false;
    const stopAuto = () => { userMoved = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, stopAuto, { once: true, passive: true }));
    await wait(2300);
    if (cancelled()) return;
    if (!userMoved) el.wish.scrollIntoView({ behavior: Utils.reducedMotion ? 'auto' : 'smooth', block: 'center' });
    ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.removeEventListener(ev, stopAuto));

    await whenVisible(el.wish.firstElementChild);
    if (cancelled()) return;
    await wait(250);
    await Utils.typewrite(el.wishText, cfg.pesanUtama, 38, cancelled);
    if (cancelled()) return;
    el.wishText.classList.add('is-done');            // caret berhenti berkedip

    for (const li of Array.from(el.wishList.children)) {
      if (cancelled()) return;
      li.classList.add('is-show');
      await wait(Utils.reducedMotion ? 0 : 800);
    }
  }

  /* ======================================================================
     Hitung mundur ke ulang tahun berikutnya
     ====================================================================== */
  const pad2 = (n) => String(n).padStart(2, '0');

  function tickCountdown() {
    const c = Birthday.countdown(cfg.lahir);
    if (c.isToday) {
      el.cdTitle.textContent = 'Hari ini hari spesial kamu!';
      show(el.cdGrid, false);
      show(el.cdSpecial, true);
      if (el.special.hidden) { show(el.special, true); document.body.classList.add('is-birthday'); }
      return;
    }
    el.cdTitle.textContent = 'Menuju ulang tahun berikutnya';
    show(el.cdGrid, true);
    show(el.cdSpecial, false);
    el.cdD.textContent = String(c.days);
    el.cdH.textContent = pad2(c.hours);
    el.cdM.textContent = pad2(c.minutes);
    el.cdS.textContent = pad2(c.seconds);
  }

  function startCountdown() {
    stopCountdown();
    if (!cfg.lahir) { show(el.cdCard, false); return; }
    tickCountdown();
    state.cdTimer = setInterval(tickCountdown, 1000);
  }
  function stopCountdown() { clearInterval(state.cdTimer); state.cdTimer = 0; }

  /* ======================================================================
     "Tiup Lagi": kembali ke kue, nyalakan lilin, sembunyikan ucapan
     ====================================================================== */
  function scrollToEl(node, block = 'center') {
    return new Promise((resolve) => {
      const reduced = Utils.reducedMotion;
      node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block });
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('scrollend', finish);
        resolve();
      };
      window.addEventListener('scrollend', finish, { once: true });
      setTimeout(finish, reduced ? 40 : 1000);
    });
  }

  async function replay() {
    if (!state.blown || !state.cake) return;
    state.wishRun++;                                 // batalkan ketikan yang masih berjalan
    el.btnAgain.disabled = true;
    await scrollToEl($('#stage'), 'start');          // seksi kue = tepat satu layar

    stopCountdown();
    show(el.wish, false);
    show(el.closing, false);
    el.wish.classList.remove('is-open');
    el.wishText.textContent = '';
    el.wishText.classList.remove('is-done');
    $$('li', el.wishList).forEach((li) => li.classList.remove('is-show'));

    Music.pause();                                   // lilin menyala lagi → musik diam sampai ditiup lagi
    state.blown = false;
    state.blowing = false;
    el.btnBlow.textContent = 'Tiup Lilin 🎂';
    el.btnBlow.disabled = false;
    el.btnAgain.disabled = false;
    el.stageTitle.textContent = DEFAULT_STAGE_TITLE;
    say('Lilin dinyalakan kembali.');
    state.cake.relight();
  }

  /* ======================================================================
     Tiup lewat mikrofon (opsional, sopan, dengan fallback ke tombol)
     ====================================================================== */
  function micUI(on) {
    state.micOn = on;
    el.btnMic.setAttribute('aria-pressed', String(on));
    el.micLabel.textContent = on ? 'Batalkan mic' : 'Tiup lewat mic';
    show(el.micPanel, on);
    show(el.micNote, !on && state.micOk);            // catatan & panel bergantian di sel yang sama
    if (!on) el.micBar.style.setProperty('--lv', '0');
  }

  function stopMic() {
    if (!state.micOn && !MicBlow.running) return;
    MicBlow.stop();
    micUI(false);
    if (state.cake) state.cake.setBlowLevel(0);
    Music.resume();
  }

  async function toggleMic() {
    if (state.micOn) { stopMic(); return; }
    if (state.blown || state.blowing || !state.cake) return;
    micUI(true);                                     // izin diminta oleh browser setelah tombol ini ditekan
    const ok = await MicBlow.start({
      onLevel: (lv) => {
        if (state.cake) state.cake.setBlowLevel(lv);
        el.micBar.style.setProperty('--lv', lv.toFixed(2));
      },
      onBlow: () => { stopMic(); blow(); },
      onDenied: () => Utils.toast('Izin mikrofon ditolak — tiup lewat tombol saja ya 💗', 4200),
      onUnsupported: () => Utils.toast('Browser ini belum mendukung tiup lewat mikrofon — pakai tombol saja ya 💗', 4200)
    });
    if (!ok) { micUI(false); return; }
    if (!state.micOn) { MicBlow.stop(); return; }    // dibatalkan saat menunggu izin
    Music.suspend();                                 // agar suara lagu tidak terbaca sebagai tiupan
    say('Mikrofon aktif. Tiup ke arah mikrofon.');
  }

  /* ======================================================================
     Pasang semuanya
     ====================================================================== */
  async function init() {
    // kunci scroll + nonaktifkan konten sampai kejutan dibuka
    document.documentElement.classList.add('is-locked');
    el.main.setAttribute('inert', '');

    // baca config.json (bila gagal, nilai bawaan dipakai dan pemilik diberi tahu alasannya)
    const status = await ConfigLoader.load();
    cfg = Birthday.resolve();
    cakeOpts.candles = cfg.lilinAkhir;
    // kumpulkan peringatan untuk pemilik website (tampil di splash)
    const warns = [];
    if (!status.ok) {
      warns.push(ConfigLoader.explain(status));
      console.warn('[config.json]', status.reason, status.message);
    }
    if (!cfg.lahir) {
      warns.push('tanggalLahir ("' + cfg.tanggalLahir + '") tidak valid, jadi tanggal, umur, dan hitung mundur disembunyikan. ' +
        'Pakai format YYYY-MM-DD (mis. 2000-12-25) atau tanpa tahun: --MM-DD (mis. --12-25).');
    }
    if (warns.length) {
      el.cfgWarn.textContent = warns.join('\n');
      show(el.cfgWarn, true);
    }

    render();
    Decor.init();
    Music.init(cfg);
    Utils.attachRipple();
    setupReveal();

    el.btnOpen.addEventListener('click', openSurprise);
    el.btnBlow.addEventListener('click', blow);
    el.btnMic.addEventListener('click', toggleMic);
    el.btnAgain.addEventListener('click', replay);

    // tab ditinggalkan → matikan mikrofon
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopMic(); });

    // semua data siap → tombol utama aktif; fokus awal ke sana (membantu pengguna keyboard / pembaca layar)
    el.btnOpen.disabled = false;
    el.btnOpen.focus({ preventScroll: true });
  }

  init().catch((err) => {
    console.error('[init]', err);
    el.btnOpen.disabled = false;                     // jangan biarkan pengunjung terjebak di splash
  });
})();
