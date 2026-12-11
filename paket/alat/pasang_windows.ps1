# ============================================================
#  Pemasang ARCI VERSI SEDERHANA - Windows (dipanggil oleh PASANG_WINDOWS.bat)
#  Hanya karakter animasi di desktop (tanpa otak AI / Ollama / Python).
#  Catatan: file ini sengaja hanya memakai huruf ASCII.
# ============================================================
$ErrorActionPreference = 'Continue'
$ALAT   = Split-Path -Parent $MyInvocation.MyCommand.Path
$PAKET  = Split-Path -Parent $ALAT
$MASTER = Split-Path -Parent $PAKET
$ARCI    = Join-Path $env:USERPROFILE 'teman-arc'
$TGL = Get-Date -Format 'yyyyMMdd-HHmmss'

function Judul($t) { Write-Host ''; Write-Host '------------------------------------------------------------'; Write-Host " $t"; Write-Host '------------------------------------------------------------' }
function Tanya($t) { $j = Read-Host "$t [y/n]"; return ($j -match '^[yYoO]') }
function SegarkanPath { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }
Write-Host '============================================================'
Write-Host '   Pemasang ARCI versi sederhana - karakter animasi di desktop (Windows)'
Write-Host '============================================================'
Write-Host "Arci dipasang ke   : $ARCI"
Write-Host 'Avatar             : Arci (penyihir) atau Claude (piksel), pilih lewat klik kanan'

# ------------------------------------------------------------ 1. kebutuhan (dipasang otomatis)
Judul '1/4  Memeriksa komputer & memasang alat yang diperlukan'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'          # unduhan jauh lebih cepat tanpa bilah kemajuan
$ALAT_DIR = Join-Path $env:LOCALAPPDATA 'Arci\alat'   # alat yang dipasang pemasang ini (tanpa hak admin)
New-Item -ItemType Directory -Force $ALAT_DIR | Out-Null
$BUILD = [Environment]::OSVersion.Version.Build
if (-not [Environment]::Is64BitOperatingSystem -or $BUILD -lt 10240) {
  Write-Host '[X] Arci memerlukan Windows 10 atau 11 versi 64-bit.'; exit 1
}
$RAM_GB = [math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
$ARSI = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
Write-Host "[OK] Windows build $BUILD, RAM $RAM_GB GB, prosesor $ARSI"

function TambahPathPengguna($dir) {
  $env:Path = "$dir;$env:Path"
  $u = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $u) { $u = '' }
  if (($u -split ';') -notcontains $dir) { [Environment]::SetEnvironmentVariable('Path', ($dir + ';' + $u).TrimEnd(';'), 'User') }
}
function UnduhTeks($url) {
  # Sebagian server (mis. rilis GitHub) mengirim teks sebagai data biner: ubah ke teks dulu
  $r = Invoke-WebRequest -Uri $url -UseBasicParsing
  if ($r.Content -is [byte[]]) { return [Text.Encoding]::UTF8.GetString($r.Content) }
  return [string]$r.Content
}
function Unduh($url, $ke) {
  Write-Host "Mengunduh $url ..."
  Invoke-WebRequest -Uri $url -OutFile $ke -UseBasicParsing
}

# --- Node.js: zip resmi ke %LOCALAPPDATA%\Arci\alat\node, dicocokkan dengan checksum resmi
$NODE_DIR = Join-Path $ALAT_DIR 'node'
if (Test-Path (Join-Path $NODE_DIR 'node.exe')) { $env:Path = "$NODE_DIR;$env:Path" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js belum ada -> dipasang otomatis...'
  try {
    $base = 'https://nodejs.org/dist/latest-v24.x'
    $sums = (UnduhTeks "$base/SHASUMS256.txt") -split "`r?`n"
    $baris = $sums | Where-Object { $_ -match "node-v[\d.]+-win-$ARSI\.zip$" } | Select-Object -First 1
    $hash, $nama = ($baris.Trim() -split '\s+')
    $zip = Join-Path $env:TEMP $nama
    Unduh "$base/$nama" $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $hash.ToLower()) { throw 'checksum Node.js tidak cocok' }
    if (Test-Path $NODE_DIR) { Remove-Item $NODE_DIR -Recurse -Force }
    Expand-Archive $zip -DestinationPath $ALAT_DIR -Force
    Rename-Item (Join-Path $ALAT_DIR ($nama -replace '\.zip$', '')) 'node'
    Remove-Item $zip
    TambahPathPengguna $NODE_DIR
  } catch {
    Write-Host "[X] Node.js gagal dipasang: $($_.Exception.Message). Periksa internet lalu jalankan lagi."; exit 1
  }
}
Write-Host ("[OK] Node.js " + (node -v))

