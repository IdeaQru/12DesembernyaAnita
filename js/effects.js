/* ==========================================================================
   EFFECTS — confetti, hati mengikuti kursor, balon, dekorasi latar, kilau
   --------------------------------------------------------------------------
   • FX        : satu canvas 2D ringan untuk confetti & partikel hati/kilau
   • Balloons  : balon pink-putih yang naik dari bawah (elemen DOM + SVG)
   • Decor     : hati, bintang, kelopak, dan bokeh melayang di latar belakang
   • Sparkles  : kilau kecil di sekitar judul
   Semua efek menghormati prefers-reduced-motion.
   ========================================================================== */

/* ---------------------------------------------------------------------------
   FX — mesin partikel di atas satu <canvas> (loop hanya jalan saat ada partikel)
   --------------------------------------------------------------------------- */
const FX = (() => {
  'use strict';

  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');
  const { rand, pick } = Utils;

  const MAX_PARTS = Utils.isCoarse ? 170 : 280;           // batas partikel (jaga 60fps di HP)
  const CONFETTI = ['#FFFFFF', '#FFD6E8', '#FFB6D5', '#FF8FC0', '#E0559A', '#FBE3A3', '#F6D98F'];
  const HEARTS = ['#FF8FC0', '#FFB6D5', '#E0559A', '#FFD6E8'];

  let W = 0, H = 0, dpr = 1;
  let raf = 0, last = 0;
  let rainLeft = 0, rainAcc = 0, rainRate = 0;
  const parts = [];

  /* ---- Ukuran canvas (dibatasi devicePixelRatio maks 2) ---- */
  function resize(force) {
    const w = window.innerWidth, h = window.innerHeight;
    // Abaikan perubahan tinggi kecil (bilah alamat HP naik-turun saat scroll)
    if (!force && w === W && Math.abs(h - H) < 120) return;
    W = w; H = h;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize(true);
  window.addEventListener('resize', () => resize(false), { passive: true });

  /* ---- Sprite hati & kilau digambar sekali lalu di-cache ---- */
  const cache = {};
  function sprite(kind, color) {
    const key = kind + color;
    if (cache[key]) return cache[key];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.beginPath();
    if (kind === 'heart') {
      g.moveTo(32, 58);
      g.bezierCurveTo(8, 42, 2, 26, 8, 16);
      g.bezierCurveTo(14, 6, 28, 8, 32, 20);
      g.bezierCurveTo(36, 8, 50, 6, 56, 16);
      g.bezierCurveTo(62, 26, 56, 42, 32, 58);
    } else {
      g.moveTo(32, 3);
      g.quadraticCurveTo(34, 30, 61, 32);
      g.quadraticCurveTo(34, 34, 32, 61);
      g.quadraticCurveTo(30, 34, 3, 32);
      g.quadraticCurveTo(30, 30, 32, 3);
    }
    g.closePath();
    g.fill();
    if (kind === 'heart') { // kilap kecil agar terlihat manis
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.beginPath();
      g.ellipse(19, 21, 6, 3.6, -0.7, 0, Math.PI * 2);
      g.fill();
    }
    return (cache[key] = c);
  }

  /* ---- Pembuat partikel ---- */
  function confettiPiece(x, y, vx, vy) {
    const r = Math.random();
    const shape = r < 0.5 ? 'rect' : r < 0.72 ? 'circle' : r < 0.88 ? 'heart' : 'star';
    const color = pick(CONFETTI);
    const size = rand(7, 13);
    return {
      kind: 'confetti', shape, color, x, y, vx, vy,
      w: size, h: size * rand(0.5, 0.9),
      rot: rand(0, 6.28), vr: rand(-6, 6),
      tilt: rand(0, 6.28), vt: rand(4, 11),
      g: 520, drag: 0.985, vmax: rand(130, 220),
      sw: rand(2, 4), swA: rand(20, 50), ph: rand(0, 6.28),
      life: 0, max: rand(3.2, 5.2),
      outline: color === '#FFFFFF' || color === '#FFD6E8'
    };
  }

  /** Letupan confetti dari titik (x,y). angle dalam radian, spread = lebar sebaran. */
  function burst(x, y, count, opt = {}) {
    const angle = opt.angle != null ? opt.angle : -Math.PI / 2;
    const spread = opt.spread != null ? opt.spread : Math.PI * 2;
    const power = opt.power || 700;
    const n = Math.round(count * (Utils.isCoarse ? 0.65 : 1));
    for (let i = 0; i < n && parts.length < MAX_PARTS; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const s = power * rand(0.35, 1);
      parts.push(confettiPiece(x, y, Math.cos(a) * s, Math.sin(a) * s));
    }
    kick();
  }

  /** Hati/kilau kecil yang melayang naik (efek mengikuti kursor / sentuhan). */
  function trail(x, y) {
    if (parts.length >= MAX_PARTS) return;
    const heart = Math.random() < 0.72;
    parts.push({
      kind: 'trail', shape: heart ? 'heart' : 'star', color: pick(HEARTS),
      x: x + rand(-6, 6), y: y + rand(-4, 4),
      vx: rand(-20, 20), vy: rand(-80, -35), g: -8, drag: 0.992,
      rot: rand(-0.5, 0.5), vr: rand(-1.4, 1.4), size: rand(10, 19),
      life: 0, max: rand(0.8, 1.3)
    });
    kick();
  }

  /* ---- Simulasi & gambar ---- */
  function step(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max || p.y > H + 50) { parts.splice(i, 1); continue; }
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy += p.g * dt;
      if (p.kind === 'confetti') {
        p.vy = Math.min(p.vy * d, p.vmax);                  // kecepatan jatuh dibatasi → melayang
        p.x += Math.sin(p.life * p.sw + p.ph) * p.swA * dt; // goyang kiri-kanan
        p.tilt += p.vt * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const u = p.life / p.max;
      let alpha;
      if (p.kind === 'trail') alpha = (1 - u) * Math.min(1, u * 8);
      else alpha = p.max - p.life < 0.7 ? (p.max - p.life) / 0.7 : 1;
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.kind === 'trail') {
        const s = p.size * (0.55 + 0.45 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.8 + 0.4));
        ctx.drawImage(sprite(p.shape, p.color), -s / 2, -s / 2, s, s);
      } else {
        ctx.scale(1, Math.cos(p.tilt)); // efek berputar 3D sederhana
        if (p.shape === 'rect') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          if (p.outline) { ctx.strokeStyle = 'rgba(224,85,154,.35)'; ctx.lineWidth = 1; ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        } else if (p.shape === 'circle') {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(0, 0, p.w * 0.45, 0, 6.2832); ctx.fill();
          if (p.outline) { ctx.strokeStyle = 'rgba(224,85,154,.35)'; ctx.lineWidth = 1; ctx.stroke(); }
        } else {
          const s = p.w * 1.7;
          ctx.drawImage(sprite(p.shape, p.color === '#FFFFFF' ? '#FFD6E8' : p.color), -s / 2, -s / 2, s, s);
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (rainLeft > 0) { // hujan confetti dari atas layar
      rainLeft -= dt;
      rainAcc += rainRate * dt;
      while (rainAcc >= 1) {
        rainAcc -= 1;
        if (parts.length < MAX_PARTS) parts.push(confettiPiece(rand(0, W), -14, rand(-40, 40), rand(40, 140)));
      }
    }
    step(dt);
    draw();
    if (parts.length || rainLeft > 0) raf = requestAnimationFrame(frame);
    else { raf = 0; ctx.clearRect(0, 0, W, H); }
  }

  function kick() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // Berhenti saat tab tidak aktif (rAF otomatis berhenti); reset waktu saat kembali.
  document.addEventListener('visibilitychange', () => { last = performance.now(); });

  /* ---- Perayaan: rangkaian letupan + hujan confetti (pink, putih, emas muda) ---- */
  function celebrate(origin) {
    resize(false);
    const cx = origin && origin.x != null ? origin.x : W / 2;
    const cy = origin && origin.y != null ? origin.y : H * 0.45;

    if (Utils.reducedMotion) {          // versi ringan: sedikit confetti jatuh pelan
      for (let i = 0; i < 26; i++) parts.push(confettiPiece(rand(0, W), rand(-60, -10), 0, rand(30, 90)));
      kick();
      return;
    }
    burst(cx, cy, 90, { angle: -Math.PI / 2, spread: Math.PI * 1.1, power: 760 });
    setTimeout(() => {
      burst(0, H, 55, { angle: -Math.PI / 3, spread: 0.7, power: 980 });
      burst(W, H, 55, { angle: -Math.PI * 2 / 3, spread: 0.7, power: 980 });
    }, 220);
    setTimeout(() => burst(cx, cy, 60, { angle: -Math.PI / 2, spread: Math.PI * 1.4, power: 620 }), 650);
    rainLeft = 3.2;
    rainRate = Utils.isCoarse ? 26 : 42;
    kick();
  }

  /* ---- Hati melayang mengikuti kursor / sentuhan (ringan, throttle) ---- */
  let trailOn = false;
  function enableTrail() {
    if (trailOn || Utils.reducedMotion) return;
    trailOn = true;
    let t0 = 0;
    const spawn = (x, y, gap) => {
      const now = performance.now();
      if (now - t0 < gap) return;
      t0 = now;
      trail(x, y);
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') spawn(e.clientX, e.clientY, 65);
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      if (t) spawn(t.clientX, t.clientY, 90);
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      for (let i = 0; i < 4; i++) trail(e.clientX, e.clientY);
    }, { passive: true });
  }

  return { celebrate, burst, trail, enableTrail };
})();


