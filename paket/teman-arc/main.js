// Arci — tahap 1: penyihir melayang transparan di desktop
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');

const UKURAN = { Kecil: 0.75, Sedang: 1, Besar: 1.35 };
// jendela = ruang gelembung sapaan (RUANG_ATAS) + panggung karakter 270×480
const RUANG_ATAS = 70;
const DASAR = { w: 270, h: 480 + RUANG_ATAS };
// avatar Claude jauh lebih pendek dari penyihir: jendelanya juga lebih pendek supaya bisa diseret sampai atas layar
const DASAR_CLAUDE = { w: 270, h: 250 };
const dasar = () => setelan.avatar === 'claude' ? DASAR_CLAUDE : DASAR;
const fileSetelan = () => path.join(app.getPath('userData'), 'setelan.json');

const os = require('os');
const { spawn } = require('child_process');
const http = require('http');

let jendelaMenu = null;
let win, tray, dragTimer = null, dragOffset = null, jendelaTanya = null, detakTimer = null;
const ALAMAT = 'http://127.0.0.1:8765';
const FOLDER_ASISTEN = path.join(os.homedir(), 'asisten-ai');
// versi sederhana (tanpa folder asisten-ai): fitur "Tanya Arci" disembunyikan
const adaOtak = () => fs.existsSync(path.join(FOLDER_ASISTEN,
  process.platform === 'win32' ? 'siapkan_windows.bat' : 'latar_mulai.sh'));
let setelan = { ukuran: 'Sedang', x: null, y: null, musik: true, avatar: 'arci' };
const AVATAR = { arci: 'Arci (penyihir)', claude: 'Claude (piksel)' };
function gantiAvatar(a) {
  if (!AVATAR[a] || setelan.avatar === a) return;
  setelan.avatar = a; simpanSetelan();
  if (win) ubahUkuran();                        // jendela menyesuaikan tinggi avatar; kaki tetap di tempat
  if (tray) tray.setContextMenu(menu());
  if (win) win.reload();                       // halaman dimuat ulang dengan avatar baru
}

function muatSetelan() {
  try { Object.assign(setelan, JSON.parse(fs.readFileSync(fileSetelan(), 'utf8'))); } catch (e) {}
  // sekali saja: jendela kini lebih tinggi (ruang gelembung di atas). Geser naik supaya karakter tetap di tempatnya.
  if (!setelan.ruangGelembung) {
    if (setelan.y != null) setelan.y = Math.max(0, setelan.y - Math.round(RUANG_ATAS * (UKURAN[setelan.ukuran] || 1)));
    setelan.ruangGelembung = true;
    simpanSetelan();
  }
}
function simpanSetelan() {
  try { fs.writeFileSync(fileSetelan(), JSON.stringify(setelan)); } catch (e) {}
}

function buatJendela() {
  const k = UKURAN[setelan.ukuran] || 1;
  const w = Math.round(dasar().w * k), h = Math.round(dasar().h * k);
  const area = screen.getPrimaryDisplay().workArea;
  const x = setelan.x ?? area.x + area.width - w - 40;
  const y = setelan.y ?? area.y + area.height - h - 20;

  win = new BrowserWindow({
    width: w, height: h, x, y,
    transparent: true, frame: false, resizable: false,
    hasShadow: false, skipTaskbar: true, alwaysOnTop: true,
    fullscreenable: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true }); // tembus klik di bagian kosong
  win.loadFile('index.html');
  // catatan dari halaman penyihir masuk ke teman-arc.log (untuk memeriksa masalah)
  win.webContents.on('console-message', (e, _lvl, pesan) => {
    try { fs.appendFileSync(path.join(__dirname, 'teman-arc.log'), new Date().toISOString() + ' ' + (pesan || e.message || '') + '\n'); } catch (_) {}
  });
  win.on('moved', () => { if (jalanTimer) return; const [px, py] = win.getPosition(); setelan.x = px; setelan.y = py; simpanSetelan(); });
}

