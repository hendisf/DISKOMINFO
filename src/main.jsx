import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Archive, ArrowLeft, LogOut, Search, ChevronRight, LockKeyhole, ClipboardList, ArrowLeftRight, Trash2, Users, History, Download, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle, Package, Plus, UploadCloud, FileText, Bell, Menu, X, Eye, ShieldCheck, UserRound, ClipboardCheck} from 'lucide-react';
import {api, CONDITIONS} from './api';
import './style.css';

const config = {
  Pegawai: [['Data Aset','Cari dan lihat informasi aset yang tersedia',Package],['Tambah Aset','Tambahkan aset baru',Plus],['Inventarisasi','Lakukan pemeriksaan fisik aset',ClipboardList],['Pindahkan Aset','Memindahkan aset ke lokasi lain',ArrowLeftRight],['Usulan Penghapusan','Mengusulkan aset yang rusak atau tidak layak',Trash2],['Riwayat Inventarisasi','Lihat riwayat pemeriksaan aset',History]],
  Admin: [['Data Aset','Kelola seluruh data aset',Package],['Tambah Aset','Tambahkan aset baru',Plus],['Import Data Excel','Unggah data aset melalui file',FileSpreadsheet],['Inventarisasi','Membuat dan memantau sesi inventarisasi aset',ClipboardList],['Mutasi Aset','Memindahkan aset ke lokasi lain',ArrowLeftRight],['Usulan Penghapusan','Kelola usulan penghapusan aset',Trash2],['Tambah Pengguna','Mendaftarkan akun pengguna baru beserta perannya',Users],['Audit Trail','Melihat seluruh aktivitas perubahan data',History],['Ekspor Data','Mengekspor daftar aset dan hasil inventarisasi',Download]],
  Pimpinan: [['Persetujuan Inventaris','Tinjau hasil inventarisasi',ClipboardCheck],['Persetujuan Penghapusan','Tinjau usulan penghapusan aset',Trash2],['Berita Acara','Lihat berita acara inventarisasi',FileText],['Hasil dan Selisih','Ringkasan hasil pemeriksaan aset',ClipboardList],['Laporan Resmi','Lihat laporan resmi inventarisasi',FileText],['Audit Trail','Melihat seluruh aktivitas perubahan data',History]]
};
const subtitles = {
  'Data Aset':'Daftar aset yang terdaftar pada sistem inventarisasi.','Tambah Aset':'Masukkan informasi aset baru ke dalam sistem.','Detail Aset':'Informasi lengkap aset terpilih.','Import Data Excel':'Unggah file untuk menambahkan data aset sekaligus.','Inventarisasi':'Sesi dan pemeriksaan fisik aset.','Pindahkan Aset':'Masukkan kode aset dan lokasi tujuan.','Mutasi Aset':'Masukkan kode aset dan lokasi tujuan.','Usulan Penghapusan':'Pilih aset dan alasan penghapusan.','Riwayat Inventarisasi':'Daftar pemeriksaan sebelumnya.','Tambah Pengguna':'Masukkan informasi pengguna dan tentukan perannya.','Audit Trail':'Riwayat aktivitas dan perubahan data.','Ekspor Data':'Unduh data dalam format CSV (bisa dibuka di Excel).','Persetujuan Inventaris':'Hasil inventarisasi yang menunggu persetujuan.','Persetujuan Penghapusan':'Usulan penghapusan yang menunggu persetujuan.','Berita Acara':'Dokumen berita acara inventarisasi.','Hasil dan Selisih':'Hasil pemeriksaan kondisi aset.','Laporan Resmi':'Ringkasan inventarisasi aset.'
};
const fields = {code:'Kode Aset',name:'Nama Aset',category:'Kategori',location:'Lokasi',brand:'Merk',type:'Tipe / Model',year:'Tahun Perolehan',condition:'Kondisi',status:'Status Aset',note:'Keterangan'};
const assetColumns = Object.keys(fields);
const resultColumns = {session:'Sesi',code:'Kode Aset',name:'Nama Aset',location:'Lokasi Aktual',condition:'Kondisi',result:'Hasil',note:'Catatan'};

