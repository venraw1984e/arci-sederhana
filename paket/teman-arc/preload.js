const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('arc', {
  kena: (v) => ipcRenderer.send('kena', v),
  menu: () => ipcRenderer.send('menu'),
  seretMulai: () => ipcRenderer.send('seret-mulai'),
  seretSelesai: () => ipcRenderer.send('seret-selesai'),
  onAksi: (fn) => ipcRenderer.on('aksi', (_e, nama) => fn(nama)),
  onMusik: (fn) => ipcRenderer.on('musik', (_e, v) => fn(v)),
  setelanMusik: () => ipcRenderer.invoke('setelan-musik'),
  setelanAvatar: () => ipcRenderer.invoke('setelan-avatar'),
  statusMenu: () => ipcRenderer.invoke('status-menu'),
  pilih: (id, nilai) => ipcRenderer.send('pilih-menu', id, nilai),
  tinggiMenu: (t) => ipcRenderer.send('tinggi-menu', t),
  onKabar: (fn) => ipcRenderer.on('kabar', (_e, t) => fn(t)),
  jalan: (jarak) => ipcRenderer.invoke('jalan', jarak),
  jalanBerhenti: () => ipcRenderer.send('jalan-berhenti'),
  onJalanSelesai: (fn) => ipcRenderer.on('jalan-selesai', () => fn()),
  onKursor: (fn) => ipcRenderer.on('kursor', (_e, k) => fn(k)),
  onAgen: (fn) => ipcRenderer.on('agen', (_e, d) => fn(d))
});