function menu() {
  return Menu.buildFromTemplate([
    ...(adaOtak() ? [{ label: 'Tanya Arci…', click: () => bukaTanya() }, { type: 'separator' }] : []),
    { label: 'Sapa', click: () => win.webContents.send('aksi', 'melambai') },
    { label: 'Menari pelan', click: () => win.webContents.send('aksi', 'menari-pelan') },
    { label: 'Menari ceria', click: () => win.webContents.send('aksi', 'menari-ceria') },
    { label: 'Berpikir', click: () => win.webContents.send('aksi', 'berpikir') },
    { label: 'Mengangguk', click: () => win.webContents.send('aksi', 'mengangguk') },
    ...(setelan.avatar === 'claude' ? [{ label: 'Berputar', click: () => win.webContents.send('aksi', 'berputar') },
                                       { label: 'Berjalan', click: () => win.webContents.send('aksi', 'berjalan') }] : []),
    { type: 'separator' },
    { label: 'Avatar', submenu: Object.keys(AVATAR).map(a => ({
        label: AVATAR[a], type: 'radio', checked: setelan.avatar === a, click: () => gantiAvatar(a) })) },
    { label: 'Ukuran', submenu: Object.keys(UKURAN).map(n => ({
        label: n, type: 'radio', checked: setelan.ukuran === n,
        click: () => { setelan.ukuran = n; simpanSetelan(); ubahUkuran(); } })) },
    { label: 'Menari ikut musik', type: 'checkbox', checked: setelan.musik,
      click: (m) => { setelan.musik = m.checked; simpanSetelan(); win.webContents.send('musik', setelan.musik); } },
    { label: process.platform === 'win32' ? 'Buka saat Windows menyala' : 'Buka saat Mac menyala', type: 'checkbox', checked: bukaSaatMenyala(),
      click: (m) => aturBukaSaatMenyala(m.checked) },
    { label: 'Tampilkan / sembunyikan', click: () => win.isVisible() ? win.hide() : win.show() },
    { type: 'separator' },
    { label: 'Keluar', click: () => app.quit() }
  ]);
}

function ubahUkuran() {
  const k = UKURAN[setelan.ukuran];
  const [x, y] = win.getPosition(); const [ow, oh] = win.getSize();
  const w = Math.round(dasar().w * k), h = Math.round(dasar().h * k);
  win.setBounds({ x: x + Math.round((ow - w) / 2), y: y + oh - h, width: w, height: h });
  tray.setContextMenu(menu());
}

