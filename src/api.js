// Satu-satunya pintu data aplikasi. Belum ada database: data disimpan sementara di
// localStorage browser (awalnya kosong) supaya semua peran dan tab melihat data yang sama.
// BACKEND: ganti isi tiap fungsi dengan fetch ke API. Nama fungsi, parameter,
// dan bentuk data biarkan sama supaya tampilan tidak perlu diubah.
// Aturan (peran, sesi, duplikat) juga wajib divalidasi ulang di server.

const empty = () => ({
  assets: [],    // {code,name,category,location,brand,type,year,condition,status,note}
  sessions: [],  // {id,name,location,date,status}
  checks: [],    // {id,sessionId,code,name,location,condition,result,note}
  proposals: [], // {id,code,name,reason,status,by}
  moves: [],     // {id,code,from,to,reason}
  users: [],     // {id,name,email,role}
  minutes: [],   // {id,number,sessionId,date}
  audit: []      // {id,action,detail,by,time}
});
const KEY = 'diskominfo-inventaris';
let db = empty();
const load = () => { try { db = JSON.parse(localStorage.getItem(KEY)) || empty(); } catch { /* pakai data di memori */ } };
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
export const CONDITIONS = ['Baik', 'Cukup', 'Rusak Ringan', 'Rusak Berat'];
let actor = null;
const uid = () => Date.now() + Math.random();
const today = () => new Date().toLocaleDateString('id-ID');
const fail = message => { throw new Error(message); };
const log = (action, detail = '') => db.audit.unshift({ id: uid(), action, detail, by: actor?.name || '-', time: new Date().toLocaleString('id-ID') });
const findAsset = code => db.assets.find(a => a.code.toLowerCase() === String(code).trim().toLowerCase() && a.status === 'Aktif') || fail(`Aset aktif dengan kode "${code}" tidak ditemukan.`);
const openSession = () => db.sessions.find(s => s.status === 'Dibuka');

const needSession = () => openSession() || fail('Sesi inventarisasi belum dibuka oleh Admin.');

function insertAsset(data) {
  const max = db.assets.reduce((n, a) => Math.max(n, Number(/^AST-(\d+)$/i.exec(a.code)?.[1] || 0)), 0);
  const code = data.code?.trim() || `AST-${String(max + 1).padStart(3, '0')}`;
  if (db.assets.some(a => a.code.toLowerCase() === code.toLowerCase())) fail(`Kode aset ${code} sudah dipakai.`);
  if (!data.name?.trim() || !data.location?.trim()) fail('Nama aset dan lokasi wajib diisi.');
  const condition = data.condition || 'Baik';
  if (!CONDITIONS.includes(condition)) fail(`Kondisi "${condition}" tidak dikenal.`);
  db.assets.push({ category: 'Elektronik', brand: '', type: '', year: '', note: '', ...data, code, condition, status: 'Aktif' });
  return code;
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const head = clean.split(/\r?\n/)[0];
  const sep = head.split(';').length > head.split(',').length ? ';' : ',';
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(v => v.trim()));
}

