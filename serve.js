/* ==========================================================================
   serve.js — server lokal mini (tanpa dependensi) untuk mencoba website
   Cara pakai:  node serve.js     (atau klik dua kali  jalankan.bat  di Windows)
   Hanya melayani folder ini di http://localhost — tidak terbuka ke jaringan.
   Perlu karena browser tidak mengizinkan config.json dibaca dari file://.
   ========================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const FIRST_PORT = 5173;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.webp': 'image/webp'
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    res.writeHead(400); res.end('Bad request'); return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';

  const file = path.normalize(path.join(ROOT, pathname));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {   // cegah keluar dari folder
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 - tidak ditemukan'); return; }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const size = st.size;
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };

    // dukung Range agar audio bisa di-seek / diputar mulus
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? parseInt(m[1], 10) : size - parseInt(m[2], 10);
      let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
      start = Math.max(0, start); end = Math.min(size - 1, end);
      if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }); res.end(); return; }
      res.writeHead(206, Object.assign(headers, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 }));
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, Object.assign(headers, { 'Content-Length': size }));
    fs.createReadStream(file).pipe(res);
  });
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"`
    : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => { /* abaikan bila gagal; alamat sudah dicetak di terminal */ });
}

function listen(port) {
  server.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && port < FIRST_PORT + 20) listen(port + 1);
    else { console.error('Gagal menjalankan server:', e.message); process.exit(1); }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}/`;
    console.log('\n  Website ulang tahun berjalan di:  ' + url);
    console.log('  Edit config.json lalu refresh browser untuk melihat perubahan.');
    console.log('  Tekan Ctrl+C (atau tutup jendela ini) untuk berhenti.\n');
    if (!process.env.NO_OPEN) openBrowser(url);      // NO_OPEN=1 → jangan buka browser otomatis
  });
}

listen(FIRST_PORT);