/* ---------------------------------------------------------------------------
   Balloons — balon pink & putih naik dari bawah (bisa dipecahkan dengan ketukan)
   --------------------------------------------------------------------------- */
const Balloons = (() => {
  'use strict';

  const layer = document.getElementById('balloon-layer');
  const { rand, pick } = Utils;
  const PALETTES = [
    ['#FFE3F0', '#FF8FC0'], ['#FFFFFF', '#FFB6D5'], ['#FFA6CF', '#E0559A'],
    ['#FFD6E8', '#F078B0'], ['#FFF6D9', '#F2D488']
  ];
  let uid = 0;

  function markup(c1, c2) {
    const id = 'bl' + (++uid);
    return '<svg viewBox="0 0 64 128" focusable="false" aria-hidden="true">' +
      `<defs><radialGradient id="${id}" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>` +
      `<path d="M32 3C14 3 3 17 3 34c0 21 16 38 29 42 13-4 29-21 29-42C61 17 50 3 32 3z" fill="url(#${id})"/>` +
      `<path d="M27.5 75.5l4.5 8 4.5-8z" fill="${c2}"/>` +
      '<ellipse cx="19" cy="22" rx="5.5" ry="10" fill="#fff" opacity=".5" transform="rotate(-24 19 22)"/>' +
      '<path d="M32 84c-7 9 7 15 0 24s6 8 0 17" fill="none" stroke="#D9B8C9" stroke-width="1.3" stroke-linecap="round"/>' +
      '</svg>';
  }

  function pop(el) {
    const r = el.getBoundingClientRect();
    FX.burst(r.left + r.width / 2, r.top + r.height * 0.3, 16, { spread: Math.PI * 2, power: 300 });
    el.remove();
  }

  function spawn() {
    if (layer.childElementCount > 26) return;
    const el = document.createElement('div');
    el.className = 'balloon';
    const small = window.innerWidth < 520;
    const [c1, c2] = pick(PALETTES);
    el.style.left = rand(2, 90) + '%';
    el.style.width = Math.round(small ? rand(46, 68) : rand(58, 92)) + 'px';
    el.style.setProperty('--dur', rand(8, 13).toFixed(2) + 's');
    el.style.setProperty('--sway', rand(14, 36).toFixed(0) + 'px');
    el.style.setProperty('--sdur', rand(2.4, 4.2).toFixed(2) + 's');
    el.innerHTML = '<span class="balloon__sway">' + markup(c1, c2) + '</span>';
    layer.appendChild(el);
    el.addEventListener('animationend', (e) => { if (e.target === el) el.remove(); });
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); pop(el); });
  }

  /** Meluncurkan sejumlah balon dengan jeda acak. Dilewati bila pengguna memilih kurangi gerak. */
  function launch(count = 14) {
    if (Utils.reducedMotion) return;
    const n = Utils.isCoarse ? Math.round(count * 0.75) : count;
    for (let i = 0; i < n; i++) setTimeout(spawn, i * 230 + rand(0, 200));
  }

  return { launch };
})();


