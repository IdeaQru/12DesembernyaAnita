/* ==========================================================================
   MIC — deteksi tiupan lewat mikrofon (Web Audio API) — OPSIONAL
   --------------------------------------------------------------------------
   • Izin mikrofon hanya diminta saat pengguna menekan tombolnya
   • Audio TIDAK direkam atau dikirim ke mana pun; hanya diukur volumenya
   • Kalibrasi singkat terhadap kebisingan ruangan, lalu deteksi tiupan yang
     cukup keras dan bertahan sebentar (±0,25 detik)
   • Bila izin ditolak / tidak didukung → callback dipanggil, tombol biasa tetap bisa dipakai
   ========================================================================== */
const MicBlow = (() => {
  'use strict';

  let stream = null, audioCtx = null, analyser = null, timer = 0, running = false;

  function supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia &&
      (window.AudioContext || window.webkitAudioContext));
  }

  function stop() {
    running = false;
    clearInterval(timer);
    timer = 0;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    if (audioCtx) { try { audioCtx.close(); } catch (e) { /* abaikan */ } audioCtx = null; }
    analyser = null;
  }

  /**
   * Mulai mendengarkan.
   * handlers: { onLevel(0..1), onBlow(), onDenied(err), onUnsupported() }
   * Mengembalikan true bila mikrofon berhasil aktif.
   */
  async function start(handlers) {
    if (running) return true;
    if (!supported()) { handlers.onUnsupported && handlers.onUnsupported(); return false; }

    try {
      // Matikan pemrosesan suara agar tiupan tidak "dibersihkan" oleh browser
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
    } catch (err) {
      stream = null;
      handlers.onDenied && handlers.onDenied(err);
      return false;
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    try { await audioCtx.resume(); } catch (e) { /* abaikan */ }
    const source = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.25;
    source.connect(analyser);   // tidak disambungkan ke speaker → tidak ada suara balik

    const buf = new Uint8Array(analyser.fftSize);
    const t0 = performance.now();
    let baseline = 0, baseN = 0;
    let strong = 0;             // detik tiupan kuat yang terkumpul
    let smooth = 0;
    let lastT = t0;
    running = true;

    timer = setInterval(() => {
      if (!running || !analyser) return;
      const now = performance.now();
      const dt = (now - lastT) / 1000;
      lastT = now;

      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / buf.length);

      // 0,6 detik pertama: ukur kebisingan latar sebagai acuan
      if (now - t0 < 600) { baseline += rms; baseN++; return; }
      const base = baseN ? baseline / baseN : 0.01;
      const threshold = Math.max(0.16, base * 3 + 0.08);

      const level = Math.max(0, Math.min(1, (rms - base) / (threshold - base)));
      smooth += (level - smooth) * 0.5;
      handlers.onLevel && handlers.onLevel(smooth);

      if (rms >= threshold) strong += dt; else strong = Math.max(0, strong - dt * 1.5);
      if (strong >= 0.25) {
        stop();
        handlers.onBlow && handlers.onBlow();
      }
    }, 40);

    return true;
  }

  return { start, stop, supported, get running() { return running; } };
})();
