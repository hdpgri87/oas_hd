/* OAS · CRM Kontak Orang Tua + Blast WhatsApp + Antrean notifikasi (gas-notifikasi-wa-crm). */
(function () {
  'use strict';
  const { $, esc, ic, h, F, UI, Api, swr, toast, Modal, confirmDlg, Table, debounce } = OAS;
  const App = () => OAS.App;
  let el, tab = 'kontak', kontak = [], waSiap = false, tblK, tblB, tblQ, fk = { q: '', kelas: '', st: '' };

  const stTag = (s) => ({ Terdaftar: `<span class="tag t-hadir">${ic('check-circle')}Terdaftar WA</span>`, 'Tidak Terdaftar': `<span class="tag t-alpa">${ic('x-circle')}Tidak terdaftar</span>`, 'Nomor Tidak Valid': `<span class="tag t-gray">${ic('alert')}Nomor tidak valid</span>` })[s] || `<span class="tag t-telat">${ic('hourglass')}Belum dicek</span>`;

  function mount(root) {
    el = root;
    el.innerHTML = `${UI.pageHead({ kicker: 'Komunikasi Orang Tua', title: 'CRM & Notifikasi WhatsApp', sub: 'Kontak wali murid tersinkron dari Data Siswa, notifikasi otomatis kehadiran, dan blast pesan ber-batch yang aman dari pemblokiran.', right: `<span id="crm-st"></span>${UI.seg([{ v: 'kontak', label: 'Kontak Orang Tua', icon: 'contact' }, { v: 'blast', label: 'Blast WA', icon: 'megaphone' }, { v: 'antrian', label: 'Antrean & Log', icon: 'history' }], tab)}` })}
      <section data-tab="kontak"><div class="grid g-4" id="crm-kpi"></div>
        <div class="card flush mt-16"><div class="card-head pad"><div class="row row-wrap"><div class="search-pill" style="min-height:38px;border:1px solid var(--violet-200)">${ic('search')}<input id="crm-q" type="search" placeholder="Cari wali / siswa / nomor" aria-label="Cari kontak"></div><select class="sel sel-pill" id="crm-k" style="box-shadow:none;border:1px solid var(--violet-200)" aria-label="Filter kelas">${UI.kelasOptions(App().kelasList(), '', 'Semua kelas')}</select><select class="sel sel-pill" id="crm-s" style="box-shadow:none;border:1px solid var(--violet-200)" aria-label="Filter status WA"><option value="">Semua status WA</option><option>Terdaftar</option><option>Belum Dicek</option><option>Tidak Terdaftar</option><option>Nomor Tidak Valid</option><option value="optout">Opt-out</option></select></div>
          <div class="row row-wrap"><button type="button" class="btn btn-soft btn-sm" data-act="sync">${ic('refresh')}Sinkronkan dari Data Siswa</button><button type="button" class="btn btn-teal btn-sm" data-act="cek">${ic('badge-check')}Cek nomor WA (belum dicek)</button></div></div><div id="crm-tbl" class="mt-12"></div></div></section>
      <section data-tab="blast" hidden><div class="grid g-12" style="align-items:start"><div class="card span-7"><div class="card-head"><h2 class="card-title">${ic('megaphone')}Buat Blast WhatsApp</h2></div><form id="bl-f" class="stack gap-16">
          <div class="field"><label for="bl-j">Judul (internal) *</label><input id="bl-j" class="inp" placeholder="mis. Undangan rapat komite November"></div>
          <div class="field"><label for="bl-p">Isi pesan *</label><textarea id="bl-p" class="txt" rows="6" placeholder="Assalamu'alaikum Bapak/Ibu {ortu}, …"></textarea><div class="var-chips">${['{ortu}', '{nama}', '{kelas}', '{sekolah}'].map((v) => `<button type="button" data-var="${v}">${v}</button>`).join('')}</div><span class="hint">Variabel diganti otomatis per penerima. Gunakan *teks* untuk tebal di WhatsApp.</span></div>
          <div class="field"><label>Sasaran kelas</label><div class="row row-wrap" id="bl-k" style="gap:6px">${App().kelasList().map((k) => `<label class="tag t-violet" style="cursor:pointer"><input type="checkbox" value="${esc(k)}" style="accent-color:var(--violet)"> ${esc(k)}</label>`).join('')}</div><span class="hint">Kosongkan untuk semua kelas.</span></div>
          <div class="form-grid"><div class="field"><label for="bl-t">Filter tag (opsional)</label><input id="bl-t" class="inp" placeholder="mis. komite"></div><div class="field"><label>Hanya nomor terverifikasi WA</label><label class="switch" style="margin-top:8px"><input type="checkbox" id="bl-v" aria-label="Hanya nomor terverifikasi"><span></span></label></div>
            <div class="field"><label for="bl-b">Ukuran batch / menit</label><select id="bl-b" class="sel"><option value="10">10 pesan</option><option value="20" selected>20 pesan</option><option value="50">50 pesan</option></select></div><div class="field"><label for="bl-d">Jeda acak antar pesan</label><select id="bl-d" class="sel"><option value="3-8" selected>3–8 detik (disarankan)</option><option value="5-12">5–12 detik (lebih aman)</option><option value="2-5">2–5 detik</option></select></div></div>
          <div class="note note-warn">${ic('shield')}<span>Kontak <b>opt-out</b>, nomor tidak valid, dan nomor tidak terdaftar WA otomatis dikecualikan. Kirim blast secukupnya untuk menghindari pemblokiran nomor.</span></div>
          <div class="row row-wrap"><button type="button" class="btn btn-soft" data-act="preview">${ic('eye')}Hitung penerima</button><button type="button" class="btn btn-success" data-act="kirim">${ic('send')}Kirim blast</button><span id="bl-n" class="fs-13 fw-7" style="color:var(--violet-dark)"></span></div></form></div>
        <div class="span-5 stack gap-16"><div class="card"><div class="card-head"><h3 class="card-title" style="font-size:14.5px">Pratinjau pesan</h3><span class="tag t-hadir">${ic('message')}WhatsApp</span></div><div class="wa-prev"><div class="wa-bubble" id="bl-prev">Tulis pesan untuk melihat pratinjau…</div></div></div></div></div>
        <div class="card flush mt-16"><div class="card-head pad"><h2 class="card-title caps">Riwayat Blast</h2></div><div id="bl-tbl" class="mt-12"></div></div></section>
      <section data-tab="antrian" hidden><div class="card"><div class="card-head"><div><h2 class="card-title">Antrean pengiriman hari ini</h2><p class="card-sub">Dikirim otomatis oleh trigger tiap 1 menit, di luar jalur scan (tidak memperlambat gerbang).</p></div><button type="button" class="btn btn-primary btn-sm" data-act="proses">${ic('play')}Proses sekarang</button></div><div class="row row-wrap" id="q-sum"></div></div>
        <div class="card flush mt-16" id="q-tbl"></div></section>`;
    UI.bindSeg(el, (v, b) => { if (b.closest('.page-head')) setTab(v); });
    tblK = new Table($('#crm-tbl', el), {
      key: 'id', unit: 'kontak', size: 10, empty: ['contact', 'Belum ada kontak', 'Klik "Sinkronkan dari Data Siswa".'],
      columns: [
        { k: 'ortu', label: 'Wali / Siswa', sort: true, r: (x) => `<div class="cell-user">${UI.avatar(x.ortu || x.siswa)}<div><div class="nm">${esc(x.ortu || 'Wali ' + x.siswa)}</div><div class="sub">${esc(x.siswa)} · NIS ${esc(x.nis)}</div></div></div>` },
        { k: 'kelas', label: 'Kelas', sort: true, r: (x) => UI.kelas(x.kelas) + (x.segmen && x.segmen !== 'Orang Tua' ? ` <span class="tag t-gray">${esc(x.segmen)}</span>` : '') },
        { k: 'wa', label: 'No. WhatsApp', r: (x) => `<span class="mono fs-12">${esc(F.hp(x.wa))}</span>` },
        { k: 'statusWA', label: 'Status WA', r: (x) => stTag(x.statusWA) + (x.optOut ? ` <span class="tag t-alpa">${ic('ban')}Opt-out</span>` : '') },
        { k: 'tag', label: 'Tag', r: (x) => x.tag ? x.tag.split(',').map((t) => `<span class="tag t-violet">${ic('tag')}${esc(t.trim())}</span>`).join(' ') : '<span class="muted">—</span>' },
        { k: 'jumlah', label: 'Pesan', td: 'num', th: 'num', sort: true },
        { k: 'terakhir', label: 'Terakhir dihubungi', sort: true, r: (x) => `<span class="fs-12">${esc(x.terakhir || '-')}</span>` },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (x) => `<span class="acts"><button type="button" class="btn btn-success ib" data-act="edit" aria-label="Ubah kontak" title="Ubah">${ic('edit')}</button><button type="button" class="btn btn-teal ib" data-act="riwayat" aria-label="Riwayat interaksi" title="Riwayat">${ic('history')}</button>${/^08[1-9]/.test(x.wa) ? `<a class="btn btn-primary ib" href="https://wa.me/62${esc(x.wa.slice(1))}" target="_blank" rel="noopener" aria-label="Buka WhatsApp" title="Chat langsung">${ic('message')}</a>` : ''}</span>` }
      ],
      onAction: (act, x) => { if (act === 'edit') editKontak(x); if (act === 'riwayat') riwayat(x); }
    });
    tblB = new Table($('#bl-tbl', el), {
      key: 'id', unit: 'blast', size: 5, empty: ['megaphone', 'Belum ada blast'],
      columns: [
        { k: 'tanggal', label: 'Tanggal', r: (b) => `<span class="fs-12 mono">${esc(b.tanggal)}</span>` },
        { k: 'judul', label: 'Judul & sasaran', r: (b) => `<b>${esc(b.judul)}</b><div class="fs-12 muted">${esc(b.sasaran)} · oleh ${esc(b.oleh)}</div>` },
        { k: 'total', label: 'Progres', r: (b) => { const p = b.total ? ((b.terkirim + b.gagal) * 100) / b.total : 0; return `<div style="min-width:160px"><div class="row fs-12" style="justify-content:space-between"><b>${b.terkirim}/${b.total} terkirim</b>${b.gagal ? `<span style="color:var(--red-ink)">${b.gagal} gagal</span>` : ''}</div><div class="bar mt-8"><i style="width:${p}%;background:var(--green)"></i></div></div>`; } },
        { k: 'batch', label: 'Batch', r: (b) => `<span class="fs-12">${b.batch}/mnt · ${esc(b.jeda)} dtk</span>` },
        { k: 'status', label: 'Status', r: (b) => `<span class="tag ${b.status === 'Selesai' ? 't-hadir' : b.status === 'Berjalan' ? 't-telat' : 't-gray'}">${esc(b.status)}</span>` },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (b) => b.status === 'Berjalan' ? `<button type="button" class="btn btn-danger btn-sm" data-act="stop">${ic('stop')}Hentikan</button>` : '' }
      ],
      onAction: async (act, b) => {
        if (act !== 'stop') return;
        if (!(await confirmDlg({ title: 'Hentikan blast?', message: 'Pesan yang belum terkirim akan dibatalkan.', danger: true, ok: 'Hentikan' }))) return;
        try { await Api.run('blast.stop', { id: b.id }); toast('Blast dihentikan.', 'ok'); loadBlast(true); } catch (e) { toast(e.message, 'err'); }
      }
    });
    tblQ = new Table($('#q-tbl', el), {
      key: 'id', unit: 'pesan', size: 25, empty: ['message', 'Antrean kosong', 'Notifikasi muncul setelah ada scan dengan WA aktif.'],
      columns: [
        { k: 'dibuat', label: 'Dibuat', r: (x) => `<span class="mono fs-12">${esc(String(x.dibuat).slice(5, 16))}</span>` },
        { k: 'nama', label: 'Penerima', r: (x) => `<b>${esc(x.nama)}</b><div class="fs-12 muted mono">${esc(x.tujuan)}</div>` },
        { k: 'event', label: 'Kejadian', r: (x) => `<span class="tag ${x.event === 'BLAST' ? 't-violet' : x.event === 'ALPA' ? 't-alpa' : x.event === 'TERLAMBAT' ? 't-telat' : 't-izin'}">${esc(x.event)}</span>` },
        { k: 'pesan', label: 'Pesan', r: (x) => `<div class="trunc fs-12" style="max-width:300px" title="${esc(x.pesan)}">${esc(x.pesan)}</div>` },
        { k: 'status', label: 'Status', r: (x) => `<span class="tag ${x.status === 'Terkirim' ? 't-hadir' : x.status === 'Gagal' ? 't-alpa' : x.status === 'Batal' ? 't-gray' : 't-telat'}">${esc(x.status)}</span>${x.percobaan > 1 ? `<div class="fs-12 muted">${x.percobaan}× coba</div>` : ''}` },
        { k: 'respon', label: 'Respons', r: (x) => `<span class="fs-12 muted trunc" style="max-width:200px;display:block" title="${esc(x.respon)}">${esc(x.respon || '-')}</span>` }
      ]
    });
    $('#crm-q', el).addEventListener('input', debounce((e) => { fk.q = e.target.value.toLowerCase(); renderKontak(); }, 120));
    $('#crm-k', el).onchange = (e) => { fk.kelas = e.target.value; renderKontak(); };
    $('#crm-s', el).onchange = (e) => { fk.st = e.target.value; renderKontak(); };
    const prev = () => { const p = $('#bl-p', el).value || 'Tulis pesan untuk melihat pratinjau…'; const c = kontak.find((x) => !x.optOut) || { ortu: 'Bpk. Ahmad', siswa: 'Rizky Pratama', kelas: 'X MIPA 1' }; $('#bl-prev', el).textContent = p.replace(/\{ortu\}/g, c.ortu || 'wali murid').replace(/\{nama\}/g, c.siswa).replace(/\{kelas\}/g, c.kelas).replace(/\{sekolah\}/g, App().set('NAMA_SEKOLAH')); };
    $('#bl-p', el).addEventListener('input', prev);
    el.addEventListener('click', async (e) => {
      const v = e.target.closest('[data-var]');
      if (v) { const t = $('#bl-p', el); const p = t.selectionStart || t.value.length; t.value = t.value.slice(0, p) + v.dataset.var + t.value.slice(p); t.focus(); prev(); return; }
      const a = e.target.closest('[data-act]');
      if (!a || a.closest('.tbl')) return;
      const act = a.dataset.act;
      if (act === 'refresh') refresh(true);
      if (act === 'sync') { UI.btnBusy(a, true, 'Menyinkronkan…'); try { const r = await Api.run('crm.sync'); toast(`Sinkron: ${r.tambah} baru, ${r.ubah} diperbarui, ${r.terhapus} ditandai terhapus.`, 'ok'); loadKontak(true); } catch (err) { toast(err.message, 'err'); } UI.btnBusy(a, false); }
      if (act === 'cek') { UI.btnBusy(a, true, 'Mengecek…'); try { const r = await Api.run('crm.cekWA', {}, { timeout: 120000 }); toast(r.dicek ? `${r.dicek} nomor dicek: ${r.terdaftar} terdaftar, ${r.tidak} tidak.` : 'Tidak ada nomor yang perlu dicek.', 'ok'); loadKontak(true); } catch (err) { toast(err.message, 'err'); } UI.btnBusy(a, false); }
      if (act === 'preview' || act === 'kirim') blast(act === 'kirim', a);
      if (act === 'proses') { UI.btnBusy(a, true, 'Memproses…'); try { const r = await Api.run('notif.proses', {}, { timeout: 120000 }); toast(`Diproses: ${r.dikirim || 0} terkirim, ${r.gagal || 0} gagal, ${r.batal || 0} batal.`, 'ok'); loadQ(true); } catch (err) { toast(err.message, 'err'); } UI.btnBusy(a, false); }
    });
  }

  function setTab(v) {
    tab = v;
    el.querySelectorAll('section[data-tab]').forEach((s) => { s.hidden = s.dataset.tab !== v; });
    refresh(false);
  }
  function refresh(force) {
    if (tab === 'kontak') loadKontak(force);
    if (tab === 'blast') { loadBlast(force); if (!kontak.length) loadKontak(false); }
    if (tab === 'antrian') loadQ(force);
  }
  function stPill() {
    $('#crm-st', el).innerHTML = waSiap ? `<span class="tag t-hadir"><span class="d"></span>WA aktif · token tersimpan</span>` : `<a href="#/pengaturan?tab=notif" class="tag t-telat" style="text-decoration:none">${ic('alert')}WA belum aktif — atur di Pengaturan</a>`;
  }

  function renderKontak() {
    const n = (f) => kontak.filter(f).length;
    $('#crm-kpi', el).innerHTML = [['Total kontak wali', kontak.length, 'contact', 'var(--violet-150)', 'var(--violet-dark)'], ['Terdaftar WhatsApp', n((x) => x.statusWA === 'Terdaftar'), 'check-circle', 'var(--green-bg)', 'var(--green-ink)'], ['Belum dicek', n((x) => x.statusWA === 'Belum Dicek'), 'hourglass', 'var(--amber-bg)', 'var(--amber-ink)'], ['Opt-out / tidak valid', n((x) => x.optOut || x.statusWA === 'Nomor Tidak Valid' || x.statusWA === 'Tidak Terdaftar'), 'ban', 'var(--red-bg)', 'var(--red-ink)']]
      .map((c) => `<div class="card kpi"><div><span class="kpi-label">${c[0]}</span><div class="kpi-val"><b>${F.num(c[1])}</b></div></div><div class="metric-ic" style="background:${c[3]};color:${c[4]}">${ic(c[2])}</div></div>`).join('');
    const q = fk.q;
    tblK.set(kontak.filter((x) => (!fk.kelas || x.kelas === fk.kelas) && (!fk.st || (fk.st === 'optout' ? x.optOut : x.statusWA === fk.st)) &&
      (!q || (x.ortu || '').toLowerCase().indexOf(q) > -1 || x.siswa.toLowerCase().indexOf(q) > -1 || x.wa.indexOf(q) > -1 || x.nis.indexOf(q) > -1)), true);
  }
  function loadKontak(force) {
    UI.spinRefresh(el, true);
    return swr('crm', 'crm.list', {}, { force, maxAge: force ? 0 : 30000, onData: (d) => { kontak = d.items; waSiap = d.waSiap; stPill(); renderKontak(); } }).finally(() => UI.spinRefresh(el, false));
  }
  function loadBlast(force) { return swr('blast', 'blast.list', {}, { force, maxAge: force ? 0 : 15000, onData: (d) => tblB.set(d.items, true) }); }
  function loadQ(force) {
    UI.spinRefresh(el, true);
    return swr('antrian', 'notif.antrian', { limit: 200 }, {
      force, maxAge: force ? 0 : 10000, onData: (d) => {
        const r = d.ringkas;
        waSiap = d.aktif; stPill();
        $('#q-sum', el).innerHTML = [['Antri', r.Antri + r.Proses, 't-telat'], ['Terkirim', r.Terkirim, 't-hadir'], ['Gagal', r.Gagal, 't-alpa'], ['Batal', r.Batal, 't-gray']].map((x) => `<span class="tag ${x[2]}" style="font-size:13px;padding:6px 12px">${x[0]}: <b>${x[1]}</b></span>`).join('') + `<span class="pill pill-soft">Kuota hari ini: ${d.terkirimHariIni}/${d.batasHarian || '∞'} (prioritas rendah)</span>`;
        tblQ.set(d.items, true);
      }
    }).finally(() => UI.spinRefresh(el, false));
  }

  function editKontak(x) {
    const body = h(`<div class="stack gap-16"><div class="row">${UI.avatar(x.ortu || x.siswa, 'lg')}<div><b style="font-size:16px">${esc(x.siswa)}</b><div class="fs-13 muted">${esc(x.kelas)} · ${esc(F.hp(x.wa))}</div>${stTag(x.statusWA)}</div></div>
      <div class="field"><label for="ck-o">Nama orang tua / wali</label><input id="ck-o" class="inp" value="${esc(x.ortu)}"></div>
      <div class="field"><label for="ck-t">Tag (pisahkan koma)</label><input id="ck-t" class="inp" value="${esc(x.tag)}" placeholder="komite, alumni-2025, beasiswa"></div>
      <div class="field"><label for="ck-c">Catatan</label><textarea id="ck-c" class="txt" rows="3">${esc(x.catatan)}</textarea></div>
      <div class="opt-row"><span><b>Opt-out blast</b><br><span class="fs-12 muted">Tidak menerima pesan blast/promosi. Notifikasi kehadiran tetap dikirim.</span></span><label class="switch"><input type="checkbox" id="ck-x" ${x.optOut ? 'checked' : ''} aria-label="Opt-out"><span></span></label></div>
      <div class="note note-violet">${ic('info')}<span>Nomor WA diubah melalui Data Siswa, lalu klik Sinkronkan.</span></div></div>`);
    Modal.open({
      title: 'Ubah Kontak', icon: 'contact', body,
      actions: [{ label: 'Batal' }, { label: 'Simpan', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => { await Api.run('crm.save', { id: x.id, ortu: $('#ck-o', body).value, tag: $('#ck-t', body).value, catatan: $('#ck-c', body).value, optOut: $('#ck-x', body).checked }); toast('Kontak disimpan.', 'ok'); loadKontak(true); } }]
    });
  }

  async function riwayat(x) {
    const body = h(`<div><div id="rw">${UI.sk(5)}</div><form id="rw-f" class="card mt-16" style="box-shadow:none;border:1px solid var(--violet-200)"><b class="lbl">Catat interaksi baru</b><div class="form-grid mt-8"><select id="rw-k" class="sel"><option>Telepon</option><option>WA</option><option>Tatap Muka</option><option>Email</option><option>Lainnya</option></select><select id="rw-a" class="sel"><option value="Keluar">Sekolah → Wali</option><option value="Masuk">Wali → Sekolah</option></select><textarea id="rw-r" class="txt full" rows="2" placeholder="Ringkasan percakapan…"></textarea></div><button class="btn btn-primary btn-sm mt-12" type="submit">${ic('plus')}Simpan interaksi</button></form></div>`);
    Modal.open({ title: 'Riwayat · ' + (x.ortu || 'Wali ' + x.siswa), subtitle: x.siswa + ' · ' + x.kelas, icon: 'history', size: 'lg', body });
    const load = async () => {
      try {
        const d = await Api.run('crm.interaksi', { id: x.id });
        $('#rw', body).innerHTML = d.items.length ? `<div class="timeline">${d.items.map((i) => `<div class="tl-item"><span class="tl-dot">${ic(i.kanal === 'Telepon' ? 'phone' : i.kanal === 'Tatap Muka' ? 'users' : 'message')}</span><div class="tl-body"><div class="row fs-12 muted" style="justify-content:space-between"><span><b style="color:var(--ink)">${esc(i.kanal)}</b> · ${esc(i.arah)} · ${esc(i.oleh)}</span><span class="mono">${esc(i.tanggal)}</span></div><div class="mt-8">${esc(i.ringkasan)}</div></div></div>`).join('')}</div>` : UI.empty('history', 'Belum ada interaksi');
      } catch (e) { $('#rw', body).innerHTML = `<div class="note note-err">${esc(e.message)}</div>`; }
    };
    load();
    $('#rw-f', body).onsubmit = async (e) => {
      e.preventDefault();
      try { await Api.run('crm.addInteraksi', { id: x.id, kanal: $('#rw-k', body).value, arah: $('#rw-a', body).value, ringkasan: $('#rw-r', body).value }); $('#rw-r', body).value = ''; toast('Interaksi dicatat.', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
    };
  }

  async function blast(kirim, btn) {
    const sasaran = { kelas: Array.from(el.querySelectorAll('#bl-k input:checked')).map((i) => i.value), tag: $('#bl-t', el).value.trim(), hanyaTerdaftar: $('#bl-v', el).checked };
    try {
      UI.btnBusy(btn, true);
      const p = await Api.run('blast.preview', { sasaran });
      $('#bl-n', el).textContent = p.total + ' penerima memenuhi sasaran';
      UI.btnBusy(btn, false);
      if (!kirim) return;
      const judul = $('#bl-j', el).value.trim(), pesan = $('#bl-p', el).value.trim();
      if (!judul || pesan.length < 5) return toast('Isi judul dan pesan terlebih dahulu.', 'warn');
      if (!p.total) return toast('Tidak ada penerima.', 'warn');
      const batch = Number($('#bl-b', el).value);
      if (!(await confirmDlg({ title: 'Kirim blast ke ' + p.total + ' wali?', html: `Pesan dikirim bertahap <b>${batch} pesan/menit</b> (±${Math.ceil(p.total / batch)} menit) dengan jeda acak.<br><br>Contoh penerima: ${p.contoh.map((c) => esc(c.ortu || c.siswa)).join(', ')}…`, ok: 'Kirim sekarang' }))) return;
      UI.btnBusy(btn, true, 'Mengantrekan…');
      const r = await Api.run('blast.create', { judul, pesan, sasaran, batch, jeda: $('#bl-d', el).value }, { timeout: 90000 });
      toast(`Blast masuk antrean: ${r.total} pesan (±${r.perkiraanMenit} menit).`, 'ok');
      $('#bl-f', el).reset(); $('#bl-n', el).textContent = '';
      loadBlast(true);
    } catch (e) { toast(e.message, 'err'); }
    finally { UI.btnBusy(btn, false); }
  }

  OAS.App.page('crm', { mount, show() { refresh(false); } });
})();
