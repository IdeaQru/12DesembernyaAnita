/* ==========================================================================
   CAKE-SVG — kue 2D/SVG animasi (fallback bila WebGL tidak didukung
   atau Three.js gagal dimuat). API-nya sama dengan Cake3D.
   • 3 tingkat pink–putih, frosting meleleh, mutiara, ceri
   • Lilin sesuai CONFIG dengan api berkedip (animasi CSS di style.css)
   • Ketuk kue / tombol → api padam, asap tipis, lalu onBlown()
   ========================================================================== */
const CakeSVG = (() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';

  /** Titik pada separuh depan elips: sudut 0..π (bagian depan menghadap penonton). */
  const ellipsePt = (cx, cy, rx, ry, a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];

  function drips(cx, cy, rx, ry, n, fill, seed) {
    // tetesan frosting meleleh di sepanjang separuh depan tepi atas
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = 0.12 + (i / (n - 1)) * (Math.PI - 0.24);
      const [x, y] = ellipsePt(cx, cy, rx, ry, a);
      const len = 10 + ((i * 37 + seed) % 5) * 7;
      const w = 5.2;
      out += `<path d="M${(x - w).toFixed(1)} ${(y - 2).toFixed(1)}v${len}a${w} ${w} 0 0 0 ${w * 2} 0v${-len}z" fill="${fill}"/>`;
    }
    return out;
  }

  function pearls(cx, cy, rx, ry, n, fill) {
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = 0.06 + (i / (n - 1)) * (Math.PI - 0.12);
      const [x, y] = ellipsePt(cx, cy, rx, ry, a);
      out += `<circle cx="${x.toFixed(1)}" cy="${(y - 3).toFixed(1)}" r="3.6" fill="${fill}"/>`;
    }
    return out;
  }

  function cherries(cx, cy, rx, ry, n, startA, endA) {
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = startA + (i / (n - 1)) * (endA - startA);
      const [x, y] = ellipsePt(cx, cy, rx, ry, a);
      out += `<g><path d="M${(x + 1).toFixed(1)} ${(y - 8).toFixed(1)}q4-10 9-12" fill="none" stroke="#6f9a52" stroke-width="1.6" stroke-linecap="round"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${(y - 2).toFixed(1)}" r="7.4" fill="#E5265F"/>` +
        `<circle cx="${(x - 2.4).toFixed(1)}" cy="${(y - 4.6).toFixed(1)}" r="2" fill="#fff" opacity=".7"/></g>`;
    }
    return out;
  }

  function create(container, opts) {
    const N = opts.candles;

    // posisi lilin melingkar di atas tingkat paling atas, diurutkan dari belakang ke depan
    const cx = 200, cy = 184, rx = N === 1 ? 0 : (N <= 3 ? 20 : N <= 5 ? 28 : 36), ry = rx * 0.18;
    const candles = [];
    for (let i = 0; i < N; i++) {
      const a = N === 1 ? 0 : (i / N) * Math.PI * 2 + Math.PI / 2;
      candles.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
    candles.sort((p, q) => p.y - q.y);

    const candleSvg = candles.map((c, i) => {
      const top = c.y - 36;
      return `<g class="c2d-candle">` +
        `<rect x="${(c.x - 3.2).toFixed(1)}" y="${top.toFixed(1)}" width="6.4" height="36" rx="2.4" fill="url(#c2dStripe${i % 2})"/>` +
        `<rect x="${(c.x - 0.5).toFixed(1)}" y="${(top - 4).toFixed(1)}" width="1" height="5" fill="#3a2a30"/>` +
        `<g class="c2d-flame" style="--i:${i}" transform="translate(${c.x.toFixed(1)} ${(top - 3).toFixed(1)})">` +
        `<ellipse class="c2d-glow" cx="0" cy="-9" rx="15" ry="17" fill="url(#c2dGlow)"/>` +
        `<g class="c2d-flame__in"><path d="M0-21C4-13 8-8 8-3A8 8 0 0 1-8-3C-8-8-4-13 0-21z" fill="url(#c2dFlame)"/>` +
        `<ellipse cx="0" cy="-3" rx="3" ry="4.6" fill="#fffbe6" opacity=".9"/></g></g></g>`;
    }).join('');

    container.insertAdjacentHTML('beforeend', `
      <svg class="cake2d" viewBox="0 0 400 440" role="img"
           aria-label="Kue ulang tahun bertingkat dengan ${N} lilin menyala. Ketuk kue untuk meniup lilin.">
        <defs>
          <linearGradient id="c2dPink" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FF9EC8"/><stop offset=".45" stop-color="#FFC2DC"/><stop offset="1" stop-color="#FF9EC8"/></linearGradient>
          <linearGradient id="c2dCream" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE9F2"/><stop offset=".45" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFE9F2"/></linearGradient>
          <linearGradient id="c2dLight" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFBBD8"/><stop offset=".45" stop-color="#FFE0EE"/><stop offset="1" stop-color="#FFBBD8"/></linearGradient>
          <radialGradient id="c2dFlame" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#FFF6C8"/><stop offset=".5" stop-color="#FFD25E"/><stop offset="1" stop-color="#FF9A3C"/></radialGradient>
          <radialGradient id="c2dGlow"><stop offset="0" stop-color="#FFD282" stop-opacity=".8"/><stop offset="1" stop-color="#FFD282" stop-opacity="0"/></radialGradient>
          <pattern id="c2dStripe0" width="6.4" height="9" patternUnits="userSpaceOnUse" patternTransform="skewY(-24)"><rect width="6.4" height="9" fill="#fff"/><rect width="6.4" height="4.5" fill="#FF8FC0"/></pattern>
          <pattern id="c2dStripe1" width="6.4" height="9" patternUnits="userSpaceOnUse" patternTransform="skewY(-24)"><rect width="6.4" height="9" fill="#fff"/><rect width="6.4" height="4.5" fill="#F3CF7A"/></pattern>
        </defs>

        <!-- meja bundar & piring -->
        <ellipse cx="200" cy="404" rx="196" ry="34" fill="#FFD0E5"/>
        <ellipse cx="200" cy="396" rx="196" ry="32" fill="#FFF6FA"/>
        <ellipse cx="200" cy="392" rx="158" ry="26" fill="#C9568F" opacity=".14"/>
        <ellipse cx="200" cy="376" rx="156" ry="27" fill="#fff" stroke="#F5D98F" stroke-width="1.6"/>
        <ellipse cx="200" cy="374" rx="128" ry="21" fill="#FFF8FB" stroke="#FFD6E8" stroke-width="2"/>

        <g class="cake2d__cake">
          <!-- tingkat bawah -->
          <path d="M90 300V362A110 18 0 0 0 310 362V300z" fill="url(#c2dPink)"/>
          <ellipse cx="200" cy="300" rx="110" ry="18" fill="#fff"/>
          <path d="M90 300A110 18 0 0 0 310 300" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
          ${drips(200, 303, 109, 18, 14, '#fff', 3)}
          ${pearls(200, 364, 112, 19, 17, '#fff')}
          ${cherries(200, 300, 94, 14, 7, 0.18, Math.PI - 0.18)}

          <!-- tingkat tengah -->
          <path d="M120 238V294A80 14 0 0 0 280 294V238z" fill="url(#c2dCream)"/>
          <ellipse cx="200" cy="238" rx="80" ry="14" fill="#FF9EC8"/>
          <path d="M120 238A80 14 0 0 0 280 238" fill="none" stroke="#FF9EC8" stroke-width="7" stroke-linecap="round"/>
          ${drips(200, 241, 79, 14, 10, '#FF9EC8', 11)}
          ${pearls(200, 296, 82, 15, 12, '#FF9EC8')}
          ${cherries(200, 238, 62, 10, 5, 0.3, Math.PI - 0.3)}

          <!-- tingkat atas -->
          <path d="M145 184V232A55 10 0 0 0 255 232V184z" fill="url(#c2dLight)"/>
          <ellipse cx="200" cy="184" rx="55" ry="10" fill="#fff"/>
          <path d="M145 184A55 10 0 0 0 255 184" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
          ${drips(200, 186, 54, 10, 7, '#fff', 5)}
          ${pearls(200, 233, 57, 11, 9, '#fff')}

          ${candleSvg}
        </g>
        <g class="c2d-smoke"></g>
      </svg>`);

    const svg = container.querySelector('.cake2d');
    const smokeLayer = svg.querySelector('.c2d-smoke');
    let lit = false, blowing = false, started = false;

    function ignite() {
      lit = true; blowing = false;
      svg.classList.remove('is-out');
      svg.classList.add('is-lit');
    }

    // animasi masuk saat pertama kali terlihat
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      svg.classList.add('is-in');
      setTimeout(ignite, Utils.reducedMotion ? 50 : 1100);
    }, { threshold: 0.2 });
    io.observe(container);

    svg.addEventListener('click', () => { if (opts.onTap) opts.onTap(); });

    function puff(c, k) {
      const el = document.createElementNS(NS, 'circle');
      el.setAttribute('class', 'c2d-puff');
      el.setAttribute('cx', c.x.toFixed(1));
      el.setAttribute('cy', (c.y - 44).toFixed(1));
      el.setAttribute('r', '5');
      el.style.setProperty('--dx', ((Math.random() - 0.4) * 26).toFixed(0) + 'px');
      el.style.animationDelay = (k * 0.16 + Math.random() * 0.1).toFixed(2) + 's';
      el.addEventListener('animationend', () => el.remove());
      smokeLayer.appendChild(el);
    }

    return {
      kind: 'svg',

      blowOut() {
        if (blowing || !lit) return false;
        blowing = true; lit = false;
        svg.classList.remove('is-lit');
        svg.classList.add('is-out');
        candles.forEach((c) => { for (let k = 0; k < 3; k++) puff(c, k); });
        setTimeout(() => { if (opts.onBlown) opts.onBlown(); }, 1100);
        return true;
      },

      relight() { ignite(); },
      setBlowLevel() { /* tidak dipakai pada versi 2D */ },

      getAnchor() {
        const r = container.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
      },

      destroy() { io.disconnect(); svg.remove(); }
    };
  }

  return { create };
})();