function downloadCsv(filename, columns, rows) {
  // awalan ' mencegah Excel menjalankan isi sel sebagai rumus
  const cell = v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"','""')}"`; };
  const text = [columns.map(c => cell(c[1])), ...rows.map(r => columns.map(c => cell(r[c[0]])))].map(r => r.join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], {type:'text/csv;charset=utf-8'}));
  Object.assign(document.createElement('a'), {href:url, download:filename}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const Field = ({label, name, options, area, ...rest}) => <label>{label}{options
  ? <select name={name} {...rest}>{options.map(o => <option key={o}>{o}</option>)}</select>
  : area ? <textarea name={name} {...rest}/> : <input name={name} {...rest}/>}</label>;

// Semua form lewat sini: ambil isian, jalankan, kosongkan kalau berhasil.
function Form({onSubmit, children}) {
  const [busy, setBusy] = useState(false);
  return <form className="form-card" onSubmit={async e => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    if (await onSubmit(Object.fromEntries(new FormData(form)))) form.reset();
    setBusy(false);
  }}><fieldset disabled={busy}>{children}</fieldset></form>;
}

const Empty = ({text}) => <div className="empty-state"><ClipboardCheck size={42}/><p>{text}</p></div>;

function List({items, empty, icon: Icon, title, sub, actions}) {
  if (!items.length) return <Empty text={empty}/>;
  return <div>{items.map(x => <div className="audit-item" key={x.id}><Icon/><div><b>{title(x)}</b><small>{sub(x)}</small></div>{actions && <span className="list-actions">{actions(x)}</span>}</div>)}</div>;
}

function AssetOptions({assets}) {
  return <label>Kode Aset<select name="code" required defaultValue=""><option value="" disabled>{assets.length ? 'Pilih aset' : 'Belum ada data aset'}</option>{assets.map(a => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></label>;
}

function App() {
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [page, setPage] = useState('Dashboard');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [minute, setMinute] = useState(null);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  const refresh = async () => setData(await api.getData());
  useEffect(() => {
    refresh();
    window.addEventListener('storage', refresh); // perubahan dari tab lain
    return () => window.removeEventListener('storage', refresh);
  }, []);
  if (!data) return null;

  const go = p => { setPage(p); setMobileMenu(false); setNotice(null); setFile(null); setMinute(null); setQuery(''); };
  const ok = text => setNotice({text});
  const bad = text => setNotice({text, error:true});
  // Jalankan aksi api, muat ulang data, tampilkan pesan.
  const run = async (action, message, next) => {
    try {
      const value = await action();
      await refresh();
      if (next) go(next);
      if (message) ok(typeof message === 'function' ? message(value) : message);
      return true;
    } catch (e) { bad(e.message); return false; }
  };

  if (!user) return <div className="login-shell"><div className="login-card"><div className="brand-icon"><Archive size={34}/></div><h1>DISKOMINFO INVENTARIS</h1><p>Sistem Informasi Inventarisasi Aset</p>
    <form onSubmit={async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)); setUser(await api.login(v)); go('Dashboard'); }}>
      <Field label="Email" name="email" type="email" placeholder="nama@email.com" required/>
      <Field label="Password" name="password" type="password" placeholder="Masukkan password" required/>
      <Field label="Masuk sebagai" name="role" options={['Pegawai','Admin','Pimpinan']} defaultValue="Admin"/>
      <button className="primary full"><LogOut size={16}/> LOGIN</button>
    </form><small>Mode pengembangan · belum terhubung ke database</small></div></div>;

  const role = user.role;
  const menu = config[role];
  const session = data.sessions.find(s => s.status === 'Dibuka');
  const active = data.assets.filter(a => a.status === 'Aktif');
  const count = c => active.filter(a => a.condition === c).length;
  const locations = [...new Set(active.map(a => a.location))];
  const results = data.checks.map(c => ({...c, session: data.sessions.find(s => s.id === c.sessionId)?.name}));
  const isLocked = n => !session && ({Admin:['Tambah Aset','Import Data Excel'], Pegawai:['Tambah Aset','Inventarisasi']}[role]?.includes(n) ?? false);
  const open = n => isLocked(n) ? bad('Buka sesi inventarisasi terlebih dahulu.') : go(n);
  const logout = async () => { await api.logout(); setUser(null); go('Dashboard'); };
  const filtered = data.assets.filter(a => Object.values(a).join(' ').toLowerCase().includes(query.toLowerCase()));
  const asset = data.assets.find(a => a.code === selected);
  const pendingSessions = data.sessions.filter(s => s.status === 'Menunggu Persetujuan');
  const pendingProposals = data.proposals.filter(p => p.status === 'Menunggu');
  const stats = [['Total Aset',active.length,Archive,''],['Baik',count('Baik'),CheckCircle2,'green'],['Cukup',count('Cukup'),ShieldCheck,''],['Rusak Ringan',count('Rusak Ringan'),AlertTriangle,'orange'],['Rusak Berat',count('Rusak Berat'),XCircle,'red']];
  const decide = (action, id) => <><button className="primary" onClick={() => run(() => action(id, true), 'Disetujui.')}>Setujui</button><button className="danger" onClick={() => run(() => action(id, false), 'Ditolak.')}>Tolak</button></>;
  const resultList = <List items={results} empty="Belum ada hasil pemeriksaan." icon={CheckCircle2} title={c => `${c.name} (${c.code})`} sub={c => `${c.session} · ${c.location} · ${c.condition} · ${c.result}${c.note ? ' · ' + c.note : ''}`}/>;
  const exports = [['Ekspor Daftar Aset','daftar-aset.csv',assetColumns.map(k => [k,fields[k]]),data.assets],['Hasil Inventarisasi','hasil-inventarisasi.csv',Object.entries(resultColumns),results],['Laporan Resmi','laporan.csv',[['name','Uraian'],['total','Jumlah']],stats.map(([name,total]) => ({name,total}))]];
  const exportItem = ([label, filename, columns, rows]) => <button key={label} className="menu-card" onClick={() => { downloadCsv(filename, columns, rows); ok(`${filename} diunduh.`); }}><FileSpreadsheet/><span className="menu-copy"><b>{label}</b><small>{rows.length ? 'Unduh file CSV' : 'Data masih kosong'}</small></span><ChevronRight/></button>;

  const pages = {
    'Data Aset': () => <><div className="toolbar"><div className="search"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari kode aset, nama, lokasi..."/></div>{role !== 'Pimpinan' && <button className="primary" onClick={() => open('Tambah Aset')}><Plus size={16}/> Tambah Aset</button>}</div>
      <div className="table-wrap"><table><thead><tr><th>Kode Aset</th><th>Nama Aset</th><th>Kategori</th><th>Lokasi</th><th>Kondisi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{filtered.map(a => <tr key={a.code}><td><b>{a.code}</b></td><td>{a.name}</td><td>{a.category}</td><td>{a.location}</td><td><span className={'status ' + a.condition.toLowerCase().replaceAll(' ','-')}>{a.condition}</span></td><td>{a.status}</td><td><button className="small-icon" title="Lihat detail" onClick={() => { setSelected(a.code); go('Detail Aset'); }}><Eye size={17}/></button></td></tr>)}</tbody></table>{!filtered.length && <div className="empty">{data.assets.length ? 'Data aset tidak ditemukan.' : 'Belum ada data aset.'}</div>}</div></>,

    'Tambah Aset': () => <Form onSubmit={v => run(() => api.addAsset(v), c => `Aset ${c} berhasil ditambahkan.`, 'Data Aset')}>
      <div className="asset-banner"><Archive/><b>Formulir Penambahan Aset</b></div>
      <Field label="Kode Aset (opsional)" name="code" placeholder="Otomatis jika kosong"/><Field label="Nama Aset" name="name" required/>
      <Field label="Kategori" name="category" options={['Elektronik','Furniture','Kendaraan','Peralatan','Bangunan']}/><Field label="Lokasi" name="location" required/>
      <Field label="Merk" name="brand"/><Field label="Tipe / Model" name="type"/><Field label="Tahun Perolehan" name="year" type="number" min="1900" max="2100"/>
      <Field label="Kondisi" name="condition" options={CONDITIONS}/><Field label="Keterangan" name="note" area/>
      <button className="primary full"><Plus size={17}/> Simpan Aset</button></Form>,

    'Detail Aset': () => asset ? <div className="form-card"><div className="asset-banner"><Archive/><b>{asset.code}</b></div>{assetColumns.map(k => <div className="detail-row" key={k}><small>{fields[k]}</small><b>{asset[k] || '-'}</b></div>)}<button className="secondary full" onClick={() => go('Data Aset')}>Kembali ke Data Aset</button></div> : <Empty text="Pilih aset dari halaman Data Aset."/>,

    'Import Data Excel': () => <div className="upload-card"><UploadCloud size={54}/><b>{file ? file.name : 'Pilih file data aset'}</b><span>.csv (.xlsx dan .xls menunggu backend). Kolom wajib: Nama Aset, Lokasi</span><label className="primary file-button">Pilih File<input type="file" accept=".xlsx,.xls,.csv" onChange={e => setFile(e.target.files[0])}/></label>{file && <button className="primary" onClick={() => run(() => api.importAssets(file), n => `${n} aset berhasil diimpor.`, 'Data Aset')}>Import Data</button>}</div>,

    'Inventarisasi': () => role === 'Admin' ? <>
      {session ? <div className="session-card"><div><b>{session.name}</b><small>{session.location} · {session.date} · {data.checks.filter(c => c.sessionId === session.id).length} aset diperiksa</small></div><button className="danger" onClick={() => run(api.closeSession, 'Sesi ditutup.')}>Tutup Sesi</button></div>
      : <Form onSubmit={v => run(() => api.openSession(v), 'Sesi inventarisasi dibuka.')}><Field label="Nama Inventarisasi" name="name" required/><Field label="Lokasi" name="location" options={['Semua Lokasi', ...locations]}/><Field label="Tanggal" name="date" type="date" required/><button className="primary full"><ClipboardCheck size={17}/> Buka Sesi Baru</button></Form>}
      <List items={data.sessions} empty="Belum ada sesi inventarisasi." icon={ClipboardList} title={s => s.name} sub={s => `${s.location} · ${s.date} · ${s.status}`}/></>
      : session ? <Form onSubmit={v => run(() => api.checkAsset(v), 'Hasil pemeriksaan disimpan.')}>
        <div className="asset-banner"><ClipboardCheck/><b>Cek Fisik: {session.name} ({session.location})</b></div>
        <AssetOptions assets={active.filter(a => session.location === 'Semua Lokasi' || a.location === session.location)}/>
        <Field label="Lokasi Aktual" name="location" required/><Field label="Kondisi Fisik" name="condition" options={CONDITIONS}/><Field label="Hasil Pemeriksaan" name="result" options={['Sesuai','Tidak Sesuai']}/><Field label="Catatan Temuan" name="note" area/>
        <button className="primary full">Simpan Pemeriksaan</button></Form>
      : <Empty text="Sesi inventarisasi belum dibuka oleh Admin."/>,

    'Riwayat Inventarisasi': () => resultList,
    'Hasil dan Selisih': () => resultList,

    'Usulan Penghapusan': () => <><Form onSubmit={v => run(() => api.proposeDisposal(v), 'Usulan dikirim ke Pimpinan.')}><AssetOptions assets={active}/><Field label="Alasan Penghapusan" name="reason" options={['Rusak Berat','Tidak Layak Pakai','Hilang','Usang']}/><button className="primary full">Kirim Usulan</button></Form>
      <List items={data.proposals} empty="Belum ada usulan." icon={Trash2} title={p => `${p.name} (${p.code})`} sub={p => `${p.reason} · ${p.status}`}/></>,

    'Persetujuan Penghapusan': () => <List items={pendingProposals} empty="Tidak ada usulan yang menunggu persetujuan" icon={Trash2} title={p => `${p.name} (${p.code})`} sub={p => `${p.reason} · diusulkan ${p.by}`} actions={p => decide(api.decideDisposal, p.id)}/>,

    'Persetujuan Inventaris': () => <List items={pendingSessions} empty="Tidak ada hasil pemeriksaan yang menunggu persetujuan" icon={ClipboardCheck} title={s => s.name} sub={s => results.filter(c => c.sessionId === s.id).map(c => `${c.code}: ${c.condition}, ${c.location}, ${c.result}`).join(' | ')} actions={s => decide(api.decideSession, s.id)}/>,

    'Berita Acara': () => <><List items={data.minutes} empty="Belum ada berita acara. Dibuat otomatis setelah hasil inventarisasi disetujui." icon={FileText} title={m => m.number} sub={m => `Tanggal ${m.date} · Final`} actions={m => <button className="small-icon" title="Buka" onClick={() => setMinute(m)}><Eye size={17}/></button>}/>
      {minute && <div className="modal-back" onClick={() => setMinute(null)}><div className="modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}><h2>Berita Acara</h2><p>Nomor: {minute.number}</p><p>Tanggal: {minute.date}</p><p>Inventarisasi: {data.sessions.find(s => s.id === minute.sessionId)?.name}</p><p>Jumlah aset diperiksa: {data.checks.filter(c => c.sessionId === minute.sessionId).length}</p><button className="secondary full" onClick={() => setMinute(null)}>Tutup</button></div></div>}</>,

    'Laporan Resmi': () => <><div className="report-list">{stats.map(([n,v,I]) => <div className="report-item" key={n}><I/><div><small>{n}</small><b>{v}</b></div></div>)}</div>{exportItem(exports[2])}</>,

    'Ekspor Data': () => <>{exports.map(exportItem)}</>,

    'Tambah Pengguna': () => <><Form onSubmit={v => run(() => api.addUser(v), 'Pengguna berhasil ditambahkan.')}><Field label="Nama Pengguna" name="name" required/><Field label="Email" name="email" type="email" required/><Field label="Password" name="password" type="password" required/><Field label="Konfirmasi Password" name="confirm" type="password" required/><Field label="Peran (Role)" name="role" options={['Pegawai','Admin','Pimpinan']}/><button className="primary full"><Users size={16}/> Simpan Pengguna</button></Form>
      <List items={data.users} empty="Belum ada pengguna." icon={UserRound} title={u => u.name} sub={u => `${u.email} · ${u.role}`}/></>,

    'Audit Trail': () => <List items={data.audit} empty="Belum ada aktivitas." icon={History} title={a => a.action} sub={a => [a.detail, a.by, a.time].filter(Boolean).join(' · ')}/>
  };
  const move = () => <><Form onSubmit={v => run(() => api.moveAsset(v), 'Aset berhasil dipindahkan.')}><AssetOptions assets={active}/><Field label="Lokasi Tujuan" name="to" required pattern=".*\S.*"/><Field label="Alasan Pemindahan" name="reason" area required/><button className="primary full">Simpan Pemindahan</button></Form>
    <List items={data.moves} empty="Belum ada pemindahan aset." icon={ArrowLeftRight} title={m => m.code} sub={m => `${m.from} ke ${m.to} · ${m.reason}`}/></>;
  pages['Pindahkan Aset'] = pages['Mutasi Aset'] = move;

  const bell = () => {
    const n = role === 'Pimpinan' ? pendingSessions.length + pendingProposals.length : 0;
    ok(n ? `${n} item menunggu persetujuan.` : 'Tidak ada notifikasi baru.');
  };

  return <div className="app">
    <header className="topbar"><div className="top-left">{page !== 'Dashboard' && <button className="back-btn" onClick={() => go(page === 'Detail Aset' ? 'Data Aset' : 'Dashboard')}><ArrowLeft size={18}/><span>Kembali</span></button>}<button className="icon-btn mobile-only" aria-label="Menu" onClick={() => setMobileMenu(!mobileMenu)}><Menu/></button><div className="top-title">{page === 'Dashboard' ? `Dashboard ${role}` : page}</div></div><div className="top-actions"><button className="icon-btn" title="Notifikasi" onClick={bell}><Bell/></button><button className="icon-btn" title="Keluar" onClick={logout}><LogOut/></button></div></header>
    {mobileMenu && <div className="mobile-nav">{menu.map(([n,,I]) => <button key={n} onClick={() => open(n)}><I size={18}/>{n}</button>)}</div>}
    <main className="content">
      {notice && <div className={'notice' + (notice.error ? ' error' : '')} role="status">{notice.error ? <AlertTriangle size={17}/> : <CheckCircle2 size={17}/>}{notice.text}<button aria-label="Tutup pesan" onClick={() => setNotice(null)}><X size={15}/></button></div>}
      {page === 'Dashboard' ? <>
        <section className="welcome"><div><h1>Selamat Datang, {role === 'Pimpinan' ? 'Kepala Dinas' : role}</h1><p>{role === 'Pimpinan' ? 'Persetujuan dan laporan inventarisasi aset' : role === 'Admin' ? 'Administrator Sistem Inventarisasi' : 'Pengelolaan dan pemeriksaan aset'}</p></div><div className="role-pill"><UserRound size={16}/>{role}</div></section>
        {role === 'Admin' && <><div className="stats">{stats.map(([n,v,I,color], i) => <div className={'stat' + (i ? '' : ' total')} key={n}><I className={color}/><div><small>{n}</small><strong>{v}</strong></div></div>)}</div>
          <div className="session-card"><div><b>Sesi Inventarisasi</b><small>{session ? `Sedang dibuka: ${session.name}` : 'Sesi belum dibuka'}</small></div><button className={session ? 'danger' : 'primary'} onClick={() => session ? run(api.closeSession, 'Sesi ditutup.') : go('Inventarisasi')}>{session ? 'Tutup Sesi' : 'Buka Sesi Baru'}</button></div></>}
        {role === 'Pegawai' && <div className="session-card"><div><b>Sesi Inventarisasi</b><small>{session ? `Dibuka: ${session.name} (${session.location}). Silakan tambah aset atau cek fisik.` : 'Menunggu Admin membuka sesi'}</small></div></div>}
        {role === 'Pimpinan' && <div className="session-card"><div><b>Menunggu Persetujuan</b><small>{pendingSessions.length} hasil inventarisasi · {pendingProposals.length} usulan penghapusan</small></div></div>}
        <div className="menu-list">{menu.map(([n,d,I]) => <button className="menu-card" key={n} onClick={() => open(n)}><span className="menu-icon"><I size={27}/></span><span className="menu-copy"><b>{n}{isLocked(n) ? ' (Sesi Belum Dibuka)' : ''}</b><small>{isLocked(n) ? 'Terkunci karena sesi inventarisasi belum dibuka' : d}</small></span>{isLocked(n) ? <LockKeyhole className="lock"/> : <ChevronRight className="chevron"/>}</button>)}</div>
      </> : <><div className="page-heading"><h1>{page}</h1><p>{subtitles[page]}</p></div><React.Fragment key={page}>{isLocked(page) ? <Empty text="Sesi inventarisasi belum dibuka oleh Admin."/> : pages[page]()}</React.Fragment></>}
    </main>
    <footer>DISKOMINFO INVENTARIS <span>·</span> Sistem Informasi Inventarisasi Aset</footer>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
