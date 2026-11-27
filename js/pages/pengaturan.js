/* OAS · Pengaturan — umum & jam, notifikasi WA (token tersamar), sistem, migrasi data. */
(function () {
  'use strict';
  const { $, esc, ic, h, F, UI, Api, toast, Modal, confirmDlg } = OAS;
  const App = () => OAS.App;
  let el, tab = 'umum', libur = [];
  const S = (k) => App().state.setting[k] || '';
  const sw = (id, on, label) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} aria-label="${esc(label)}"><span></span></label>`;

  function simpan(values, btn) {
    UI.btnBusy(btn, true, 'Menyimpan…');
    return Api.run('setting.save', { values }).then((r) => {
      App().state.setting = r.setting;
      OAS.Store.set('boot', App().state);
      toast('Pengaturan disimpan.', 'ok');
      return r;
    }).catch((e) => { toast(e.message, 'err'); throw e; }).finally(() => UI.btnBusy(btn, false));
  }

  function umum() {
    libur = String(S('HARI_LIBUR')).split(',').filter(Boolean);
    const box = $('#pg-umum', el);
    box.innerHTML = `<div class="grid g-2" style="align-items:start"><div class="card"><div class="card-head"><h2 class="card-title">${ic('school')}Identitas sekolah</h2></div><div class="stack gap-16">
        <div class="field"><label for="s-nama">Nama sekolah</label><input id="s-nama" class="inp" value="${esc(S('NAMA_SEKOLAH'))}"></div>
        <div class="field"><label for="s-al">Alamat singkat (untuk kartu)</label><input id="s-al" class="inp" value="${esc(S('ALAMAT_SEKOLAH'))}"></div>
        <div class="form-grid"><div class="field"><label for="s-ta">Tahun ajaran</label><input id="s-ta" class="inp" value="${esc(S('TAHUN_AJARAN'))}" placeholder="2026/2027"></div><div class="field"><label for="s-sm">Semester</label><select id="s-sm" class="sel"><option ${S('SEMESTER') === 'Ganjil' ? 'selected' : ''}>Ganjil</option><option ${S('SEMESTER') === 'Genap' ? 'selected' : ''}>Genap</option></select></div></div></div></div>
      <div class="card"><div class="card-head"><h2 class="card-title">${ic('clock')}Aturan jam & keamanan scan</h2></div><div class="stack gap-16">
        <div class="form-grid"><div class="field"><label for="s-jm">Jam masuk bawaan</label><input id="s-jm" type="time" class="inp" value="${esc(S('JAM_MASUK'))}"></div><div class="field"><label for="s-bt">Batas terlambat</label><input id="s-bt" type="time" class="inp" value="${esc(S('BATAS_TERLAMBAT'))}"></div>
          <div class="field"><label for="s-jp">Jam pulang</label><input id="s-jp" type="time" class="inp" value="${esc(S('JAM_PULANG'))}"></div><div class="field"><label for="s-ja">Tandai Alpa otomatis pukul</label><select id="s-ja" class="sel">${Array.from({ length: 24 }, (_, i) => `<option value="${i}" ${String(i) === String(S('JAM_TANDAI_ALPA')) ? 'selected' : ''}>${String(i).padStart(2, '0')}:00</option>`).join('')}</select></div>
          <div class="field"><label for="s-cd">Cooldown scan ulang (detik)</label><input id="s-cd" type="number" min="5" max="3600" class="inp" value="${esc(S('COOLDOWN_DETIK'))}"></div><div class="field"><label for="s-wj">Ambang wajah (${esc(S('WAJAH_AMBANG'))})</label><input id="s-wj" type="range" min="0.35" max="0.65" step="0.01" value="${esc(S('WAJAH_AMBANG'))}" oninput="this.previousElementSibling.textContent='Ambang wajah ('+this.value+')'"><span class="hint">Kecil = lebih ketat. Disarankan 0,45–0,52.</span></div></div>
        <div class="opt-row"><span><b>Terima QR NIS polos (kartu lama)</b><br><span class="fs-12 muted">Kurang aman: QR tanpa tanda tangan digital dapat dipalsukan.</span></span>${sw('s-ql', S('QR_LONGGAR') === 'YA', 'QR longgar')}</div>
        <p class="fs-12 muted" style="margin:0">Jam per hari (Senin–Minggu) diatur di menu <a href="#/kelas">Kelas &amp; Jadwal</a>. Nilai di sini dipakai bila jadwal hari kosong.</p></div></div>
      <div class="card" style="grid-column:1/-1"><div class="card-head"><h2 class="card-title">${ic('calendar')}Hari libur (nasional / sekolah)</h2><div class="row"><input type="date" class="inp" id="s-lb" style="width:auto" aria-label="Tanggal libur"><button type="button" class="btn btn-soft btn-sm" id="s-lb-add">${ic('plus')}Tambah</button></div></div><div class="row row-wrap" id="s-lbs" style="gap:6px"></div><p class="fs-12 muted" style="margin:10px 0 0">Pada hari libur scan ditolak dan tidak ada penandaan Alpa.</p></div></div>
      <div class="row mt-16" style="justify-content:flex-end"><button type="button" class="btn btn-primary btn-lg" id="s-save">${ic('save')}Simpan pengaturan</button></div>`;
    const lbs = () => { $('#s-lbs', box).innerHTML = libur.length ? libur.sort().map((t) => `<span class="tag t-violet">${esc(F.tglPanjang(t))}<button type="button" data-rm="${t}" aria-label="Hapus ${t}" style="border:0;background:none;cursor:pointer;color:inherit;padding:0 0 0 4px">${ic('x', 'ic-sm')}</button></span>`).join('') : '<span class="muted fs-13">Belum ada tanggal libur.</span>'; };
    lbs();
    $('#s-lb-add', box).onclick = () => { const v = $('#s-lb', box).value; if (v && libur.indexOf(v) < 0) { libur.push(v); lbs(); } };
    $('#s-lbs', box).onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { libur = libur.filter((x) => x !== b.dataset.rm); lbs(); } };
    $('#s-save', box).onclick = (e) => simpan({ NAMA_SEKOLAH: $('#s-nama', box).value, ALAMAT_SEKOLAH: $('#s-al', box).value, TAHUN_AJARAN: $('#s-ta', box).value, SEMESTER: $('#s-sm', box).value, JAM_MASUK: $('#s-jm', box).value, BATAS_TERLAMBAT: $('#s-bt', box).value, JAM_PULANG: $('#s-jp', box).value, JAM_TANDAI_ALPA: $('#s-ja', box).value, COOLDOWN_DETIK: $('#s-cd', box).value, WAJAH_AMBANG: $('#s-wj', box).value, QR_LONGGAR: $('#s-ql', box).checked ? 'YA' : 'TIDAK', HARI_LIBUR: libur.join(',') }, e.currentTarget).catch(() => {});
  }

  const EV = [['HADIR', 'Siswa tiba tepat waktu', 'Prioritas normal · dibatasi kuota harian'], ['TERLAMBAT', 'Siswa terlambat', 'Prioritas tinggi · selalu dikirim'], ['PULANG', 'Siswa pulang', 'Prioritas normal'], ['ALPA', 'Siswa ditandai Alpa', 'Prioritas tinggi · dikirim saat penandaan harian'], ['IZIN', 'Izin/sakit dicatat atau diverifikasi', 'Prioritas tinggi']];
  async function notif() {
    const box = $('#pg-notif', el);
    box.innerHTML = UI.sk(6);
    let rs = {};
    try { rs = await Api.run('rahasia.status'); } catch (e) { toast(e.message, 'err'); }
    const tk = rs.FONNTE_TOKEN || {};
    box.innerHTML = `<div class="grid g-2" style="align-items:start"><div class="stack gap-16"><div class="card"><div class="card-head"><h2 class="card-title">${ic('message')}WhatsApp Gateway (Fonnte)</h2>${tk.ada ? '<span class="tag t-hadir">Token tersimpan</span>' : '<span class="tag t-telat">Token belum ada</span>'}</div>
        <div class="opt-row"><span><b>Saklar utama notifikasi WA</b><br><span class="fs-12 muted">Mati = tidak ada pesan yang masuk antrean.</span></span>${sw('n-on', S('NOTIF_WA_AKTIF') === 'YA', 'Saklar utama WA')}</div>
        <div class="field mt-16"><label for="n-tk">Token API Fonnte</label><input id="n-tk" class="inp mono" type="password" autocomplete="off" placeholder="${tk.ada ? 'Tersimpan: ' + esc(tk.samar) + ' — isi untuk mengganti' : 'Tempel token dari dashboard Fonnte'}"><span class="hint">${ic('lock', 'ic-sm')} Disimpan di <b>Script Properties</b> server, tidak pernah dikirim balik ke browser maupun ditulis ke spreadsheet.</span></div>
        <div class="row row-wrap mt-12"><button type="button" class="btn btn-primary btn-sm" id="n-tk-s">${ic('save')}Simpan token</button>${tk.ada ? `<button type="button" class="btn btn-ghost btn-sm" id="n-tk-d" style="color:var(--red-ink)">${ic('trash')}Hapus token</button>` : ''}</div>
        <div class="field mt-16"><label for="n-lim">Batas WA prioritas rendah per hari</label><input id="n-lim" type="number" min="0" class="inp" value="${esc(S('WA_BATAS_HARIAN'))}"><span class="hint">Hadir/pulang/blast berhenti setelah batas ini; terlambat/alpa/izin tetap dikirim.</span></div></div>
      <div class="card"><div class="card-head"><h2 class="card-title">${ic('send')}Kirim pesan uji</h2></div><div class="row"><input id="n-no" class="inp mono" type="tel" placeholder="08xxxxxxxxxx" aria-label="Nomor tujuan uji"><button type="button" class="btn btn-teal" id="n-test">${ic('send')}Kirim</button></div><p class="fs-12 muted" style="margin:8px 0 0">Dikirim langsung (bukan lewat antrean) untuk memastikan token & perangkat Fonnte aktif.</p></div></div>
      <div class="card"><div class="card-head"><h2 class="card-title">${ic('bell')}Kejadian & template pesan</h2></div><div class="var-chips" style="margin-bottom:12px">${['{ortu}', '{nama}', '{kelas}', '{jam}', '{tanggal}', '{sekolah}', '{jenis}', '{status}'].map((v) => `<button type="button" disabled>${v}</button>`).join('')}</div>
        ${EV.map((e) => `<details class="faq" style="margin-bottom:8px"><summary style="padding:0"><span class="opt-row" style="flex:1;background:var(--violet-50)"><span><b>${e[1]}</b><br><span class="fs-12 muted">${e[2]}</span></span><span class="row">${sw('n-' + e[0], S('NOTIF_' + e[0]) === 'YA', e[1])}${ic('chevron-down')}</span></span></summary><textarea class="txt mt-8" id="t-${e[0]}" rows="5" aria-label="Template ${e[1]}">${esc(S('TPL_' + e[0]))}</textarea></details>`).join('')}</div></div>
      <div class="row mt-16" style="justify-content:flex-end"><button type="button" class="btn btn-primary btn-lg" id="n-save">${ic('save')}Simpan notifikasi</button></div>`;
    box.querySelectorAll('summary .switch').forEach((s) => s.addEventListener('click', (e) => e.stopPropagation()));
    $('#n-tk-s', box).onclick = async (e) => {
      const v = $('#n-tk', box).value.trim();
      if (!v) return toast('Tempel token Fonnte terlebih dahulu.', 'warn');
      UI.btnBusy(e.currentTarget, true);
      try { await Api.run('rahasia.simpan', { values: { FONNTE_TOKEN: v } }); toast('Token tersimpan dengan aman.', 'ok'); notif(); } catch (err) { toast(err.message, 'err'); UI.btnBusy(e.currentTarget, false); }
    };
    const d = $('#n-tk-d', box);
    if (d) d.onclick = async () => { if (!(await confirmDlg({ title: 'Hapus token Fonnte?', message: 'Notifikasi WA berhenti terkirim.', danger: true, ok: 'Hapus' }))) return; try { await Api.run('rahasia.simpan', { values: { FONNTE_TOKEN: '__HAPUS__' } }); toast('Token dihapus.', 'ok'); notif(); } catch (err) { toast(err.message, 'err'); } };
    $('#n-test', box).onclick = async (e) => { UI.btnBusy(e.currentTarget, true); try { await Api.run('notif.test', { no: $('#n-no', box).value }); toast('Pesan uji terkirim. Periksa WhatsApp tujuan.', 'ok'); } catch (err) { toast(err.message, 'err'); } UI.btnBusy(e.currentTarget, false); };
    $('#n-save', box).onclick = (e) => {
      const v = { NOTIF_WA_AKTIF: $('#n-on', box).checked ? 'YA' : 'TIDAK', WA_BATAS_HARIAN: $('#n-lim', box).value };
      EV.forEach((x) => { v['NOTIF_' + x[0]] = $('#n-' + x[0], box).checked ? 'YA' : 'TIDAK'; v['TPL_' + x[0]] = $('#t-' + x[0], box).value; });
      simpan(v, e.currentTarget).catch(() => {});
    };
  }

  async function sistem() {
    const box = $('#pg-sistem', el);
    box.innerHTML = UI.sk(6);
    try {
      const s = await Api.run('sistem.info');
      const tAda = (n) => s.triggers.indexOf(n) > -1;
      box.innerHTML = `<div class="grid g-2" style="align-items:start"><div class="card"><div class="card-head"><h2 class="card-title">${ic('server')}Status backend</h2><span class="tag t-hadir">v${esc(s.versi)}</span></div>
        <dl class="kv"><dt>Waktu server</dt><dd class="mono">${esc(s.waktuServer)} (${esc(s.zona)})</dd><dt>Skema database</dt><dd>${esc(s.skema || '-')}</dd><dt>Jumlah siswa</dt><dd>${F.num(s.jumlahSiswa)}</dd><dt>Baris log absensi</dt><dd>${F.num(s.jumlahLog)}</dd><dt>WA terkirim hari ini</dt><dd>${F.num(s.waTerkirimHariIni)}</dd><dt>Penandaan alpa terakhir</dt><dd>${esc(s.alpaTerakhir || '-')}</dd><dt>Token Fonnte</dt><dd>${s.tokenFonnte ? 'Tersimpan' : 'Belum'}</dd></dl>
        ${s.spreadsheetUrl ? `<a class="btn btn-soft btn-sm mt-16" href="${esc(s.spreadsheetUrl)}" target="_blank" rel="noopener">${ic('external')}Buka spreadsheet database</a>` : ''}</div>
      <div class="card"><div class="card-head"><h2 class="card-title">${ic('timer')}Trigger otomatis</h2></div>
        <div class="opt-row"><span><b>Pengirim antrean WA</b><br><span class="fs-12 muted">prosesAntrianNotif · tiap 1 menit</span></span>${tAda('prosesAntrianNotif') ? UI.status('Hadir', 'Aktif') : UI.status('Alpa', 'Tidak ada')}</div>
        <div class="opt-row"><span><b>Penandaan Alpa harian</b><br><span class="fs-12 muted">tandaiAlpaHarian · pukul ${String(S('JAM_TANDAI_ALPA')).padStart(2, '0')}:00</span></span>${tAda('tandaiAlpaHarian') ? UI.status('Hadir', 'Aktif') : UI.status('Alpa', 'Tidak ada')}</div>
        <div class="row row-wrap mt-16"><button type="button" class="btn btn-primary btn-sm" id="sy-tr">${ic('refresh')}Pasang ulang trigger</button><button type="button" class="btn btn-soft btn-sm" id="sy-al">${ic('alert')}Tandai Alpa sekarang</button><button type="button" class="btn btn-soft btn-sm" id="sy-cc">${ic('database')}Bersihkan cache server</button></div>
        <p class="fs-12 muted" style="margin:12px 0 0">Setelah memperbarui kode backend: Deploy → Manage deployments → Edit → <b>New version</b> agar URL /exec tetap sama.</p></div>
      <div class="card"><div class="card-head"><h2 class="card-title">${ic('smartphone')}Perangkat ini</h2></div><dl class="kv"><dt>Antrean scan offline</dt><dd>${OAS.OfflineQ.list().length}</dd><dt>Mode tampilan</dt><dd>${matchMedia('(display-mode: standalone)').matches ? 'Aplikasi terpasang' : 'Browser'}</dd><dt>Web NFC</dt><dd>${'NDEFReader' in window ? 'Tersedia' : 'Tidak tersedia'}</dd></dl>
        <div class="row row-wrap mt-16"><button type="button" class="btn btn-soft btn-sm" id="sy-lc">${ic('trash')}Hapus cache data di perangkat</button><button type="button" class="btn btn-soft btn-sm" onclick="OAS.App.doInstall()">${ic('smartphone')}Pasang aplikasi</button></div></div></div>`;
      $('#sy-tr', box).onclick = async (e) => { UI.btnBusy(e.currentTarget, true); try { await Api.run('sistem.pasangTrigger'); toast('Trigger dipasang ulang.', 'ok'); sistem(); } catch (err) { toast(err.message, 'err'); UI.btnBusy(e.currentTarget, false); } };
      $('#sy-al', box).onclick = async (e) => { if (!(await confirmDlg({ title: 'Tandai Alpa sekarang?', message: 'Semua siswa aktif yang belum scan dan tanpa izin hari ini ditandai Alpa (notifikasi WA alpa ikut terkirim bila aktif).', danger: true, ok: 'Tandai sekarang' }))) return; UI.btnBusy(e.currentTarget, true); try { const r = await Api.run('sistem.tandaiAlpa'); toast(r.pesan || `${r.alpa || 0} alpa, ${r.izin || 0} izin ditandai.`, 'ok'); sistem(); } catch (err) { toast(err.message, 'err'); UI.btnBusy(e.currentTarget, false); } };
      $('#sy-cc', box).onclick = async (e) => { UI.btnBusy(e.currentTarget, true); try { await Api.run('sistem.bersihkanCache'); toast('Cache server dibersihkan.', 'ok'); } catch (err) { toast(err.message, 'err'); } UI.btnBusy(e.currentTarget, false); };
      $('#sy-lc', box).onclick = () => { OAS.Store.clearAll(); toast('Cache perangkat dihapus. Memuat ulang…', 'ok'); setTimeout(() => location.reload(), 700); };
    } catch (e) { box.innerHTML = `<div class="note note-err">${ic('alert')}${esc(e.message)}</div>`; }
  }

  function migrasi() {
    const box = $('#pg-migrasi', el);
    box.innerHTML = `<div class="card"><div class="card-head"><div class="row"><div class="title-ic">${ic('database')}</div><div><h2 class="card-title">Migrasi &amp; sinkron dari spreadsheet lama</h2><p class="card-sub">Pindahkan data aplikasi absensi lama / OAS versi lama tanpa mengubah spreadsheet sumber.</p></div></div></div>
      <div class="grid g-2"><div class="stack gap-12"><div class="field"><label for="mg-u">URL atau ID spreadsheet lama</label><input id="mg-u" class="inp mono" placeholder="https://docs.google.com/spreadsheets/d/…/edit"></div>
        <div class="row row-wrap"><button type="button" class="btn btn-soft" id="mg-scan">${ic('search')}Pindai dulu (tanpa menulis)</button><button type="button" class="btn btn-primary" id="mg-run" disabled>${ic('play')}Jalankan migrasi</button></div></div>
        <div class="note note-violet">${ic('info')}<div><b>Cara kerja aman:</b><ul style="margin:6px 0 0;padding-left:18px;line-height:1.7"><li>Sumber hanya dibaca; kolom dicocokkan berdasar <b>nama header</b> (mis. "No Induk" → NIS).</li><li>Upsert berdasar kunci (NIS, Username, ID_Log) — aman diulang untuk <b>delta-sync</b> sebelum peralihan.</li><li>Keputusan baru di OAS (status kartu, wajah) tidak ditimpa data lama.</li><li>Agar QR/kartu lama tetap sah, salin <code>KARTU_HMAC_KEY</code> proyek lama ke Script Properties proyek ini sebelum migrasi.</li></ul></div></div></div>
      <div id="mg-res" class="mt-16"></div></div>`;
    const res = $('#mg-res', box), run = $('#mg-run', box);
    const tampil = (r) => {
      res.innerHTML = `<div class="row"><b>${r.dryRun ? 'Hasil pindai' : 'Migrasi selesai'}</b><span class="tag ${r.dryRun ? 't-violet' : 't-hadir'}">${esc(r.sumber)}</span></div><div class="tbl-wrap mt-12"><table class="tbl inner"><thead><tr><th>Sheet tujuan</th><th>Sheet sumber</th><th class="num">Dibaca</th><th class="num">Tambah</th><th class="num">Ubah</th><th class="num">Lewati</th><th>Kolom dikenali</th></tr></thead><tbody>${r.hasil.map((x) => `<tr><td class="fw-7">${esc(x.target)}</td><td>${esc(x.sumber)}</td><td class="num">${x.baca}</td><td class="num" style="color:var(--green-ink);font-weight:800">${x.tambah}</td><td class="num" style="color:var(--violet-dark);font-weight:800">${x.ubah}</td><td class="num">${x.lewat}</td><td class="fs-12">${esc((x.kolom || []).join(', ') || '-')}</td></tr>`).join('')}</tbody></table></div>${r.catatan.length ? `<div class="note note-warn mt-12">${ic('alert')}<div>${r.catatan.map(esc).join('<br>')}</div></div>` : ''}`;
    };
    $('#mg-scan', box).onclick = async (e) => {
      UI.btnBusy(e.currentTarget, true, 'Memindai…');
      try { const r = await Api.run('migrasi.pindai', { sumber: $('#mg-u', box).value }, { timeout: 330000 }); tampil(r); run.disabled = !r.hasil.some((x) => x.tambah || x.ubah); } catch (err) { res.innerHTML = `<div class="note note-err">${ic('alert')}${esc(err.message)}</div>`; }
      UI.btnBusy(e.currentTarget, false);
    };
    run.onclick = async (e) => {
      if (!(await confirmDlg({ title: 'Jalankan migrasi?', message: 'Data dari spreadsheet lama ditulis ke database OAS sesuai hasil pindai. Proses dapat diulang (idempoten).', ok: 'Jalankan' }))) return;
      UI.btnBusy(e.currentTarget, true, 'Memigrasi…');
      try { const r = await Api.run('migrasi.jalankan', { sumber: $('#mg-u', box).value }, { timeout: 330000 }); tampil(r); await App().reloadBoot(); toast('Migrasi selesai.', 'ok'); } catch (err) { toast(err.message, 'err'); }
      UI.btnBusy(e.currentTarget, false);
    };
  }

  function setTab(v) {
    tab = v;
    el.querySelectorAll('[data-pg]').forEach((s) => { s.hidden = s.dataset.pg !== v; });
    if (v === 'umum') umum();
    if (v === 'notif') notif();
    if (v === 'sistem') sistem();
    if (v === 'migrasi' && !$('#mg-u', el)) migrasi();
  }

  function mount(root) {
    el = root;
    el.innerHTML = `${UI.pageHead({ title: 'Pengaturan Sistem', violet: true, sub: 'Konfigurasi sekolah, jam absensi, notifikasi WhatsApp, pemeliharaan, dan migrasi data.', refresh: false, right: UI.seg([{ v: 'umum', label: 'Umum & Jam', icon: 'settings' }, { v: 'notif', label: 'Notifikasi WA', icon: 'message' }, { v: 'sistem', label: 'Sistem', icon: 'server' }, { v: 'migrasi', label: 'Migrasi Data', icon: 'database' }], tab) })}
      <div data-pg="umum" id="pg-umum"></div><div data-pg="notif" id="pg-notif" hidden></div><div data-pg="sistem" id="pg-sistem" hidden></div><div data-pg="migrasi" id="pg-migrasi" hidden></div>`;
    UI.bindSeg(el, (v, b) => { if (b.closest('.page-head')) setTab(v); });
  }

  OAS.App.page('pengaturan', {
    mount,
    show(p) {
      if (p.tab && p.tab !== tab) { tab = p.tab; el.querySelectorAll('.page-head .seg button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === tab))); }
      setTab(tab);
    }
  });
})();
