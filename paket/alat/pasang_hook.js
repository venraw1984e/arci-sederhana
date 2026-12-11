// Menghubungkan Claude Code dengan Arci: setiap kejadian di Claude Code (mulai tugas, membaca,
// mengedit, minta izin, selesai, galat) dikirim ke Arci supaya gerakannya ikut berubah.
//
//   node pasang_hook.js          pasang (aman diulang; yang sudah ada tidak digandakan)
//   node pasang_hook.js --lepas  lepas lagi
//
// Setelan lama disalin dulu ke settings.json.cadangan-arci-<waktu>.
const fs = require('fs');
const path = require('path');
const os = require('os');

const FILE = path.join(os.homedir(), '.claude', 'settings.json');
const TANDA = '127.0.0.1:8766/claude';
const PERINTAH = "curl -s -m 2 -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8766/claude >/dev/null 2>&1 || true";
const EVENT = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
  'PermissionRequest', 'Notification', 'Stop', 'StopFailure', 'SessionEnd'];
const lepas = process.argv.includes('--lepas');

let setelan = {};
if (fs.existsSync(FILE)) {
  const teks = fs.readFileSync(FILE, 'utf8');
  try { setelan = teks.trim() ? JSON.parse(teks) : {}; }
  catch (e) {
    console.log('settings.json Claude Code tidak terbaca (' + e.message + '). Tidak ada yang diubah.');
    process.exit(1);
  }
  const waktu = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  fs.copyFileSync(FILE, FILE + '.cadangan-arci-' + waktu);
} else {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
}

const punyaArci = grup => (grup.hooks || []).some(h => String(h.command || '').includes(TANDA));
setelan.hooks = setelan.hooks || {};
let berubah = 0;
for (const ev of EVENT) {
  const daftar = setelan.hooks[ev] || [];
  if (lepas) {
    const sisa = daftar.filter(g => !punyaArci(g));
    berubah += daftar.length - sisa.length;
    if (sisa.length) setelan.hooks[ev] = sisa; else delete setelan.hooks[ev];
  } else if (!daftar.some(punyaArci)) {
    daftar.push({ hooks: [{ type: 'command', command: PERINTAH, timeout: 5, async: true }] });
    setelan.hooks[ev] = daftar;
    berubah++;
  }
}
if (!Object.keys(setelan.hooks).length) delete setelan.hooks;
fs.writeFileSync(FILE, JSON.stringify(setelan, null, 2) + '\n');

if (lepas) console.log(berubah ? `Arci dilepas dari Claude Code (${berubah} kejadian).` : 'Arci memang belum terhubung ke Claude Code.');
else console.log(berubah ? `Arci terhubung ke Claude Code (${berubah} kejadian). Mulai sesi Claude Code baru agar berlaku.`
  : 'Arci sudah terhubung ke Claude Code sebelumnya. Tidak ada yang diubah.');