/* ---------------------------------------------------------------------------
   Decor — hati, bintang, kelopak, dan bokeh yang melayang pelan di latar
   --------------------------------------------------------------------------- */
const Decor = (() => {
  'use strict';

  const { rand, pick } = Utils;
  const SVG = {
    heart: '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 58C8 42 2 26 8 16 14 6 28 8 32 20 36 8 50 6 56 16c6 10 0 26-24 42z" fill="currentColor"/></svg>',
    star: '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 3Q34 30 61 32 34 34 32 61 30 34 3 32 30 30 32 3z" fill="currentColor"/></svg>',
    petal: '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 4C52 14 58 38 32 60 6 38 12 14 32 4z" fill="currentColor"/></svg>',
    bokeh: ''
  };
  const TYPES = ['heart', 'heart', 'heart', 'star', 'star', 'petal', 'petal', 'petal', 'bokeh', 'bokeh'];
  const COLORS = ['#FFB6D5', '#FF8FC0', '#FFD6E8', '#E0559A', '#F6D98F'];

  function init() {
    const layer = document.getElementById('decor');
    if (!layer) return;
    const still = Utils.reducedMotion;
    const count = window.innerWidth < 600 ? 16 : 28;
    if (still) layer.classList.add('decor--static');

    for (let i = 0; i < count; i++) {
      const type = pick(TYPES);
      const el = document.createElement('span');
      el.className = 'decor__item decor__' + type;
      const size = type === 'bokeh' ? rand(40, 110) : type === 'star' ? rand(10, 22) : rand(14, 32);
      const dur = rand(24, 48);
      el.style.left = rand(-2, 98).toFixed(1) + '%';
      el.style.width = el.style.height = size.toFixed(0) + 'px';
      el.style.setProperty('--dur', dur.toFixed(1) + 's');
      el.style.setProperty('--delay', '-' + rand(0, dur).toFixed(1) + 's');
      el.style.setProperty('--drift', rand(-60, 60).toFixed(0) + 'px');
      el.style.setProperty('--rot', rand(-200, 200).toFixed(0) + 'deg');
      el.style.setProperty('--o', (type === 'bokeh' ? rand(0.16, 0.34) : rand(0.28, 0.6)).toFixed(2));
      el.style.color = type === 'star' && Math.random() < 0.5 ? '#F6D98F' : pick(COLORS);
      if (still) el.style.top = rand(2, 96).toFixed(1) + '%';
      el.innerHTML = SVG[type];
      layer.appendChild(el);
    }
  }

  return { init };
})();


/* ---------------------------------------------------------------------------
   Sparkles — kilau kecil yang berkelip di sekitar judul
   --------------------------------------------------------------------------- */
const Sparkles = (() => {
  'use strict';

  const { rand } = Utils;
  const STAR = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 2Q34 30 62 32 34 34 32 62 30 34 2 32 30 30 32 2z" fill="currentColor"/></svg>';

  function attach(container, count = 12) {
    if (!container) return;
    container.textContent = '';
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'sparkle';
      el.style.left = rand(-4, 100).toFixed(1) + '%';
      el.style.top = rand(-24, 112).toFixed(1) + '%';
      const s = rand(9, 20);
      el.style.width = el.style.height = s.toFixed(0) + 'px';
      el.style.setProperty('--d', rand(1.8, 3.4).toFixed(2) + 's');
      el.style.setProperty('--delay', rand(0, 3).toFixed(2) + 's');
      el.style.color = Math.random() < 0.4 ? '#F6D98F' : (Math.random() < 0.5 ? '#FF8FC0' : '#FFFFFF');
      el.innerHTML = STAR;
      container.appendChild(el);
    }
  }

  return { attach };
})();