export const api = {
  // GET semua data (boleh dipecah per resource)
  async getData() { return structuredClone(db); },

  // POST /auth/login — sekarang menerima email/password apa saja
  async login({ email, role }) { actor = { name: email.split('@')[0], email, role }; return actor; },
  async logout() { actor = null; },

  // POST /assets
  async addAsset(data) { needSession(); const code = insertAsset(data); log('MENAMBAHKAN DATA ASET', code); return code; },

  // POST /assets/import — .xlsx/.xls diparse di server
  async importAssets(file) {
    needSession();
    if (!/\.csv$/i.test(file.name)) fail('Untuk saat ini hanya .csv yang bisa dibaca. File Excel menunggu backend.');
    const [header, ...rows] = parseCsv(await file.text());
    if (!header || !rows.length) fail('File kosong.');
    const keys = { 'kode aset': 'code', 'nama aset': 'name', kategori: 'category', lokasi: 'location', merk: 'brand', tipe: 'type', 'tipe / model': 'type', tahun: 'year', 'tahun perolehan': 'year', kondisi: 'condition', keterangan: 'note' };
    const columns = header.map(h => keys[h.trim().toLowerCase()]);
    if (!columns.includes('name') || !columns.includes('location')) fail('Kolom "Nama Aset" dan "Lokasi" wajib ada.');
    const backup = db.assets.length;
    try {
      rows.forEach(r => insertAsset(Object.fromEntries(columns.map((k, i) => [k, r[i]?.trim()]).filter(([k, v]) => k && v))));
    } catch (e) { db.assets.length = backup; throw e; }
    log('IMPORT DATA ASET', `${rows.length} aset`);
    return rows.length;
  },

  // POST /sessions
  async openSession({ name, location, date }) {
    if (openSession()) fail('Masih ada sesi yang terbuka.');
    db.sessions.unshift({ id: uid(), name, location, date, status: 'Dibuka' });
    log('BUKA SESI INVENTARISASI', name);
  },
  // PATCH /sessions/:id/close
  async closeSession() {
    const s = openSession() || fail('Tidak ada sesi terbuka.');
    s.status = db.checks.some(c => c.sessionId === s.id) ? 'Menunggu Persetujuan' : 'Ditutup';
    log('TUTUP SESI INVENTARISASI', s.name);
  },
  // POST /sessions/:id/checks
  async checkAsset({ code, location, condition, result, note }) {
    const s = openSession() || fail('Sesi inventarisasi belum dibuka.');
    const a = findAsset(code);
    if (s.location !== 'Semua Lokasi' && a.location !== s.location) fail(`Sesi ini hanya untuk ${s.location}.`);
    db.checks = db.checks.filter(c => !(c.sessionId === s.id && c.code === a.code));
    db.checks.push({ id: uid(), sessionId: s.id, code: a.code, name: a.name, location, condition, result, note });
    log('MELAKUKAN PEMERIKSAAN ASET', a.code);
  },
  // PATCH /sessions/:id/approval — setuju: data aset diperbarui + berita acara dibuat
  async decideSession(id, approved) {
    const s = db.sessions.find(x => x.id === id && x.status === 'Menunggu Persetujuan') || fail('Sesi tidak ditemukan.');
    s.status = approved ? 'Disetujui' : 'Ditolak';
    if (approved) {
      db.checks.filter(c => c.sessionId === id).forEach(c => {
        const a = db.assets.find(x => x.code === c.code && x.status === 'Aktif');
        if (a) Object.assign(a, { location: c.location, condition: c.condition });
      });
      db.minutes.unshift({ id: uid(), number: `BA-INV-${Date.now()}`, sessionId: id, date: today() });
    }
    log(approved ? 'MENYETUJUI HASIL INVENTARISASI' : 'MENOLAK HASIL INVENTARISASI', s.name);
  },

  // POST /moves
  async moveAsset({ code, to, reason }) {
    const a = findAsset(code);
    if (a.location === to.trim()) fail('Lokasi tujuan sama dengan lokasi sekarang.');
    db.moves.unshift({ id: uid(), code: a.code, from: a.location, to: to.trim(), reason });
    log('MEMINDAHKAN ASET', `${a.code}: ${a.location} ke ${to.trim()}`);
    a.location = to.trim();
  },

  // POST /disposals
  async proposeDisposal({ code, reason }) {
    const a = findAsset(code);
    if (db.proposals.some(p => p.code === a.code && p.status === 'Menunggu')) fail('Aset ini sudah diusulkan.');
    db.proposals.unshift({ id: uid(), code: a.code, name: a.name, reason, status: 'Menunggu', by: actor?.name });
    log('MENGUSULKAN PENGHAPUSAN', a.code);
  },
  // PATCH /disposals/:id
  async decideDisposal(id, approved) {
    const p = db.proposals.find(x => x.id === id && x.status === 'Menunggu') || fail('Usulan tidak ditemukan.');
    p.status = approved ? 'Disetujui' : 'Ditolak';
    const a = db.assets.find(x => x.code === p.code);
    if (approved && a) a.status = 'Dihapuskan';
    log(approved ? 'MENYETUJUI PENGHAPUSAN' : 'MENOLAK PENGHAPUSAN', p.code);
  },

  // POST /users — password dikirim ke server, jangan disimpan di frontend
  async addUser({ name, email, password, confirm, role }) {
    if (password !== confirm) fail('Konfirmasi password tidak sama.');
    if (db.users.some(u => u.email === email)) fail('Email sudah terdaftar.');
    db.users.push({ id: uid(), name, email, role });
    log('MENAMBAHKAN PENGGUNA', email);
  }
};

// Baca data terbaru sebelum tiap aksi, simpan sesudahnya. Hapus bagian ini saat backend tersambung.
Object.keys(api).filter(k => !['login', 'logout'].includes(k)).forEach(k => {
  const action = api[k];
  api[k] = async (...args) => {
    load();
    const result = await action(...args);
    if (k !== 'getData') save();
    return result;
  };
});