// renderer memberi tahu apakah kursor sedang di atas tubuh penyihir
ipcMain.on('kena', (_e, kena) => { if (win) win.setIgnoreMouseEvents(!kena, { forward: true }); });
// menu klik kanan bergaya kotak penyihir (menu di menu bar tetap menu bawaan macOS)
function bukaMenu() {
  if (jendelaMenu) jendelaMenu.close();
  const c = screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(c).workArea;
  const lebar = 250, tinggi = 440;
  const x = Math.min(Math.max(area.x, c.x + 6), area.x + area.width - lebar);
  const y = Math.min(Math.max(area.y, c.y - 10), area.y + area.height - tinggi);
  jendelaMenu = new BrowserWindow({
    width: lebar, height: tinggi, x, y,
    transparent: true, frame: false, resizable: false, hasShadow: false, show: false,
    skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  jendelaMenu.setAlwaysOnTop(true, 'pop-up-menu');
  jendelaMenu.loadFile('menu.html');
  jendelaMenu.once('ready-to-show', () => { jendelaMenu.show(); jendelaMenu.focus(); });
  jendelaMenu.on('blur', () => jendelaMenu && jendelaMenu.close());
  jendelaMenu.on('closed', () => { jendelaMenu = null; });
}
ipcMain.on('menu', bukaMenu);
ipcMain.handle('status-menu', () => ({ ukuran: setelan.ukuran, musik: setelan.musik, avatar: setelan.avatar, otak: adaOtak() }));
ipcMain.on('tinggi-menu', (_e, t) => {
  if (!jendelaMenu) return;
  const b = jendelaMenu.getBounds();
  const area = screen.getDisplayMatching(b).workArea;
  const y = Math.min(b.y, area.y + area.height - t);
  jendelaMenu.setBounds({ x: b.x, y, width: b.width, height: Math.ceil(t) });
});
ipcMain.on('pilih-menu', (_e, id, nilai) => {
  if (!['ukuran', 'musik', 'menyala', 'avatar'].includes(id) && jendelaMenu) jendelaMenu.close();
  if (id === 'avatar') return gantiAvatar(nilai);
  if (id === 'tanya') return bukaTanya();
  if (id === 'sembunyi') return win.hide();
  if (id === 'keluar') return app.quit();
  if (id === 'ukuran') { setelan.ukuran = nilai; simpanSetelan(); return ubahUkuran(); }
  if (id === 'menyala') return aturBukaSaatMenyala(!!nilai);
  if (id === 'musik') { setelan.musik = !!nilai; simpanSetelan(); tray.setContextMenu(menu()); return win.webContents.send('musik', setelan.musik); }
  win.webContents.send('aksi', id);
});
ipcMain.handle('setelan-musik', () => setelan.musik);
ipcMain.handle('setelan-avatar', () => setelan.avatar || 'arci');

// avatar Claude berjalan: jendela digeser mendatar ±45 pt/detik, tidak keluar dari layar
let jalanTimer = null;
function berhentiJalan() {
  if (!jalanTimer) return;
  clearInterval(jalanTimer); jalanTimer = null;
  const [x, y] = win.getPosition(); setelan.x = x; setelan.y = y; simpanSetelan();
  win.webContents.send('jalan-selesai');
}
ipcMain.handle('jalan', (_e, jarak) => {
  if (!win || jalanTimer) return 0;
  const b = win.getBounds(), area = screen.getDisplayMatching(b).workArea;
  const ruang = a => a > 0 ? area.x + area.width - (b.x + b.width) : b.x - area.x;
  let arah = Math.sign(Number(jarak)) || 1, j = Math.min(Math.abs(Number(jarak)) || 0, 400);
  if (ruang(arah) < j) arah = -arah;                    // dekat tepi layar: balik arah
  j = Math.min(j, ruang(arah));
  if (j < 20) return 0;
  let x = b.x; const tujuan = b.x + arah * j;
  jalanTimer = setInterval(() => {
    x += arah * 0.75;
    if ((arah > 0 && x >= tujuan) || (arah < 0 && x <= tujuan)) { win.setPosition(Math.round(tujuan), b.y); return berhentiJalan(); }
    win.setPosition(Math.round(x), b.y);
  }, 16);
  return arah;
});
ipcMain.on('jalan-berhenti', berhentiJalan);

// menyeret jendela mengikuti kursor
ipcMain.on('seret-mulai', () => {
  berhentiJalan();
  const p = screen.getCursorScreenPoint(); const [x, y] = win.getPosition();
  dragOffset = { x: p.x - x, y: p.y - y };
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    win.setPosition(c.x - dragOffset.x, c.y - dragOffset.y);
  }, 16);
});
ipcMain.on('seret-selesai', () => { clearInterval(dragTimer); dragTimer = null; });


// ---------------------------------------------------------------- otak: asisten-ai
function minta(metode, jalur, data, token, batasMs = 210000) {
  return new Promise((ok, gagal) => {
    const isi = data ? Buffer.from(JSON.stringify(data)) : null;
    const req = http.request(ALAMAT + jalur, {
      method: metode,
      headers: Object.assign({ Host: '127.0.0.1:8765' },
        isi ? { 'Content-Type': 'application/json', 'Content-Length': isi.length } : {},
        token ? { 'X-Token': token } : {}),
      timeout: batasMs
    }, res => {
      let buf = ''; res.setEncoding('utf8');
      res.on('data', c => buf += c);
      res.on('end', () => ok({ kode: res.statusCode, teks: buf }));
    });
    req.on('timeout', () => req.destroy(new Error('waktu habis')));
    req.on('error', gagal);
    if (isi) req.write(isi);
    req.end();
  });
}

async function ambilToken() {
  try {
    const r = await minta('GET', '/', null, null, 2000);
    const m = r.teks.match(/const TOKEN = "([^"]+)"/);
    return m && r.teks.includes('Asisten AI Lokal') ? m[1] : null;
  } catch (e) { return null; }
}

