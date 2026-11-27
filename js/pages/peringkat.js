/* OAS · Peringkat Kedisiplinan (F-21) — kelas / siswa / angkatan, baris dapat dibuka. */
(function () {
  'use strict';
  const { $, esc, ic, F, UI, swr, Table, exportXlsx, debounce } = OAS;
  const App = () => OAS.App;
  let el, tbl, data = null, tab = 'kelas', bulan = '', kelasF = '', q = '';

  const kat = (s) => s >= 97 ? ['Sangat Baik', 'var(--green)', 'var(--green-ink)'] : s >= 95 ? ['Disiplin Tinggi', 'var(--teal)', 'var(--teal-ink)'] : s >= 90 ? ['Cukup Baik', '#7DD3A0', 'var(--green-ink)'] : s >= 80 ? ['Perlu Peningkatan', 'var(--amber)', 'var(--amber-ink)'] : ['Perlu Pembinaan', 'var(--red)', 'var(--red-ink)'];
  const skorBar = (s) => { const k = kat(s); return `<div class="skor-bar"><div class="row"><span style="color:${k[2]}">${F.pct(s)}</span><span class="fs-12" style="color:var(--muted);font-weight:700">${k[0]}</span></div><div class="bar"><i style="width:${Math.min(100, s)}%;background:${k[1]}"></i></div></div>`; };
  const rank = (i) => `<span class="rank-badge ${i < 3 ? 'rb-' + (i + 1) : ''}">${i + 1}</span>`;

  function bulanOpts() {
    const t = App().today();
    let y = +t.slice(0, 4), m = +t.slice(5, 7);
    const out = [];
    for (let i = 0; i < 12; i++) { out.push(y + '-' + String(m).padStart(2, '0')); m--; if (!m) { m = 12; y--; } }
    return out;
  }

  function list() {
    if (!data) return [];
    if (tab === 'kelas') return data.kelas.map((x, i) => Object.assign({ _k: x.kelas, _i: i }, x));
    if (tab === 'angkatan') return data.angkatan.map((x, i) => Object.assign({ _k: x.tingkat, _i: i }, x));
    const qq = q.toLowerCase();
    return data.siswa.map((x, i) => Object.assign({ _k: x.n, _i: i }, x)).filter((x) => (!kelasF || x.k === kelasF) && (!qq || x.m.toLowerCase().indexOf(qq) > -1 || x.n.indexOf(qq) > -1));
  }

  function podium() {
    const L = list().slice(0, 3);
    if (!L.length) { $('#pr-pod', el).innerHTML = ''; return; }
    const card = (x, i) => {
      if (!x) return '<div></div>';
      const nama = tab === 'kelas' ? 'Kelas ' + x.kelas : tab === 'angkatan' ? 'Angkatan ' + x.tingkat : x.m;
      const sub = tab === 'kelas' ? 'Wali: ' + (x.namaWali || '-') : tab === 'angkatan' ? x.kelas + ' rombel' : x.k + ' · NIS ' + x.n;
      const third = tab === 'siswa' ? ['Alpa', x.A + ' hari'] : ['Total siswa', F.num(x.jumlah)];
      const medal = [`<span class="medal m-1">${ic('trophy', 'ic-sm')}JUARA 1 TELADAN DISIPLIN</span>`, `<span class="medal m-2">${ic('medal', 'ic-sm')}PERINGKAT #2</span>`, `<span class="medal m-3">${ic('award', 'ic-sm')}PERINGKAT #3</span>`][i];
      return `<div class="card pod ${i === 0 ? 'first' : ''}"><div class="top"><div class="row" style="justify-content:space-between">${medal}<span class="fs-12 muted">${tab === 'kelas' ? 'Tingkat ' + esc(x.tingkat) : ''}</span></div><h3>${esc(nama)}</h3><div class="muted fs-13">${esc(sub)}</div>
        ${i === 0 ? `<div class="row mt-16" style="background:var(--green-bg);border-radius:14px;padding:10px 12px;gap:12px">${OAS.Charts.ring(x.skor, '#15803D', 'Skor')}<div><b style="color:var(--green-ink)">Skor disiplin tertinggi</b><div class="fs-12 muted">${F.num(x.H + x.T)} scan hadir · ${x.T} terlambat</div></div></div>` : ''}</div>
        <div class="stats"><div><small>Kehadiran</small><b>${F.pct(x.hadirPct)}</b></div><div><small>Tepat waktu</small><b style="color:var(--green-ink)">${F.pct(x.tepatPct)}</b></div><div><small>${third[0]}</small><b>${esc(third[1])}</b></div></div></div>`;
    };
    $('#pr-pod', el).innerHTML = `<div class="podium">${card(L[1], 1)}${card(L[0], 0)}${card(L[2], 2)}</div>`;
  }

  function cols() {
    if (tab === 'siswa') return [
      { k: '_i', label: 'No', r: (x) => rank(x._i) },
      { k: 'm', label: 'Nama Siswa', r: (x) => `<div class="cell-user">${UI.avatar(x.m)}<div><div class="nm">${esc(x.m)}</div><div class="sub">NIS ${esc(x.n)}</div></div></div>` },
      { k: 'k', label: 'Kelas', r: (x) => UI.kelas(x.k) },
      { k: 'H', label: 'H / T', td: 'num', th: 'num', r: (x) => `<span class="tag t-hadir">${x.H}</span> <span class="tag t-telat">${x.T}</span>` },
      { k: 'I', label: 'Izin/Sakit', td: 'num', th: 'num', r: (x) => x.I + x.S + x.D },
      { k: 'A', label: 'Alpa', td: 'num', th: 'num', r: (x) => `<b style="color:${x.A ? 'var(--red-ink)' : 'var(--muted)'}">${x.A}</b>` },
      { k: 'hadirPct', label: 'Kehadiran', td: 'num', th: 'num', r: (x) => F.pct(x.hadirPct) },
      { k: 'skor', label: 'Skor Disiplin', r: (x) => skorBar(x.skor) }
    ];
    return [
      { k: '_i', label: 'No', r: (x) => rank(x._i) },
      { k: '_k', label: tab === 'kelas' ? 'Nama Kelas / Wali Kelas' : 'Angkatan', r: (x) => `<div class="row gap-12"><span class="title-ic" style="width:40px;height:40px;${x._i === 0 ? 'background:var(--amber-bg);color:var(--amber-ink)' : ''}">${ic(x._i === 0 ? 'trophy' : 'school')}</span><div><b style="color:inherit;font-size:14.5px">${esc(tab === 'kelas' ? x.kelas : 'Tingkat ' + x.tingkat)}</b><div class="fs-12 muted">${tab === 'kelas' ? 'Wali: ' + esc(x.namaWali || '-') : x.kelas + ' rombel'}</div></div></div>` },
      tab === 'kelas' ? { k: 'tingkat', label: 'Tingkat', r: (x) => UI.kelas('Kelas ' + x.tingkat) } : { k: 'kelas', label: 'Rombel', td: 'num', th: 'num' },
      { k: 'jumlah', label: 'Jumlah Siswa', td: 'num', th: 'num', r: (x) => `<b>${x.jumlah}</b> siswa` },
      { k: 'H', label: 'Total Hadir', td: 'num', th: 'num', r: (x) => `<b>${F.num(x.H + x.T)}</b><div class="fs-12 muted">scan hadir</div>` },
      { k: 'skor', label: 'Persentase Disiplin', r: (x) => skorBar(x.skor) },
      { k: 'act', label: 'Aksi Detail', th: 'act', td: 'act', r: (x) => `<span class="acts"><button type="button" class="btn btn-white ib" data-act="expand" aria-label="Buka rincian siswa" title="Rincian siswa">${ic(tbl.open === String(x._k) ? 'chevron-up' : 'chevron-down')}</button>${tab === 'kelas' ? `<button type="button" class="btn btn-teal ib" data-act="buka" aria-label="Buka kelas ${esc(x.kelas)}" title="Profil & matriks kelas">${ic('eye')}</button>` : ''}</span>` }
    ];
  }

  function expand(x) {
    const ang = tab === 'angkatan';
    const sis = data.siswa.filter((s) => (ang ? (data.kelas.find((k) => k.kelas === s.k) || {}).tingkat === x.tingkat : s.k === x.kelas));
    const top = sis.slice(0, 3), bawah = sis.slice(-3).reverse().filter((s) => top.indexOf(s) < 0 && s.skor < 95);
    const kartu = (s, warn) => `<div class="card row" style="padding:10px 12px;gap:10px;box-shadow:none;border:1px solid var(--violet-200)">${UI.avatar(s.m)}<div class="grow" style="min-width:0"><b class="trunc" style="display:block">${esc(s.m)}</b><span class="fs-12 muted">${ang ? esc(s.k) + ' · ' : ''}NIS ${esc(s.n)}</span></div><div class="tr"><span class="tag ${warn ? 't-telat' : 't-hadir'}">${F.pct(s.hadirPct)} hadir</span><div class="fs-12 mt-8" style="color:${s.T ? 'var(--amber-ink)' : 'var(--muted)'}">${s.T} terlambat · ${s.A} alpa</div></div></div>`;
    return `<div class="row" style="justify-content:space-between"><b class="row" style="color:var(--violet-dark)">${ic('users')}DISTRIBUSI KEDISIPLINAN INDIVIDU — ${esc(ang ? 'TINGKAT ' + x.tingkat : x.kelas)}</b><span class="fs-12 muted">3 teratas${bawah.length ? ' & perlu perhatian' : ''}</span></div>
      <div class="grid g-3 mt-12">${top.map((s) => kartu(s)).join('')}</div>${bawah.length ? `<div class="lbl mt-12" style="color:var(--amber-ink)">Perlu perhatian</div><div class="grid g-3 mt-8">${bawah.map((s) => kartu(s, true)).join('')}</div>` : ''}
      ${!ang ? `<div class="tr mt-12"><a href="#/kelas?k=${encodeURIComponent(x.kelas)}" class="fw-8">Lihat semua ${sis.length} siswa ${esc(x.kelas)} ${ic('arrow-right', 'ic-sm')}</a></div>` : ''}`;
  }

  function render() {
    if (!data) return;
    $('#pr-info', el).innerHTML = `${ic('calendar', 'ic-sm')}${esc(F.bulan(data.bulan))} · ${data.hariEfektif} hari efektif${data.sampai < data.dari ? '' : ' (s.d. ' + esc(F.tglPendek(data.sampai)) + ')'}`;
    $('#pr-ttl', el).textContent = tab === 'kelas' ? 'Tabel Klasemen Kelas' : tab === 'siswa' ? 'Tabel Klasemen Siswa' : 'Tabel Klasemen Angkatan';
    $('#pr-cnt', el).textContent = (tab === 'kelas' ? data.kelas.length + ' kelas' : tab === 'siswa' ? data.siswa.length + ' siswa' : data.angkatan.length + ' angkatan') + ' terdaftar';
    $('#pr-sf', el).hidden = tab !== 'siswa';
    podium();
    tbl.o.columns = cols();
    tbl.o.expand = tab === 'siswa' ? null : expand;
    tbl.o.rowClass = null;
    tbl.o.unit = tab === 'siswa' ? 'siswa' : tab === 'kelas' ? 'kelas' : 'angkatan';
    tbl.set(list(), true);
  }

  function load(force) {
    UI.spinRefresh(el, true);
    return swr('peringkat:' + bulan, 'peringkat.get', { bulan, segar: !!force }, { force, maxAge: force ? 0 : 120000, onData: (d) => { data = d; render(); } }).finally(() => UI.spinRefresh(el, false));
  }

  function mount(root) {
    el = root;
    bulan = App().today().slice(0, 7);
    el.innerHTML = `<div class="page-head"><div class="ph-left"><div><div class="kicker">OAS · Akademik T.A. ${esc(App().set('TAHUN_AJARAN'))} <span class="live">Sinkronisasi otomatis</span></div><h1 class="page-title" style="font-size:30px">Peringkat Kedisiplinan</h1></div><div class="ph-actions"><button type="button" class="btn btn-primary fab" data-act="refresh" aria-label="Segarkan">${ic('refresh')}</button></div></div>
      <div class="ph-right" style="flex-direction:column;align-items:flex-end">${UI.seg([{ v: 'kelas', label: 'Peringkat Kelas' }, { v: 'siswa', label: 'Peringkat Siswa' }, { v: 'angkatan', label: 'Peringkat Angkatan' }], tab)}
        <label class="pill">${ic('calendar', 'ic-sm')}<span class="sr-only">Bulan</span><select id="pr-bln" style="border:0;background:transparent;font-weight:800;color:var(--ink-strong);cursor:pointer">${bulanOpts().map((b) => `<option value="${b}">${F.bulan(b)}</option>`).join('')}</select></label></div></div>
      <div id="pr-pod">${UI.sk(4)}</div>
      <div class="card flush mt-24"><div class="card-head pad"><div class="row row-wrap"><h2 class="card-title" id="pr-ttl">Tabel Klasemen</h2><span class="tag t-violet" id="pr-cnt"></span><span class="fs-12 muted row" id="pr-info" style="gap:4px"></span></div>
        <div class="row row-wrap"><span id="pr-sf" class="row row-wrap" hidden><select class="sel sel-pill" id="pr-k" aria-label="Filter kelas" style="box-shadow:none;border:1px solid var(--violet-200)">${UI.kelasOptions(App().kelasList(), '', 'Semua kelas')}</select><div class="search-pill" style="min-height:38px;border:1px solid var(--violet-200)">${ic('search')}<input id="pr-q" type="search" placeholder="Cari siswa" aria-label="Cari siswa"></div></span>
        <button type="button" class="btn btn-soft btn-sm" data-act="unduh">${ic('download')}Unduh rekap</button></div></div><div id="pr-tbl" class="mt-12"></div>
        <p class="fs-12 muted" style="padding:0 18px 14px;margin:0">${ic('info', 'ic-sm')} Skor disiplin = (Hadir + ½ Terlambat) ÷ (hari efektif − izin/sakit/dispensasi sah) × 100. Hari sekolah tanpa catatan dihitung Alpa.</p></div>`;
    tbl = new Table($('#pr-tbl', el), {
      key: '_k', size: 10, columns: [], empty: ['trophy', 'Belum ada data peringkat', 'Data muncul setelah ada hari efektif di bulan ini.'],
      onAction: (act, x) => { if (act === 'buka') App().go('kelas', { k: x.kelas }); }
    });
    UI.bindSeg(el, (v) => { tab = v; tbl.open = null; render(); });
    $('#pr-bln', el).onchange = (e) => { bulan = e.target.value; data = null; $('#pr-pod', el).innerHTML = UI.sk(4); load(); };
    $('#pr-k', el).onchange = (e) => { kelasF = e.target.value; render(); };
    $('#pr-q', el).addEventListener('input', debounce((e) => { q = e.target.value; render(); }, 150));
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a || a.closest('.tbl')) return;
      if (a.dataset.act === 'refresh') load(true);
      if (a.dataset.act === 'unduh' && data) exportXlsx([
        { name: 'Kelas', rows: [['Peringkat', 'Kelas', 'Tingkat', 'Wali', 'Siswa', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dispensasi', 'Alpa', '% Hadir', '% Tepat', 'Skor']].concat(data.kelas.map((x, i) => [i + 1, x.kelas, x.tingkat, x.namaWali, x.jumlah, x.H, x.T, x.I, x.S, x.D, x.A, x.hadirPct, x.tepatPct, x.skor])) },
        { name: 'Siswa', rows: [['Peringkat', 'NIS', 'Nama', 'Kelas', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dispensasi', 'Alpa', '% Hadir', '% Tepat', 'Skor']].concat(data.siswa.map((x, i) => [i + 1, x.n, x.m, x.k, x.H, x.T, x.I, x.S, x.D, x.A, x.hadirPct, x.tepatPct, x.skor])) },
        { name: 'Angkatan', rows: [['Peringkat', 'Tingkat', 'Rombel', 'Siswa', 'Hadir', 'Terlambat', 'Alpa', '% Hadir', 'Skor']].concat(data.angkatan.map((x, i) => [i + 1, x.tingkat, x.kelas, x.jumlah, x.H, x.T, x.A, x.hadirPct, x.skor])) }
      ], 'Peringkat_Disiplin_' + data.bulan);
    });
  }

  OAS.App.page('peringkat', { mount, show() { if (!data) load(); else load(false); } });
})();
