/* OAS · Kelas & Jadwal — profil kelas, jadwal operasional, matriks presensi bulanan. */
(function () {
  'use strict';
  const { $, esc, ic, h, F, UI, Api, swr, toast, Modal, confirmDlg, Table, exportXlsx, exportPdf } = OAS;
  const App = () => OAS.App;
  let el, kelas = '', bulan = '', mx = null, tblK;

  const kelasMeta = () => (App().state.kelas || []).find((k) => k.kelas === kelas) || null;

  function bulanOpts() {
    const t = App().today();
    let y = +t.slice(0, 4), m = +t.slice(5, 7);
    const out = [];
    for (let i = 0; i < 12; i++) { out.push(y + '-' + String(m).padStart(2, '0')); m--; if (!m) { m = 12; y--; } }
    return out;
  }

  function renderHead() {
    const list = App().kelasList();
    $('#kl-head', el).innerHTML = UI.pageHead({
      kicker: `<span class="tag t-violet">Modul Akademik</span> <span style="color:var(--violet-dark);text-transform:none;letter-spacing:0">Tahun Ajaran ${esc(App().set('TAHUN_AJARAN'))}</span>`,
      title: 'Profil Kelas & Jadwal', add: App().can(['ADMIN']) ? 'Tambah kelas baru' : '',
      right: `${list.length <= 6 ? UI.seg(list.map((k) => ({ v: k, label: k })), kelas, 'sm') : ''}<select class="sel sel-pill" id="kl-sel" aria-label="Pilih kelas">${UI.kelasOptions(list, kelas)}</select>`
    });
  }

  function renderProfil() {
    const k = kelasMeta();
    const box = $('#kl-prof', el);
    if (!k) { box.innerHTML = `<div class="card">${UI.empty('book', 'Belum ada kelas', 'Kelas dibuat otomatis saat menambah/impor siswa, atau tambah manual.')}</div>`; return; }
    const ss = App().state.siswa.filter((s) => s.k === k.kelas && s.a);
    const L = ss.filter((s) => s.j === 'L').length, P = ss.filter((s) => s.j === 'P').length;
    const j = App().jadwal();
    const avg = mx && mx.kelas === k.kelas && mx.siswa.length ? mx.siswa.reduce((a, s) => a + s.pct, 0) / mx.siswa.length : null;
    box.innerHTML = `<div class="profile-card">${ic('school', 'deco')}
      <div class="row gap-16" style="position:relative;align-items:flex-start"><div class="pc-ic">${ic('school', 'ic-xl')}</div><div style="min-width:0"><h2 class="trunc">${esc(k.kelas)}</h2><div class="row row-wrap mt-8"><span class="badge-live">${k.status === 'Nonaktif' ? 'NONAKTIF' : 'STATUS: AKTIF'}</span><span class="fs-12" style="opacity:.92">Tingkat ${esc(k.tingkat)}${k.ruang ? ' · ' + esc(k.ruang) : ''}</span></div></div></div>
      <div class="pc-grid">
        <div class="pc-tile"><span class="lbl">${ic('id-card', 'ic-sm')}WALI KELAS</span><b>${esc(k.namaWali || '-')}</b><small>${k.wali ? '@' + esc(k.wali) : 'Belum ditetapkan'}</small></div>
        <div class="pc-tile"><span class="lbl">${ic('users', 'ic-sm')}JUMLAH SISWA</span><b>${ss.length} siswa aktif</b><small>Laki-laki: ${L} · Perempuan: ${P}</small></div>
        <div class="pc-tile"><span class="lbl">${ic('door', 'ic-sm')}RUANG BELAJAR</span><b>${esc(k.ruang || '-')}</b><small>&nbsp;</small></div>
        <div class="pc-tile"><span class="lbl">${ic('clock', 'ic-sm')}JAM MASUK HARI INI</span><b>${j.aktif ? esc(j.masuk) + ' WIB' : 'Libur'}</b><small>Batas toleransi: ${esc(j.batas)} WIB</small></div>
        <div class="pc-tile"><span class="lbl">${ic('message', 'ic-sm')}KONTAK WA KELAS</span><b class="mono">${esc(F.hp(k.kontak) || '-')}</b><small>PIC orang tua siswa</small></div>
        <div class="pc-tile"><span class="lbl">${ic('badge-check', 'ic-sm')}RATA-RATA HADIR</span><b style="color:#7EF0C8;font-size:18px">${avg === null ? '…' : F.pct(avg)}</b><small>${mx ? F.bulan(mx.bulan) : ''}</small></div>
      </div>
      <div class="row mt-16" style="justify-content:space-between;position:relative;border-top:1px solid rgba(255,255,255,.18);padding-top:14px"><span class="fs-12 row" style="gap:6px">${ic('radio', 'ic-sm')}${ss.filter((s) => s.sk === 'Aktif').length} kartu RFID aktif · ${ss.filter((s) => s.f).length} wajah terdaftar</span>${App().can(['ADMIN']) ? `<button type="button" class="btn btn-white btn-sm" data-act="edit-kelas">${ic('edit')}Edit profil kelas</button>` : ''}</div></div>`;
  }

  function renderJadwal() {
    const J = App().state.jadwal || [];
    const hariIni = new Date(App().today() + 'T00:00:00Z').getUTCDay() || 7;
    $('#kl-jad', el).innerHTML = `<div class="tbl-wrap" style="border:1px solid var(--violet-200);border-radius:12px"><table class="tbl inner"><thead><tr><th>Hari</th><th>Kegiatan</th><th>Jam Masuk (Gate)</th><th>Toleransi</th><th>Pulang</th><th>Status</th></tr></thead><tbody>${J.map((j) => {
      const tol = j.aktif ? Math.max(0, (Number(j.batas.slice(0, 2)) * 60 + Number(j.batas.slice(3))) - (Number(j.masuk.slice(0, 2)) * 60 + Number(j.masuk.slice(3)))) : 0;
      return `<tr ${j.hari === hariIni ? 'style="outline:2px solid var(--violet-light);outline-offset:-2px"' : ''}><td><b class="row" style="color:var(--violet-dark)"><span class="live-dot" style="animation:none;background:${j.aktif ? 'var(--green)' : '#C9C4D4'}"></span>${esc(j.nama)}</b></td><td>${esc(j.kegiatan || '-')}</td><td><span class="mono fw-7" style="background:var(--violet-100);padding:3px 8px;border-radius:6px;color:var(--violet-dark)">${j.aktif ? esc(j.masuk) + ' – ' + esc(j.batas) : '—'}</span></td><td>${j.aktif ? `<span class="tag t-telat">${tol} menit</span>` : '-'}</td><td class="mono">${j.aktif ? esc(j.pulang) : '—'}</td><td>${j.aktif ? UI.status('Hadir', 'Sekolah') : '<span class="tag t-gray">Libur</span>'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function renderMatrix() {
    const box = $('#kl-mx', el);
    if (!mx) { box.innerHTML = UI.sk(6); return; }
    if (!mx.siswa.length) { box.innerHTML = UI.empty('users', 'Belum ada siswa aktif di kelas ini'); return; }
    const NM = { H: 'Hadir', T: 'Terlambat', I: 'Izin', S: 'Sakit', D: 'Dispensasi', A: 'Alpa' };
    box.innerHTML = `<div class="tbl-wrap" style="border:1px solid var(--violet-200);border-radius:12px;max-height:70vh"><table class="tbl inner matrix"><thead><tr><th class="sticky">Nama Siswa</th>${mx.hari.map((d) => `<th class="${d.libur ? 'we' : ''}" title="${esc(F.tglPanjang(d.tgl))}${d.lib ? ' (libur)' : ''}">${d.d}</th>`).join('')}<th style="min-width:150px">H / T / I+S / A</th><th>% Hadir</th></tr></thead><tbody>${mx.siswa.map((s, i) => `<tr><td class="sticky"><div class="row" style="gap:8px"><span class="mono fs-12 muted" style="width:20px">${String(i + 1).padStart(2, '0')}</span>${UI.avatar(s.m, 'sm')}<div style="min-width:0"><div class="fw-8 trunc" style="max-width:150px;color:var(--ink-strong)">${esc(s.m)}</div><div class="fs-12 muted">NIS ${esc(s.n)}</div></div></div></td>${s.st.split('').map((c, di) => {
      const d = mx.hari[di];
      if (c === '-') return '<td class="we"><span class="dotst x"></span></td>';
      if (c === '.') return `<td>${d.depan ? '' : '<span class="dotst x" title="Tidak ada catatan"></span>'}</td>`;
      return `<td><span class="dotst ${c}" title="${esc(F.tgl(d.tgl))}: ${NM[c]}${s.jam[di] ? ' · ' + s.jam[di] : ''}" aria-label="${NM[c]}">${c === 'H' ? '' : c}</span></td>`;
    }).join('')}<td><span class="tot-chips"><span style="background:var(--green-bg);color:var(--green-ink)">${s.c.H}H</span><span style="background:var(--amber-bg);color:var(--amber-ink)">${s.c.T}T</span><span style="background:var(--teal-bg);color:var(--teal-ink)">${s.c.I + s.c.S + s.c.D}I</span><span style="background:var(--red-bg);color:var(--red-ink)">${s.c.A}A</span></span></td><td class="fw-8" style="color:${s.pct >= 95 ? 'var(--green-ink)' : s.pct >= 85 ? 'var(--amber-ink)' : 'var(--red-ink)'}">${F.pct(s.pct)}</td></tr>`).join('')}</tbody></table></div>
      <p class="fs-12 muted mt-8" style="margin-bottom:0">${mx.siswa.length} siswa · ${mx.efektif} hari efektif sampai hari ini · arahkan kursor ke titik untuk melihat jam scan.</p>`;
  }

  function loadMatrix(force) {
    if (!kelas) return;
    mx = null; renderMatrix();
    return swr('mx:' + kelas + ':' + bulan, 'kelas.matrix', { kelas, bulan, segar: !!force }, { force, maxAge: 60000, onData: (d) => { mx = d; renderMatrix(); renderProfil(); } });
  }

  function setKelas(k) {
    kelas = k;
    renderHead(); renderProfil(); loadMatrix();
    $('#kl-mx-k', el).textContent = kelas;
  }

  function mount(root) {
    el = root;
    bulan = App().today().slice(0, 7);
    el.innerHTML = `<div id="kl-head"></div>
      <div class="grid g-12" style="align-items:start"><div class="span-5" id="kl-prof"></div>
        <div class="card span-7"><div class="card-head" style="border-bottom:1px solid var(--violet-200);padding-bottom:12px"><div class="row"><div class="title-ic">${ic('calendar')}</div><div><h2 class="card-title caps">Jadwal Operasional &amp; Aturan Scan</h2><p class="card-sub">Jendela jam masuk, toleransi terlambat, dan jam pulang (berlaku seluruh sekolah)</p></div></div>${App().can(['ADMIN']) ? `<button type="button" class="btn btn-success btn-sm" data-act="edit-jadwal">${ic('edit')}Atur jadwal</button>` : ''}</div><div id="kl-jad"></div>
        <div class="row fs-12 muted mt-12">${ic('info', 'ic-sm')}Keterlambatan otomatis dapat dikirim ke WhatsApp orang tua (Pengaturan → Notifikasi).</div></div></div>
      <div class="card mt-16"><div class="card-head" style="border-bottom:1px solid var(--violet-200);padding-bottom:14px"><div class="row"><div class="title-ic" style="background:var(--green-bg);color:var(--green-ink)">${ic('grid')}</div><div><h2 class="card-title caps">Tabel Presensi Bulanan Siswa</h2><p class="card-sub">Rekap log harian scan QR, RFID &amp; wajah</p></div></div>
        <div class="row row-wrap"><select class="sel sel-pill" id="kl-bln" aria-label="Pilih bulan">${bulanOpts().map((b) => `<option value="${b}" ${b === bulan ? 'selected' : ''}>${F.bulan(b)}</option>`).join('')}</select><span class="pill pill-soft">${ic('users', 'ic-sm')}<span id="kl-mx-k"></span></span><button type="button" class="btn btn-success btn-sm" data-act="xlsx">${ic('sheet')}Unduh Excel</button><button type="button" class="btn btn-teal btn-sm" data-act="pdf">${ic('file')}Unduh PDF</button></div></div>
        <div class="row row-wrap gap-16 fs-12" style="margin:12px 0;padding:10px 12px;background:var(--violet-50);border-radius:12px"><b class="lbl">Keterangan:</b><span class="row" style="gap:5px"><span class="dotst H"></span>H Hadir tepat waktu</span><span class="row" style="gap:5px"><span class="dotst T">T</span>Terlambat</span><span class="row" style="gap:5px"><span class="dotst I">I</span>Izin / Sakit</span><span class="row" style="gap:5px"><span class="dotst D">D</span>Dispensasi</span><span class="row" style="gap:5px"><span class="dotst A">A</span>Alpa</span><span class="row" style="gap:5px"><span class="dotst x"></span>Libur / tanpa catatan</span></div>
        <div id="kl-mx"></div></div>
      ${App().can(['ADMIN']) ? `<div class="card flush mt-16"><div class="card-head pad"><div><h2 class="card-title caps">Semua Kelas</h2><p class="card-sub">Kelola rombel, wali kelas, dan ruang</p></div></div><div id="kl-all" class="mt-12"></div></div>` : ''}`;
    el.addEventListener('change', (e) => {
      if (e.target.id === 'kl-sel') setKelas(e.target.value);
      if (e.target.id === 'kl-bln') { bulan = e.target.value; loadMatrix(); }
    });
    UI.bindSeg(el, (v) => setKelas(v));
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-act]');
      if (!a || a.closest('.tbl')) return;
      const act = a.dataset.act;
      if (act === 'refresh') { UI.spinRefresh(el, true); try { await App().reloadBoot(); renderAll(); await loadMatrix(true); } catch (err) { toast(err.message, 'err'); } UI.spinRefresh(el, false); }
      if (act === 'add') formKelas(null);
      if (act === 'edit-kelas') formKelas(kelasMeta());
      if (act === 'edit-jadwal') formJadwal();
      if (act === 'xlsx' && mx) exportXlsx([{ name: 'Presensi ' + mx.kelas, rows: [['No', 'NIS', 'Nama'].concat(mx.hari.map((d) => d.d), ['H', 'T', 'I', 'S', 'D', 'A', '% Hadir'])].concat(mx.siswa.map((s, i) => [i + 1, s.n, s.m].concat(s.st.split('').map((c) => (c === '.' || c === '-' ? '' : c)), [s.c.H, s.c.T, s.c.I, s.c.S, s.c.D, s.c.A, s.pct]))) }], 'Presensi_' + mx.kelas + '_' + mx.bulan);
      if (act === 'pdf' && mx) exportPdf({ landscape: true, fontSize: 6, title: 'Rekap Presensi Bulanan · ' + mx.kelas, subtitle: App().set('NAMA_SEKOLAH') + ' · ' + F.bulan(mx.bulan) + ' · ' + mx.efektif + ' hari efektif', head: ['No', 'Nama'].concat(mx.hari.map((d) => String(d.d)), ['H', 'T', 'I', 'S', 'A', '%']), body: mx.siswa.map((s, i) => [i + 1, s.m].concat(s.st.split('').map((c) => (c === '.' || c === '-' ? '' : c)), [s.c.H, s.c.T, s.c.I, s.c.S, s.c.A, s.pct])), filename: 'Presensi_' + mx.kelas + '_' + mx.bulan });
    });
    if (App().can(['ADMIN'])) {
      tblK = new Table($('#kl-all', el), {
        key: 'kelas', unit: 'kelas', size: 10, empty: ['book', 'Belum ada kelas'],
        columns: [
          { k: 'kelas', label: 'Kelas', sort: true, r: (k) => `<b style="color:var(--ink-strong)">${esc(k.kelas)}</b>` },
          { k: 'tingkat', label: 'Tingkat', sort: true, r: (k) => UI.kelas(k.tingkat) },
          { k: 'namaWali', label: 'Wali Kelas', r: (k) => esc(k.namaWali || '-') + (k.wali ? `<div class="fs-12 muted">@${esc(k.wali)}</div>` : '') },
          { k: 'ruang', label: 'Ruang' },
          { k: 'jumlah', label: 'Siswa Aktif', td: 'num', th: 'num', sort: true },
          { k: 'status', label: 'Status', r: (k) => (k.status === 'Nonaktif' ? '<span class="tag t-gray">Nonaktif</span>' : UI.status('Hadir', 'Aktif')) },
          { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (k) => `<span class="acts"><button type="button" class="btn btn-teal ib" data-act="lihat" aria-label="Lihat ${esc(k.kelas)}">${ic('eye')}</button><button type="button" class="btn btn-success ib" data-act="ubah" aria-label="Ubah ${esc(k.kelas)}">${ic('edit')}</button><button type="button" class="btn btn-danger ib" data-act="hapus" aria-label="Hapus ${esc(k.kelas)}">${ic('trash')}</button></span>` }
        ],
        onAction: async (act, k) => {
          if (act === 'lihat') { setKelas(k.kelas); window.scrollTo({ top: 0, behavior: 'smooth' }); }
          if (act === 'ubah') formKelas(k);
          if (act === 'hapus') {
            if (!(await confirmDlg({ title: 'Hapus kelas ' + k.kelas + '?', message: 'Hanya kelas tanpa siswa yang dapat dihapus.', danger: true, ok: 'Hapus' }))) return;
            try { const r = await Api.run('kelas.delete', { kelas: k.kelas }); App().state.kelas = r.kelas; OAS.Store.set('boot', App().state); renderAll(); toast('Kelas dihapus.', 'ok'); } catch (err) { toast(err.message, 'err'); }
          }
        }
      });
    }
  }

  function renderAll() {
    const list = App().kelasList();
    if (list.indexOf(kelas) < 0) kelas = list[0] || '';
    renderHead(); renderProfil(); renderJadwal();
    $('#kl-mx-k', el).textContent = kelas;
    if (tblK) tblK.set(App().state.kelas, true);
  }

  async function formKelas(k) {
    const baru = !k;
    k = k || { status: 'Aktif' };
    let users = [];
    try { users = (await Api.read('users.list')).filter((u) => u.role === 'WALI' || u.role === 'ADMIN'); } catch (e) { /* abaikan */ }
    const body = h(`<form class="form-grid"><div class="field"><label for="kf-n">Nama kelas *</label><input id="kf-n" class="inp" value="${esc(k.kelas || '')}" placeholder="mis. X MIPA 1"></div>
      <div class="field"><label for="kf-t">Tingkat</label><input id="kf-t" class="inp" value="${esc(k.tingkat || '')}" placeholder="X / XI / XII / 7 …"></div>
      <div class="field full"><label for="kf-w">Wali kelas</label><select id="kf-w" class="sel"><option value="">— Belum ditetapkan —</option>${users.map((u) => `<option value="${esc(u.username)}" ${u.username === k.wali ? 'selected' : ''}>${esc(u.nama)} (@${esc(u.username)})</option>`).join('')}</select><span class="hint">Akun wali dibuat di menu Pengguna (peran Wali Kelas). Kelas binaan akun ikut diperbarui.</span></div>
      <div class="field"><label for="kf-r">Ruang</label><input id="kf-r" class="inp" value="${esc(k.ruang || '')}"></div>
      <div class="field"><label for="kf-k">Kontak WA kelas</label><input id="kf-k" class="inp mono" value="${esc(k.kontak || '')}" placeholder="08…"></div>
      <label class="check full"><input type="checkbox" id="kf-s" ${k.status !== 'Nonaktif' ? 'checked' : ''}><span>Kelas aktif</span></label></form>`);
    Modal.open({
      title: baru ? 'Tambah Kelas' : 'Ubah Kelas ' + k.kelas, icon: 'book', body,
      actions: [{ label: 'Batal' }, {
        label: 'Simpan', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => {
          const r = await Api.run('kelas.save', { lama: baru ? '' : k.kelas, data: { kelas: $('#kf-n', body).value, tingkat: $('#kf-t', body).value, wali: $('#kf-w', body).value, ruang: $('#kf-r', body).value, kontak: $('#kf-k', body).value, status: $('#kf-s', body).checked ? 'Aktif' : 'Nonaktif' } });
          if (r.pindah) await App().reloadBoot(); else { App().state.kelas = r.kelas; OAS.Store.set('boot', App().state); }
          kelas = $('#kf-n', body).value.trim();
          renderAll(); loadMatrix();
          toast('Kelas tersimpan' + (r.pindah ? ' · ' + r.pindah + ' siswa dipindahkan ke nama baru' : '') + '.', 'ok');
        }
      }]
    });
  }

  function formJadwal() {
    const J = App().state.jadwal;
    const body = h(`<div class="tbl-wrap"><table class="tbl inner"><thead><tr><th>Hari</th><th>Sekolah</th><th>Masuk</th><th>Batas terlambat</th><th>Pulang</th><th>Kegiatan</th></tr></thead><tbody>${J.map((j) => `<tr data-h="${j.hari}"><td class="fw-8">${esc(j.nama)}</td><td><label class="switch"><input type="checkbox" data-f="aktif" ${j.aktif ? 'checked' : ''} aria-label="${esc(j.nama)} hari sekolah"><span></span></label></td><td><input type="time" class="inp" data-f="masuk" value="${esc(j.masuk)}" style="min-width:110px"></td><td><input type="time" class="inp" data-f="batas" value="${esc(j.batas)}" style="min-width:110px"></td><td><input type="time" class="inp" data-f="pulang" value="${esc(j.pulang)}" style="min-width:110px"></td><td><input class="inp" data-f="kegiatan" value="${esc(j.kegiatan || '')}" style="min-width:150px"></td></tr>`).join('')}</tbody></table></div>
      <div class="note note-violet mt-12">${ic('info')}<span>Scan sebelum/sama dengan <b>batas terlambat</b> = Hadir; setelahnya = Terlambat. Scan setelah <b>jam pulang</b> dicatat sebagai pulang. Tanggal libur nasional diatur di Pengaturan → Hari libur.</span></div>`);
    Modal.open({
      title: 'Atur Jadwal Operasional', icon: 'calendar', size: 'xl', body,
      actions: [{ label: 'Batal' }, {
        label: 'Simpan Jadwal', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => {
          const rows = Array.from(body.querySelectorAll('tr[data-h]')).map((tr) => {
            const g = (f) => tr.querySelector(`[data-f="${f}"]`);
            return { hari: Number(tr.dataset.h), aktif: g('aktif').checked, masuk: g('masuk').value, batas: g('batas').value, pulang: g('pulang').value, kegiatan: g('kegiatan').value };
          });
          const r = await Api.run('jadwal.save', { rows });
          App().state.jadwal = r.jadwal; OAS.Store.set('boot', App().state);
          renderJadwal(); renderProfil();
          toast('Jadwal disimpan.', 'ok');
        }
      }]
    });
  }

  OAS.App.page('kelas', {
    mount,
    show(p) {
      const list = App().kelasList();
      if (p.k && list.indexOf(p.k) > -1) kelas = p.k;
      if (!kelas || list.indexOf(kelas) < 0) kelas = list[0] || '';
      renderAll();
      if (!mx || mx.kelas !== kelas) loadMatrix();
    }
  });
})();