function nyalakanServer() {
  return new Promise(ok => {
    if (process.platform === 'win32') {
      // Windows: siapkan Ollama (siapkan_windows.bat) lalu nyalakan server tanpa jendela hitam
      const py = path.join(FOLDER_ASISTEN, '.venv-win', 'Scripts', 'pythonw.exe');
      const bat = path.join(FOLDER_ASISTEN, 'siapkan_windows.bat');
      if (!fs.existsSync(py) || !fs.existsSync(bat)) return ok(false);
      const s = spawn('cmd.exe', ['/c', bat], { cwd: FOLDER_ASISTEN, stdio: 'ignore', windowsHide: true });
      const jalankan = () => {
        try {
          spawn(py, ['web_ui.py', '--latar'], { cwd: FOLDER_ASISTEN, stdio: 'ignore', detached: true, windowsHide: true }).unref();
          ok(true);
        } catch (e) { ok(false); }
      };
      s.on('exit', jalankan); s.on('error', jalankan);
      return;
    }
    const skrip = path.join(FOLDER_ASISTEN, 'latar_mulai.sh');
    if (!fs.existsSync(skrip)) return ok(false);
    const p = spawn('/bin/bash', [skrip], { cwd: FOLDER_ASISTEN, stdio: 'ignore' });
    p.on('exit', kode => ok(kode === 0));
    p.on('error', () => ok(false));
  });
}

async function siapkanOtak(kabar) {
  let token = await ambilToken();
  if (token) return token;
  kabar('Membangunkan otak Arci… (bisa sampai satu menit)');
  await nyalakanServer();
  for (let i = 0; i < 90 && !token; i++) {          // tunggu server siap (maks. ±90 detik)
    token = await ambilToken();
    if (!token) await new Promise(r => setTimeout(r, 1000));
  }
  return token;
}

function mulaiDetak(token) {
  clearInterval(detakTimer);
  const kirim = () => minta('POST', '/api/detak', {}, token, 5000).catch(() => {});
  kirim();
  detakTimer = setInterval(kirim, 60000);
}
function hentikanDetak() { clearInterval(detakTimer); detakTimer = null; }

ipcMain.handle('tanya', async (_e, teks) => {
  const kabar = t => jendelaTanya && jendelaTanya.webContents.send('kabar', t);
  win.webContents.send('aksi-tanya', 'mulai');           // Arci mulai berpikir
  try {
    const token = await siapkanOtak(kabar);
    if (!token) throw new Error('Asisten AI tidak bisa dinyalakan. Coba buka aplikasi Asisten AI sekali.');
    mulaiDetak(token);
    kabar('Arci sedang memikirkan jawabannya…');
    let r = await minta('POST', '/api/tanya', { teks, mode: 'otomatis' }, token);
    if (r.kode === 403) {                                // server dinyalakan ulang: token baru
      const t2 = await ambilToken(); mulaiDetak(t2);
      r = await minta('POST', '/api/tanya', { teks, mode: 'otomatis' }, t2);
    }
    const d = JSON.parse(r.teks);
    if (d.galat) throw new Error(d.galat);
    win.webContents.send('aksi-tanya', 'selesai');
    return { ok: true, jawaban: d.jawaban || '(tidak ada jawaban)', ruang: d.status && d.status.ruang };
  } catch (e) {
    win.webContents.send('aksi-tanya', 'gagal');
    return { ok: false, jawaban: 'Maaf, ' + e.message };
  }
});

