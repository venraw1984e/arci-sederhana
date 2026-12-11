#!/bin/bash
# ============================================================
#  PASANG ARCI (VERSI SEDERHANA) — Mac
#  Hanya karakter animasi di desktop (tanpa otak AI / Ollama / Python).
#  Klik kanan -> Open. Node.js & Electron dipasang otomatis.
# ============================================================
cd "$(dirname "$0")" || exit 1
MASTER="$(pwd)"
PAKET="$MASTER/paket"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
TGL=$(date +%Y%m%d-%H%M%S)
ARCI="$HOME/teman-arc"

judul() { echo; echo "------------------------------------------------------------"; echo " $*"; echo "------------------------------------------------------------"; }
tanya() { local j; read -r -p "$1 [y/n] " j; [[ "$j" =~ ^[yYoO] ]]; }
selesai_gagal() { echo; echo "❌ $*"; read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup..."; exit 1; }

clear
echo "============================================================"
echo "   Pemasang ARCI versi sederhana — karakter animasi di desktop (Mac)"
echo "============================================================"
echo "Arci dipasang ke   : $ARCI"
echo "Avatar             : Arci (penyihir) atau Claude (piksel), pilih lewat klik kanan"
echo
[ -d "$PAKET/teman-arc" ] || selesai_gagal "Folder 'paket' tidak ditemukan. Ekstrak zip dulu, jangan dijalankan dari dalam zip."

# ------------------------------------------------------------ 1. kebutuhan (dipasang otomatis)
judul "1/4  Memeriksa komputer & memasang alat yang diperlukan"
ALAT="$HOME/.arci-alat"            # alat yang dipasang pemasang ini (tanpa password admin)
export PATH="$ALAT/node/bin:$PATH"
MACOS=$(sw_vers -productVersion)
versi_minimal() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -1)" = "$2" ]; }   # $1 >= $2 ?
versi_minimal "$MACOS" "13.5" || selesai_gagal "macOS $MACOS terlalu lama. Arci memerlukan macOS 13.5 Ventura atau lebih baru."
RAM_GB=$(( $(sysctl -n hw.memsize) / 1073741824 ))
ARSITEKTUR=$(uname -m | sed 's/x86_64/x64/')
echo "✅ macOS $MACOS · RAM $RAM_GB GB · prosesor $ARSITEKTUR"

# --- Node.js (pemasang & alat bantu). Dipasang ke ~/.arci-alat/node, dicocokkan dengan checksum resmi.
pasang_node() {
  local url="https://nodejs.org/dist/latest-v24.x" sum file tmp
  sum=$(curl -fsSL "$url/SHASUMS256.txt") || return 1
  file=$(echo "$sum" | awk -v a="darwin-$ARSITEKTUR.tar.gz" '$2 ~ a"$" {print $2; exit}')
  [ -n "$file" ] || return 1
  tmp=$(mktemp -d)
  echo "Mengunduh $file ..."
  curl -fL --progress-bar -o "$tmp/$file" "$url/$file" || return 1
  [ "$(shasum -a 256 "$tmp/$file" | awk '{print $1}')" = "$(echo "$sum" | awk -v f="$file" '$2==f {print $1}')" ] \
    || { echo "Checksum Node.js tidak cocok — unduhan dibatalkan."; return 1; }
  rm -rf "$ALAT/node"; mkdir -p "$ALAT/node"
  tar -xzf "$tmp/$file" -C "$ALAT/node" --strip-components 1 || return 1
  rm -rf "$tmp"
}
if [ -n "${ARCI_PAKSA_NODE:-}" ] || ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum ada -> dipasang otomatis..."
  pasang_node || selesai_gagal "Node.js gagal dipasang. Periksa internet lalu jalankan file ini lagi."
fi
echo "✅ Node.js $(node -v) ($(command -v node))"

# ------------------------------------------------------------ 2. Arci
judul "2/4  Memasang Arci"
pkill -f "teman-arc/node_modules/electron" 2>/dev/null
if [ -d "$ARCI" ]; then
  echo "Arci lama ditemukan -> disimpan sebagai $ARCI-cadangan-$TGL"
  mv "$ARCI" "$ARCI-cadangan-$TGL" || selesai_gagal "Tidak bisa memindahkan folder Arci lama."
fi
ditto "$PAKET/teman-arc" "$ARCI" || selesai_gagal "Gagal menyalin Arci."
xattr -dr com.apple.quarantine "$ARCI" 2>/dev/null
chmod +x "$ARCI/Jalankan Teman ARC.command" "$ARCI/Teman ARC.app/Contents/MacOS/Teman ARC"
echo "Mengunduh mesin Electron (±100 MB, sekali saja)..."
( cd "$ARCI" && npm install --no-fund --no-audit ) || echo "⚠️  npm install bermasalah — dicoba lagi otomatis saat Arci pertama dibuka."
if [ ! -f "$ARCI/node_modules/electron/path.txt" ]; then
  # cadangan bila unduhan otomatis Electron gagal (sama seperti 'Jalankan Teman ARC.command')
  V=$(node -p "require('$ARCI/node_modules/electron/package.json').version" 2>/dev/null)
  if [ -n "$V" ]; then
    NAMA="electron-v$V-darwin-$(uname -m | sed 's/x86_64/x64/').zip"
    RILIS="https://github.com/electron/electron/releases/download/v$V"
    curl -L --fail --progress-bar -o "/tmp/$NAMA" "$RILIS/$NAMA" \
      && [ "$(shasum -a 256 "/tmp/$NAMA" | awk '{print $1}')" = "$(curl -fsSL "$RILIS/SHASUMS256.txt" | awk -v f="*$NAMA" '$2==f {print $1}')" ] \
      && ditto -x -k "/tmp/$NAMA" "$ARCI/node_modules/electron/dist" \
      && printf "Electron.app/Contents/MacOS/Electron" > "$ARCI/node_modules/electron/path.txt"
  fi
fi
[ -x "$ARCI/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" ] && echo "✅ Arci terpasang" \
  || echo "⚠️  Electron belum lengkap. Nanti klik dua kali 'Jalankan Teman ARC.command' di $ARCI (perlu internet)."

# ------------------------------------------------------------ 5. Claude Code
judul "3/4  Hubungkan dengan Claude Code (opsional)"
if [ -d "$HOME/.claude" ] || command -v claude >/dev/null 2>&1; then
  echo "Dengan ini Arci ikut bergerak saat Claude Code bekerja (berpikir, mengetik, minta izin, selesai)."
  tanya "Hubungkan Arci dengan Claude Code?" && node "$PAKET/alat/pasang_hook.js"
else
  echo "Claude Code tidak ditemukan — dilewati. Bisa dihubungkan nanti (lihat panduan)."
fi

# ------------------------------------------------------------ 6. ikon & buka
judul "4/4  Ikon aplikasi & membuka Arci"
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/Arci.app"
ditto "$ARCI/Teman ARC.app" "$HOME/Applications/Arci.app" && echo "✅ Ikon 'Arci' ada di Launchpad / Spotlight (folder ~/Applications)"
open "$HOME/Applications/Arci.app"

echo
echo "============================================================"
echo " SELESAI. Arci muncul di pojok kanan bawah layar."
echo " • Klik = menyapa · klik kanan = menu (ganti avatar, ukuran, gerakan)"
echo " • Supaya menari ikut musik: izinkan 'Screen & System Audio Recording'"
echo "   untuk Arci/Electron bila macOS memintanya."
echo " Panduan lengkap: PANDUAN_PEMASANGAN.pdf"
echo "============================================================"
read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup..."
echo
