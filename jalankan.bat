@echo off
rem ============================================================
rem  Menjalankan website ulang tahun di komputer ini (localhost).
rem  Klik dua kali berkas ini, lalu browser terbuka otomatis.
rem  Edit config.json, simpan, lalu refresh browser.
rem ============================================================
title Website Ulang Tahun - server lokal
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel%==0 (
  node serve.js
  goto selesai
)

where py >nul 2>nul
if %errorlevel%==0 (
  echo Memakai Python. Buka  http://localhost:8000/  di browser.
  start "" http://localhost:8000/
  py -m http.server 8000 --bind 127.0.0.1
  goto selesai
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo Memakai Python. Buka  http://localhost:8000/  di browser.
  start "" http://localhost:8000/
  python -m http.server 8000 --bind 127.0.0.1
  goto selesai
)

echo.
echo Node.js atau Python belum terpasang, jadi server lokal tidak bisa dijalankan.
echo Pasang salah satunya (misalnya Node.js dari nodejs.org), atau unggah folder ini ke hosting.

:selesai
echo.
pause
