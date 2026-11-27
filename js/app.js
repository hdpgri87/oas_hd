/* ==========================================================================
   OAS · app.js — boot, login, shell (sidebar/topbar/bottom-nav), router,
   pencarian global, dialog bersama, PWA (service worker & tombol pasang).
   ========================================================================== */
(function () {
  'use strict';
  const { $, $$, esc, ic, h, F, ymd, hms, Bus, Auth, Api, Store, OfflineQ, toast, Modal, confirmDlg, UI, urlOk, debounce } = OAS;
  const ALL = ['ADMIN', 'PIKET', 'WALI', 'KEPSEK'];

  const App = (OAS.App = {
    state: null, skew: 0, zona: 'Asia/Jakarta', pages: {}, order: [], cur: null, el: {}, siswaByNis: new Map(), installEvt: null,
    now() { return new Date(Date.now() + this.skew); },
    today() { return ymd(this.now(), this.zona); },
    jamKini() { return hms(this.now(), this.zona); },
    role() { return this.state && this.state.user ? this.state.user.role : ''; },
    can(roles) { return roles === '*' || (roles || []).indexOf(this.role()) > -1; },
    set(k) { return (this.state && this.state.setting && this.state.setting[k]) || ''; },
    jadwal(tgl) { const d = new Date((tgl || this.today()) + 'T00:00:00Z').getUTCDay(); const hk = d === 0 ? 7 : d; return (this.state.jadwal || [])[hk - 1] || { masuk: '07:00', batas: '07:15', pulang: '14:00', aktif: true }; },
    page(id, def) { def.id = id; this.pages[id] = def; this.order.push(id); },
    setBoot(b, cached) {
      this.state = b;
      this.zona = (b.server && b.server.zona) || 'Asia/Jakarta';
      if (!cached && b.server) this.skew = b.server.ts - Date.now();
      this.siswaByNis = new Map((b.siswa || []).map((s) => [s.n, s]));
      if (b.user) Auth.set(Auth.token, b.user);
      Bus.emit('boot', b);
    },
    patchSiswa(list) { this.state.siswa = list; this.siswaByNis = new Map(list.map((s) => [s.n, s])); Store.set('boot', this.state); Bus.emit('siswa', list); },
    async reloadBoot() { const b = await Api.run('boot'); Store.set('boot', b); this.setBoot(b); return b; },
    kelasList() { return (this.state.kelas || []).map((k) => k.kelas); }
  });

  // ── Definisi menu (urutan & kelompok mengikuti PRD §6.5) ───────────────
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', roles: ALL, g: 1 },
    { id: 'scan', label: 'Scan Absensi', icon: 'scan', roles: ['ADMIN', 'PIKET'], g: 1 },
    { id: 'kartu', label: 'Tulis Kartu', icon: 'nfc', roles: ['ADMIN', 'PIKET'], g: 1 },
    { id: 'siswa', label: 'Data Siswa', icon: 'users', roles: ['ADMIN', 'KEPSEK'], g: 2 },
    { id: 'kelas', label: 'Kelas & Jadwal', icon: 'book', roles: ['ADMIN', 'WALI', 'KEPSEK'], g: 2 },
    { id: 'izin', label: 'Izin / Sakit', icon: 'clipboard', roles: ALL, g: 2 },
    { id: 'rekap', label: 'Rekap & Laporan', icon: 'chart', roles: ['ADMIN', 'WALI', 'KEPSEK'], g: 3 },
    { id: 'peringkat', label: 'Peringkat Disiplin', icon: 'trophy', roles: ['ADMIN', 'WALI', 'KEPSEK'], g: 3 },
    { id: 'crm', label: 'CRM & WhatsApp', icon: 'messages', roles: ['ADMIN'], g: 4 },
    { id: 'pengguna', label: 'Pengguna', icon: 'shield', roles: ['ADMIN'], g: 4 },
    { id: 'pengaturan', label: 'Pengaturan', icon: 'settings', roles: ['ADMIN'], g: 4 },
    { id: 'bantuan', label: 'Bantuan', icon: 'help', roles: ALL, g: 4 }
  ];
  App.NAV = NAV;
  const navFor = () => NAV.filter((n) => App.can(n.roles) && App.pages[n.id]);

  // ── Layar konfigurasi / splash / login ─────────────────────────────────
  const root = () => $('#app');
  function logo(size) { return `<div class="brand-logo" style="${size ? `width:${size}px;height:${size}px` : ''}">${ic('shield-check', size > 40 ? 'ic-xl' : 'ic-lg')}</div>`; }

  function showConfigNotice() {
    root().innerHTML = `<div class="splash"><div class="card" style="max-width:520px;text-align:left">
      <div class="row gap-12">${logo(48)}<div><div class="kicker">Konfigurasi diperlukan</div><h2 style="margin:2px 0 0;color:var(--ink-strong)">Hubungkan ke backend</h2></div></div>
      <p class="mt-16">Buka berkas <code>js/config.js</code> lalu isi <b>GAS_URL</b> dengan URL Web App Google Apps Script Anda (berakhiran <code>/exec</code>).</p>
      <pre style="background:var(--violet-50);padding:12px;border-radius:12px;overflow:auto;font-size:12.5px">window.OAS_CONFIG = {\n  GAS_URL: 'https://script.google.com/macros/s/XXXX/exec'\n};</pre>
      <p class="muted fs-13">Setelah disimpan dan di-push ke GitHub, muat ulang halaman ini.</p></div></div>`;
  }
  function showSplash(msg, retry) {
    root().innerHTML = `<div class="splash"><div class="box">${logo()}<div>OAS · Online Attendance System</div>${msg ? `<p class="muted" style="font-weight:600;max-width:340px">${esc(msg)}</p>${retry ? '<button class="btn btn-primary mt-8" id="retry">Coba lagi</button> <button class="btn btn-ghost mt-8" id="keluar">Keluar</button>' : ''}` : '<div class="loader" role="progressbar" aria-label="Memuat"></div>'}</div></div>`;
    if (retry) { $('#retry').onclick = () => start(); $('#keluar').onclick = () => logout(true); }
  }

  function showLogin(pesan) {
    document.title = 'Masuk · OAS';
    root().innerHTML = `<div class="login">
      <section class="login-art"><span class="blob" style="width:340px;height:340px;right:-120px;top:-110px"></span><span class="blob" style="width:220px;height:220px;left:-80px;bottom:-60px"></span>
        <div class="row gap-12" style="position:relative">${logo(44)}<div><div class="brand-name">OAS v1.0</div><div class="brand-sub">Sistem Absensi Digital</div></div></div>
        <div style="position:relative"><h1>Absensi siswa yang cepat, akurat, dan bebas titip absen.</h1><p>Scan kartu QR, tap kartu RFID, atau kenali wajah — data kehadiran langsung tersaji untuk piket, wali kelas, dan kepala sekolah.</p></div>
        <div class="login-feats" style="position:relative"><div>${ic('qr')}<br>QR & barcode bertanda tangan digital</div><div>${ic('nfc')}<br>Kartu RFID NFC terkunci HMAC</div><div>${ic('face')}<br>Pengenalan wajah di perangkat</div></div>
      </section>
      <section class="login-form"><form class="login-card card" id="frm-login" novalidate>
        <div class="kicker">Selamat datang</div><h2>Masuk ke OAS</h2><p class="muted fs-13" style="margin:0 0 18px">${esc((App.state && App.state.setting && App.state.setting.NAMA_SEKOLAH) || 'Gunakan akun yang diberikan admin sekolah.')}</p>
        ${pesan ? `<div class="note note-warn mb-0" style="margin-bottom:14px">${ic('alert')}<span>${esc(pesan)}</span></div>` : ''}
        <div class="field"><label for="lg-u">Username</label><div class="inp-ic">${ic('user')}<input id="lg-u" class="inp" autocomplete="username" autocapitalize="none" spellcheck="false" required></div></div>
        <div class="field mt-12"><label for="lg-p">Kata sandi</label><div class="inp-ic" style="position:relative">${ic('lock')}<input id="lg-p" class="inp" type="password" autocomplete="current-password" required style="padding-right:46px">
          <button type="button" class="btn btn-ghost ib" id="lg-eye" aria-label="Tampilkan kata sandi" style="position:absolute;right:4px;top:50%;transform:translateY(-50%)">${ic('eye')}</button></div></div>
        <div class="err mt-8" id="lg-err" role="alert" style="color:var(--red-ink);font-weight:700;font-size:13px"></div>
        <button class="btn btn-primary btn-lg btn-block mt-12" id="lg-btn" type="submit">${ic('login')}Masuk</button>
        <button type="button" class="btn btn-soft btn-block mt-12" id="lg-install" hidden>${ic('smartphone')}Pasang aplikasi di perangkat ini</button>
        <p class="muted fs-12 mt-16" style="margin-bottom:0">Lupa kata sandi? Hubungi Admin sekolah untuk reset. Data biometrik wajah diproses sesuai UU PDP No. 27/2022.</p>
      </form></section></div>`;
    $('#lg-eye').onclick = () => { const p = $('#lg-p'); p.type = p.type === 'password' ? 'text' : 'password'; };
    syncInstallBtn();
    $('#frm-login').onsubmit = async (e) => {
      e.preventDefault();
      const u = $('#lg-u').value.trim(), p = $('#lg-p').value;
      const err = $('#lg-err');
      if (!u || !p) { err.textContent = 'Isi username dan kata sandi.'; return; }
      const b = $('#lg-btn');
      UI.btnBusy(b, true, 'Memeriksa…');
      err.textContent = '';
      const j = await Api.call('auth.login', { username: u, password: p }, { timeout: 30000 });
      UI.btnBusy(b, false);
      if (!j.success) { err.textContent = j.message; $('#lg-p').select(); return; }
      Store.clearAll();
      Auth.set(j.data.token, j.data.user);
      start();
    };
    setTimeout(() => $('#lg-u').focus(), 50);
  }

  async function logout(silent) {
    if (!silent && !(await confirmDlg({ title: 'Keluar dari OAS?', message: 'Anda harus memasukkan username dan kata sandi lagi untuk masuk.', ok: 'Keluar' }))) return;
    Auth.clear();
    Store.clearAll();
    App.state = null; App.cur = null; App.el = {};
    Object.values(App.pages).forEach((p) => { p._mounted = false; if (p.hide) try { p.hide(); } catch (e) { /* abaikan */ } });
    showLogin();
  }
  App.logout = logout;

  // ── Shell ──────────────────────────────────────────────────────────────
  function renderShell() {
    const u = App.state.user;
    const s = App.state.setting || {};
    const items = navFor();
    let nav = '', g = 0;
    items.forEach((n) => { if (g && n.g !== g) nav += '<div class="nav-sep" role="separator"></div>'; g = n.g; nav += `<a href="#/${n.id}" data-nav="${n.id}">${ic(n.icon)}<span>${esc(n.label)}</span>${n.id === 'izin' ? '<span class="badge" data-badge="izin" hidden></span>' : ''}</a>`; });
    const bottom = items.filter((n) => ['dashboard', 'scan', 'kartu', 'izin', 'kelas', 'rekap'].indexOf(n.id) > -1).slice(0, 4);
    root().innerHTML = `
      <aside class="sidebar" id="sidebar" aria-label="Menu utama">
        <div class="brand">${logo()}<div><div class="brand-name">OAS v1.0</div><div class="brand-sub">Sistem Absensi Digital</div></div></div>
        <div class="nav-sep" style="margin:0 0 6px"></div>
        <nav class="nav">${nav}</nav>
        <div class="side-foot">
          <button type="button" class="btn-install" id="btn-install" hidden>${ic('smartphone')}Pasang Aplikasi</button>
          <div class="side-pill"><span>T.A. ${esc(s.TAHUN_AJARAN || '-')}</span><span>${esc(s.SEMESTER || '')}</span></div>
          <div class="profile"><button type="button" id="btn-prof" style="margin:0;width:auto;height:auto;padding:0;display:flex;align-items:center;gap:10px;text-align:left;flex:1;min-width:0" aria-label="Profil & keamanan akun">${UI.avatar(u.nama, 'sm')}<span class="grow"><span class="nm trunc" style="display:block">${esc(u.nama)}</span><span class="rl">${esc(u.roleLabel)}${u.darurat ? ' · Darurat' : ''}</span></span></button>
            <button type="button" id="btn-out" aria-label="Keluar" title="Keluar">${ic('logout')}</button></div>
        </div>
      </aside>
      <div class="scrim" id="scrim"></div>
      <div class="main">
        <header class="topbar">
          <button type="button" class="btn btn-white ib round burger" id="btn-burger" aria-label="Buka menu" aria-controls="sidebar">${ic('menu')}</button>
          <div class="tb-title trunc" id="tb-title"></div>
          <div class="spacer"></div>
          <span class="conn" id="conn" role="status"><span class="dot"></span><span class="conn-t">Online</span><span id="conn-q"></span></span>
          <div class="gsearch" id="gsearch"><div class="search-pill">${ic('search')}<input id="gs-in" type="search" placeholder="Cari NIS, nama siswa, atau kelas…" aria-label="Cari siswa" autocomplete="off"><button type="button" class="clear" id="gs-x" aria-label="Hapus pencarian" hidden>${ic('x-circle')}</button></div><div class="dropdown" id="gs-dd" hidden role="listbox"></div></div>
          <button type="button" class="btn btn-white ib round gs-btn" id="gs-btn" aria-label="Cari siswa">${ic('search')}</button>
        </header>
        <main class="view" id="view" tabindex="-1"></main>
      </div>
      <nav class="bottomnav" aria-label="Navigasi cepat">${bottom.map((n) => `<a href="#/${n.id}" data-nav="${n.id}">${ic(n.icon)}<span>${esc(n.label.split(' ')[0])}</span></a>`).join('')}<button type="button" id="bn-more">${ic('menu')}<span>Menu</span></button></nav>`;
    App.el = {};
    Object.values(App.pages).forEach((p) => { p._mounted = false; });
    $('#btn-burger').onclick = () => document.body.classList.add('nav-open');
    $('#bn-more').onclick = () => document.body.classList.add('nav-open');
    $('#scrim').onclick = () => document.body.classList.remove('nav-open');
    $('#btn-out').onclick = () => logout();
    $('#btn-prof').onclick = profilDialog;
    $('#gs-btn').onclick = () => searchDialog();
    $('#btn-install').onclick = doInstall;
    bindSearch($('#gs-in'), $('#gs-dd'), $('#gs-x'));
    syncInstallBtn();
    updConn();
  }

  function updConn(online) {
    const el = $('#conn');
    if (!el) return;
    const on = online === undefined ? navigator.onLine : online;
    const q = OfflineQ.list().length;
    el.classList.toggle('off', !on);
    el.classList.toggle('sync', OfflineQ.syncing);
    $('.conn-t', el).textContent = on ? (OfflineQ.syncing ? 'Sinkron…' : 'Online') : 'Offline';
    $('#conn-q').textContent = q ? ' · ' + q + ' antrean' : '';
    el.title = on ? 'Terhubung ke server' : 'Tidak ada koneksi — scan disimpan di perangkat';
  }
  Bus.on('net', updConn);
  Bus.on('offq', () => updConn());
  Bus.on('offq-sync', () => updConn());

  // ── Router ─────────────────────────────────────────────────────────────
  function parseHash() {
    const m = location.hash.replace(/^#\/?/, '').split('?');
    const params = {};
    new URLSearchParams(m[1] || '').forEach((v, k) => { params[k] = v; });
    return { id: m[0] || '', params };
  }
  function route() {
    if (!App.state) return;
    let { id, params } = parseHash();
    const allowed = navFor();
    if (!id || !App.pages[id] || !App.can((NAV.find((n) => n.id === id) || {}).roles)) {
      id = (allowed.find((n) => n.id === (App.role() === 'PIKET' ? 'scan' : 'dashboard')) || allowed[0]).id;
      history.replaceState(null, '', '#/' + id);
    }
    show(id, params);
  }
  function show(id, params) {
    const def = App.pages[id];
    const view = $('#view');
    if (App.cur && App.cur !== id) {
      const prev = App.pages[App.cur];
      if (prev && prev.hide) try { prev.hide(); } catch (e) { console.error(e); }
      if (App.el[App.cur]) App.el[App.cur].hidden = true;
    }
    let el = App.el[id];
    if (!el || !def._mounted) {
      el = document.createElement('section');
      el.className = 'page';
      el.dataset.page = id;
      view.appendChild(el);
      App.el[id] = el;
      def._mounted = true;
      def.mount(el);
    }
    el.hidden = false;
    App.cur = id;
    const n = NAV.find((x) => x.id === id);
    document.title = (n ? n.label : 'OAS') + ' · OAS';
    $('#tb-title').textContent = n ? n.label : '';
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.classList.remove('nav-open');
    window.scrollTo(0, 0);
    if (def.show) def.show(params || {});
  }
  App.go = (id, params) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const target = '#/' + id + qs;
    if (location.hash === target) show(id, params || {}); else location.hash = target;
  };
  window.addEventListener('hashchange', route);

  // ── Boot ───────────────────────────────────────────────────────────────
  let _shellShown = false;
  async function start() {
    _shellShown = false;
    if (!urlOk()) return showConfigNotice();
    if (!Auth.token) return showLogin();
    const c = Store.get('boot');
    if (c && c.v && c.v.user) {
      App.setBoot(c.v, true);
      renderShell(); _shellShown = true; route();
    } else showSplash();
    const j = await Api.call('boot', {}, { timeout: 45000 });
    if (!j.success) {
      if (j.kode === 'AUTH') { Auth.clear(); return showLogin(j.message); }
      if (!_shellShown) return showSplash(j.message, true);
      toast('Menampilkan data tersimpan. ' + j.message, 'warn');
      return;
    }
    const roleBerubah = App.state && App.state.user && App.state.user.role !== j.data.user.role;
    Store.set('boot', j.data);
    App.setBoot(j.data);
    if (!_shellShown || roleBerubah) { renderShell(); _shellShown = true; route(); }
    OfflineQ.sync();
    setTimeout(prefetch, 1200);
  }
  App.start = start;

  /** Prefetch data menu lain saat idle agar perpindahan menu instan. */
  function prefetch() {
    const run = () => {
      const tgl = App.today();
      if (App.can(ALL)) OAS.swr('dash:' + tgl, 'dash.get', { tanggal: tgl }, { maxAge: 15000 });
      OAS.swr('izin', 'izin.list', {}, { maxAge: 60000 });
      if (App.can(['ADMIN', 'WALI', 'KEPSEK'])) OAS.swr('peringkat:' + tgl.slice(0, 7), 'peringkat.get', { bulan: tgl.slice(0, 7) }, { maxAge: 300000 });
    };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 3000 }); else run();
  }

  Bus.on('auth-expired', (msg) => {
    if (!Auth.token) return;
    Auth.clear();
    toast(msg || 'Sesi berakhir. Silakan masuk kembali.', 'warn');
    showLogin(msg);
  });

  // ── Pencarian global siswa ─────────────────────────────────────────────
  function cariSiswa(q, lim) {
    q = q.trim().toLowerCase();
    if (!q || !App.state) return [];
    const out = [];
    for (const s of App.state.siswa) {
      if (s.n.toLowerCase().indexOf(q) === 0 || s.m.toLowerCase().indexOf(q) > -1 || s.k.toLowerCase() === q || (s.s && s.s.indexOf(q) === 0)) out.push(s);
      if (out.length >= (lim || 8)) break;
    }
    return out;
  }
  App.cariSiswa = cariSiswa;
  function bindSearch(inp, dd, clr, onPick) {
    let idx = -1, res = [];
    const render = () => {
      res = cariSiswa(inp.value, 8);
      if (clr) clr.hidden = !inp.value;
      if (!inp.value.trim()) { dd.hidden = true; return; }
      dd.innerHTML = res.length ? res.map((s, i) => `<button type="button" class="dd-item ${i === idx ? 'active' : ''}" data-n="${esc(s.n)}" role="option">${UI.avatar(s.m, 'sm')}<span class="grow"><b class="trunc" style="display:block">${esc(s.m)}</b><span class="fs-12 muted">NIS ${esc(s.n)} · ${esc(s.k)}${s.a ? '' : ' · Nonaktif'}</span></span></button>`).join('') : '<div class="dd-empty">Tidak ada siswa yang cocok.</div>';
      dd.hidden = false;
    };
    const pick = (nis) => { dd.hidden = true; inp.value = ''; if (clr) clr.hidden = true; (onPick || showSiswa)(nis); };
    inp.addEventListener('input', () => { idx = -1; render(); });
    inp.addEventListener('keydown', (e) => {
      if (dd.hidden) return;
      if (e.key === 'ArrowDown') { idx = Math.min(res.length - 1, idx + 1); render(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); render(); e.preventDefault(); }
      if (e.key === 'Enter' && res.length) { pick(res[Math.max(0, idx)].n); e.preventDefault(); }
      if (e.key === 'Escape') dd.hidden = true;
    });
    dd.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) pick(b.dataset.n); });
    if (clr) clr.onclick = () => { inp.value = ''; render(); inp.focus(); };
    document.addEventListener('click', (e) => { if (!dd.contains(e.target) && e.target !== inp) dd.hidden = true; });
  }
  App.bindSearch = bindSearch;
  function searchDialog() {
    const m = Modal.open({ title: 'Cari siswa', icon: 'search', body: `<div class="gsearch" style="width:100%"><div class="search-pill" style="border:1px solid var(--violet-200)">${ic('search')}<input id="gs2" type="search" placeholder="NIS, nama, atau kelas…" autocomplete="off" autofocus></div><div class="dropdown" id="gs2-dd" hidden style="position:static;box-shadow:none;margin-top:8px"></div></div>` });
    bindSearch($('#gs2', m.el), $('#gs2-dd', m.el), null, (nis) => { m.close(); showSiswa(nis); });
  }

  /** Pemilih siswa (autocomplete) untuk formulir. */
  App.siswaPicker = function (wrap, o) {
    o = o || {};
    const id = 'sp' + Math.random().toString(36).slice(2, 7);
    wrap.innerHTML = `<div class="gsearch" style="width:100%"><div class="inp-ic">${ic('user-search')}<input id="${id}" class="inp" placeholder="${esc(o.placeholder || 'Ketik NIS atau nama siswa…')}" autocomplete="off"></div><div class="dropdown" hidden></div></div><div class="sp-chip"></div>`;
    const inp = $('#' + id, wrap), dd = $('.dropdown', wrap), chip = $('.sp-chip', wrap);
    let val = null;
    const set = (nis) => {
      const s = App.siswaByNis.get(nis);
      val = s || null;
      chip.innerHTML = s ? `<div class="row mt-8" style="background:var(--violet-100);border-radius:12px;padding:8px 10px">${UI.avatar(s.m, 'sm')}<span class="grow"><b style="color:var(--violet-dark)">${esc(s.m)}</b><br><span class="fs-12 muted">${esc(s.k)} · NIS ${esc(s.n)}</span></span><span class="tag t-hadir">${ic('check')}Terpilih</span></div>` : '';
      inp.value = '';
      if (o.onPick) o.onPick(s);
    };
    bindSearch(inp, dd, null, set);
    if (o.value) set(o.value);
    return { get value() { return val; }, set, focus: () => inp.focus() };
  };

  // ── Dialog bersama ─────────────────────────────────────────────────────
  /** Profil cepat siswa (dari pencarian global). */
  function showSiswa(nis) {
    const s = App.siswaByNis.get(nis);
    if (!s) return toast('Siswa tidak ditemukan.', 'err');
    const act = [];
    if (App.can(['ADMIN', 'PIKET'])) act.push({ label: 'Input manual', icon: 'keyboard', kind: 'btn-soft', onClick: () => { setTimeout(() => manualDialog(nis), 50); } });
    if (App.can(['ADMIN', 'PIKET'])) act.push({ label: 'Tulis kartu', icon: 'nfc', kind: 'btn-soft', onClick: () => { App.go('kartu', { nis }); } });
    if (App.can(['ADMIN', 'KEPSEK'])) act.push({ label: 'Buka di Data Siswa', icon: 'users', kind: 'btn-primary', primary: true, onClick: () => { App.go('siswa', { q: nis }); } });
    const m = Modal.open({
      title: s.m, subtitle: 'NIS ' + s.n + (s.s ? ' · NISN ' + s.s : ''), size: 'sm',
      body: `<div class="tc">${UI.avatar(s.m, 'lg')}</div><div class="row row-wrap mt-12" style="justify-content:center">${UI.kelas(s.k)}${s.a ? UI.status('Hadir', 'Aktif') : UI.status('Alpa', 'Nonaktif')}${UI.metode('QR')}${s.sk === 'Aktif' ? UI.metode('RFID') : ''}${s.f ? UI.metode('WAJAH') : ''}</div>
        <dl class="kv mt-16"><dt>Status kartu</dt><dd>${esc(s.sk)}</dd><dt>Orang tua/wali</dt><dd>${esc(s.o || '-')}</dd><dt>No. WA wali</dt><dd class="mono">${esc(F.hp(s.w) || '-')}</dd></dl>
        <div class="mt-16" id="sq-today">${UI.sk(1)}</div>`,
      actions: act
    });
    Api.read('scan.feed', { kelas: s.k, semua: true, limit: 200 }).then((d) => {
      const r = d.items.find((x) => x.nis === nis);
      $('#sq-today', m.el).innerHTML = `<div class="opt-row"><span class="fw-7">Hari ini</span><span>${r ? UI.status(r.status) + (r.jamMasuk ? ` <span class="mono">${F.jam(r.jamMasuk)}</span>` : '') + (r.jamPulang ? ' ' + UI.status('Pulang') : '') : UI.status('Belum')}</span></div>`;
    }).catch(() => { $('#sq-today', m.el).innerHTML = ''; });
  }
  App.showSiswa = showSiswa;

  /** Input presensi manual (F-04): alasan wajib. */
  function manualDialog(nis, onDone) {
    let picker;
    const body = h(`<div class="stack gap-16"><div class="field"><label>Siswa *</label><div id="md-sp"></div></div>
      <div class="field"><label for="md-al">Alasan input manual *</label><select id="md-al" class="sel"><option value="">Pilih alasan…</option><option>Kartu tertinggal</option><option>Kartu rusak / tidak terbaca</option><option>Kamera / reader bermasalah</option><option>Wajah tidak terdeteksi</option><option value="lain">Lainnya…</option></select>
      <input id="md-al2" class="inp mt-8" placeholder="Tulis alasan lain" hidden></div>
      <div class="note note-violet">${ic('info')}<span>Status Hadir/Terlambat dihitung otomatis oleh server dari jam saat ini dan jadwal hari ini.</span></div></div>`);
    picker = App.siswaPicker($('#md-sp', body), { value: nis });
    $('#md-al', body).onchange = (e) => { $('#md-al2', body).hidden = e.target.value !== 'lain'; };
    Modal.open({
      title: 'Input Presensi Manual', icon: 'keyboard', body,
      actions: [{ label: 'Batal' }, {
        label: 'Catat Kehadiran', kind: 'btn-success', icon: 'check', primary: true, onClick: async () => {
          const s = picker.value;
          let al = $('#md-al', body).value;
          if (al === 'lain') al = $('#md-al2', body).value.trim();
          if (!s) throw new Error('Pilih siswa terlebih dahulu.');
          if (!al || al.length < 3) throw new Error('Alasan wajib diisi.');
          const res = await OAS.Scan.kirim({ mode: 'MANUAL', nis: s.n, alasan: al }, s);
          if (onDone) onDone(res);
        }
      }]
    });
  }
  App.manualDialog = manualDialog;

  /** Koreksi status absensi (Admin/Piket). */
  App.koreksiDialog = function (row, tanggal, onDone) {
    const s = App.siswaByNis.get(row.nis) || { m: row.nama, k: row.kelas };
    const body = h(`<div class="stack gap-16"><div class="row">${UI.avatar(s.m)}<div><b>${esc(s.m)}</b><div class="fs-12 muted">${esc(s.k)} · ${esc(F.tglPanjang(tanggal))}</div></div></div>
      <div class="field"><label for="kr-st">Status baru</label><select id="kr-st" class="sel">${['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dispensasi', 'Alpa'].map((x) => `<option ${x === row.status ? 'selected' : ''}>${x}</option>`).join('')}<option value="HAPUS">— Hapus catatan hari ini —</option></select></div>
      <div class="form-grid"><div class="field"><label for="kr-jm">Jam masuk</label><input id="kr-jm" type="time" class="inp" value="${esc(F.jam(row.jamMasuk) === '-' ? '' : F.jam(row.jamMasuk))}"></div><div class="field"><label for="kr-jp">Jam pulang</label><input id="kr-jp" type="time" class="inp" value="${esc(F.jam(row.jamPulang) === '-' ? '' : F.jam(row.jamPulang))}"></div></div>
      <div class="field"><label for="kr-al">Alasan koreksi *</label><input id="kr-al" class="inp" placeholder="Contoh: salah scan, siswa ternyata dispensasi"></div></div>`);
    Modal.open({
      title: 'Koreksi Absensi', icon: 'edit', body,
      actions: [{ label: 'Batal' }, {
        label: 'Simpan Koreksi', kind: 'btn-primary', primary: true, onClick: async () => {
          const st = $('#kr-st', body).value;
          if (st === 'HAPUS' && !(await confirmDlg({ title: 'Hapus catatan?', message: 'Catatan absensi siswa ini pada tanggal tersebut akan dihapus.', danger: true, ok: 'Hapus' }))) return false;
          await Api.run('scan.koreksi', { nis: row.nis, tanggal, status: st, jamMasuk: $('#kr-jm', body).value, jamPulang: $('#kr-jp', body).value, alasan: $('#kr-al', body).value });
          toast('Koreksi tersimpan.', 'ok');
          if (onDone) onDone();
        }
      }]
    });
  };

  function profilDialog() {
    const u = App.state.user;
    const body = h(`<div class="stack gap-16"><div class="row">${UI.avatar(u.nama, 'lg')}<div><h3 style="margin:0">${esc(u.nama)}</h3><div class="muted fs-13">@${esc(u.username)} · ${esc(u.roleLabel)}</div>${u.kelasBinaan && u.kelasBinaan.length ? `<div class="mt-8">${u.kelasBinaan.map(UI.kelas).join(' ')}</div>` : ''}</div></div>
      ${u.darurat ? `<div class="note note-warn">${ic('alert')}<span>Anda masuk dengan <b>akses darurat</b>. Segera buat/perbaiki akun Admin di menu Pengguna, lalu keluar.</span></div>` : `<form id="fp" class="stack gap-12"><b class="lbl">Ganti kata sandi</b>
      <input class="inp" type="password" id="fp-l" placeholder="Kata sandi lama" autocomplete="current-password"><input class="inp" type="password" id="fp-b" placeholder="Kata sandi baru (min. 8, huruf + angka)" autocomplete="new-password"><input class="inp" type="password" id="fp-k" placeholder="Ulangi kata sandi baru" autocomplete="new-password">
      <button class="btn btn-primary" type="submit">${ic('key')}Simpan sandi baru</button></form>`}
      <div class="opt-row"><span><b>Keluar dari semua perangkat</b><br><span class="fs-12 muted">Cabut semua sesi aktif akun ini.</span></span><button type="button" class="btn btn-outline btn-sm" id="fp-all">${ic('logout')}Keluar semua</button></div></div>`);
    const m = Modal.open({ title: 'Profil & Keamanan Akun', icon: 'user', body });
    const f = $('#fp', body);
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const b = $('#fp-b', body).value;
      if (b !== $('#fp-k', body).value) return toast('Ulangan sandi baru tidak sama.', 'warn');
      try {
        const r = await Api.run('auth.gantiSandi', { lama: $('#fp-l', body).value, baru: b });
        Auth.set(r.token);
        toast('Kata sandi diganti. Sesi di perangkat lain telah dicabut.', 'ok');
        m.close();
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#fp-all', body).onclick = async () => {
      if (!(await confirmDlg({ title: 'Keluar dari semua perangkat?', message: 'Semua sesi akun ini (termasuk perangkat ini) akan berakhir.', danger: true, ok: 'Keluar semua' }))) return;
      try { await Api.run('auth.logoutSemua'); } catch (e) { /* abaikan */ }
      m.close(); logout(true);
    };
  }

  // ── PWA: service worker & tombol pasang ────────────────────────────────
  function syncInstallBtn() {
    ['#btn-install', '#lg-install'].forEach((s) => { const b = $(s); if (b) { b.hidden = !App.installEvt; b.onclick = doInstall; } });
  }
  async function doInstall() {
    if (!App.installEvt) {
      return Modal.open({ title: 'Pasang aplikasi', icon: 'smartphone', size: 'sm', body: `<ol style="margin:0;padding-left:18px;line-height:1.8"><li><b>Android (Chrome):</b> menu ⋮ → <i>Instal aplikasi</i> / <i>Tambahkan ke Layar Utama</i>.</li><li><b>iPhone (Safari):</b> tombol Bagikan → <i>Tambah ke Layar Utama</i>.</li><li><b>Laptop (Chrome/Edge):</b> ikon pasang di ujung kanan bilah alamat.</li></ol>` });
    }
    App.installEvt.prompt();
    const r = await App.installEvt.userChoice;
    if (r.outcome === 'accepted') toast('Aplikasi dipasang di perangkat ini.', 'ok');
    App.installEvt = null;
    syncInstallBtn();
  }
  App.doInstall = doInstall;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); App.installEvt = e; syncInstallBtn(); });
  window.addEventListener('appinstalled', () => { App.installEvt = null; syncInstallBtn(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              toast('Versi baru OAS tersedia.', 'info', { ms: 15000, action: { label: 'Muat ulang', fn: () => nw.postMessage('skipWaiting') } });
            }
          });
        });
      }).catch(() => { /* PWA opsional */ });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    });
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && App.state) { OfflineQ.sync(); updConn(); } });
  document.addEventListener('DOMContentLoaded', start);
})();
