/* ==========================================================================
   CAKE3D — kue ulang tahun 3D dengan Three.js (dimuat malas dari CDN)
   --------------------------------------------------------------------------
   Isi adegan:
   • Meja bundar bertaplak (rumbai) + piring putih elegan berpinggir emas muda
   • Kue 3 tingkat pink–putih: frosting meleleh (drip), renda, mutiara krim,
     ceri & stroberi di atas
   • Lilin 3D (jumlah mengikuti CONFIG) dengan api sprite yang berkedip + cahaya hangat
   • Putar otomatis pelan + geser (drag/swipe) dengan inersia; zoom dimatikan
   • Animasi masuk (jatuh & memantul pelan), tiup lilin, asap tipis, nyalakan lagi
   Performa: pixel ratio maks 2, render berhenti saat tab/area tidak terlihat.
   Three.js dipasang r147 (build UMD) agar bisa jalan langsung dari file://.
   ========================================================================== */
const Cake3D = (() => {
  'use strict';

  const THREE_URLS = [
    'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js',
    'https://unpkg.com/three@0.147.0/build/three.min.js'
  ];
  const THREE_SRI = 'sha384-vV17nr/rMaJqmeZkFUzXLpHdQ+ME5QHKdydaqqN+3Ga39RJlNrTatJxHwGV4ml2C';
  let loading = null;

  /** Cek dukungan WebGL (tanpa menyisakan konteks yang menganggur). */
  function supported() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      const lose = gl.getExtension && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }

  /** Lazy-load Three.js; gagal → Promise ditolak → pemanggil memakai fallback SVG. */
  function load() {
    if (window.THREE) return Promise.resolve();
    if (!loading) {
      loading = Utils.loadScript(THREE_URLS, THREE_SRI).catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  async function create(container, opts) {
    await load();
    return build(container, opts);
  }

  /* ======================================================================
     Pembangun adegan
     ====================================================================== */
  function build(container, opts) {
    const T = window.THREE;
    const { clamp, lerp, rand } = Utils;
    const TAU = Math.PI * 2;
    const N = opts.candles;
    // Three r147 menganggap hex sebagai ruang linear; konversi dari sRGB agar warna sesuai palet.
    const col = (hex) => new T.Color(hex).convertSRGBToLinear();

    /* ---------- Renderer (transparan agar gradasi halaman tetap terlihat) ---------- */
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.className = 'cake-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label',
      'Kue ulang tahun 3D bertingkat dengan ' + N + ' lilin menyala. Geser untuk memutar kue, ketuk untuk meniup lilin.');
    container.appendChild(canvas);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
    const lookAt = new T.Vector3(0, 1.4, 0);

    /* ---------- Pencahayaan lembut pink-hangat ---------- */
    scene.add(new T.HemisphereLight(col(0xffffff), col(0xffb6d5), 0.85));
    const sun = new T.DirectionalLight(col(0xfff1f6), 1.0);
    sun.position.set(3.6, 7.5, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 5.5, bottom: -3.5, near: 1, far: 22 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const fill = new T.DirectionalLight(col(0xff8fc0), 0.45);
    fill.position.set(-5, 3, -3);
    scene.add(fill);
    const warm = new T.PointLight(col(0xffb36b), 0, 6, 1.4);   // cahaya api (intensitas ikut kedipan)
    scene.add(warm);

    /* ---------- Pembantu ---------- */
    const dummy = new T.Object3D();
    const std =(color, rough = 0.6, metal = 0, extra) =>
      new T.MeshStandardMaterial(Object.assign({ color: col(color), roughness: rough, metalness: metal }, extra));
    const mk = (geo, mat, x = 0, y = 0, z = 0, cast = true, recv = true) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = recv;
      return m;
    };
    const canvasTex = (w, h, draw, srgb = true) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const tex = new T.CanvasTexture(c);
      if (srgb) tex.encoding = T.sRGBEncoding;
      tex.anisotropy = 4;
      return tex;
    };

    const world = new T.Group();          // semua yang ikut berputar
    scene.add(world);
    world.rotation.y = -0.5;

    /* ======================================================================
       Meja bundar bertaplak + piring putih
       ====================================================================== */
    const TABLE_R = 3.9;
    const topMat = std(0xffe4f0, 0.85);
    world.add(mk(new T.CylinderGeometry(TABLE_R, TABLE_R, 0.22, 96), topMat, 0, -0.11, 0, false, true));

    // pita pink melingkar di taplak
    const bandMat = std(0xffa6cf, 0.9, 0, { side: T.DoubleSide });
    const band = mk(new T.RingGeometry(TABLE_R - 0.62, TABLE_R - 0.4, 96), bandMat, 0, 0.004, 0, false, true);
    band.rotation.x = -Math.PI / 2;
    world.add(band);

    // rumbai taplak (rok): radius bawah dimodulasi sinus agar bergelombang
    const skirtGeo = new T.CylinderGeometry(TABLE_R + 0.02, TABLE_R + 0.5, 1.9, 128, 8, true);
    const sp = skirtGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      const k = (0.95 - y) / 1.9;                       // 0 di atas → 1 di bawah
      const a = Math.atan2(z, x);
      const ruffle = 1 + 0.05 * k * k * Math.sin(a * 30);
      sp.setX(i, x * ruffle);
      sp.setZ(i, z * ruffle);
      sp.setY(i, y - 0.16 * Math.pow(k, 3) * (0.5 + 0.5 * Math.cos(a * 30)));
    }
    skirtGeo.computeVertexNormals();
    world.add(mk(skirtGeo, std(0xffb3d4, 0.9, 0, { side: T.DoubleSide }), 0, -1.17, 0, false, false));

    // piring: profil tertutup → LatheGeometry
    const PLATE_TOP = 0.05;
    const plateProfile = [
      [0, 0], [2.15, 0], [2.5, 0.07], [2.68, 0.2], [2.73, 0.24],
      [2.66, 0.24], [2.52, 0.14], [2.2, PLATE_TOP], [0, PLATE_TOP]
    ].map((p) => new T.Vector2(p[0], p[1]));
    world.add(mk(new T.LatheGeometry(plateProfile, 96),
      std(0xffffff, 0.22, 0.04, { side: T.DoubleSide }), 0, 0, 0, true, true));
    const rimGold = mk(new T.TorusGeometry(2.7, 0.022, 10, 120),
      std(0xf5d98f, 0.3, 0.55), 0, 0.235, 0, false, false);
    rimGold.rotation.x = Math.PI / 2;
    world.add(rimGold);
    const plateRing = mk(new T.RingGeometry(2.0, 2.06, 96),
      new T.MeshBasicMaterial({ color: col(0xffb0d3), side: T.DoubleSide }), 0, PLATE_TOP + 0.003, 0, false, false);
    plateRing.rotation.x = -Math.PI / 2;
    world.add(plateRing);

    // bayangan lembut di bawah piring (selain shadow map)
    const blobTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(176,60,120,.5)');
      gr.addColorStop(0.6, 'rgba(176,60,120,.18)');
      gr.addColorStop(1, 'rgba(176,60,120,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const blob = new T.Mesh(new T.PlaneGeometry(7.4, 7.4),
      new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0 }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.006;
    world.add(blob);

    /* ======================================================================
       Kue: 3 tingkat
       ====================================================================== */
    const cake = new T.Group();           // grup yang jatuh/memantul
    world.add(cake);

    const tiers = [
      { r: 1.8, h: 0.95, body: 0xffb0d2, frost: 0xffffff, lace: '#ffffff', pearl: 0xffffff },
      { r: 1.34, h: 0.85, body: 0xfff4f9, frost: 0xff9ec8, lace: '#ff8fc0', pearl: 0xff9ec8 },
      { r: 0.94, h: 0.75, body: 0xffcfe4, frost: 0xffffff, lace: '#ffffff', pearl: 0xffffff }
    ];

    /** Tekstur renda: tepi bergerigi (scallop) dengan lubang kecil dan garis jahit. */
    function laceTexture(r, color) {
      return canvasTex(2048, 128, (g, W) => {
        const n = Math.max(8, Math.round(TAU * r / 0.34));
        const sw = W / n;
        g.fillStyle = color;
        g.fillRect(0, 0, W, 8);
        for (let k = 0; k < n; k++) {
          const x = k * sw;
          g.beginPath();
          g.moveTo(x, 8); g.lineTo(x + sw, 8);
          g.arc(x + sw / 2, 8, sw / 2 - 0.5, 0, Math.PI);
          g.closePath(); g.fill();
        }
        g.globalCompositeOperation = 'destination-out';
        g.lineWidth = 2.4;
        for (let k = 0; k < n; k++) {
          const cx = k * sw + sw / 2;
          g.beginPath(); g.arc(cx, 8 + sw * 0.2, sw * 0.07, 0, TAU); g.fill();
          g.beginPath(); g.arc(cx, 8, sw / 2 - sw * 0.15, 0.15, Math.PI - 0.15); g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      });
    }

    const tubeGeo = new T.CylinderGeometry(1, 1, 1, 10, 1, true);
    const beadGeo = new T.SphereGeometry(1, 12, 10);
    const pearlGeo = new T.SphereGeometry(0.058, 10, 8);

    let y = PLATE_TOP;
    tiers.forEach((t) => {
      t.y0 = y;
      t.y1 = y + t.h;
      const frostMat = std(t.frost, 0.3);

      // badan + piringan frosting + tepi membulat
      cake.add(mk(new T.CylinderGeometry(t.r, t.r, t.h, 80, 1), std(t.body, 0.62), 0, t.y0 + t.h / 2, 0));
      cake.add(mk(new T.CylinderGeometry(t.r, t.r, 0.14, 80, 1), frostMat, 0, t.y1, 0));
      const edge = mk(new T.TorusGeometry(t.r, 0.07, 14, 80), frostMat, 0, t.y1, 0);
      edge.rotation.x = Math.PI / 2;
      cake.add(edge);
      t.top = t.y1 + 0.07;

      // frosting meleleh (drip): tabung + butiran di ujung, di-instance agar ringan
      const nD = Math.round(TAU * t.r / 0.27);
      const tubes = new T.InstancedMesh(tubeGeo, frostMat, nD);
      const beads = new T.InstancedMesh(beadGeo, frostMat, nD);
      for (let k = 0; k < nD; k++) {
        const th = (k + rand(-0.28, 0.28)) / nD * TAU;
        const L = rand(0.14, 0.46) * (k % 4 === 0 ? 1.18 : 1);
        const w = rand(0.07, 0.105);
        const d = w * 0.62;
        const R = t.r + d * 0.45;
        dummy.rotation.set(0, Math.PI / 2 - th, 0);
        dummy.position.set(Math.cos(th) * R, t.y1 - L / 2 + 0.03, Math.sin(th) * R);
        dummy.scale.set(w, L, d);
        dummy.updateMatrix();
        tubes.setMatrixAt(k, dummy.matrix);
        dummy.position.y = t.y1 - L + 0.03;
        dummy.scale.set(w * 1.18, w * 1.1, d * 1.35);
        dummy.updateMatrix();
        beads.setMatrixAt(k, dummy.matrix);
      }
      cake.add(tubes, beads);

      // mutiara krim di tepi bawah
      const nP = Math.round(TAU * t.r / 0.21);
      const pearls = new T.InstancedMesh(pearlGeo, std(t.pearl, 0.25), nP);
      for (let k = 0; k < nP; k++) {
        const th = k / nP * TAU;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(Math.cos(th) * (t.r + 0.035), t.y0 + 0.07, Math.sin(th) * (t.r + 0.035));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pearls.setMatrixAt(k, dummy.matrix);
      }
      cake.add(pearls);

      // pita renda melingkar
      const bandH = 0.393 * t.r;
      const bandTop = t.y0 + t.h * 0.4;
      const lace = new T.Mesh(
        new T.CylinderGeometry(t.r + 0.014, t.r + 0.014, bandH, 96, 1, true),
        new T.MeshStandardMaterial({
          map: laceTexture(t.r, t.lace), transparent: true, roughness: 0.7, depthWrite: false
        }));
      lace.position.y = bandTop - bandH / 2;
      cake.add(lace);

      y = t.y1 + 0.06;
    });
    const TOP = tiers[2].top;     // permukaan atas tingkat paling atas

    /* ---------- Ceri (di-instance: badan, tangkai) ---------- */
    function addCherries(list) {
      const n = list.length;
      const bodies = new T.InstancedMesh(new T.SphereGeometry(0.1, 18, 14), std(0xe5265f, 0.2), n);
      const stems = new T.InstancedMesh(new T.CylinderGeometry(0.009, 0.009, 0.26, 6), std(0x6f9a52, 0.7), n);
      list.forEach((c, i) => {
        const s = c.s;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(c.x, c.y + 0.095 * s, c.z);
        dummy.scale.set(s, s * 0.94, s);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        dummy.rotation.set(0, c.a || 0, -0.32);
        dummy.position.set(c.x + 0.05 * s, c.y + 0.24 * s, c.z);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        stems.setMatrixAt(i, dummy.matrix);
      });
      bodies.castShadow = true;
      cake.add(bodies, stems);
    }

    const cherries = [];
    const ring = (rho, n, y0, s, phase = 0) => {
      for (let i = 0; i < n; i++) {
        const a = phase + i / n * TAU;
        cherries.push({ x: Math.cos(a) * rho, y: y0, z: Math.sin(a) * rho, s, a: -a });
      }
    };
    ring(1.58, 10, tiers[0].top, 0.92);                         // cincin ceri di tingkat bawah
    ring(1.14, 7, tiers[1].top, 0.78, 0.2);                     // tingkat tengah
    if (N === 1) ring(0.58, 4, TOP, 0.8, 0.4); else ring(0.8, 6, TOP, 0.78, 0.26); // tingkat atas
    addCherries(cherries);

    // titik krim (rosette kecil) di antara ceri pada tepian tingkat
    const dots = [];
    [[1.58, 10, tiers[0].top], [1.14, 7, tiers[1].top]].forEach(([rho, n, yy], idx) => {
      for (let i = 0; i < n; i++) {
        const a = (idx === 0 ? 0 : 0.2) + (i + 0.5) / n * TAU;
        dots.push([Math.cos(a) * rho, yy + 0.03, Math.sin(a) * rho]);
      }
    });
    const dotMesh = new T.InstancedMesh(new T.SphereGeometry(0.055, 10, 8), std(0xffffff, 0.3), dots.length);
    dots.forEach((p, i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(p[0], p[1], p[2]);
      dummy.scale.set(1, 0.8, 1);
      dummy.updateMatrix();
      dotMesh.setMatrixAt(i, dummy.matrix);
    });
    cake.add(dotMesh);

    /* ---------- Stroberi di puncak (tingkat atas) ---------- */
    if (N > 1) {
      const berry = new T.Group();
      const prof = [[0, 0], [0.3, 0], [0.4, 0.12], [0.43, 0.26], [0.37, 0.43], [0.25, 0.58], [0.11, 0.69], [0, 0.73]];
      berry.add(mk(new T.LatheGeometry(prof.map((p) => new T.Vector2(p[0], p[1])), 28),
        std(0xff3b78, 0.32, 0, { side: T.DoubleSide }), 0, 0, 0));
      const nS = 36;
      const seeds = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), std(0xffe9a0, 0.5), nS);
      for (let i = 0; i < nS; i++) {
        const idx = 1 + Math.floor(Math.random() * 5);
        const f = Math.random();
        const r = lerp(prof[idx][0], prof[idx + 1][0], f) * 1.015;
        const yy = lerp(prof[idx][1], prof[idx + 1][1], f);
        const a = rand(0, TAU);
        dummy.position.set(Math.cos(a) * r, yy, Math.sin(a) * r);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.017, 0.03, 0.017);
        dummy.updateMatrix();
        seeds.setMatrixAt(i, dummy.matrix);
      }
      berry.add(seeds);
      const leafMat = std(0x7dc26a, 0.6);
      const leafGeo = new T.SphereGeometry(1, 10, 8);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        const leaf = mk(leafGeo, leafMat, Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, false, false);
        leaf.scale.set(0.2, 0.026, 0.075);
        leaf.rotation.set(0, -a, 0.2);
        berry.add(leaf);
      }
      berry.scale.setScalar(0.62);
      berry.position.set(0, TOP, 0);
      berry.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      cake.add(berry);
    }

    /* ======================================================================
       Lilin + api
       ====================================================================== */
    const stripeTex = (a, b) => {
      const tex = canvasTex(64, 128, (g, w, h) => {
        g.fillStyle = b; g.fillRect(0, 0, w, h);
        g.fillStyle = a;
        for (let i = -h; i < w + h; i += 32) {
          g.beginPath();
          g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 + h, h); g.lineTo(i + h, h);
          g.closePath(); g.fill();
        }
      });
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      return tex;
    };
    const candleMats = [
      std(0xffffff, 0.5, 0, { map: stripeTex('#ff8fc0', '#ffffff') }),
      std(0xffffff, 0.5, 0, { map: stripeTex('#f3cf7a', '#ffffff') })
    ];
    const wickMat = std(0x3a2a30, 0.9);
    const CANDLE_H = 0.6;

    // tekstur api (tetesan) & cahaya (glow) digambar di canvas
    const flameTex = canvasTex(128, 256, (g) => {
      g.beginPath();
      g.moveTo(64, 6);
      g.bezierCurveTo(70, 70, 114, 118, 114, 172);
      g.bezierCurveTo(114, 224, 92, 248, 64, 248);
      g.bezierCurveTo(36, 248, 14, 224, 14, 172);
      g.bezierCurveTo(14, 118, 58, 70, 64, 6);
      const gr = g.createRadialGradient(64, 196, 4, 64, 176, 112);
      gr.addColorStop(0, 'rgba(255,252,222,1)');
      gr.addColorStop(0.32, 'rgba(255,224,120,1)');
      gr.addColorStop(0.7, 'rgba(255,152,44,.92)');
      gr.addColorStop(1, 'rgba(255,110,20,0)');
      g.fillStyle = gr;
      g.fill();
      const core = g.createRadialGradient(64, 206, 2, 64, 200, 40);
      core.addColorStop(0, 'rgba(255,255,255,.95)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = core;
      g.fillRect(0, 140, 128, 116);
    });
    const glowTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,214,130,.85)');
      gr.addColorStop(0.35, 'rgba(255,184,96,.35)');
      gr.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const smokeTex = canvasTex(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(206,192,203,.85)');
      gr.addColorStop(0.55, 'rgba(206,192,203,.35)');
      gr.addColorStop(1, 'rgba(206,192,203,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });

    const flames = [];
    const rho = N === 1 ? 0 : N <= 3 ? 0.42 : N <= 5 ? 0.52 : 0.64;
    const candleGeo = new T.CylinderGeometry(0.05, 0.05, CANDLE_H, 14);
    const wickGeo = new T.CylinderGeometry(0.008, 0.008, 0.07, 6);
    for (let i = 0; i < N; i++) {
      const a = N === 1 ? 0 : i / N * TAU + Math.PI / 2;
      const px = Math.cos(a) * rho, pz = Math.sin(a) * rho;
      cake.add(mk(candleGeo, candleMats[i % 2], px, TOP + CANDLE_H / 2, pz));
      cake.add(mk(wickGeo, wickMat, px, TOP + CANDLE_H + 0.03, pz, false, false));

      const group = new T.Group();
      group.position.set(px, TOP + CANDLE_H + 0.05, pz);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 }));
      glow.renderOrder = 5;
      const flame = new T.Sprite(new T.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false }));
      flame.center.set(0.5, 0.12);
      flame.renderOrder = 6;
      glow.position.y = 0.15;
      group.add(glow, flame);
      group.visible = false;
      cake.add(group);
      flames.push({
        group, glow, flame, px, pz, tipY: group.position.y,
        lit: 0, target: 0, delay: 0, phase: rand(0, 100), smoked: true
      });
    }
    warm.position.set(0, TOP + CANDLE_H + 0.5, 0);

    // asap tipis: kolam sprite yang dipakai ulang
    const PUFFS = Math.min(N * 6, 84);
    const puffs = [];
    for (let i = 0; i < PUFFS; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      s.renderOrder = 4;
      scene.add(s);
      puffs.push({ s, active: false, t: 0, life: 2, vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0.5 });
    }
    const tmpV = new T.Vector3();
    function spawnSmoke(f) {
      cake.updateWorldMatrix(true, false);
      tmpV.set(f.px, f.tipY + 0.05, f.pz);
      cake.localToWorld(tmpV);
      let made = 0;
      for (const p of puffs) {
        if (p.active) continue;
        p.active = true;
        p.t = -made * 0.13;                 // jeda antar kepulan
        p.life = rand(1.7, 2.4);
        p.s.position.copy(tmpV);
        p.vx = rand(-0.05, 0.08);
        p.vy = rand(0.45, 0.7);
        p.vz = rand(-0.05, 0.05);
        p.s0 = rand(0.09, 0.14);
        p.s1 = rand(0.4, 0.62);
        if (++made >= 6) break;
      }
    }
    function updateSmoke(dt) {
      for (const p of puffs) {
        if (!p.active) continue;
        p.t += dt;
        if (p.t < 0) continue;
        const u = p.t / p.life;
        if (u >= 1) { p.active = false; p.s.visible = false; continue; }
        p.s.visible = true;
        p.s.position.x += (p.vx + Math.sin(p.t * 2 + p.life) * 0.05) * dt;
        p.s.position.y += p.vy * dt * (1 - u * 0.5);
        p.s.position.z += p.vz * dt;
        p.s.scale.setScalar(lerp(p.s0, p.s1, Math.sqrt(u)));
        p.s.material.opacity = 0.42 * Math.sin(Math.PI * Math.pow(u, 0.7));
      }
    }

    /* ---------- Hit-proxy tak terlihat agar ketukan di sekitar kue mudah kena ---------- */
    const proxy = new T.Mesh(new T.CylinderGeometry(2.0, 2.0, 4.6, 12), new T.MeshBasicMaterial());
    proxy.position.y = 2.3;
    proxy.visible = false;
    cake.add(proxy);

    /* ======================================================================
       Status animasi
       ====================================================================== */
    let lit = false, blowing = false;
    let micLevel = 0, kick = 0, wind = 0;
    let dropStarted = false;
    const drop = { y: 0, v: 0, bounces: 0, active: false };
    let squash = 0;
    let autoSpeed = 0.24;
    let vel = 0;                         // kecepatan putar (inersia drag)
    let lastInteract = -999;
    let t = 0;

    cake.visible = false;
    cake.position.y = 6;

    function igniteAll(base = 0.15, gap = 0.11) {
      lit = true; blowing = false;
      flames.forEach((f, i) => { f.delay = base + i * gap; f.target = 1; f.smoked = false; });
    }

    function startDrop() {
      cake.visible = true;
      if (Utils.reducedMotion) { cake.position.y = 0; igniteAll(0.1, 0.05); return; }
      drop.y = 6; drop.v = 0; drop.bounces = 0; drop.active = true;
    }

    function updateDrop(dt) {
      if (!drop.active) return;
      drop.v -= 26 * dt;
      drop.y += drop.v * dt;
      if (drop.y <= 0) {
        drop.y = 0;
        if (Math.abs(drop.v) > 1.2 && drop.bounces < 2) {
          squash = Math.min(0.1, Math.abs(drop.v) * 0.0055);
          drop.v = -drop.v * 0.28;
          drop.bounces++;
        } else {
          squash = Math.min(squash, 0.02);
          drop.v = 0;
          drop.active = false;
          igniteAll();
        }
      }
      cake.position.y = drop.y;
    }

    function updateFlames(dt) {
      let litSum = 0, flickSum = 0, litCount = 0;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        if (f.delay > 0) f.delay -= dt;
        else if (f.lit !== f.target) {
          const rate = f.target > f.lit ? 1 / 0.5 : 1 / 0.24;
          f.lit = f.target > f.lit ? Math.min(f.target, f.lit + rate * dt) : Math.max(f.target, f.lit - rate * dt);
          if (f.lit === 0 && f.target === 0 && !f.smoked) { f.smoked = true; spawnSmoke(f); }
        }
        if (f.lit <= 0.002) { f.group.visible = false; continue; }
        f.group.visible = true;
        const k = f.lit * f.lit * (3 - 2 * f.lit);                 // smoothstep
        const ph = f.phase;
        const amp = Utils.reducedMotion ? 0.4 : 1;
        const fl = 1 + amp * (0.07 * Math.sin(t * 14 + ph) + 0.05 * Math.sin(t * 23 + ph * 1.7) + 0.03 * Math.sin(t * 41 + ph * 0.3));
        litSum += k; flickSum += fl; litCount++;
        const bend = Math.min(1, wind);
        f.flame.scale.set(0.2 * k * (1 + 0.05 * Math.sin(t * 17 + ph)) * (1 - 0.3 * bend),
          0.4 * k * fl * (1 - 0.45 * bend), 1);
        f.flame.material.rotation = amp * 0.07 * Math.sin(t * 5.3 + ph) - bend * 0.7;
        f.glow.scale.setScalar(0.95 * (0.9 + 0.1 * fl) * (0.55 + 0.45 * k));
        f.glow.material.opacity = 0.55 * k * (0.82 + 0.18 * fl) * (1 - 0.5 * bend);
      }
      const avg = flames.length ? litSum / flames.length : 0;
      warm.intensity = 1.15 * avg * (litCount ? flickSum / litCount : 1);
    }

    /* ======================================================================
       Ukuran & kamera
       ====================================================================== */
    function layout() {
      const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const vf = camera.fov * Math.PI / 180;
      const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
      const dW = 3.35 / Math.tan(hf / 2);        // lebar piring + sedikit margin harus muat
      const dH = 3.35 / Math.tan(vf / 2);        // tinggi: dari api lilin sampai tepi depan piring (meja boleh memudar)
      const d = Math.max(dW, dH);
      const elev = 21 * Math.PI / 180;
      camera.position.set(0, lookAt.y + Math.sin(elev) * d, Math.cos(elev) * d);
      camera.lookAt(lookAt);
      camera.updateProjectionMatrix();
    }
    layout();
    const ro = new ResizeObserver(() => { layout(); if (!running) renderer.render(scene, camera); });
    ro.observe(container);

    /* ======================================================================
       Interaksi: geser untuk memutar (tanpa zoom), ketuk untuk meniup
       ====================================================================== */
    const ROT = 0.011;
    const ray = new T.Raycaster();
    const ndc = new T.Vector2();
    let dragging = false, pid = null, sx = 0, sy = 0, lx = 0, st = 0;

    function hitCake(e) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(cake, true).length > 0;
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true; pid = e.pointerId;
      try { canvas.setPointerCapture(pid); } catch (err) { /* abaikan */ }
      sx = lx = e.clientX; sy = e.clientY; st = performance.now();
      vel = 0;
      canvas.classList.add('is-dragging');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pid) return;
      const dx = e.clientX - lx;
      lx = e.clientX;
      world.rotation.y += dx * ROT;
      vel = lerp(vel, dx * ROT * 60, 0.45);
      lastInteract = performance.now();
    });
    const endDrag = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false;
      canvas.classList.remove('is-dragging');
      lastInteract = performance.now();
      if (e.type === 'pointerup' && Math.hypot(e.clientX - sx, e.clientY - sy) < 8 &&
        performance.now() - st < 450 && hitCake(e) && opts.onTap) {
        vel = 0;
        opts.onTap();
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    // zoom dinonaktifkan: gulir roda mouse / pinch tetap menggulir halaman

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stopLoop();
      if (opts.onContextLost) opts.onContextLost();
    });

    /* ======================================================================
       Loop render — hanya jalan saat terlihat & tab aktif
       ====================================================================== */
    let visible = false, tabOn = !document.hidden, running = false, raf = 0, last = 0, destroyed = false;

    function tick(now) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      // putaran: inersia → putar otomatis pelan setelah jeda
      if (!dragging) {
        world.rotation.y += vel * dt;
        vel *= Math.exp(-2.8 * dt);
        if (Math.abs(vel) < 0.01) vel = 0;
        if (!Utils.reducedMotion && vel === 0 && now - lastInteract > 1400) world.rotation.y += autoSpeed * dt;
      }

      updateDrop(dt);
      squash *= Math.exp(-11 * dt);
      cake.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      blob.material.opacity = 0.9 * (1 - clamp(cake.position.y / 4, 0, 1));

      kick = Math.max(0, kick - dt * 2.2);
      wind = lerp(wind, Math.max(micLevel * 0.8, kick), 1 - Math.exp(-14 * dt));
      updateFlames(dt);
      updateSmoke(dt);

      renderer.render(scene, camera);
    }

    function startLoop() {
      if (running || destroyed) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function stopLoop() {
      running = false;
      cancelAnimationFrame(raf);
    }
    function sync() { (visible && tabOn) ? startLoop() : stopLoop(); }

    const io = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !dropStarted) { dropStarted = true; startDrop(); }
      sync();
    }, { threshold: 0.2 });
    io.observe(container);
    const onVis = () => { tabOn = !document.hidden; sync(); };
    document.addEventListener('visibilitychange', onVis);

    renderer.render(scene, camera);     // frame pertama (meja & piring langsung terlihat)

    /* ======================================================================
       API publik
       ====================================================================== */
    return {
      kind: '3d',

      /** Tiup lilin: api meliuk lalu padam bergantian, asap tipis, lalu onBlown(). */
      blowOut() {
        if (blowing || !lit) return false;
        blowing = true; lit = false;
        kick = 1;
        flames.forEach((f, i) => { f.delay = i * 0.07 + rand(0, 0.12); f.target = 0; f.smoked = false; });
        const total = N * 0.07 + 0.12 + 0.3 + 0.55;
        setTimeout(() => { if (opts.onBlown) opts.onBlown(); }, total * 1000);
        return true;
      },

      /** Nyalakan lagi semua lilin (untuk "Tiup Lagi"). */
      relight() { igniteAll(0.1, 0.1); },

      /** Kekuatan tiupan 0..1 (dari mikrofon) → api ikut meliuk. */
      setBlowLevel(l) { micLevel = clamp(l, 0, 1); },

      /** Titik pusat kue di layar (asal letupan confetti). */
      getAnchor() {
        const r = container.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
      },

      destroy() {
        destroyed = true;
        stopLoop();
        io.disconnect(); ro.disconnect();
        document.removeEventListener('visibilitychange', onVis);
        renderer.dispose();
        canvas.remove();
      }
    };
  }

  return { supported, create };
})();
