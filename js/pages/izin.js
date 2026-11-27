/* OAS · Izin & Sakit (F-14) — pengajuan, verifikasi, bukti di Drive (privat). */
(function () {
  'use strict';
  const { $, esc, ic, h, F, UI, Api, swr, toast, Modal, confirmDlg, promptDlg, Table, fileToB64, exportXlsx, debounce } = OAS;
  const App = () => OAS.App;
  let el, tbl, items = [], tab = 'semua', tingkat = '', q = '', bulan = '';

  const jenisTag = (j) => ({ Sakit: `<span class="tag t-izin">${ic('medical')}Sakit</span>`, Izin: `<span class="tag t-violet">${ic('file')}Izin</span>`, Dispensasi: `<span class="tag t-dsp">${ic('award')}Dispensasi</span>` })[j] || esc(j);
  const durasi = (z) => { const n = Math.round((Date.parse(z.Tanggal_Selesai) - Date.parse(z.Tanggal)) / 864e5) + 1; return n + ' hari'; };

  function filtered() {
    const qq = q.toLowerCase();
    return items.filter((z) => (tab === 'semua' || z.Status === tab) && (!tingkat || (z.Kelas || '').split(' ')[0] === tingkat) &&
      (!bulan || z.Tanggal.slice(0, 7) === bulan || z.Tanggal_Selesai.slice(0, 7) === bulan) &&
      (!qq || z.Nama.toLowerCase().indexOf(qq) > -1 || z.NIS.indexOf(qq) > -1 || z.Kelas.toLowerCase().indexOf(qq) > -1));
  }
  function render() {
    const bln = bulan || App().today().slice(0, 7);
    const ini = items.filter((z) => z.Tanggal.slice(0, 7) === bln && z.Status !== 'Ditolak');
    const c = (j) => ini.filter((z) => z.Jenis === j).length;
    const tot = ini.length || 1;
    const card = (lbl, val, unit, icn, bg, fg, pct, badge) => `<div class="card kpi"><div style="min-width:0;flex:1"><div class="row" style="gap:6px"><span class="kpi-label">${esc(lbl)}</span>${badge || ''}</div><div class="kpi-val"><b>${val}</b><span>${unit}</span></div>${pct !== null ? `<div class="bar mt-8" style="background:${bg}"><i style="width:${pct}%;background:${fg}"></i></div>` : `<div class="kpi-note" style="color:var(--muted)">${esc(F.bulan(bln))}</div>`}</div><div class="metric-ic" style="background:${bg};color:${fg}">${ic(icn)}</div></div>`;
    $('#iz-kpi', el).innerHTML = card('Total pengajuan bulan ini', ini.length, 'pengajuan', 'folder', 'var(--violet-150)', 'var(--violet-dark)', null) +
      card('Sakit (medis)', c('Sakit'), 'kasus', 'medical', 'var(--teal-bg)', 'var(--teal-btn)', (c('Sakit') * 100) / tot, '<span class="tag t-izin" style="font-size:10px;padding:1px 6px">Surat dokter</span>') +
      card('Izin keluarga / pribadi', c('Izin'), 'kasus', 'users', 'var(--violet-150)', 'var(--violet)', (c('Izin') * 100) / tot) +
      card('Dispensasi', c('Dispensasi'), 'siswa', 'award', 'var(--amber-bg)', 'var(--amber-btn)', (c('Dispensasi') * 100) / tot, '<span class="tag t-telat" style="font-size:10px;padding:1px 6px">Prestasi</span>');
    const n = (s) => items.filter((z) => z.Status === s).length;
    $('#iz-tabs', el).innerHTML = UI.seg([{ v: 'semua', label: 'Semua' }, { v: 'Menunggu', label: 'Menunggu Validasi', count: n('Menunggu'), countStyle: 'background:var(--amber);color:#3A2200' }, { v: 'Disetujui', label: 'Disetujui (' + n('Disetujui') + ')' }, { v: 'Ditolak', label: 'Ditolak (' + n('Ditolak') + ')' }], tab, 'sm');
    const badge = document.querySelector('[data-badge="izin"]');
    if (badge) { badge.hidden = !n('Menunggu'); badge.textContent = n('Menunggu'); }
    const f = filtered();
    $('#iz-count', el).textContent = f.length + ' pengajuan';
    tbl.set(f, true);
  }

  function load(force) {
    UI.spinRefresh(el, true);
    return swr('izin', 'izin.list', {}, { force, maxAge: force ? 0 : 20000, onData: (d) => { items = d.items; render(); } }).finally(() => UI.spinRefresh(el, false));
  }

  function mount(root) {
    el = root;
    const bisa = App().can(['ADMIN', 'PIKET']);
    const tingkatList = Array.from(new Set((App().state.kelas || []).map((k) => k.tingkat))).filter(Boolean);
    el.innerHTML = `${UI.pageHead({ title: 'Izin & Sakit Siswa', sub: 'Pencatatan, verifikasi dokumen medis, dan dispensasi kegiatan. Data yang disetujui langsung mengganti status Alpa.', add: bisa ? 'Tambah pengajuan izin/sakit' : '', right: `<span id="iz-tabs"></span><select class="sel sel-pill" id="iz-tk" aria-label="Filter tingkat"><option value="">Semua tingkat</option>${tingkatList.map((t) => `<option>${esc(t)}</option>`).join('')}</select>` })}
      <div class="grid g-4" id="iz-kpi"></div>
      <div class="card flush mt-16"><div class="card-head pad"><div class="row"><h2 class="card-title">Daftar Pengajuan</h2><span class="tag t-violet" id="iz-count"></span></div>
        <div class="row row-wrap"><div class="search-pill" style="min-height:38px;border:1px solid var(--violet-200)">${ic('search')}<input id="iz-q" type="search" placeholder="Cari nama / NIS / kelas" aria-label="Cari pengajuan"></div><input type="month" class="inp" id="iz-bln" style="width:auto;min-height:38px" aria-label="Filter bulan"><button type="button" class="btn btn-soft btn-sm" data-act="xls">${ic('download')}Ekspor Rekap (XLS)</button></div></div><div id="iz-tbl" class="mt-12"></div></div>`;
    tbl = new Table($('#iz-tbl', el), {
      key: 'ID', unit: 'pengajuan', size: 10, empty: ['clipboard', 'Belum ada pengajuan', 'Pengajuan izin/sakit akan tampil di sini.'],
      columns: [
        { k: 'Tanggal', label: 'Tanggal & Durasi', sort: true, r: (z) => `<b class="nowrap" style="color:var(--ink-strong)">${z.Tanggal === z.Tanggal_Selesai ? esc(F.tgl(z.Tanggal)) : esc(F.tglPendek(z.Tanggal) + ' – ' + F.tgl(z.Tanggal_Selesai))}</b><div class="fs-12 muted">${durasi(z)}</div>` },
        { k: 'Nama', label: 'NIS & Nama Siswa', sort: true, r: (z) => `<div class="cell-user">${UI.avatar(z.Nama)}<div><div class="nm">${esc(z.Nama)}</div><div class="sub">NIS ${esc(z.NIS)} · ${esc(z.Kelas)}</div></div></div>` },
        { k: 'Jenis', label: 'Jenis', r: (z) => jenisTag(z.Jenis) },
        { k: 'Alasan', label: 'Alasan / Keterangan', r: (z) => `<div class="trunc" style="max-width:240px" title="${esc(z.Alasan)}">${esc(z.Alasan)}</div>${z.Catatan ? `<div class="fs-12" style="color:var(--red-ink)">Catatan: ${esc(z.Catatan)}</div>` : ''}` },
        { k: 'Ada_Bukti', label: 'Bukti Dokumen', r: (z) => z.Ada_Bukti ? `<button type="button" class="tag t-izin" data-act="bukti" style="border:0;cursor:pointer">${ic('file')}<span class="trunc" style="max-width:150px">${esc(z.Bukti_Nama || 'Lihat bukti')}</span></button>` : '<span class="fs-12 muted row" style="gap:4px">' + ic('info', 'ic-sm') + 'Tanpa bukti</span>' },
        { k: 'Diverifikasi_Oleh', label: 'Verifikator', r: (z) => `<b class="fs-13">${esc(z.Diverifikasi_Oleh || '-')}</b><div class="fs-12 muted">Input: ${esc(z.Diinput_Oleh)}</div>` },
        { k: 'Status', label: 'Status', r: (z) => UI.status(z.Status) },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (z) => `<span class="acts">${bisa && z.Status !== 'Disetujui' ? `<button type="button" class="btn btn-success ib" data-act="setuju" aria-label="Setujui" title="Setujui">${ic('check')}</button>` : ''}<button type="button" class="btn btn-teal ib" data-act="detail" aria-label="Detail" title="Detail">${ic('eye')}</button>${bisa && z.Status !== 'Ditolak' ? `<button type="button" class="btn ${z.Status === 'Disetujui' ? 'btn-outline' : 'btn-danger'} ib" data-act="tolak" aria-label="${z.Status === 'Disetujui' ? 'Batalkan persetujuan' : 'Tolak'}" title="${z.Status === 'Disetujui' ? 'Batalkan persetujuan' : 'Tolak'}">${ic(z.Status === 'Disetujui' ? 'undo' : 'x')}</button>` : ''}${App().can(['ADMIN']) ? `<button type="button" class="btn btn-danger ib" data-act="hapus" aria-label="Hapus" title="Hapus">${ic('trash')}</button>` : ''}</span>` }
      ],
      onAction: (act, z) => {
        if (act === 'bukti') bukti(z);
        if (act === 'detail') detail(z);
        if (act === 'setuju') setStatus(z, 'Disetujui');
        if (act === 'tolak') setStatus(z, 'Ditolak');
        if (act === 'hapus') hapus(z);
      }
    });
    UI.bindSeg(el, (v) => { tab = v; render(); });
    $('#iz-tk', el).onchange = (e) => { tingkat = e.target.value; render(); };
    $('#iz-bln', el).onchange = (e) => { bulan = e.target.value; render(); };
    $('#iz-q', el).addEventListener('input', debounce((e) => { q = e.target.value; render(); }, 120));
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a || a.closest('.tbl')) return;
      if (a.dataset.act === 'add') formDrawer();
      if (a.dataset.act === 'refresh') load(true);
      if (a.dataset.act === 'xls') exportXlsx([{ name: 'Izin_Sakit', rows: [['Tanggal', 'Sampai', 'NIS', 'Nama', 'Kelas', 'Jenis', 'Alasan', 'Status', 'Diinput', 'Verifikator', 'Catatan']].concat(filtered().map((z) => [z.Tanggal, z.Tanggal_Selesai, z.NIS, z.Nama, z.Kelas, z.Jenis, z.Alasan, z.Status, z.Diinput_Oleh, z.Diverifikasi_Oleh, z.Catatan])) }], 'Rekap_Izin_Sakit_' + App().today());
    });
  }

  async function bukti(z) {
    const m = Modal.open({ title: 'Bukti · ' + z.Nama, subtitle: z.Bukti_Nama, icon: 'file', size: 'lg', body: `<div id="bk" class="tc">${UI.sk(6)}</div>` });
    try {
      const r = await Api.run('izin.bukti', { id: z.ID }, { timeout: 60000 });
      $('#bk', m.el).innerHTML = /^image\//.test(r.mime) ? `<img src="${r.dataUrl}" alt="Bukti ${esc(z.Nama)}" style="max-width:100%;border-radius:12px;margin:0 auto">` : `<iframe title="Bukti PDF" src="${r.dataUrl}" style="width:100%;height:70vh;border:0;border-radius:12px"></iframe><a class="btn btn-soft mt-12" download="${esc(r.nama)}" href="${r.dataUrl}">${ic('download')}Unduh berkas</a>`;
    } catch (e) { $('#bk', m.el).innerHTML = `<div class="note note-err">${ic('alert')}${esc(e.message)}</div>`; }
  }

  function detail(z) {
    Modal.open({
      title: 'Detail Pengajuan', icon: 'clipboard', body: `<div class="row gap-12">${UI.avatar(z.Nama, 'lg')}<div><h3 style="margin:0">${esc(z.Nama)}</h3><div class="muted fs-13">NIS ${esc(z.NIS)} · ${esc(z.Kelas)}</div><div class="row mt-8">${jenisTag(z.Jenis)}${UI.status(z.Status)}</div></div></div>
        <dl class="kv mt-16"><dt>Tanggal</dt><dd>${esc(F.tglPanjang(z.Tanggal))}${z.Tanggal_Selesai !== z.Tanggal ? ' s.d. ' + esc(F.tglPanjang(z.Tanggal_Selesai)) : ''}</dd><dt>Durasi</dt><dd>${durasi(z)}</dd><dt>Diinput oleh</dt><dd>${esc(z.Diinput_Oleh)} · ${esc(z.Dibuat)}</dd><dt>Verifikator</dt><dd>${esc(z.Diverifikasi_Oleh || '-')}</dd></dl>
        <div class="lbl mt-16">Alasan / keterangan</div><p style="margin:6px 0 0;background:var(--violet-50);padding:12px;border-radius:12px">${esc(z.Alasan)}</p>${z.Catatan ? `<div class="note note-err mt-12">${ic('info')}<span>${esc(z.Catatan)}</span></div>` : ''}`,
      actions: z.Ada_Bukti ? [{ label: 'Lihat bukti', kind: 'btn-teal', icon: 'file', onClick: () => { setTimeout(() => bukti(z), 30); } }] : []
    });
  }

  async function setStatus(z, status) {
    let catatan = '';
    if (status === 'Ditolak') {
      catatan = await promptDlg({ title: z.Status === 'Disetujui' ? 'Batalkan persetujuan' : 'Tolak pengajuan', label: 'Alasan penolakan *', multiline: true, required: true, min: 3, requiredMsg: 'Isi alasan penolakan.', ok: 'Tolak pengajuan', danger: true, hint: 'Status hari terkait akan kembali menjadi Alpa (jika siswa tidak scan).' });
      if (catatan === null) return;
    } else if (!(await confirmDlg({ title: 'Setujui pengajuan?', html: `${jenisTag(z.Jenis)} <b>${esc(z.Nama)}</b> untuk ${esc(F.tgl(z.Tanggal))}${z.Tanggal_Selesai !== z.Tanggal ? ' s.d. ' + esc(F.tgl(z.Tanggal_Selesai)) : ''}. Status Alpa pada tanggal tersebut otomatis diganti.`, ok: 'Setujui' }))) return;
    try {
      const r = await Api.run('izin.setStatus', { id: z.ID, status, catatan });
      toast('Pengajuan ' + status.toLowerCase() + (r.diterapkan ? ' · ' + r.diterapkan + ' hari absensi diperbarui' : '') + '.', 'ok');
      OAS.Store.del('dash:' + App().today());
      load(true);
    } catch (e) { toast(e.message, 'err'); }
  }

  async function hapus(z) {
    if (!(await confirmDlg({ title: 'Hapus pengajuan?', message: 'Pengajuan dan berkas buktinya dihapus. Status hari terkait kembali dihitung Alpa bila siswa tidak scan.', danger: true, ok: 'Hapus' }))) return;
    try { await Api.run('izin.delete', { id: z.ID }); toast('Pengajuan dihapus.', 'ok'); load(true); } catch (e) { toast(e.message, 'err'); }
  }

  function hariEfektif(a, b) {
    if (!a || !b || b < a) return 0;
    let n = 0;
    const lib = String(App().set('HARI_LIBUR') || '').split(',');
    for (let t = a; t <= b && n < 60; t = OAS.addDays(t, 1)) { const j = App().jadwal(t); if (j.aktif && lib.indexOf(t) < 0) n++; }
    return n;
  }

  function formDrawer(nis) {
    let picker, berkas = null;
    const t = App().today();
    const body = h(`<div class="stack gap-16">
      <div class="field"><label>Cari / pilih siswa *</label><div id="iz-sp"></div></div>
      <div class="field"><label>Jenis permohonan *</label><div class="radio-seg"><input type="radio" name="iz-j" id="iz-j1" value="Sakit" checked><label for="iz-j1">${ic('medical')}Sakit</label><input type="radio" name="iz-j" id="iz-j2" value="Izin"><label for="iz-j2">${ic('file')}Izin</label><input type="radio" name="iz-j" id="iz-j3" value="Dispensasi"><label for="iz-j3">${ic('award')}Dispensasi</label></div></div>
      <div class="field"><label>Rentang waktu *</label><div class="form-grid"><div class="field"><span class="hint">Mulai tanggal</span><input type="date" class="inp" id="iz-a" value="${t}"></div><div class="field"><span class="hint">Sampai dengan</span><input type="date" class="inp" id="iz-b" value="${t}"></div></div>
        <div class="opt-row" style="padding:8px 12px"><span class="fs-12 muted">Kalkulasi hari sekolah:</span><b class="fs-13" style="color:var(--violet-dark)" id="iz-hari">1 hari efektif</b></div></div>
      <div class="field"><label for="iz-al">Keterangan / diagnosis / keperluan *</label><textarea id="iz-al" class="txt" rows="3" placeholder="Contoh: demam tinggi sejak semalam, dianjurkan istirahat 2 hari oleh dokter klinik…"></textarea></div>
      <div class="field"><label>Unggah bukti surat medis / surat wali</label><div class="dropzone" id="iz-dz" tabindex="0" role="button" aria-label="Pilih berkas bukti">${ic('upload', 'ic-lg')}<p class="fw-8" style="margin:6px 0 2px;color:var(--ink-strong)">Tarik &amp; lepas dokumen atau foto bukti</p><p class="fs-12 muted" style="margin:0">PDF, JPG, PNG (maks. 5 MB) · foto dikompres otomatis</p><input type="file" id="iz-f" accept="application/pdf,image/jpeg,image/png,image/webp" capture="environment" hidden></div><div id="iz-file"></div></div>
      <div class="opt-row"><span class="row">${ic('message')}<span><b>Kirim notifikasi WhatsApp</b><br><span class="fs-12 muted">Konfirmasi otomatis ke nomor wali</span></span></span><label class="switch"><input type="checkbox" id="iz-wa" checked aria-label="Kirim notifikasi WhatsApp"><span></span></label></div>
      <div class="opt-row"><span><b>Langsung setujui</b><br><span class="fs-12 muted">Matikan bila perlu verifikasi wali kelas/BK dulu</span></span><label class="switch"><input type="checkbox" id="iz-ok" checked aria-label="Langsung setujui"><span></span></label></div>
      <div class="note note-info">${ic('info')}<span><b>Sinkronisasi otomatis:</b> setelah disetujui, status Alpa pada tanggal tersebut otomatis menjadi Izin/Sakit/Dispensasi di dashboard & rekap.</span></div></div>`);
    picker = App().siswaPicker($('#iz-sp', body), { value: nis });
    const upd = () => { $('#iz-hari', body).textContent = hariEfektif($('#iz-a', body).value, $('#iz-b', body).value) + ' hari efektif'; };
    $('#iz-a', body).onchange = () => { if ($('#iz-b', body).value < $('#iz-a', body).value) $('#iz-b', body).value = $('#iz-a', body).value; upd(); };
    $('#iz-b', body).onchange = upd;
    const dz = $('#iz-dz', body), fi = $('#iz-f', body);
    const pilih = async (f) => {
      try {
        berkas = await fileToB64(f, 1600);
        if (berkas.size > 5 * 1024 * 1024) { berkas = null; throw new Error('Berkas lebih dari 5 MB setelah kompresi.'); }
        $('#iz-file', body).innerHTML = `<div class="row mt-8" style="background:#fff;border-radius:12px;padding:10px;box-shadow:var(--sh-card)">${ic(berkas.mime === 'application/pdf' ? 'file' : 'image', 'ic-lg')}<span class="grow"><b class="trunc" style="display:block">${esc(berkas.nama)}</b><span class="fs-12 muted">${(berkas.size / 1024 / 1024).toFixed(2)} MB · siap diunggah</span></span><button type="button" class="btn btn-ghost ib" id="iz-rm" aria-label="Hapus berkas">${ic('trash')}</button></div>`;
        $('#iz-rm', body).onclick = () => { berkas = null; $('#iz-file', body).innerHTML = ''; };
      } catch (e) { toast(e.message, 'err'); }
    };
    dz.onclick = () => fi.click();
    dz.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') fi.click(); };
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) pilih(e.dataTransfer.files[0]); };
    fi.onchange = () => { if (fi.files[0]) pilih(fi.files[0]); };
    Modal.open({
      drawer: true, title: 'Formulir Izin / Sakit', subtitle: 'Input dispensasi & validasi presensi', body,
      actions: [{ label: 'Batal' }, {
        label: 'Simpan Pengajuan', kind: 'btn-primary', icon: 'check', primary: true, busyLabel: 'Menyimpan…', onClick: async () => {
          const s = picker.value;
          if (!s) throw new Error('Pilih siswa terlebih dahulu.');
          const data = { NIS: s.n, Jenis: $('input[name="iz-j"]:checked', body).value, Tanggal: $('#iz-a', body).value, Tanggal_Selesai: $('#iz-b', body).value, Alasan: $('#iz-al', body).value.trim(), kirimWa: $('#iz-wa', body).checked, setujui: $('#iz-ok', body).checked, bukti: berkas };
          if (data.Alasan.length < 3) throw new Error('Keterangan wajib diisi.');
          const r = await Api.run('izin.save', { data }, { timeout: 90000 });
          toast('Pengajuan tersimpan (' + r.status + ')' + (r.diterapkan ? ' · ' + r.diterapkan + ' hari absensi diperbarui' : '') + '.', 'ok');
          OAS.Store.del('dash:' + App().today());
          load(true);
        }
      }]
    });
  }
  OAS.Izin = { form: formDrawer };

  OAS.App.page('izin', { mount, show() { load(false); } });
})();
