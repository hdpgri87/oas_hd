/* OAS · Data Siswa (F-15, F-16, F-17) + pendaftaran wajah (F-03). */
(function () {
  'use strict';
  const { $, $$, esc, ic, h, F, UI, Api, toast, Modal, confirmDlg, Table, Lib, debounce } = OAS;
  const App = () => OAS.App;
  let el, tbl, tab = 'semua', kelasF = '', q = '';

  const statusKartu = (s) => {
    const sk = s.sk || '';
    if (sk === 'Aktif') return `<span class="tag t-hadir"><span class="d"></span>Aktif terverifikasi</span>`;
    if (/Perlu|Rusak|Hilang|Blokir/i.test(sk)) return `<span class="tag t-alpa"><span class="d"></span>${esc(sk)}</span>`;
    return `<span class="tag t-telat"><span class="d"></span>${esc(sk || 'Belum ditulis')}</span>`;
  };
  const metodeTags = (s) => `<div class="row row-wrap" style="gap:4px">${UI.metode('QR')}${s.sk === 'Aktif' ? UI.metode('RFID') : ''}${s.f ? UI.metode('WAJAH') : ''}</div>`;

  function rows() {
    const qq = q.trim().toLowerCase();
    return App().state.siswa.filter((s) => (tab === 'semua' || (tab === 'aktif' ? s.a : !s.a)) && (!kelasF || s.k === kelasF) &&
      (!qq || s.n.toLowerCase().indexOf(qq) > -1 || s.m.toLowerCase().indexOf(qq) > -1 || s.k.toLowerCase().indexOf(qq) > -1 || (s.s || '').indexOf(qq) > -1));
  }
  function renderTabs() {
    const all = App().state.siswa;
    const a = all.filter((s) => s.a).length;
    $('#sw-tabs', el).innerHTML = UI.seg([{ v: 'semua', label: 'Semua Siswa', count: all.length }, { v: 'aktif', label: 'Aktif', count: a, countStyle: 'background:var(--green-bg);color:var(--green-ink)' }, { v: 'nonaktif', label: 'Nonaktif', count: all.length - a, countStyle: 'background:var(--red-bg);color:var(--red-ink)' }], tab);
    $('#sw-kelas', el).innerHTML = UI.kelasOptions(App().kelasList(), kelasF, 'Semua kelas');
  }
  function refreshTable(keep) { tbl.set(rows(), keep); }

  function bulkbar(sel) {
    const b = $('#sw-bulk', el);
    b.hidden = !sel.size;
    if (!sel.size) return;
    const pilih = App().state.siswa.filter((s) => sel.has(s.n));
    const semuaAktif = pilih.every((s) => s.a);
    b.innerHTML = `<div class="row">${ic('check-square')}<b style="font-size:16px">${sel.size}</b> siswa dipilih <span class="muted fs-13" style="margin-left:6px">· aksi batch untuk siswa terpilih</span></div>
      <div class="row row-wrap"><button type="button" class="btn btn-white btn-sm" data-bulk="cetak">${ic('qr')}Cetak kartu</button><button type="button" class="btn btn-white btn-sm" data-bulk="${semuaAktif ? 'nonaktif' : 'aktif'}" style="color:${semuaAktif ? 'var(--red-ink)' : 'var(--green-ink)'}">${ic(semuaAktif ? 'user-x' : 'user-check')}${semuaAktif ? 'Nonaktifkan' : 'Aktifkan'}</button><button type="button" class="btn btn-white ib round" data-bulk="clear" aria-label="Batalkan pilihan">${ic('x')}</button></div>`;
  }

  function mount(root) {
    el = root;
    const admin = App().can(['ADMIN']);
    el.innerHTML = `${UI.pageHead({ title: 'Data Siswa', violet: true, pill: 'T.A. ' + App().set('TAHUN_AJARAN'), sub: 'Direktori data induk siswa, kredensial kartu RFID & QR, biometrik wajah, serta kontak WhatsApp wali.', add: admin ? 'Tambah siswa baru' : '', right: `<div class="search-pill" style="width:min(340px,80vw)">${ic('search')}<input id="sw-q" type="search" placeholder="Cari NIS, nama siswa, atau kelas…" aria-label="Cari siswa"><button type="button" class="clear" id="sw-qx" aria-label="Hapus pencarian" hidden>${ic('x-circle')}</button></div>` })}
      <div class="toolbar"><div class="row row-wrap"><span id="sw-tabs"></span><select class="sel sel-pill" id="sw-kelas" aria-label="Filter kelas"></select></div>
        ${admin ? `<div class="row row-wrap"><button type="button" class="btn btn-white" data-act="impor" style="color:var(--teal-ink)">${ic('upload')}Impor Excel</button><button type="button" class="btn btn-teal" data-act="cetak">${ic('printer')}Cetak Kartu Massal (PDF)</button></div>` : ''}</div>
      <div class="bulkbar" id="sw-bulk" hidden></div>
      <div class="card flush" id="sw-tbl"></div>`;
    tbl = new Table($('#sw-tbl', el), {
      key: 'n', selectable: admin, unit: 'siswa', size: 10, empty: ['users', 'Tidak ada siswa', 'Ubah filter atau tambahkan siswa baru.'],
      onSelect: bulkbar, rowClass: (s) => (s.a ? '' : 'muted'),
      columns: [
        { k: 'n', label: 'NIS', sort: true, r: (s) => `<b class="mono" style="color:var(--violet-dark)">${esc(s.n)}</b>` },
        { k: 'm', label: 'Nama Siswa', sort: true, w: '26%', r: (s) => `<div class="cell-user">${UI.avatar(s.m)}<div style="min-width:0"><div class="nm trunc">${esc(s.m)}${s.a ? '' : ' <span class="tag t-gray" style="font-size:10.5px">Nonaktif</span>'}</div><div class="sub trunc">${s.s ? 'NISN ' + esc(s.s) : ''}${s.o ? (s.s ? ' · ' : '') + esc(s.o) : ''}</div></div></div>` },
        { k: 'k', label: 'Kelas', sort: true, r: (s) => UI.kelas(s.k) },
        { k: 'f', label: 'Metode Aktif', r: metodeTags },
        { k: 'sk', label: 'Status Kartu RFID', r: statusKartu },
        { k: 'w', label: 'No. WhatsApp Wali', r: (s) => s.w ? `<span class="row mono fs-12" style="gap:6px;color:var(--ink)">${ic('message', 'ic-sm')}${esc(F.hp(s.w))}</span>` : '<span class="muted">—</span>' },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (s) => `<span class="acts">${admin ? `<button type="button" class="btn btn-success ib" data-act="edit" aria-label="Ubah ${esc(s.m)}" title="Ubah profil">${ic('edit')}</button>` : ''}<button type="button" class="btn btn-teal ib" data-act="detail" aria-label="Detail & kartu ${esc(s.m)}" title="Detail & kartu">${ic(/Perlu/.test(s.sk) ? 'nfc' : 'id-card')}</button>${admin ? `<button type="button" class="btn btn-danger ib" data-act="hapus" aria-label="Hapus ${esc(s.m)}" title="Hapus siswa">${ic('trash')}</button>` : ''}</span>` }
      ],
      onAction: (act, s) => { if (act === 'edit') form(s); if (act === 'detail') detail(s); if (act === 'hapus') hapus(s); }
    });
    UI.bindSeg(el, (v) => { tab = v; refreshTable(); });
    $('#sw-kelas', el).onchange = (e) => { kelasF = e.target.value; refreshTable(); };
    const onQ = debounce(() => { q = $('#sw-q', el).value; $('#sw-qx', el).hidden = !q; refreshTable(); }, 120);
    $('#sw-q', el).addEventListener('input', onQ);
    $('#sw-qx', el).onclick = () => { $('#sw-q', el).value = ''; onQ(); };
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-act]');
      if (a && !a.closest('.tbl')) {
        if (a.dataset.act === 'add') form(null);
        if (a.dataset.act === 'refresh') { UI.spinRefresh(el, true); try { await App().reloadBoot(); renderTabs(); refreshTable(true); } catch (err) { toast(err.message, 'err'); } UI.spinRefresh(el, false); }
        if (a.dataset.act === 'impor') impor();
        if (a.dataset.act === 'cetak') cetakDialog(rows().filter((s) => s.a));
      }
      const b = e.target.closest('[data-bulk]');
      if (b) {
        const pilih = App().state.siswa.filter((s) => tbl.sel.has(s.n));
        if (b.dataset.bulk === 'clear') tbl.clearSel();
        if (b.dataset.bulk === 'cetak') cetakKartu(pilih);
        if (b.dataset.bulk === 'aktif' || b.dataset.bulk === 'nonaktif') setStatus(pilih, b.dataset.bulk === 'aktif');
      }
    });
    OAS.Bus.on('siswa', () => { if (!el.hidden) { renderTabs(); refreshTable(true); } });
  }

  // ── Tambah / ubah ──────────────────────────────────────────────────────
  function form(s) {
    const baru = !s;
    s = s || { a: 1 };
    const body = h(`<form class="form-grid" novalidate>
      <div class="field"><label for="f-nis">NIS *</label><input id="f-nis" class="inp mono" value="${esc(s.n || '')}" ${baru ? '' : 'readonly'} required inputmode="numeric" autocomplete="off"><span class="hint">${baru ? 'Nomor induk unik, tidak bisa diubah setelah disimpan.' : 'NIS tidak dapat diubah.'}</span></div>
      <div class="field"><label for="f-nisn">NISN</label><input id="f-nisn" class="inp mono" value="${esc(s.s || '')}" inputmode="numeric"></div>
      <div class="field full"><label for="f-nama">Nama lengkap *</label><input id="f-nama" class="inp" value="${esc(s.m || '')}" required></div>
      <div class="field"><label for="f-kelas">Kelas *</label><input id="f-kelas" class="inp" list="f-kls" value="${esc(s.k || '')}" required placeholder="mis. X MIPA 1"><datalist id="f-kls">${App().kelasList().map((k) => `<option value="${esc(k)}">`).join('')}</datalist></div>
      <div class="field"><label>Jenis kelamin</label><div class="radio-seg"><input type="radio" name="f-jk" id="f-jl" value="L" ${s.j === 'L' ? 'checked' : ''}><label for="f-jl">Laki-laki</label><input type="radio" name="f-jk" id="f-jp" value="P" ${s.j === 'P' ? 'checked' : ''}><label for="f-jp">Perempuan</label></div></div>
      <div class="field"><label for="f-ortu">Nama orang tua / wali</label><input id="f-ortu" class="inp" value="${esc(s.o || '')}"></div>
      <div class="field"><label for="f-wa">No. WhatsApp wali</label><input id="f-wa" class="inp mono" type="tel" value="${esc(s.w || '')}" placeholder="0812xxxxxxxx" inputmode="tel"><span class="hint">Untuk notifikasi kehadiran (format 08… atau +62…)</span></div>
      <label class="check full"><input type="checkbox" id="f-aktif" ${s.a ? 'checked' : ''}><span><b>Siswa aktif</b> — siswa nonaktif tidak dapat scan & tidak ditandai Alpa.</span></label></form>`);
    Modal.open({
      title: baru ? 'Tambah Siswa Baru' : 'Ubah Data Siswa', icon: baru ? 'user-plus' : 'edit', body,
      actions: [{ label: 'Batal' }, {
        label: baru ? 'Simpan Siswa' : 'Simpan Perubahan', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => {
          const jk = $('input[name="f-jk"]:checked', body);
          const d = { NIS: $('#f-nis', body).value.trim(), NISN: $('#f-nisn', body).value.trim(), Nama: $('#f-nama', body).value.trim(), Kelas: $('#f-kelas', body).value.trim(), JK: jk ? jk.value : '', Nama_Ortu: $('#f-ortu', body).value.trim(), No_WA_Ortu: $('#f-wa', body).value.trim(), Status_Aktif: $('#f-aktif', body).checked ? 'Aktif' : 'Nonaktif' };
          if (!d.NIS || !d.Nama || !d.Kelas) throw new Error('NIS, nama, dan kelas wajib diisi.');
          const r = await Api.run('siswa.save', { data: d, baru });
          const list = App().state.siswa.slice();
          const i = list.findIndex((x) => x.n === d.NIS);
          if (r.siswa) { if (i > -1) list[i] = r.siswa; else list.push(r.siswa); }
          App().patchSiswa(list);
          if (App().kelasList().indexOf(d.Kelas) < 0) App().reloadBoot().catch(() => {});
          toast(baru ? 'Siswa baru ditambahkan.' : 'Data siswa diperbarui.', 'ok');
        }
      }]
    });
  }

  async function hapus(s) {
    if (!(await confirmDlg({ title: 'Hapus siswa?', html: `Data <b>${esc(s.m)}</b> (NIS ${esc(s.n)}) akan dihapus dari Data_Siswa. Riwayat absensi tetap tersimpan.<br><br>Untuk siswa pindah/lulus, sebaiknya gunakan <b>Nonaktifkan</b>.`, danger: true, ok: 'Hapus permanen' }))) return;
    try { await Api.run('siswa.delete', { nis: s.n }); App().patchSiswa(App().state.siswa.filter((x) => x.n !== s.n)); toast('Siswa dihapus.', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  }

  async function setStatus(list, aktif) {
    if (!(await confirmDlg({ title: (aktif ? 'Aktifkan ' : 'Nonaktifkan ') + list.length + ' siswa?', message: aktif ? 'Siswa dapat kembali melakukan scan absensi.' : 'Siswa nonaktif tidak dapat scan dan tidak dihitung dalam rekap.', danger: !aktif }))) return;
    try {
      await Api.run('siswa.setStatus', { nis: list.map((s) => s.n), aktif });
      const set = new Set(list.map((s) => s.n));
      App().patchSiswa(App().state.siswa.map((s) => (set.has(s.n) ? Object.assign({}, s, { a: aktif ? 1 : 0 }) : s)));
      tbl.clearSel();
      toast(list.length + ' siswa ' + (aktif ? 'diaktifkan' : 'dinonaktifkan') + '.', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }

  // ── Detail siswa + QR + wajah ──────────────────────────────────────────
  async function detail(s) {
    const admin = App().can(['ADMIN']);
    const piket = App().can(['ADMIN', 'PIKET']);
    const body = h(`<div class="grid g-2" style="align-items:start"><div class="tc">${UI.avatar(s.m, 'xl')}<h3 style="margin:10px 0 2px;color:var(--ink-strong)">${esc(s.m)}</h3><div class="muted fs-13">NIS ${esc(s.n)}${s.s ? ' · NISN ' + esc(s.s) : ''}</div><div class="row row-wrap mt-8" style="justify-content:center">${UI.kelas(s.k)}${statusKartu(s)}</div>
      <dl class="kv mt-16" style="text-align:left"><dt>Orang tua/wali</dt><dd>${esc(s.o || '-')}</dd><dt>No. WA</dt><dd class="mono">${esc(F.hp(s.w) || '-')}</dd><dt>Wajah</dt><dd>${s.f ? UI.status('Hadir', 'Terdaftar') : UI.status('Belum', 'Belum terdaftar')}</dd>${s.u ? `<dt>UID kartu</dt><dd class="mono">${esc(s.u)}</dd>` : ''}</dl></div>
      <div class="tc"><div id="dt-qr" style="width:180px;height:180px;margin:0 auto;background:var(--violet-50);border-radius:16px;display:grid;place-items:center">${s.q ? '<div class="loader"></div>' : '<span class="muted fs-12">QR hanya untuk Admin</span>'}</div><p class="fs-12 muted mt-8">QR bertanda tangan digital (OAS1). Tidak dapat dipalsukan.</p>
      <div class="stack gap-12 mt-12">${admin ? `<button type="button" class="btn btn-teal" id="dt-pdf">${ic('printer')}Cetak kartu PDF</button>` : ''}${piket ? `<button type="button" class="btn btn-primary" id="dt-face">${ic('face')}${s.f ? 'Perbarui data wajah' : 'Daftarkan wajah'}</button><button type="button" class="btn btn-soft" id="dt-nfc">${ic('nfc')}Tulis kartu RFID</button>` : ''}</div></div></div>`);
    const m = Modal.open({ title: 'Detail Siswa', icon: 'id-card', size: 'lg', body });
    if (s.q) {
      try {
        await Lib.need('qrgen');
        const qq = qrcode(0, 'M'); qq.addData(s.q); qq.make();
        $('#dt-qr', body).innerHTML = qq.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
        $('#dt-qr svg', body).setAttribute('style', 'width:170px;height:170px');
        $('#dt-qr svg', body).setAttribute('aria-label', 'QR absensi ' + s.m);
      } catch (e) { $('#dt-qr', body).innerHTML = `<span class="fs-12 muted">${esc(e.message)}</span>`; }
    }
    const b1 = $('#dt-pdf', body); if (b1) b1.onclick = () => cetakKartu([s]);
    const b2 = $('#dt-face', body); if (b2) b2.onclick = () => { m.close(); daftarWajah(s); };
    const b3 = $('#dt-nfc', body); if (b3) b3.onclick = () => { m.close(); App().go('kartu', { nis: s.n }); };
  }

  async function daftarWajah(s) {
    const body = h(`<div class="stack gap-12"><div class="scan-stage" style="aspect-ratio:4/3"><div class="stage-msg" id="fw-m"><div class="loader"></div><p class="fs-13">Memuat model wajah…</p></div><video id="fw-v" autoplay muted playsinline hidden></video><canvas class="face-canvas" id="fw-c"></canvas><div class="stage-foot"><span id="fw-s">Sampel 0 / 3</span></div></div>
      <div class="note note-info">${ic('shield')}<span>Hanya <b>descriptor numerik (128 angka)</b> yang disimpan — bukan foto. Data biometrik termasuk data pribadi spesifik (UU PDP No. 27/2022).</span></div>
      <label class="check"><input type="checkbox" id="fw-ok"><span>Saya menyatakan sekolah telah menerima <b>persetujuan tertulis orang tua/wali</b> untuk pendaftaran wajah siswa ini. Siswa yang tidak setuju tetap dapat absen dengan QR/RFID.</span></label>
      ${s.f ? `<button type="button" class="btn btn-ghost btn-sm" id="fw-del" style="color:var(--red-ink);align-self:flex-start">${ic('trash')}Hapus data wajah tersimpan</button>` : ''}</div>`);
    let stream = null, run = true, sampel = [];
    const m = Modal.open({
      title: 'Daftarkan Wajah · ' + s.m, icon: 'face', size: 'md', body, persistent: true,
      onClose: () => { run = false; if (stream) stream.getTracks().forEach((t) => t.stop()); },
      actions: [{ label: 'Batal' }, {
        label: 'Simpan Wajah', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => {
          if (sampel.length < 3) throw new Error('Tunggu hingga 3 sampel wajah terekam.');
          if (!$('#fw-ok', body).checked) throw new Error('Centang pernyataan persetujuan orang tua terlebih dahulu.');
          const avg = Array.from({ length: 128 }, (_, i) => sampel.reduce((a, d) => a + d[i], 0) / sampel.length);
          await Api.run('siswa.setFace', { nis: s.n, desc: avg, consent: true });
          App().patchSiswa(App().state.siswa.map((x) => (x.n === s.n ? Object.assign({}, x, { f: 1 }) : x)));
          OAS.Store.del('faces');
          toast('Wajah ' + s.m + ' terdaftar.', 'ok');
        }
      }]
    });
    const del = $('#fw-del', body);
    if (del) del.onclick = async () => {
      if (!(await confirmDlg({ title: 'Hapus data wajah?', message: 'Siswa tidak lagi dapat absen menggunakan wajah.', danger: true, ok: 'Hapus' }))) return;
      try { await Api.run('siswa.setFace', { nis: s.n, desc: null }); App().patchSiswa(App().state.siswa.map((x) => (x.n === s.n ? Object.assign({}, x, { f: 0 }) : x))); OAS.Store.del('faces'); toast('Data wajah dihapus.', 'ok'); m.close(); } catch (e) { toast(e.message, 'err'); }
    };
    try {
      const fa = await OAS.Wajah.siap();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      if (!run) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = $('#fw-v', body), cv = $('#fw-c', body);
      v.srcObject = stream; v.hidden = false; $('#fw-m', body).remove();
      const opt = new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.6 });
      let last = 0;
      const loop = async () => {
        if (!run) return;
        if (v.readyState >= 2 && sampel.length < 3) {
          const r = await fa.detectSingleFace(v, opt).withFaceLandmarks(true).withFaceDescriptor();
          const ctx = cv.getContext('2d'); cv.width = v.videoWidth; cv.height = v.videoHeight; ctx.clearRect(0, 0, cv.width, cv.height);
          if (r) {
            const b = r.detection.box; ctx.lineWidth = 4; ctx.strokeStyle = '#3FCB78'; ctx.strokeRect(b.x, b.y, b.width, b.height);
            if (Date.now() - last > 700) { sampel.push(Array.from(r.descriptor)); last = Date.now(); OAS.Beep.play('ok'); }
          }
          $('#fw-s', body).textContent = sampel.length >= 3 ? '✓ 3 sampel terekam — siap disimpan' : 'Sampel ' + sampel.length + ' / 3 · tatap kamera';
        }
        if (run) setTimeout(loop, 300);
      };
      v.onloadeddata = loop;
    } catch (e) { const mm = $('#fw-m', body); if (mm) mm.innerHTML = `${ic('alert')}<b>Kamera/model tidak tersedia</b><p class="fs-13">${esc(e.message || String(e))}</p>`; }
  }

  // ── Impor Excel (SheetJS) ──────────────────────────────────────────────
  const ALIAS = { NIS: ['nis', 'noinduk', 'nomorinduk', 'nipd'], NISN: ['nisn'], Nama: ['nama', 'namasiswa', 'namalengkap', 'namapesertadidik'], Kelas: ['kelas', 'rombel', 'rombonganbelajar'], JK: ['jk', 'jeniskelamin', 'lp', 'gender'], Nama_Ortu: ['namaortu', 'namawali', 'orangtua', 'ortu', 'walimurid'], No_WA_Ortu: ['nowaortu', 'nowa', 'nohp', 'nohportu', 'wa', 'whatsapp', 'nowawali', 'hp'], Status_Aktif: ['statusaktif', 'status', 'aktif'] };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function petaKolom(row) {
    const out = {};
    Object.keys(row).forEach((k) => { const n = norm(k); Object.keys(ALIAS).forEach((t) => { if (norm(t) === n || ALIAS[t].indexOf(n) > -1) out[t] = row[k]; }); });
    if (out.JK) { const j = norm(out.JK); out.JK = j[0] === 'p' || j === 'wanita' ? 'P' : j[0] === 'l' || j === 'pria' ? 'L' : ''; }
    Object.keys(out).forEach((k) => { out[k] = String(out[k] === undefined || out[k] === null ? '' : out[k]).trim(); });
    return out;
  }
  async function template() {
    await OAS.exportXlsx([{ name: 'Data_Siswa', rows: [['NIS', 'NISN', 'Nama', 'Kelas', 'JK', 'Nama_Ortu', 'No_WA_Ortu', 'Status_Aktif'], ['20250001', '0081234567', 'Contoh Nama Siswa', 'X MIPA 1', 'L', 'Bpk. Contoh', '081234567890', 'Aktif']] }], 'Template_Impor_Siswa_OAS');
  }
  function impor() {
    let rowsX = [];
    const body = h(`<div class="stack gap-16"><div class="dropzone" id="im-dz" tabindex="0" role="button" aria-label="Pilih berkas Excel">${ic('upload', 'ic-xl')}<p class="fw-8" style="margin:8px 0 2px;color:var(--ink-strong)">Tarik &amp; lepas berkas Excel/CSV, atau klik untuk memilih</p><p class="fs-12 muted" style="margin:0">Kolom wajib: NIS, Nama, Kelas. Opsional: NISN, JK, Nama_Ortu, No_WA_Ortu, Status_Aktif.</p><input type="file" id="im-f" accept=".xlsx,.xls,.csv" hidden></div>
      <button type="button" class="btn btn-ghost btn-sm" id="im-tpl" style="align-self:flex-start">${ic('download')}Unduh template Excel</button><div id="im-res"></div></div>`);
    const m = Modal.open({
      title: 'Impor Data Siswa dari Excel', icon: 'upload', size: 'lg', body,
      actions: [{ label: 'Tutup' }, {
        label: 'Impor Sekarang', kind: 'btn-primary', icon: 'check', primary: true, busyLabel: 'Mengimpor…', onClick: async () => {
          if (!rowsX.length) throw new Error('Pilih berkas terlebih dahulu.');
          const r = await Api.run('siswa.import', { rows: rowsX, dryRun: false }, { timeout: 120000 });
          await App().reloadBoot();
          toast(`Impor selesai: ${r.tambah} ditambah, ${r.ubah} diperbarui.`, 'ok');
        }
      }]
    });
    const btn = $('.modal-foot [data-primary]', m.el); btn.disabled = true;
    $('#im-tpl', body).onclick = template;
    const dz = $('#im-dz', body), fi = $('#im-f', body);
    dz.onclick = () => fi.click();
    dz.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') fi.click(); };
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) baca(e.dataTransfer.files[0]); };
    fi.onchange = () => { if (fi.files[0]) baca(fi.files[0]); };
    async function baca(file) {
      const res = $('#im-res', body);
      res.innerHTML = UI.sk(3);
      try {
        await Lib.need('xlsx');
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false });
        const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
        rowsX = json.map(petaKolom).filter((r) => r.NIS || r.Nama);
        if (!rowsX.length) throw new Error('Tidak ada baris data yang dikenali. Pastikan baris pertama berisi judul kolom.');
        const p = await Api.run('siswa.import', { rows: rowsX, dryRun: true }, { timeout: 90000 });
        res.innerHTML = `<div class="grid g-4"><div class="tile"><span class="lbl">Baris dibaca</span><b>${p.total}</b></div><div class="tile"><span class="lbl">Akan ditambah</span><b style="color:var(--green-ink)">${p.tambah}</b></div><div class="tile"><span class="lbl">Akan diperbarui</span><b style="color:var(--violet-dark)">${p.ubah}</b></div><div class="tile"><span class="lbl">Galat</span><b style="color:${p.galat.length ? 'var(--red-ink)' : 'var(--ink)'}">${p.galat.length}</b></div></div>
          ${p.galat.length ? `<div class="note note-err mt-12">${ic('alert')}<span>Baris bergalat tidak akan diimpor:</span></div><div class="tbl-wrap mt-8" style="max-height:220px;overflow:auto"><table class="tbl inner"><thead><tr><th>Baris</th><th>NIS</th><th>Masalah</th></tr></thead><tbody>${p.galat.map((g) => `<tr><td>${g.baris}</td><td class="mono">${esc(g.nis || '-')}</td><td>${esc(g.pesan)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="note note-info mt-12">${ic('check-circle')}<span>Semua baris valid. Hasil pindai di atas belum ditulis — klik <b>Impor Sekarang</b> untuk menyimpan.</span></div>`}`;
        btn.disabled = !(p.tambah + p.ubah);
      } catch (e) { res.innerHTML = `<div class="note note-err">${ic('alert')}<span>${esc(e.message)}</span></div>`; btn.disabled = true; }
    }
  }

  // ── Cetak kartu PDF ber-QR (F-17) ──────────────────────────────────────
  function cetakDialog(semua) {
    const kelas = App().kelasList();
    const body = h(`<div class="stack gap-16"><div class="field"><label for="ck-k">Cetak untuk</label><select id="ck-k" class="sel"><option value="">Semua siswa aktif (${semua.length})</option>${kelas.map((k) => `<option value="${esc(k)}">Kelas ${esc(k)} (${App().state.siswa.filter((s) => s.a && s.k === k).length})</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" id="ck-drive"><span>Simpan salinan PDF ke folder Google Drive <b>Cetak Kartu Siswa</b></span></label>
      <div class="note note-violet">${ic('info')}<span>Ukuran kartu standar ID-1 (85,6 × 54 mm), 10 kartu per halaman A4. QR bertanda tangan digital — tidak bisa diganti dengan QR buatan sendiri.</span></div></div>`);
    Modal.open({
      title: 'Cetak Kartu Absensi Massal', icon: 'printer', body,
      actions: [{ label: 'Batal' }, { label: 'Buat PDF', kind: 'btn-teal', icon: 'printer', primary: true, busyLabel: 'Membuat PDF…', onClick: async () => {
        const k = $('#ck-k', body).value;
        const list = App().state.siswa.filter((s) => s.a && (!k || s.k === k));
        if (!list.length) throw new Error('Tidak ada siswa untuk dicetak.');
        await cetakKartu(list, $('#ck-drive', body).checked, k);
      } }]
    });
  }
  async function cetakKartu(list, keDrive, label) {
    if (!list.length) return;
    if (list.some((s) => !s.q)) return toast('Kode QR hanya tersedia untuk Admin.', 'err');
    toast('Menyiapkan ' + list.length + ' kartu…', 'info');
    await Lib.need('pdf'); await Lib.need('qrgen');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 85.6, H = 54, gx = 6, gy = 3.5, ox = (210 - 2 * W - gx) / 2, oy = (297 - 5 * H - 4 * gy) / 2;
    const sek = App().set('NAMA_SEKOLAH'), ta = App().set('TAHUN_AJARAN');
    list.forEach((s, i) => {
      const p = i % 10;
      if (i && !p) doc.addPage();
      const x = ox + (p % 2) * (W + gx), y = oy + Math.floor(p / 2) * (H + gy);
      doc.setDrawColor(221, 217, 243); doc.setLineWidth(0.2); doc.roundedRect(x, y, W, H, 3, 3, 'S');
      doc.setFillColor(108, 95, 199); doc.roundedRect(x, y, W, 13, 3, 3, 'F'); doc.rect(x, y + 9, W, 4, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
      doc.text(String(sek).toUpperCase().slice(0, 42), x + 4, y + 5.6);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.text('KARTU ABSENSI SISWA · T.A. ' + ta, x + 4, y + 10);
      // Inisial
      doc.setFillColor(239, 237, 251); doc.circle(x + 11, y + 26, 6.5, 'F');
      doc.setTextColor(75, 63, 168); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(F.inisial(s.m), x + 11, y + 27.6, { align: 'center' });
      doc.setTextColor(26, 22, 61); doc.setFontSize(9.5);
      const nm = doc.splitTextToSize(s.m, 44);
      doc.text(nm.slice(0, 2), x + 4, y + 38);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(98, 94, 135);
      doc.text('NIS  ' + s.n + (s.s ? '   NISN ' + s.s : ''), x + 4, y + (nm.length > 1 ? 46.5 : 43));
      doc.setFillColor(239, 237, 251); doc.roundedRect(x + 4, y + (nm.length > 1 ? 48 : 45), 22, 4.6, 2, 2, 'F');
      doc.setTextColor(75, 63, 168); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text(s.k, x + 15, y + (nm.length > 1 ? 51.2 : 48.2), { align: 'center' });
      // QR vektor
      const qq = qrcode(0, 'M'); qq.addData(s.q); qq.make();
      const n = qq.getModuleCount(), size = 30, cell = size / n, qx = x + W - size - 4, qy = y + 17;
      doc.setFillColor(255, 255, 255); doc.rect(qx - 1, qy - 1, size + 2, size + 2, 'F');
      doc.setFillColor(26, 22, 61);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qq.isDark(r, c)) doc.rect(qx + c * cell, qy + r * cell, cell + 0.01, cell + 0.01, 'F');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.setTextColor(98, 94, 135); doc.text('Scan di gerbang', qx + size / 2, qy + size + 3.2, { align: 'center' });
    });
    const nama = 'Kartu_OAS_' + (label ? label.replace(/\s+/g, '_') : (list.length === 1 ? list[0].n : 'Massal')) + '_' + App().today();
    if (keDrive) {
      try { const r = await Api.run('kartu.simpanPdf', { b64: doc.output('datauristring'), nama }, { timeout: 120000 }); toast('Salinan tersimpan di Drive: ' + r.nama, 'ok'); }
      catch (e) { toast('Gagal menyimpan ke Drive: ' + e.message, 'warn'); }
    }
    doc.save(nama + '.pdf');
  }

  OAS.App.page('siswa', {
    mount,
    show(p) {
      renderTabs();
      if (p.q !== undefined && p.q !== q) { q = p.q; $('#sw-q', el).value = q; $('#sw-qx', el).hidden = !q; }
      refreshTable(true);
    }
  });
})();
