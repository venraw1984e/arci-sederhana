@echo off
REM Windows: menjalankan Arci dari folder ini (cadangan bila ikon Desktop terhapus)
cd /d "%~dp0"
set "PATH=%LOCALAPPDATA%\Arci\alat\node;%PATH%"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Menyiapkan Arci pertama kali - mengunduh Electron, perlu internet...
  call npm install --no-fund --no-audit
)
start "" "node_modules\electron\dist\electron.exe" "%~dp0."
