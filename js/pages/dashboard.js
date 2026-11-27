/* OAS · Dashboard harian (F-18, F-19) — mengikuti layar referensi "Dashboard Kehadiran". */
(function () {
  'use strict';
  const { $, esc, ic, F, UI, swr, poller, Charts, Modal, Api } = OAS;
  const App = () => OAS.App;
  let el, tgl, data, poll, semuaKelas = false;

  function dateTabs() {
    const t = App().today();
    const kem = OAS.addDays(t, -1), lusa = OAS.addDays(t, -2);
    const items = [{ v: t, label: 'Hari Ini (' + F.tglPendek(t) + ')' }, { v: kem, label: 'Kemarin' }, { v: lusa, label: F.tglPendek(lusa) }];
    if ([t, kem, lusa].indexOf(tgl) < 0) items.push({ v: tgl, label: F.tglPendek(tgl) });
    return `<div class="row">${UI.seg(items, tgl)}<label class="btn btn-white ib round" title="Pilih tanggal" style="position:relative">${ic('calendar')}<input type="date" id="db-date" max="${t}" value="${tgl}" aria-label="Pilih tanggal" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>`;
  }

  function mount(root) {
    el = root;
    tgl = App().today();
    el.innerHTML = `<div id="db-head"></div>
      <div class="grid g-5 kpis" id="db-kpi">${Array.from({ length: 5 }, () => `<div class="card kpi">${UI.sk(3)}</div>`).join('')}</div>
      <div class="grid g-12 mt-16" id="db-charts">
        <div class="card span-5 lg-full"><div class="card-head"><div><h2 class="card-title">Tren Kehadiran Mingguan</h2><p class="card-sub" id="db-tren-sub">5 hari sekolah terakhir</p></div><span class="tag t-violet" id="db-week"></span></div><div id="db-tren">${UI.sk(4)}</div></div>
        <div class="card span-4"><div class="card-head"><div><h2 class="card-title">Statistik Jenjang</h2><p class="card-sub">Distribusi per tingkat kelas (%)</p></div>${Charts.legend([{ color: Charts.C.H, label: 'Hadir' }, { color: Charts.C.T, label: 'Telat' }, { color: Charts.C.A, label: 'Alpa' }])}</div><div id="db-jen">${UI.sk(4)}</div></div>
        <div class="card span-3"><div class="card-head mb-0"><div><h2 class="card-title">Komposisi Status</h2><p class="card-sub" id="db-komp-sub">Distribusi kehadiran</p></div></div><div id="db-komp">${UI.sk(4)}</div></div>
      </div>
      <div class="grid g-12" style="align-items:start">
        <div class="span-8"><div class="section-title"><div><h2>Sesi Kelas &amp; Pemantauan Langsung</h2><p id="db-sesi-sub">Pintu masuk &amp; verifikasi sesi pagi</p></div><button type="button" class="btn btn-ghost btn-sm" id="db-allk">${ic('arrow-right')}<span>Lihat semua kelas</span></button></div><div class="grid g-3" id="db-kelas"></div></div>
        <div class="span-4"><div class="section-title"><div><h2 style="font-size:16px">Umpan Presensi</h2></div></div>
          <div class="card"><div class="card-head" style="border-bottom:1px solid var(--violet-100);padding-bottom:10px"><div class="row"><span class="live-dot"></span><h3 class="card-title" style="font-size:14.5px">Umpan Presensi Langsung</h3></div><span class="tag t-violet">Gate Monitor</span></div><div class="feed" id="db-feed">${UI.sk(5)}</div>
          <div class="cls-foot mt-12"><span id="db-feed-n"></span>${App().can(['ADMIN', 'PIKET']) ? `<a href="#/scan" class="fw-8">Buka Layar Scan ${ic('arrow-right', 'ic-sm')}</a>` : ''}</div></div></div>
      </div>`;
    renderHead();
    el.addEventListener('click', onClick);
    el.addEventListener('change', (e) => { if (e.target.id === 'db-date' && e.target.value) setTgl(e.target.value); });
    UI.bindSeg(el, (v, b) => { if (b.closest('#db-head')) setTgl(v); });
    poll = poller(() => load(false), 20000, 60000);
  }

  function renderHead() {
    $('#db-head', el).innerHTML = UI.pageHead({ kicker: 'Sistem Pemantauan Terpadu', title: 'Dashboard Kehadiran', add: App().can(['ADMIN', 'PIKET']) ? 'Input presensi manual' : '', right: dateTabs() });
  }
  function setTgl(v) { tgl = v; renderHead(); data = null; load(true); if (tgl === App().today()) poll.start(); else poll.stop(); }

  function onClick(e) {
    const a = e.target.closest('[data-act]');
    if (!a) {
      if (e.target.closest('#db-allk')) { semuaKelas = !semuaKelas; if (data) renderKelas(data); }
      return;
    }
    const act = a.dataset.act;
    if (act === 'add') App().manualDialog(null, () => load(true));
    if (act === 'refresh') load(true);
    if (act === 'kls-siswa') daftarKelas(a.dataset.k);
    if (act === 'kls-buka') App().go('kelas', { k: a.dataset.k });
  }

  function load(force) {
    UI.spinRefresh(el, true);
    return swr('dash:' + tgl, 'dash.get', { tanggal: tgl }, { force, maxAge: force ? 0 : 10000, onData: (d) => { data = d; render(d); } })
      .finally(() => UI.spinRefresh(el, false));
  }

  function kpiCard(label, val, unit, note, noteCls, noteIc, pct, color) {
    return `<div class="card kpi"><div class="stack" style="gap:0;min-width:0"><span class="kpi-label">${esc(label)}</span><div class="kpi-val"><b>${F.num(val)}</b><span>${esc(unit)}</span></div><span class="kpi-note" style="color:${noteCls}">${ic(noteIc, 'ic-sm')}${esc(note)}</span></div>${Charts.ring(pct, color, label)}</div>`;
  }

  function render(d) {
    const k = d.kpi, tot = k.total || 0;
    const izin = k.I + k.S + k.D;
    const tanpa = d.lewatAlpa ? k.A + k.belum : k.A;
    const belumLabel = d.lewatAlpa ? 'Tanpa Keterangan' : 'Belum Hadir';
    const belumVal = d.lewatAlpa ? tanpa : k.belum + k.A;
    const pct = (n) => (tot ? (n * 100) / tot : 0);
    $('#db-kpi', el).innerHTML =
      kpiCard('Siswa Hadir', k.H, 'Siswa', F.pct(pct(k.H + k.T)) + ' tingkat hadir', 'var(--green-ink)', 'trending-up', pct(k.H), Charts.C.H) +
      kpiCard('Terlambat', k.T, 'Siswa', 'Batas ' + (d.jadwal ? d.jadwal.batas : '-'), 'var(--amber-ink)', 'clock', pct(k.T), Charts.C.T) +
      kpiCard('Izin / Sakit', izin, 'Siswa', F.pct(pct(izin)) + ' tercatat sah', 'var(--teal-ink)', 'badge-check', pct(izin), Charts.C.I) +
      kpiCard(belumLabel, belumVal, 'Siswa', d.lewatAlpa ? F.pct(pct(tanpa)) + ' perlu tindak lanjut' : 'Alpa ditandai pukul ' + String(d.jamAlpa).padStart(2, '0') + ':00', 'var(--red-ink)', 'alert', pct(belumVal), Charts.C.A) +
      kpiCard('Total Terdaftar', tot, 'Siswa', d.kelas.length + ' rombel aktif', 'var(--violet-dark)', 'check-circle', 100, Charts.C.violet);

    if (!d.hariSekolah) $('#db-kpi', el).insertAdjacentHTML('afterbegin', `<div class="note note-violet" style="grid-column:1/-1">${ic('calendar')}<span><b>${esc(F.tglPanjang(d.tanggal))}</b> bukan hari sekolah (libur/akhir pekan) menurut Jadwal & Pengaturan.</span></div>`);

    // Tren
    const best = d.tren.reduce((m, x, i) => (x.pct > (d.tren[m] || { pct: -1 }).pct ? i : m), 0);
    $('#db-tren', el).innerHTML = Charts.area(d.tren.map((x, i) => ({ label: x.hari.slice(0, 3).toUpperCase(), sub: F.pct(x.pct), value: x.pct, hl: i === best, tip: F.pct(x.pct) + ' · ' + F.tgl(x.tanggal) })), { h: 150, aria: 'Tren persentase kehadiran 5 hari sekolah' });
    $('#db-week', el).textContent = d.tren.length ? F.tglPendek(d.tren[0].tanggal) + ' – ' + F.tglPendek(d.tren[d.tren.length - 1].tanggal) : '';
    $('#db-tren-sub', el).textContent = 'Senin–Jumat · persentase hadir + terlambat';

    // Jenjang
    const jen = d.jenjang;
    $('#db-jen', el).innerHTML = jen.length ? Charts.bars(jen.map((g) => ({
      label: 'Kelas ' + g.tingkat, vals: [
        { v: g.total ? (g.H * 100) / g.total : 0, color: Charts.C.H, label: 'Hadir', tip: F.pct(g.total ? (g.H * 100) / g.total : 0) },
        { v: g.total ? (g.T * 100) / g.total : 0, color: Charts.C.T, label: 'Terlambat', tip: F.pct(g.total ? (g.T * 100) / g.total : 0) },
        { v: g.total ? ((g.A + (d.lewatAlpa ? g.belum : 0)) * 100) / g.total : 0, color: Charts.C.A, label: 'Alpa', tip: F.num(g.A) }
      ]
    })), { max: 100, h: 150 }) + (() => { const top = jen.slice().sort((a, b) => b.pct - a.pct)[0]; return top ? `<div class="chart-x" style="justify-content:center">Tingkat partisipasi tertinggi: <b style="color:var(--ink-strong);margin-left:4px">Kelas ${esc(top.tingkat)} (${F.pct(top.pct)})</b></div>` : ''; })() : UI.empty('chart', 'Belum ada kelas');

    // Komposisi
    $('#db-komp', el).innerHTML = Charts.donut([
      { v: k.H, color: Charts.C.H, label: 'Hadir' }, { v: k.T, color: Charts.C.T, label: 'Terlambat' },
      { v: izin, color: Charts.C.I, label: 'Izin/Sakit' }, { v: k.A + (d.lewatAlpa ? k.belum : 0), color: Charts.C.A, label: 'Alpa' }
    ], F.num(tot), 'Peserta') + `<div class="legend" style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;border-top:1px solid var(--violet-100);padding-top:10px">
      <span><i style="background:${Charts.C.H}"></i>Hadir (${k.H})</span><span><i style="background:${Charts.C.T}"></i>Telat (${k.T})</span><span><i style="background:${Charts.C.I}"></i>Izin (${izin})</span><span><i style="background:${Charts.C.A}"></i>${d.lewatAlpa ? 'Alpa' : 'Belum'} (${d.lewatAlpa ? tanpa : k.belum + k.A})</span></div>`;
    $('#db-komp-sub', el).textContent = F.tglPanjang(d.tanggal);

    renderKelas(d);
    renderFeed(d.feed);
  }

  function renderKelas(d) {
    const list = semuaKelas ? d.kelas : d.kelas.slice(0, 6);
    $('#db-sesi-sub', el).textContent = (d.jadwal ? 'Jam masuk ' + d.jadwal.masuk + ' · batas ' + d.jadwal.batas + ' WIB' : '') + ' · ' + d.kelas.length + ' kelas';
    $('#db-allk span', el).textContent = semuaKelas ? 'Ringkas' : 'Lihat semua ' + d.kelas.length + ' kelas';
    $('#db-allk', el).hidden = d.kelas.length <= 6;
    $('#db-kelas', el).innerHTML = list.length ? list.map((k, i) => `<div class="card cls-card">
      <div class="row" style="justify-content:space-between"><span class="fs-12 muted row" style="gap:4px">${ic('clock', 'ic-sm')}${esc(d.jadwal ? d.jadwal.masuk + ' – ' + d.jadwal.batas : '')} WIB</span><span class="live-dot" title="Sesi terbuka"></span></div>
      <span class="cls-pill cp-${i % 4}">${esc(k.kelas)}${k.ruang ? ' · ' + esc(String(k.ruang).split(/\s+[-–]\s+/)[0]) : ''}</span>
      <div class="mini-stats"><div><span>Hadir</span><b style="color:var(--green-ink)">${k.H}</b></div><div><span>Telat</span><b style="color:var(--amber-ink)">${k.T}</b></div><div><span>${d.lewatAlpa ? 'Alpa' : 'Belum'}</span><b style="color:${(d.lewatAlpa ? k.A + k.belum : k.belum) ? 'var(--red-ink)' : 'var(--muted)'}">${d.lewatAlpa ? k.A + k.belum : k.belum}</b></div></div>
      <div class="bar" title="${F.pct(k.pct)} hadir"><i style="width:${k.pct}%;background:var(--green)"></i></div>
      <div class="cls-foot"><span class="trunc">Wali: ${esc(k.namaWali || '-')}</span><span class="acts"><button type="button" class="btn btn-teal ib" data-act="kls-siswa" data-k="${esc(k.kelas)}" aria-label="Daftar siswa ${esc(k.kelas)}" title="Daftar siswa">${ic('users')}</button><button type="button" class="btn btn-primary ib" data-act="kls-buka" data-k="${esc(k.kelas)}" aria-label="Profil & jadwal ${esc(k.kelas)}" title="Profil & jadwal kelas">${ic('sliders')}</button></span></div></div>`).join('') : `<div class="card" style="grid-column:1/-1">${UI.empty('book', 'Belum ada kelas', 'Tambahkan siswa atau kelas terlebih dahulu.')}</div>`;
  }

  function renderFeed(feed) {
    $('#db-feed', el).innerHTML = feed.length ? feed.slice(0, 8).map((f) => `<div class="feed-item">${UI.avatar(f.nama)}<div class="grow" style="min-width:0"><b class="trunc" style="display:block;font-size:13px;color:var(--ink-strong)">${esc(f.nama)}</b><span class="fs-12 muted trunc" style="display:block">NIS ${esc(f.nis)} · ${esc(f.kelas)}</span></div><div class="meta"><span class="jam">${esc(f.jam)}</span>${f.jenis === 'PULANG' ? UI.status('Pulang') : UI.metode(f.metode)}</div></div>`).join('') : UI.empty('scan', 'Belum ada scan', 'Data muncul otomatis saat siswa melakukan presensi.');
    $('#db-feed-n', el).textContent = data ? F.num(data.kpi.H + data.kpi.T) + ' siswa sudah scan' : '';
  }

  /** Modal daftar siswa satu kelas beserta status hari terpilih. */
  function daftarKelas(kelas) {
    const siswa = App().state.siswa.filter((s) => s.k === kelas && s.a).sort((a, b) => a.m.localeCompare(b.m));
    const m = Modal.open({ title: 'Daftar Siswa ' + kelas, subtitle: F.tglPanjang(tgl), icon: 'users', size: 'lg', body: `<div id="dk">${UI.sk(6)}</div>` });
    Api.read('scan.feed', { tanggal: tgl, kelas, semua: true, limit: 200 }).then((d) => {
      const map = {};
      d.items.forEach((x) => { map[x.nis] = x; });
      const rows = siswa.map((s) => ({ s, r: map[s.n] }));
      const bisaKoreksi = App().can(['ADMIN', 'PIKET']) && (tgl === App().today() || App().can(['ADMIN']));
      $('#dk', m.el).innerHTML = `<div class="tbl-wrap"><table class="tbl inner"><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>Masuk</th><th>Pulang</th><th>Metode</th>${bisaKoreksi ? '<th class="act">Aksi</th>' : ''}</tr></thead><tbody>${rows.map((x, i) => `<tr><td class="mono">${i + 1}</td><td><div class="cell-user" style="min-width:160px">${UI.avatar(x.s.m, 'sm')}<div><div class="nm">${esc(x.s.m)}</div><div class="sub">NIS ${esc(x.s.n)}</div></div></div></td><td>${x.r ? UI.status(x.r.status) : UI.status('Belum')}</td><td class="mono">${x.r ? F.jam(x.r.jamMasuk) : '-'}</td><td class="mono">${x.r ? F.jam(x.r.jamPulang) : '-'}</td><td>${x.r && x.r.metode ? UI.metode(x.r.metode) : '-'}</td>${bisaKoreksi ? `<td class="act"><button type="button" class="btn btn-success ib" data-n="${esc(x.s.n)}" aria-label="Koreksi ${esc(x.s.m)}">${ic('edit')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
      m.el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        const x = rows.find((y) => y.s.n === b.dataset.n);
        App().koreksiDialog(Object.assign({ nis: x.s.n, nama: x.s.m, kelas: x.s.k }, x.r || {}), tgl, () => { m.close(); load(true); });
      });
    }).catch((e) => { $('#dk', m.el).innerHTML = `<div class="note note-err">${ic('alert')}${esc(e.message)}</div>`; });
  }

  OAS.App.page('dashboard', {
    mount,
    show() { if (tgl !== App().today() && !data) tgl = App().today(); load(false); if (tgl === App().today()) poll.start(); },
    hide() { poll.stop(); }
  });
})();
