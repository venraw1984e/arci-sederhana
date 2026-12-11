@echo off
REM ============================================================
REM  PASANG ARCI - Windows
REM  Klik dua kali file ini. Ikuti pertanyaannya (jawab y / n).
REM ============================================================
cd /d "%~dp0"
if not exist "paket\alat\pasang_windows.ps1" (
  echo Folder 'paket' tidak ditemukan. Ekstrak zip dulu ^(klik kanan - Extract All^), jangan dijalankan dari dalam zip.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0paket\alat\pasang_windows.ps1"
echo.
pause