function bukaTanya() {
  if (!adaOtak()) return;                                    // versi sederhana: tidak ada otak
  if (jendelaTanya) { jendelaTanya.show(); jendelaTanya.focus(); return; }
  const [x, y] = win.getPosition(); const [w, h] = win.getSize();
  const lebar = 360, tinggi = 330;
  const area = screen.getDisplayMatching(win.getBounds()).workArea;
  let jx = x - lebar + Math.round(w * 0.12);
  if (jx < area.x) jx = x + w - Math.round(w * 0.12);      // tidak muat di kiri -> taruh di kanan
  const jy = Math.max(area.y, y + Math.round(h * 0.12));
  jendelaTanya = new BrowserWindow({
    width: lebar, height: tinggi, x: jx, y: jy,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  jendelaTanya.setAlwaysOnTop(true, 'floating');
  jendelaTanya.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  jendelaTanya.loadFile('tanya.html');
  jendelaTanya.on('closed', () => { jendelaTanya = null; hentikanDetak(); });
}
ipcMain.on('buka-tanya', bukaTanya);
ipcMain.on('tutup-tanya', () => jendelaTanya && jendelaTanya.close());

// ---------------------------------------------------------------- jembatan Claude Code (hook)
// Hook di ~/.claude/settings.json mengirim JSON setiap event ke http://127.0.0.1:8766/claude.
// Di sini event diterjemahkan menjadi keadaan avatar. Setiap sesi Claude Code dicatat terpisah;
// avatar menampilkan keadaan paling mendesak dari semua sesi (melambai > mengetik > berpikir > diam).
const PORT_HOOK = 8766;
const BACA = new Set(['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'ToolSearch', 'NotebookRead',
  'TaskGet', 'TaskList', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'Agent', 'Task']);
const TANYA_PENGGUNA = new Set(['AskUserQuestion', 'ExitPlanMode']);
const PRIORITAS = { diam: 0, berpikir: 1, mengetik: 2, melambai: 3 };
const BASI_MS = 5 * 60 * 1000;   // tak ada kabar 5 menit saat bekerja (mis. dihentikan Ctrl-C) -> anggap diam
const sesi = new Map();          // session_id -> { keadaan, waktu }
let keadaanTerkirim = null;

function jenisAlat(nama = '') {
  if (TANYA_PENGGUNA.has(nama)) return 'melambai';
  if (BACA.has(nama) || /^mcp__.*__(get|list|read|search|fetch|find|query)/i.test(nama)) return 'berpikir';
  return 'mengetik';
}

// mengembalikan { keadaan, sekali } untuk satu event hook
function terjemahkan(d) {
  const ev = d.hook_event_name, alat = d.tool_name;
  switch (ev) {
    case 'SessionStart':       return { keadaan: 'diam', sekali: d.source === 'startup' ? 'melambai' : null };
    case 'UserPromptSubmit':   return { keadaan: 'berpikir', sekali: 'mengangguk' };      // menerima tugas
    case 'PreToolUse':         return { keadaan: jenisAlat(alat) };
    case 'PostToolUse':        return { keadaan: 'berpikir' };                             // menimbang hasilnya
    case 'PostToolUseFailure': return d.is_interrupt ? { keadaan: 'diam' } : { keadaan: 'berpikir', sekali: 'bingung' };
    case 'PermissionRequest':  return { keadaan: 'melambai' };                             // butuh persetujuan
    case 'Notification':
      if (d.notification_type === 'permission_prompt' || d.notification_type === 'elicitation_dialog') return { keadaan: 'melambai' };
      if (d.notification_type === 'idle_prompt') return { keadaan: 'diam' };
      return {};
    case 'Stop':               return { keadaan: 'diam', sekali: 'menari-ceria' };         // tugas selesai
    case 'StopFailure':        return { keadaan: 'diam', sekali: 'bingung' };              // galat API dsb.
    case 'SessionEnd':         return { keadaan: null };
    default:                   return {};
  }
}

function keadaanGabungan() {
  let terbaik = 'diam';
  const kini = Date.now();
  for (const [id, s] of sesi) {
    let k = s.keadaan;
    if (k !== 'diam' && kini - s.waktu > (k === 'melambai' ? 6 : 1) * BASI_MS) k = s.keadaan = 'diam';
    if (k === 'diam' && kini - s.waktu > 6 * 3600 * 1000) sesi.delete(id);
    if (PRIORITAS[k] > PRIORITAS[terbaik]) terbaik = k;
  }
  return terbaik;
}

function kirimKeAvatar(sekali) {
  const keadaan = keadaanGabungan();
  if (!win || (!sekali && keadaan === keadaanTerkirim)) return;
  keadaanTerkirim = keadaan;
  win.webContents.send('agen', { keadaan, sekali: sekali || null });
}

function terimaHook(d) {
  // untuk uji/otomasi lokal: {"aksi":"berputar"} memutar satu gerakan (sama seperti dari menu)
  if (typeof d.aksi === 'string' && /^[a-z-]{1,30}$/.test(d.aksi)) { if (win) win.webContents.send('aksi', d.aksi); return; }
  const id = d.session_id || 'tanpa-id';
  const { keadaan, sekali } = terjemahkan(d);
  if (keadaan === null) sesi.delete(id);
  else if (keadaan) sesi.set(id, { keadaan, waktu: Date.now() });
  else if (sesi.has(id)) sesi.get(id).waktu = Date.now();
  console.log(`[hook] ${d.hook_event_name}${d.tool_name ? ' ' + d.tool_name : ''}${d.notification_type ? ' ' + d.notification_type : ''} -> ${keadaan || '-'}${sekali ? ' +' + sekali : ''}`);
  kirimKeAvatar(sekali);
}

function nyalakanJembatan() {
  const server = http.createServer((req, res) => {
    // hanya dari curl lokal; permintaan dari halaman web (ada header Origin) ditolak
    if (req.method !== 'POST' || req.url !== '/claude' || req.headers.origin) { res.writeHead(404); return res.end(); }
    let buf = '';
    req.setEncoding('utf8');
    req.on('data', c => { buf += c; if (buf.length > 2e6) req.destroy(); });
    req.on('end', () => {
      res.writeHead(204); res.end();
      try { terimaHook(JSON.parse(buf)); } catch (e) { console.log('[hook] JSON tidak terbaca:', e.message); }
    });
  });
  server.on('error', e => console.log('[hook] jembatan gagal menyala:', e.message));
  server.listen(PORT_HOOK, '127.0.0.1');
  setInterval(() => kirimKeAvatar(null), 30000);   // periksa sesi yang basi
}

// ---------------------------------------------------------------- buka saat Mac menyala
const AGEN = path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.putra.teman-arc.plist');
const PEMBUKA = path.join(__dirname, 'Teman ARC.app');
const DI_WINDOWS = process.platform === 'win32';
// Windows memakai daftar "Startup apps" bawaan; Mac memakai LaunchAgent di bawah
const MASUK_WIN = { path: process.execPath, args: [app.getAppPath()] };
function bukaSaatMenyala() {
  if (DI_WINDOWS) return app.getLoginItemSettings(MASUK_WIN).openAtLogin;
  return fs.existsSync(AGEN);
}
function aturBukaSaatMenyala(nyala) {
  if (DI_WINDOWS) {
    try { app.setLoginItemSettings(Object.assign({ openAtLogin: !!nyala }, MASUK_WIN)); }
    catch (e) { console.log('gagal mengatur buka saat menyala:', e.message); }
    if (tray) tray.setContextMenu(menu());
    return;
  }
  try {
    if (nyala) {
      fs.mkdirSync(path.dirname(AGEN), { recursive: true });
      fs.writeFileSync(AGEN, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.putra.teman-arc</string>
  <key>ProgramArguments</key><array><string>/usr/bin/open</string><string>${PEMBUKA}</string></array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`);
    } else if (fs.existsSync(AGEN)) fs.unlinkSync(AGEN);
  } catch (e) { console.log('gagal mengatur buka saat menyala:', e.message); }
  if (tray) tray.setContextMenu(menu());
}
ipcMain.handle('status-menu-lain', () => ({ menyala: bukaSaatMenyala() }));

// hanya satu penyihir: membuka lagi saat sudah berjalan = munculkan penyihirnya
const kunciTunggal = app.requestSingleInstanceLock();
if (!kunciTunggal) app.quit();
app.on('second-instance', () => { if (win) { win.show(); win.webContents.send('aksi', 'melambai'); } });

app.whenReady().then(() => {
  if (!kunciTunggal) return;
  muatSetelan();
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  // suara Mac (Spotify, YouTube, dll.) diteruskan ke penyihir supaya ia bisa mendengar iramanya
  session.defaultSession.setDisplayMediaRequestHandler((_req, callback) => {
    desktopCapturer.getSources({ types: ['screen'] })
      .then(src => callback({ video: src[0], audio: 'loopback' }))
      .catch(() => callback({}));
  });
  buatJendela();
  nyalakanJembatan();
  // avatar Claude: matanya mengikuti kursor (posisi kursor relatif terhadap jendela)
  let kursorLalu = '';
  setInterval(() => {
    if (!win || setelan.avatar !== 'claude' || !win.isVisible()) return;
    const c = screen.getCursorScreenPoint(), b = win.getBounds(), k = { x: c.x - b.x, y: c.y - b.y };
    const kunci = k.x + ',' + k.y;
    if (kunci !== kursorLalu) { kursorLalu = kunci; win.webContents.send('kursor', k); }
  }, 100);
  // Mac: ikon hitam-putih yang menyesuaikan menu bar; Windows: ikon berwarna di area notifikasi
  const ikon = process.platform === 'win32'
    ? nativeImage.createFromPath(path.join(__dirname, 'arci-tray.png'))
    : nativeImage.createFromPath(path.join(__dirname, 'ikonTemplate.png'));
  if (process.platform !== 'win32') ikon.setTemplateImage(true);
  tray = new Tray(ikon);
  tray.setToolTip('Arci');
  tray.setContextMenu(menu());
});
app.on('window-all-closed', () => app.quit());
