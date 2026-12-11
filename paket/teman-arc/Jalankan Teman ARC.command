#!/bin/bash
# Klik dua kali file ini untuk menjalankan Arci
cd "$(dirname "$0")"
export PATH="$HOME/.arci-alat/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js belum terpasang di Mac ini. Beri tahu Claude."
  read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup..."
  exit 1
fi
if [ ! -d node_modules/electron ]; then
  echo "Persiapan pertama kali (mengunduh Electron), tunggu sebentar..."
  npm install --no-fund --no-audit 2>&1 | tee pasang.log
fi
if [ ! -f node_modules/electron/path.txt ]; then
  echo "Menyelesaikan pemasangan Electron..."
  V=$(node -p "require('./node_modules/electron/package.json').version")
  NAMA="electron-v$V-darwin-$(uname -m | sed 's/x86_64/x64/').zip"
  ZIP=$(find "$HOME/Library/Caches/electron" -name "$NAMA" 2>/dev/null | head -1)
  if [ -z "$ZIP" ]; then
    echo "Mengunduh $NAMA ..."
    ZIP="/tmp/$NAMA"
    curl -L --fail -o "$ZIP" "https://github.com/electron/electron/releases/download/v$V/$NAMA" || { read -n 1 -s -r -p "Unduhan gagal. Tekan tombol apa saja..."; exit 1; }
  fi
  echo "Membuka paket $ZIP ..."
  ditto -x -k "$ZIP" node_modules/electron/dist || { read -n 1 -s -r -p "Gagal membuka paket. Tekan tombol apa saja..."; exit 1; }
  printf "Electron.app/Contents/MacOS/Electron" > node_modules/electron/path.txt
fi
echo "Membuka Arci..."
nohup ./node_modules/.bin/electron . > teman-arc.log 2>&1 &
sleep 4
if ! pgrep -f "teman-arc" >/dev/null 2>&1; then
  echo "Arci gagal terbuka. Isi catatan:"
  cat teman-arc.log
  read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup..."
  exit 1
fi
echo "Arci berjalan. Jendela ini akan tertutup sendiri."
sleep 1
osascript -e 'tell application "Terminal" to close (every window whose name contains "Jalankan Teman ARC")' >/dev/null 2>&1 &
exit 0