# ------------------------------------------------------------ 2. Arci
Judul '2/4  Memasang Arci'
Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*teman-arc*' } | Stop-Process -Force -ErrorAction SilentlyContinue
if (Test-Path $ARCI) {
  $cad = "$ARCI-cadangan-$TGL"
  Write-Host "Arci lama ditemukan -> disimpan sebagai $cad"
  Rename-Item $ARCI $cad
}
Copy-Item (Join-Path $PAKET 'teman-arc') $ARCI -Recurse
Write-Host 'Mengunduh mesin Electron (+-100 MB, sekali saja)...'
Push-Location $ARCI
& npm.cmd install --no-fund --no-audit
Pop-Location
$ELECTRON = Join-Path $ARCI 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $ELECTRON)) {
  # cadangan bila unduhan otomatis Electron oleh npm tidak berjalan: ambil langsung dari rilis resmi Electron
  try {
    $V = (Get-Content (Join-Path $ARCI 'node_modules\electron\package.json') -Raw | ConvertFrom-Json).version
    $nama = "electron-v$V-win32-$ARSI.zip"
    $rilis = "https://github.com/electron/electron/releases/download/v$V"
    $zip = Join-Path $env:TEMP $nama
    Unduh "$rilis/$nama" $zip
    $sumE = (UnduhTeks "$rilis/SHASUMS256.txt") -split "`r?`n" | Where-Object { $_ -match [regex]::Escape($nama) + '$' } | Select-Object -First 1
    if (-not $sumE) { throw 'daftar checksum Electron tidak terbaca' }
    if (((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne ($sumE.Trim() -split '\s+')[0].ToLower())) { throw 'checksum Electron tidak cocok' }
    Expand-Archive $zip -DestinationPath (Join-Path $ARCI 'node_modules\electron\dist') -Force
    [IO.File]::WriteAllText((Join-Path $ARCI 'node_modules\electron\path.txt'), 'electron.exe')
    Remove-Item $zip
  } catch { Write-Host "[!] Unduhan Electron gagal: $($_.Exception.Message)" }
}
if (Test-Path $ELECTRON) { Write-Host '[OK] Arci terpasang' } else { Write-Host "[!] Electron belum lengkap. Jalankan 'npm install' di $ARCI saat internet lancar." }

# ------------------------------------------------------------ 5. Claude Code
Judul '3/4  Hubungkan dengan Claude Code (opsional)'
if ((Test-Path (Join-Path $env:USERPROFILE '.claude')) -or (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Host 'Dengan ini Arci ikut bergerak saat Claude Code bekerja (berpikir, mengetik, minta izin, selesai).'
  if (Tanya 'Hubungkan Arci dengan Claude Code?') { & node (Join-Path $ALAT 'pasang_hook.js') }
} else { Write-Host 'Claude Code tidak ditemukan - dilewati. Bisa dihubungkan nanti (lihat panduan).' }

# ------------------------------------------------------------ 6. pintasan & buka
Judul '4/4  Pintasan & membuka Arci'
$sh = New-Object -ComObject WScript.Shell
$tempat = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('Programs')) ''))
foreach ($t in $tempat) {
  $lnk = $sh.CreateShortcut((Join-Path $t 'Arci.lnk'))
  $lnk.TargetPath = $ELECTRON
  $lnk.Arguments = "`"$ARCI`""
  $lnk.WorkingDirectory = $ARCI
  $lnk.IconLocation = (Join-Path $ARCI 'arci.ico')
  $lnk.Description = 'Arci - karakter animasi di desktop'
  $lnk.Save()
}
Write-Host '[OK] Ikon Arci ada di Desktop dan Start Menu'
if (Test-Path $ELECTRON) { Start-Process $ELECTRON -ArgumentList "`"$ARCI`"" -WorkingDirectory $ARCI }

Write-Host ''
Write-Host '============================================================'
Write-Host ' SELESAI. Arci muncul di pojok kanan bawah layar.'
Write-Host ' - Klik = menyapa, klik kanan = menu (ganti avatar, ukuran, gerakan)'
Write-Host ' - Ikon Arci juga ada di area notifikasi (dekat jam).'
Write-Host ' Panduan lengkap: PANDUAN_PEMASANGAN.pdf'
Write-Host '============================================================'
