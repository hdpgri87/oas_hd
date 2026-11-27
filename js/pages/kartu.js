/* OAS · Tulis Kartu RFID (F-05…F-10) — Web NFC (Chrome Android) + reader USB (UID saja). */
(function () {
  'use strict';
  const { $, esc, ic, F, UI, Api, toast, Modal, confirmDlg, Table, downloadText } = OAS;
  const App = () => OAS.App;
  let el, picker, siswa = null, tab = 'NFC', step = 1, sedang = false, abort = null, tbl, logItems = [];
  const adaNFC = () => 'NDEFReader' in window;

  function setStep(n, gagal) {
    step = n;
    const L = [['Pilih Siswa', 'Data terverifikasi'], ['Tap Kartu Kosong', 'Baca UID fisik'], ['Tulis & Verifikasi', 'NDEF + HMAC'], ['Kunci & Aktifkan', 'Siap dipakai di gerbang']];
    $('#kt-steps', el).innerHTML = L.map((x, i) => {
      const k = i + 1;
      const cls = gagal && k === n ? 'fail' : k < n || n === 5 ? 'done' : k === n ? 'now' : '';
      return `<div class="step ${cls}"><div class="n">${ic(cls === 'done' ? 'check' : cls === 'fail' ? 'x' : ['user', 'nfc', 'shield', 'lock'][i])}</div><div><small>Langkah ${k}</small><b>${k}. ${x[0]}</b><span>${esc(x[1])}</span></div></div>`;
    }).join('');
  }

  function renderProfil() {
    const box = $('#kt-prof', el);
    if (!siswa) { box.innerHTML = UI.empty('user-search', 'Belum ada siswa dipilih', 'Cari siswa berdasarkan NIS atau nama di atas.'); return; }
    const s = siswa;
    const kls = (App().state.kelas || []).find((k) => k.kelas === s.k) || {};
    box.innerHTML = `<div class="row gap-12" style="background:var(--violet-50);border-radius:16px;padding:14px">${UI.avatar(s.m, 'lg')}<div class="grow"><h3 style="margin:0;font-size:18px;color:var(--ink-strong)">${esc(s.m)}</h3><div class="fs-13 fw-7" style="color:var(--violet-dark)">NIS: ${esc(s.n)}${s.s ? ' · NISN: ' + esc(s.s) : ''}</div><div class="mt-8">${UI.kelas(s.k)}</div></div></div>
      <dl class="kv mt-12"><dt>Wali kelas</dt><dd>${esc(kls.namaWali || '-')}</dd><dt>Status kartu</dt><dd>${esc(s.sk)}</dd>${s.u ? `<dt>UID aktif</dt><dd class="mono">${esc(fmtUid(s.u))}</dd>` : ''}${s.t ? `<dt>Ditulis</dt><dd>${esc(s.t)}</dd>` : ''}</dl>
      ${s.u ? `<div class="note note-warn mt-12">${ic('alert')}<span><b>Kartu aktif sudah ada.</b> Menulis kartu baru otomatis menonaktifkan kartu lama (<code>${esc(fmtUid(s.u))}</code>) dan tercatat di Log_Tulis_Kartu.</span></div>` : ''}
      <div class="field mt-12"><label for="kt-al">Alasan penulisan</label><select id="kt-al" class="sel"><option value="Baru" ${s.u ? '' : 'selected'}>Kartu baru</option><option value="Hilang">Pengganti kartu hilang</option><option value="Rusak" ${s.u ? 'selected' : ''}>Pengganti kartu rusak</option></select></div>
      <div class="row row-wrap mt-12"><button type="button" class="btn btn-soft grow" id="kt-ganti">${ic('refresh')}Ganti siswa lain</button>${s.u ? `<button type="button" class="btn btn-outline" id="kt-blokir" style="color:var(--red-ink)">${ic('ban')}Blokir kartu lama</button>` : ''}</div>`;
  }
  const fmtUid = (u) => String(u || '').replace(/(..)(?=.)/g, '$1:');

  function renderWork(o) {
    o = o || {};
    const box = $('#kt-work', el);
    if (tab === 'USB') {
      box.innerHTML = `<div class="write-zone"><div class="card-illu"></div><b style="font-size:16px;color:var(--ink-strong)">Daftarkan UID lewat reader USB</b><p class="fs-13 muted">Reader USB mode keyboard hanya membaca UID (tanpa menulis NDEF). Klik kolom di bawah lalu tempelkan kartu.</p>
        <div class="field" style="max-width:340px;margin:0 auto"><input id="kt-usb" class="inp mono tc" placeholder="UID muncul di sini…" autocomplete="off" ${siswa ? '' : 'disabled'}></div></div>
        <div class="note note-violet mt-12">${ic('info')}<span>Gunakan jenis reader yang sama saat scan absensi agar format UID cocok. Keamanan setara tanda tangan HMAC hanya tersedia pada mode Web NFC.</span></div>
        <button type="button" class="btn btn-primary btn-lg btn-block mt-16" id="kt-usb-go" ${siswa ? '' : 'disabled'}>${ic('save')}Simpan UID ke ${siswa ? esc(siswa.m) : 'siswa'}</button>`;
      return;
    }
    const uid = o.uid ? fmtUid(o.uid) : '';
    box.innerHTML = `<div class="write-zone"><div class="card-illu ${sedang ? 'go' : ''}"></div><b style="font-size:16px;color:var(--ink-strong)">${esc(o.judul || 'Posisikan kartu pintar pada sensor NFC')}</b><p class="fs-13 muted" style="max-width:440px;margin:6px auto 0">${esc(o.teks || 'Tempelkan kartu NTAG213/NTAG215 di bagian belakang HP (area NFC) dan tahan hingga proses selesai.')}</p>
      <div class="uid-box">UID FISIK TERDETEKSI: <code>${esc(uid || '—')}</code>${uid ? ic('check-circle', 'ic-sm') : ''}</div></div>
      <div class="lbl mt-16" style="display:flex;justify-content:space-between"><span>Struktur muatan NDEF</span><span style="color:var(--violet-dark)">Tipe: Text record</span></div>
      <div class="grid g-2 mt-8"><div class="tile"><span class="lbl">Payload siswa</span><b class="mono">NIS: ${esc(siswa ? siswa.n : '—')}</b><span class="fs-12 muted">Format: OAS1|NIS|SIGN</span></div>
        <div class="tile"><span class="lbl">Tanda tangan (HMAC-SHA256)</span><b class="mono trunc" style="font-size:13px">${esc(o.sign || 'dibuat server setelah UID terbaca')}</b><span class="fs-12 muted">Kunci rahasia hanya di server</span></div></div>
      <label class="check mt-12 opt-row" style="justify-content:flex-start"><input type="checkbox" id="kt-lock"><span><b>Kunci kartu permanen setelah verifikasi (read-only)</b><br><span class="fs-12 muted">Mencegah isi kartu diubah. Tidak dapat dibatalkan — kartu tidak bisa ditulis ulang.</span></span></label>
      ${adaNFC() ? '' : `<div class="note note-warn mt-12">${ic('alert')}<span>Web NFC tidak tersedia di browser ini. Gunakan <b>Chrome di HP Android</b> dengan NFC aktif, atau pilih tab <b>Reader USB</b>.</span></div>`}
      <div class="row row-wrap mt-16"><button type="button" class="btn btn-primary btn-lg grow" id="kt-go" ${siswa && adaNFC() && !sedang ? '' : 'disabled'}>${ic('pen')}Tulis &amp; verifikasi kartu sekarang</button><button type="button" class="btn btn-soft btn-lg" id="kt-stop" ${sedang ? '' : 'disabled'}>${ic('ban')}Batal</button></div>`;
  }

  // ── Alur Web NFC ───────────────────────────────────────────────────────
  function tungguBaca(reader, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { reader.onreading = null; reject(new Error('WAKTU')); }, ms);
      reader.onreading = (ev) => { clearTimeout(t); reader.onreading = null; resolve(ev); };
      reader.onreadingerror = () => { /* tunggu baca berikutnya */ };
    });
  }
  const teksRecord = (ev) => {
    for (const r of ev.message.records) { if (r.recordType === 'text') { try { return new TextDecoder(r.encoding || 'utf-8').decode(r.data); } catch (e) { /* abaikan */ } } }
    return '';
  };

  async function tulisNFC() {
    if (!siswa) return;
    const alasan = $('#kt-al', el).value, kunci = $('#kt-lock', el).checked;
    const ok = await confirmDlg({
      title: 'Konfirmasi penulisan kartu',
      html: `Tulis kartu RFID untuk <b>${esc(siswa.m)}</b> (${esc(siswa.k)}, NIS ${esc(siswa.n)}) dengan alasan <b>${esc(alasan)}</b>?${siswa.u ? '<br><br>Kartu lama <code>' + esc(fmtUid(siswa.u)) + '</code> akan <b>langsung tidak berlaku</b>.' : ''}${kunci ? '<br><br><b>Kartu akan dikunci permanen.</b>' : ''}`,
      ok: 'Ya, tulis kartu'
    });
    if (!ok) return;
    sedang = true;
    abort = new AbortController();
    const reader = new NDEFReader();
    let uid = '';
    try {
      setStep(2); renderWork({ judul: 'Tempelkan kartu kosong sekarang…', teks: 'Menunggu kartu terdeteksi (maks. 30 detik).' });
      await reader.scan({ signal: abort.signal });
      const ev = await tungguBaca(reader, 30000);
      uid = ev.serialNumber;
      const sg = await Api.run('kartu.sign', { nis: siswa.n, uid });
      setStep(3); renderWork({ uid, sign: sg.payload.split('|')[2], judul: 'Menulis data… tahan kartu', teks: 'Jangan angkat kartu sampai muncul tanda berhasil.' });
      await reader.write({ records: [{ recordType: 'text', lang: 'id', data: sg.payload }] }, { overwrite: true, signal: abort.signal });
      renderWork({ uid, sign: sg.payload.split('|')[2], judul: 'Verifikasi: angkat lalu tempelkan kartu lagi', teks: 'Membaca ulang isi kartu untuk memastikan data tertulis benar.' });
      let ev2;
      try { ev2 = await tungguBaca(reader, 2500); } catch (e) { toast('Angkat kartu sebentar lalu tempelkan lagi untuk verifikasi.', 'info'); ev2 = await tungguBaca(reader, 20000); }
      if (ev2.serialNumber !== uid) throw new Error('Kartu yang dibaca ulang berbeda dengan kartu yang ditulis.');
      if (teksRecord(ev2) !== sg.payload) throw new Error('Isi kartu tidak sama dengan data yang ditulis. Ulangi.');
      const r = await Api.run('kartu.commit', { nis: siswa.n, uid, payload: sg.payload, alasan, mode: 'NFC', dikunci: kunci });
      setStep(4);
      if (kunci) {
        renderWork({ uid, sign: sg.payload.split('|')[2], judul: 'Mengunci kartu… tempelkan sekali lagi', teks: 'Proses kunci permanen (read-only).' });
        try { await reader.makeReadOnly({ signal: abort.signal }); } catch (e) { toast('Kartu aktif, tetapi gagal dikunci: ' + e.message, 'warn', { ms: 8000 }); }
      }
      selesai(r, uid);
    } catch (e) {
      if (abort && abort.signal.aborted) { toast('Penulisan dibatalkan.', 'info'); setStep(siswa ? 2 : 1); }
      else { setStep(step, true); toast(e.message === 'WAKTU' ? 'Waktu habis: kartu tidak terdeteksi.' : (e.message || String(e)), 'err', { ms: 8000 }); }
      renderWork({ uid });
    } finally {
      sedang = false; abort = null;
      const g = $('#kt-go', el); if (g) g.disabled = !siswa || !adaNFC();
      const s2 = $('#kt-stop', el); if (s2) s2.disabled = true;
    }
  }

  function selesai(r, uid) {
    setStep(5);
    const list = App().state.siswa.map((s) => (s.n === r.nis ? Object.assign({}, s, { u: r.uid, sk: 'Aktif', t: r.waktu }) : (s.u === r.uid ? Object.assign({}, s, { u: '' }) : s)));
    App().patchSiswa(list);
    siswa = App().siswaByNis.get(r.nis);
    renderProfil();
    $('#kt-work', el).innerHTML = `<div class="write-zone" style="background:linear-gradient(135deg,#E3FAEC,#EFEDFB)"><div class="metric-ic" style="margin:0 auto 12px;background:var(--green-btn);color:#fff;width:64px;height:64px;border-radius:50%">${ic('check', 'ic-xl')}</div><b style="font-size:18px;color:var(--ink-strong)">Kartu aktif &amp; siap dipakai</b><p class="fs-13 muted">${esc(siswa.m)} · UID <span class="mono">${esc(fmtUid(uid))}</span></p></div>
      <button type="button" class="btn btn-primary btn-block mt-16" id="kt-lagi">${ic('plus')}Tulis kartu siswa berikutnya</button>`;
    toast('Kartu ' + siswa.m + ' berhasil ditulis & diaktifkan.', 'ok');
    loadLog();
  }

  async function simpanUSB() {
    const uid = $('#kt-usb', el).value.trim();
    if (!siswa || uid.length < 4) return toast('Tempelkan kartu ke reader USB terlebih dahulu.', 'warn');
    const alasan = $('#kt-al', el).value;
    if (!(await confirmDlg({ title: 'Simpan UID kartu?', html: `UID <code>${esc(uid)}</code> akan didaftarkan untuk <b>${esc(siswa.m)}</b> (${esc(alasan)}).`, ok: 'Simpan' }))) return;
    try {
      setStep(3);
      const r = await Api.run('kartu.commit', { nis: siswa.n, uid, alasan, mode: 'USB' });
      selesai(r, r.uid);
    } catch (e) { setStep(3, true); toast(e.message, 'err'); }
  }

  async function blokir() {
    const alasan = await new Promise((res) => {
      let v = null;
      Modal.open({
        title: 'Blokir kartu lama', icon: 'ban', size: 'sm',
        body: `<p style="margin-top:0">Kartu <code>${esc(fmtUid(siswa.u))}</code> milik <b>${esc(siswa.m)}</b> akan langsung tidak berlaku untuk absensi.</p><div class="radio-seg"><input type="radio" name="bl" id="bl1" value="Hilang" checked><label for="bl1">Hilang</label><input type="radio" name="bl" id="bl2" value="Rusak"><label for="bl2">Rusak</label></div>`,
        actions: [{ label: 'Batal' }, { label: 'Blokir sekarang', kind: 'btn-danger', primary: true, onClick: (m) => { v = $('input[name="bl"]:checked', m.el).value; } }],
        onClose: () => res(v)
      });
    });
    if (!alasan) return;
    try {
      const r = await Api.run('kartu.blokir', { nis: siswa.n, alasan });
      App().patchSiswa(App().state.siswa.map((s) => (s.n === r.nis ? Object.assign({}, s, { u: '', sk: r.status }) : s)));
      siswa = App().siswaByNis.get(r.nis);
      renderProfil();
      toast('Kartu lama diblokir. Silakan tulis kartu pengganti.', 'ok');
      loadLog();
    } catch (e) { toast(e.message, 'err'); }
  }

  async function loadLog() {
    try {
      const d = await Api.read('kartu.log', { limit: 200 });
      logItems = d.items;
      tbl.set(d.items.map((x, i) => Object.assign({ _i: i }, x)), true);
      $('#kt-log-n', el).textContent = F.num(d.total) + ' riwayat penulisan';
    } catch (e) { tbl.set([]); }
  }

  function mount(root) {
    el = root;
    el.innerHTML = `<div class="page-head"><div class="ph-left"><div><div class="kicker">Modul Kartu Pintar RFID · T.A. ${esc(App().set('TAHUN_AJARAN'))}</div><h1 class="page-title violet">Tulis Kartu RFID Siswa</h1></div></div>
      <div class="ph-right"><span class="pill"><span class="live-dot" style="background:${adaNFC() ? 'var(--green)' : 'var(--amber)'}"></span>Web NFC: <b style="color:${adaNFC() ? 'var(--green-ink)' : 'var(--amber-ink)'}">${adaNFC() ? 'Tersedia (siap baca/tulis)' : 'Tidak tersedia di browser ini'}</b></span><span class="pill pill-soft">${ic('shield')}Mode operasi: Admin &amp; Piket</span></div></div>
      <div class="card"><div class="stepper" id="kt-steps"></div></div>
      <div class="grid g-12 mt-16" style="align-items:start">
        <div class="span-5 stack gap-16"><div class="card"><div class="card-head"><h2 class="card-title caps" style="color:var(--violet-dark)">${ic('id-card')}Profil Siswa Terpilih</h2><span class="tag t-hadir" id="kt-sel-tag" hidden>Terpilih aktif</span></div><div id="kt-pick"></div><div id="kt-prof" class="mt-12"></div></div>
          <div class="card"><div class="card-head mb-0"><h3 class="card-title" style="font-size:13px;text-transform:uppercase;letter-spacing:.06em">Spesifikasi Target Kartu</h3><span class="tag t-hadir">ISO 14443A</span></div><div class="grid g-2 mt-12"><div class="tile"><span class="lbl">Tipe chip</span><b>NTAG213 / NTAG215</b></div><div class="tile"><span class="lbl">Kapasitas NDEF</span><b>144 – 504 byte</b></div></div><p class="fs-12 muted" style="margin:10px 0 0">Isi kartu hanya NIS + tanda tangan (±36 byte). Tidak ada data pribadi lain di kartu.</p></div></div>
        <div class="card span-7"><div class="card-head"><div class="row"><div class="title-ic">${ic('nfc')}</div><div><h2 class="card-title caps" style="color:var(--violet-dark)">Workspace Penulisan Kartu</h2><p class="card-sub">Pemancar NDEF &amp; tanda tangan HMAC dari server</p></div></div>${UI.seg([{ v: 'NFC', label: 'Web NFC (HP)' }, { v: 'USB', label: 'Reader USB' }], tab, 'sm')}</div><div id="kt-work"></div></div>
      </div>
      <div class="card flush mt-16"><div class="card-head pad"><div class="row"><div class="title-ic">${ic('history')}</div><div><h2 class="card-title caps">Riwayat Penulisan Kartu</h2><p class="card-sub" id="kt-log-n">Log audit mutasi kartu (Log_Tulis_Kartu)</p></div></div><button type="button" class="btn btn-soft btn-sm" id="kt-csv">${ic('download')}Ekspor CSV</button></div><div id="kt-log" class="mt-12"></div></div>`;
    picker = App().siswaPicker($('#kt-pick', el), {
      placeholder: 'Cari NIS / nama siswa…',
      onPick: (s) => { siswa = s; $('#kt-sel-tag', el).hidden = !s; renderProfil(); setStep(s ? 2 : 1); renderWork(); }
    });
    $('.sp-chip', el).hidden = true;
    tbl = new Table($('#kt-log', el), {
      key: '_i', unit: 'riwayat', size: 10, empty: ['history', 'Belum ada riwayat', 'Penulisan kartu akan tercatat di sini.'],
      columns: [
        { k: 'Waktu', label: 'Waktu', r: (x) => `<span class="mono fs-12">${esc(x.Waktu)}</span>` },
        { k: 'NIS', label: 'NIS', r: (x) => `<b class="mono" style="color:var(--violet-dark)">${esc(x.NIS)}</b>` },
        { k: 'Nama', label: 'Nama Siswa', r: (x) => `<div class="cell-user" style="min-width:150px">${UI.avatar(x.Nama, 'sm')}<span class="nm">${esc(x.Nama)}</span></div>` },
        { k: 'Kelas', label: 'Kelas', r: (x) => UI.kelas(x.Kelas) },
        { k: 'UID_Baru', label: 'UID Kartu Baru', r: (x) => x.UID_Baru ? `<span class="mono" style="color:var(--teal-ink);font-weight:700">${esc(fmtUid(x.UID_Baru))}</span>` : '<span class="muted">—</span>' },
        { k: 'Alasan', label: 'Alasan', r: (x) => `<span class="tag ${x.Alasan === 'Baru' ? 't-hadir' : x.Alasan === 'Hilang' ? 't-telat' : 't-alpa'}">${esc(x.Alasan)}</span>` },
        { k: 'Dilakukan_Oleh', label: 'Dilakukan Oleh' },
        { k: 'Mode', label: 'Mode', r: (x) => `<span class="tag ${x.Mode === 'BLOKIR' ? 't-alpa' : 't-violet'}">${esc(x.Mode)}</span>` }
      ]
    });
    UI.bindSeg(el, (v) => { tab = v; renderWork(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'kt-go') tulisNFC();
      if (b.id === 'kt-stop' && abort) abort.abort();
      if (b.id === 'kt-ganti' || b.id === 'kt-lagi') { siswa = null; picker.set(null); picker.focus(); }
      if (b.id === 'kt-blokir') blokir();
      if (b.id === 'kt-usb-go') simpanUSB();
      if (b.id === 'kt-csv') {
        const rows = [['Waktu', 'NIS', 'Nama', 'Kelas', 'UID_Baru', 'UID_Lama', 'Alasan', 'Dilakukan_Oleh', 'Mode']].concat(logItems.map((x) => [x.Waktu, x.NIS, x.Nama, x.Kelas, x.UID_Baru, x.UID_Lama, x.Alasan, x.Dilakukan_Oleh, x.Mode]));
        downloadText(rows.map((r) => r.map((c) => '"' + String(c === undefined ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\n'), 'log_tulis_kartu.csv', 'text/csv');
      }
    });
    el.addEventListener('keydown', (e) => { if (e.target.id === 'kt-usb' && e.key === 'Enter') { e.preventDefault(); simpanUSB(); } });
    setStep(1); renderProfil(); renderWork();
  }

  OAS.App.page('kartu', {
    mount,
    show(p) { if (p.nis && (!siswa || siswa.n !== p.nis)) picker.set(p.nis); loadLog(); },
    hide() { if (abort) abort.abort(); }
  });
})();
