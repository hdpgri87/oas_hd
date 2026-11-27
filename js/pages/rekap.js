/* OAS · Rekap & Laporan (F-19, F-20) — filter, grafik, tabel berpaginasi, ekspor Excel/PDF. */
(function () {
  'use strict';
  const { $, esc, ic, F, UI, swr, Charts, Table, exportXlsx, exportPdf, debounce, Modal } = OAS;
  const App = () => OAS.App;
  let el, tbl, data = null, f = {}, view = 'harian', quick = 'semua', trenMode = 'harian', q = '';
  const NM = { H: 'Hadir', T: 'Terlambat', I: 'Izin', S: 'Sakit', D: 'Dispensasi', A: 'Alpa' };

  function defaults() {
    const t = App().today();
    const sc = App().state.user.kelasBinaan || [];
    return { dari: OAS.addDays(t, -6), sampai: t, kelas: sc.length === 1 ? sc[0] : '', status: '', metode: '' };
  }

  // ── Hitung ringkasan dari data server ──────────────────────────────────
  function harian() {
    const today = App().today();
    const per = {};
    data.hariEfektif.forEach((t) => { per[t] = { tanggal: t, kelas: '', total: data.totalSiswa, H: 0, T: 0, I: 0, S: 0, D: 0, A: 0 }; });
    data.agg.forEach((a) => { const p = per[a[0]]; if (!p) return; p.H += a[2]; p.T += a[3]; p.I += a[4]; p.S += a[5]; p.D += a[6]; p.A += a[7]; });
    return Object.values(per).map((p) => lengkapi(p, today)).sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
  }
  function perKelas() {
    const today = App().today();
    const ef = new Set(data.hariEfektif);
    const out = {};
    data.hariEfektif.forEach((t) => Object.keys(data.jumlahKelas).forEach((k) => { out[t + '|' + k] = { tanggal: t, kelas: k, total: data.jumlahKelas[k], H: 0, T: 0, I: 0, S: 0, D: 0, A: 0 }; }));
    data.agg.forEach((a) => { const p = out[a[0] + '|' + a[1]]; if (!p || !ef.has(a[0])) return; p.H += a[2]; p.T += a[3]; p.I += a[4]; p.S += a[5]; p.D += a[6]; p.A += a[7]; });
    return Object.values(out).map((p) => lengkapi(p, today)).sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : a.kelas.localeCompare(b.kelas)));
  }
  function lengkapi(p, today) {
    const ada = p.H + p.T + p.I + p.S + p.D + p.A;
    if (p.tanggal < today) p.A += Math.max(0, p.total - ada);   // hari lampau tanpa catatan = alpa
    p.izin = p.I + p.S + p.D;
    p.pct = p.total ? Math.round(((p.H + p.T) * 1000) / p.total) / 10 : 0;
    p.key = p.tanggal + '|' + p.kelas;
    return p;
  }
  function detail() {
    const qq = q.toLowerCase();
    return data.rows.map((r, i) => {
      const s = App().siswaByNis.get(r[1]);
      return { key: i, tanggal: r[0], nis: r[1], kelas: r[2], jamMasuk: r[3], jamPulang: r[4], status: r[5], metode: r[6], nama: s ? s.m : r[1] };
    }).filter((r) => (!f.status || r.status === f.status) && (!f.metode || r.metode === f.metode) && (!qq || r.nama.toLowerCase().indexOf(qq) > -1 || r.nis.indexOf(qq) > -1))
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : (a.jamMasuk || '99') < (b.jamMasuk || '99') ? -1 : 1));
  }

  function render() {
    if (!data) return;
    const H = harian();
    const asc = H.slice().reverse();
    // KPI + tren
    const tot = H.reduce((a, p) => ({ H: a.H + p.H, T: a.T + p.T, I: a.I + p.izin, A: a.A + p.A, n: a.n + p.total }), { H: 0, T: 0, I: 0, A: 0, n: 0 });
    const avg = tot.n ? ((tot.H + tot.T) * 100) / tot.n : 0;
    let pts;
    if (trenMode === 'mingguan') {
      const wk = {};
      asc.forEach((p) => { const d = new Date(p.tanggal + 'T00:00:00Z'); const mon = new Date(d); mon.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); const k = mon.toISOString().slice(0, 10); (wk[k] = wk[k] || []).push(p); });
      pts = Object.keys(wk).sort().map((k) => { const l = wk[k]; const v = l.reduce((a, p) => a + p.pct, 0) / l.length; return { label: 'Mg ' + F.tglPendek(k), value: Math.round(v * 10) / 10, tip: F.pct(v) }; });
    } else pts = asc.slice(-14).map((p) => ({ label: F.hari(p.tanggal).slice(0, 3) + ' ' + Number(p.tanggal.slice(8)), value: p.pct, tip: F.pct(p.pct) }));
    if (pts.length) pts[pts.length - 1].hl = true;
    $('#rk-tren', el).innerHTML = pts.length ? Charts.area(pts, { h: 140, aria: 'Tren kehadiran' }) + `<div class="row mt-12" style="align-items:baseline;gap:10px"><b style="font-size:28px;color:var(--ink-strong)">${F.pct(avg)}</b><span class="fs-12 muted">rata-rata kehadiran · ${data.hariEfektif.length} hari efektif · ${F.num(data.totalSiswa)} siswa</span></div>` : UI.empty('chart', 'Tidak ada hari efektif pada rentang ini');

    // Pola keterlambatan (jam kedatangan)
    if (data.mode === 'detail') {
      const batas = data.batas || '07:15';
      const bm = Number(batas.slice(0, 2)) * 60 + Number(batas.slice(3));
      const batasO = [-30, -20, -10, 0, 10, 20, 20];
      const bins = batasO.map((o) => ({ o, v: 0 }));
      let late = 0;
      data.rows.forEach((r) => {
        if (!r[3] || (r[5] !== 'H' && r[5] !== 'T')) return;
        if (f.kelas && r[2] !== f.kelas) return;
        const m = Number(r[3].slice(0, 2)) * 60 + Number(r[3].slice(3)) - bm;   // menit relatif batas
        if (m > 0) late++;
        const i = m <= -30 ? 0 : m > 20 ? 6 : Math.ceil(m / 10) + 3;
        bins[i].v++;
      });
      const lbl = (o) => { const t = bm + o; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
      const peak = bins.slice(4).reduce((m, x) => (x.v > m.v ? x : m), { v: -1 });
      $('#rk-late', el).innerHTML = Charts.hist(bins.map((x, i) => ({ label: (i === 6 ? '>' : '≤') + lbl(x.o), v: x.v, color: i <= 3 ? '#DCD6FA' : x === peak ? Charts.C.T : (i === 6 ? Charts.C.A : '#FAD3A6') }))) + `<div class="row mt-12 fs-12" style="justify-content:space-between"><span class="muted">Batas terlambat: <b style="color:var(--ink)">${esc(batas)} WIB</b></span><span class="muted">Total terlambat: <b style="color:var(--amber-ink)">${late} kasus</b></span></div>`;
      $('#rk-peak', el).textContent = peak.v > 0 ? 'Puncak: ' + (peak === bins[6] ? '> ' : '≤ ') + lbl(peak.o) : 'Tanpa keterlambatan';
    } else {
      $('#rk-late', el).innerHTML = `<div class="note note-violet">${ic('info')}<span>Pola jam kedatangan tersedia untuk rentang ≤ 35 hari. Persempit rentang tanggal untuk melihat distribusinya.</span></div>`;
      $('#rk-peak', el).textContent = '';
    }
    // Komposisi
    $('#rk-komp', el).innerHTML = Charts.donut([{ v: tot.H, color: Charts.C.H, label: 'Hadir' }, { v: tot.T, color: Charts.C.T, label: 'Terlambat' }, { v: tot.I, color: Charts.C.I, label: 'Izin/Sakit' }, { v: tot.A, color: Charts.C.A, label: 'Alpa' }], F.num(data.totalSiswa), 'Siswa aktif') +
      `<div class="legend" style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px"><span><i style="background:${Charts.C.H}"></i>Hadir: ${F.num(tot.H)}</span><span><i style="background:${Charts.C.T}"></i>Terlambat: ${F.num(tot.T)}</span><span><i style="background:${Charts.C.I}"></i>Izin/Sakit: ${F.num(tot.I)}</span><span><i style="background:${Charts.C.A}"></i>Alpa: ${F.num(tot.A)}</span></div>`;

    // Tabel
    $('#rk-view', el).innerHTML = UI.seg([{ v: 'harian', label: 'Ringkasan harian' }, { v: 'kelas', label: 'Per kelas' }].concat(data.mode === 'detail' ? [{ v: 'detail', label: 'Detail siswa' }] : []), view, 'sm');
    $('#rk-quick', el).hidden = view === 'detail';
    $('#rk-q', el).parentElement.hidden = view !== 'detail';
    renderTable();
  }

  const disiplinBar = (p) => `<div class="row" style="min-width:150px"><b class="fs-13" style="width:52px;color:${p >= 95 ? 'var(--green-ink)' : p >= 90 ? 'var(--amber-ink)' : 'var(--red-ink)'}">${F.pct(p)}</b><div class="bar grow"><i style="width:${p}%;background:${p >= 95 ? 'var(--green)' : p >= 90 ? 'var(--amber)' : 'var(--red)'}"></i></div></div>`;
  const numTag = (n, cls) => `<span class="tag ${cls}" style="min-width:42px;justify-content:center">${F.num(n)}</span>`;

  function renderTable() {
    let rows;
    if (view === 'detail') {
      tbl.o.columns = [
        { k: 'tanggal', label: 'Tanggal', sort: true, r: (r) => `<b class="nowrap">${esc(F.tgl(r.tanggal))}</b><div class="fs-12 muted">${esc(F.hari(r.tanggal))}</div>` },
        { k: 'nama', label: 'Nama Siswa', sort: true, r: (r) => `<div class="cell-user">${UI.avatar(r.nama, 'sm')}<div><div class="nm">${esc(r.nama)}</div><div class="sub">NIS ${esc(r.nis)}</div></div></div>` },
        { k: 'kelas', label: 'Kelas', sort: true, r: (r) => UI.kelas(r.kelas) },
        { k: 'jamMasuk', label: 'Masuk', sort: true, r: (r) => `<span class="mono">${esc(r.jamMasuk || '-')}</span>` },
        { k: 'jamPulang', label: 'Pulang', r: (r) => `<span class="mono">${esc(r.jamPulang || '-')}</span>` },
        { k: 'status', label: 'Status', r: (r) => UI.status(r.status) },
        { k: 'metode', label: 'Metode', r: (r) => UI.metode(r.metode) }
      ];
      rows = detail();
      tbl.o.key = 'key'; tbl.o.unit = 'catatan';
    } else {
      tbl.o.columns = [
        { k: 'tanggal', label: 'Tanggal & Hari', sort: true, r: (r) => `<b class="nowrap" style="color:var(--ink-strong)">${esc(F.tgl(r.tanggal))}</b> ${r.tanggal === App().today() ? '<span class="tag t-hadir" style="font-size:10.5px">Hari ini</span>' : `<span class="tag t-gray" style="font-size:10.5px">${esc(F.hari(r.tanggal))}</span>`}` },
        { k: 'kelas', label: 'Kelas / Agregat', r: (r) => (r.kelas ? UI.kelas(r.kelas) : `<b style="color:var(--violet-dark)">${f.kelas ? esc(f.kelas) : 'Semua kelas (agregat)'}</b>`) },
        { k: 'total', label: 'Total', td: 'num', th: 'num' },
        { k: 'H', label: 'Hadir (H)', td: 'num', th: 'num', r: (r) => numTag(r.H, 't-hadir') },
        { k: 'T', label: 'Terlambat (T)', td: 'num', th: 'num', r: (r) => numTag(r.T, 't-telat') },
        { k: 'izin', label: 'Izin/Sakit', td: 'num', th: 'num', r: (r) => numTag(r.izin, 't-izin') },
        { k: 'A', label: 'Alpa (A)', td: 'num', th: 'num', r: (r) => numTag(r.A, 't-alpa') },
        { k: 'pct', label: 'Tingkat Hadir', sort: true, r: (r) => disiplinBar(r.pct) },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: () => `<span class="acts"><button type="button" class="btn btn-teal ib" data-act="lihat" aria-label="Lihat detail" title="Lihat siswa per status">${ic('eye')}</button><button type="button" class="btn btn-success ib" data-act="cetak" aria-label="Cetak PDF" title="Cetak PDF">${ic('printer')}</button></span>` }
      ];
      rows = view === 'kelas' ? perKelas() : harian();
      if (quick === 'baik') rows = rows.filter((r) => r.pct >= 95);
      if (quick === 'bina') rows = rows.filter((r) => r.pct < 90);
      tbl.o.key = 'key'; tbl.o.unit = view === 'kelas' ? 'baris' : 'hari';
    }
    $('#rk-quick', el).innerHTML = UI.seg([{ v: 'semua', label: 'Semua (' + (view === 'kelas' ? perKelas().length : harian().length) + ')' }, { v: 'baik', label: 'Kehadiran ≥ 95%' }, { v: 'bina', label: 'Perlu pembinaan (< 90%)' }], quick, 'sm');
    tbl.sort = tbl.sort && tbl.o.columns.some((c) => c.k === tbl.sort.k) ? tbl.sort : null;
    tbl.set(rows);
  }

  function lihatHari(r) {
    if (data.mode !== 'detail') return OAS.toast('Detail per siswa tersedia untuk rentang ≤ 35 hari.', 'info');
    const list = data.rows.filter((x) => x[0] === r.tanggal && (!r.kelas || x[2] === r.kelas) && (!f.kelas || x[2] === f.kelas));
    const grup = { T: [], I: [], S: [], D: [], A: [] };
    list.forEach((x) => { if (grup[x[5]]) grup[x[5]].push(x); });
    Modal.open({
      title: 'Rincian ' + F.tglPanjang(r.tanggal), subtitle: r.kelas || f.kelas || 'Semua kelas', icon: 'list', size: 'lg',
      body: Object.keys(grup).map((k) => `<div class="mt-12"><div class="row">${UI.status(k)}<b>${grup[k].length} siswa</b></div>${grup[k].length ? `<div class="row row-wrap mt-8" style="gap:6px">${grup[k].map((x) => { const s = App().siswaByNis.get(x[1]); return `<span class="pill" style="font-weight:600">${esc(s ? s.m : x[1])} <span class="muted">· ${esc(x[2])}${x[3] ? ' · ' + esc(x[3]) : ''}</span></span>`; }).join('')}</div>` : ''}</div>`).join('') + (r.tanggal < App().today() && r.A > (grup.A.length) ? `<p class="fs-12 muted mt-12">${r.A - grup.A.length} siswa lain tanpa catatan dihitung Alpa.</p>` : '')
    });
  }

  async function exportX() {
    const sheets = [{ name: 'Ringkasan Harian', rows: [['Tanggal', 'Hari', 'Total', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dispensasi', 'Alpa', '% Hadir']].concat(harian().map((p) => [p.tanggal, F.hari(p.tanggal), p.total, p.H, p.T, p.I, p.S, p.D, p.A, p.pct])) },
      { name: 'Per Kelas', rows: [['Tanggal', 'Kelas', 'Total', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dispensasi', 'Alpa', '% Hadir']].concat(perKelas().map((p) => [p.tanggal, p.kelas, p.total, p.H, p.T, p.I, p.S, p.D, p.A, p.pct])) }];
    if (data.mode === 'detail') sheets.push({ name: 'Detail Siswa', rows: [['Tanggal', 'NIS', 'Nama', 'Kelas', 'Jam Masuk', 'Jam Pulang', 'Status', 'Metode']].concat(detail().map((r) => [r.tanggal, r.nis, r.nama, r.kelas, r.jamMasuk, r.jamPulang, NM[r.status], r.metode])) });
    await exportXlsx(sheets, 'Rekap_Absensi_' + data.dari + '_sd_' + data.sampai + (f.kelas ? '_' + f.kelas : ''));
  }
  async function exportP(single) {
    const rows = single ? [single] : (view === 'kelas' ? perKelas() : harian());
    if (view === 'detail' && !single) {
      return exportPdf({ title: 'Detail Absensi Siswa', subtitle: App().set('NAMA_SEKOLAH') + ' · ' + F.tgl(data.dari) + ' – ' + F.tgl(data.sampai), head: ['Tanggal', 'NIS', 'Nama', 'Kelas', 'Masuk', 'Pulang', 'Status', 'Metode'], body: detail().map((r) => [r.tanggal, r.nis, r.nama, r.kelas, r.jamMasuk, r.jamPulang, NM[r.status], r.metode]), filename: 'Detail_Absensi_' + data.dari + '_' + data.sampai });
    }
    return exportPdf({ title: 'Rekap Absensi ' + (f.kelas || 'Seluruh Sekolah'), subtitle: App().set('NAMA_SEKOLAH') + ' · ' + F.tgl(data.dari) + ' – ' + F.tgl(data.sampai) + ' · ' + data.hariEfektif.length + ' hari efektif', head: ['Tanggal', 'Hari', 'Kelas', 'Total', 'Hadir', 'Terlambat', 'Izin/Sakit', 'Alpa', '% Hadir'], body: rows.map((p) => [p.tanggal, F.hari(p.tanggal), p.kelas || 'Agregat', p.total, p.H, p.T, p.izin, p.A, F.pct(p.pct)]), filename: 'Rekap_Absensi_' + (single ? single.tanggal : data.dari + '_' + data.sampai) });
  }

  function load(force) {
    UI.spinRefresh(el, true);
    $('#rk-sync', el).textContent = 'Memuat…';
    const key = 'rekap:' + f.dari + ':' + f.sampai + ':' + (f.kelas || '');
    return swr(key, 'rekap.get', { dari: f.dari, sampai: f.sampai, kelas: f.kelas, segar: !!force }, { force, maxAge: force ? 0 : 60000, onData: (d, m) => { data = d; render(); $('#rk-sync', el).textContent = (m.cached ? 'Tersimpan ' : 'Diperbarui ') + new Date(m.t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } })
      .finally(() => UI.spinRefresh(el, false));
  }

  function mount(root) {
    el = root;
    f = defaults();
    const sc = App().state.user.kelasBinaan || [];
    const kelasList = sc.length ? sc : App().kelasList();
    el.innerHTML = `<div class="page-head"><div class="ph-left"><div><div class="kicker">OAS · Laporan &amp; Analitik › <span style="color:var(--violet-dark)">Rekap Presensi</span></div><h1 class="page-title" style="text-transform:none;font-size:25px">Rekap &amp; Laporan Statistik Absensi <span class="tag t-hadir" style="vertical-align:middle;font-size:11.5px">Smt. ${esc(App().set('SEMESTER'))} ${esc(App().set('TAHUN_AJARAN'))}</span></h1><p class="page-sub">Agregasi kehadiran multi-kanal (QR, RFID, wajah, manual) per kelas dan rentang tanggal.</p></div></div>
      <div class="ph-right"><div class="card row" style="padding:10px 16px;gap:14px"><span class="row fs-12" style="gap:6px"><span class="live-dot"></span><span class="muted">Sinkronisasi:</span></span><b class="fs-13" id="rk-sync">-</b><span class="tag t-violet">${F.num(App().state.siswa.filter((s) => s.a).length)} terdaftar</span><button type="button" class="btn btn-primary ib round" data-act="refresh" aria-label="Segarkan">${ic('refresh')}</button></div></div></div>
      <div class="card"><div class="card-head"><div class="row"><div class="title-ic">${ic('sliders')}</div><h2 class="card-title">Parameter Filter Rekapitulasi</h2></div><span class="row row-wrap" id="rk-pre">${[['7', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['30', '30 hari']].map((x) => `<button type="button" class="btn btn-soft btn-sm" data-pre="${x[0]}">${x[1]}</button>`).join('')}</span></div>
        <div class="grid g-4"><div class="field"><label>Rentang tanggal</label><div class="row"><input type="date" class="inp" id="rk-a" value="${f.dari}" aria-label="Dari tanggal"><span class="muted">–</span><input type="date" class="inp" id="rk-b" value="${f.sampai}" aria-label="Sampai tanggal"></div></div>
          <div class="field"><label for="rk-k">Rombongan belajar / kelas</label><select class="sel" id="rk-k">${sc.length > 1 || !sc.length ? `<option value="">${sc.length ? 'Semua kelas binaan' : 'Semua kelas'}</option>` : ''}${UI.kelasOptions(kelasList, f.kelas)}</select></div>
          <div class="field"><label for="rk-s">Kategori presensi</label><select class="sel" id="rk-s"><option value="">Seluruh status</option>${Object.keys(NM).map((k) => `<option value="${k}">${NM[k]}</option>`).join('')}</select></div>
          <div class="field"><label for="rk-m">Metode verifikasi</label><select class="sel" id="rk-m"><option value="">Semua metode</option><option value="QR">QR / barcode</option><option value="RFID">Kartu RFID</option><option value="WAJAH">Wajah</option><option value="MANUAL">Manual</option><option value="SISTEM">Sistem (alpa/izin)</option></select></div></div>
        <div class="row mt-16" style="justify-content:space-between"><span class="fs-12 muted row" style="gap:6px">${ic('info', 'ic-sm')}Status & metode menyaring tabel Detail Siswa. Rentang > 35 hari ditampilkan sebagai agregat.</span><span class="row"><button type="button" class="btn btn-ghost" data-act="reset">${ic('undo')}Reset</button><button type="button" class="btn btn-primary" data-act="apply">${ic('filter')}Terapkan Filter</button></span></div></div>
      <div class="grid g-12 mt-16">
        <div class="card span-5 lg-full"><div class="card-head"><h2 class="card-title"><span class="live-dot" style="animation:none;background:var(--violet)"></span>Tren Kehadiran</h2>${UI.seg([{ v: 'harian', label: 'Harian' }, { v: 'mingguan', label: 'Mingguan' }], trenMode, 'sm')}</div><div id="rk-tren">${UI.sk(5)}</div></div>
        <div class="card span-4"><div class="card-head"><h2 class="card-title"><span class="live-dot" style="animation:none;background:var(--amber)"></span>Pola Keterlambatan</h2><span class="tag t-telat" id="rk-peak"></span></div><p class="card-sub" style="margin-top:-8px;margin-bottom:12px">Distribusi jam kedatangan terhadap batas terlambat</p><div id="rk-late">${UI.sk(5)}</div></div>
        <div class="card span-3"><div class="card-head"><h2 class="card-title"><span class="live-dot" style="animation:none;background:var(--teal-btn)"></span>Komposisi Presensi</h2></div><div id="rk-komp">${UI.sk(5)}</div></div></div>
      <div class="card flush mt-16"><div class="card-head pad"><div class="row row-wrap"><span id="rk-view"></span><span id="rk-quick"></span><div class="search-pill" style="min-height:36px;border:1px solid var(--violet-200)">${ic('search')}<input id="rk-q" type="search" placeholder="Cari nama / NIS" aria-label="Cari siswa"></div></div>
        <div class="row"><button type="button" class="btn btn-success" data-act="xlsx">${ic('sheet')}Unduh Excel (.xlsx)</button><button type="button" class="btn btn-teal" data-act="pdf">${ic('file')}Unduh PDF</button></div></div><div id="rk-tbl" class="mt-12"></div></div>`;
    tbl = new Table($('#rk-tbl', el), {
      key: 'key', size: 10, columns: [], empty: ['chart', 'Tidak ada data', 'Ubah rentang tanggal atau filter.'],
      onAction: (act, r) => { if (act === 'lihat') lihatHari(r); if (act === 'cetak') exportP(r); }
    });
    UI.bindSeg(el, (v, b) => {
      if (b.closest('#rk-view')) { view = v; render(); }
      else if (b.closest('#rk-quick')) { quick = v; renderTable(); }
      else { trenMode = v; render(); }
    });
    $('#rk-q', el).addEventListener('input', debounce((e) => { q = e.target.value; renderTable(); }, 150));
    el.addEventListener('click', (e) => {
      const p = e.target.closest('[data-pre]');
      if (p) {
        const t = App().today();
        let a = t, b = t;
        if (p.dataset.pre === '7') a = OAS.addDays(t, -6);
        if (p.dataset.pre === '30') a = OAS.addDays(t, -29);
        if (p.dataset.pre === 'bulan') a = t.slice(0, 8) + '01';
        if (p.dataset.pre === 'lalu') { const d = new Date(t.slice(0, 8) + '01T00:00:00Z'); d.setUTCDate(0); b = d.toISOString().slice(0, 10); a = b.slice(0, 8) + '01'; }
        $('#rk-a', el).value = a; $('#rk-b', el).value = b;
        apply();
        return;
      }
      const a = e.target.closest('[data-act]');
      if (!a || a.closest('.tbl')) return;
      if (a.dataset.act === 'apply') apply();
      if (a.dataset.act === 'reset') { f = defaults(); $('#rk-a', el).value = f.dari; $('#rk-b', el).value = f.sampai; $('#rk-k', el).value = f.kelas; $('#rk-s', el).value = ''; $('#rk-m', el).value = ''; load(); }
      if (a.dataset.act === 'refresh') load(true);
      if (a.dataset.act === 'xlsx' && data) exportX();
      if (a.dataset.act === 'pdf' && data) exportP();
    });
  }
  function apply() {
    const a = $('#rk-a', el).value, b = $('#rk-b', el).value;
    if (!a || !b || b < a) return OAS.toast('Rentang tanggal tidak valid.', 'warn');
    const ub = { dari: a, sampai: b, kelas: $('#rk-k', el).value, status: $('#rk-s', el).value, metode: $('#rk-m', el).value };
    const ganti = ub.dari !== f.dari || ub.sampai !== f.sampai || ub.kelas !== f.kelas;
    f = ub;
    if ((f.status || f.metode) && view !== 'detail') view = 'detail';
    if (ganti || !data) load(); else render();
  }

  OAS.App.page('rekap', { mount, show() { if (!data) load(); } });
})();
