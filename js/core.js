/* ==========================================================================
   OAS · core.js — utilitas, API (batch + dedupe), cache SWR, antrean offline,
   komponen UI (toast, modal, drawer, tabel), router, pemuat pustaka.
   ========================================================================== */
(function () {
  'use strict';
  const CFG = window.OAS_CONFIG || {};
  const OAS = (window.OAS = window.OAS || {});

  // ── DOM & teks ─────────────────────────────────────────────────────────
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ic = (n, c) => `<svg class="ic ${c || ''}" aria-hidden="true"><use href="#i-${n}"></use></svg>`;
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ── Format Indonesia ───────────────────────────────────────────────────
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const pTgl = (s) => { const p = String(s || '').split('-').map(Number); return p.length >= 3 ? new Date(Date.UTC(p[0], p[1] - 1, p[2])) : null; };
  const F = {
    tgl(s) { const d = pTgl(s); return d ? d.getUTCDate() + ' ' + BLN[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : '-'; },
    tglPendek(s) { const d = pTgl(s); return d ? d.getUTCDate() + ' ' + BLN[d.getUTCMonth()] : '-'; },
    tglPanjang(s) { const d = pTgl(s); return d ? HARI[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : '-'; },
    hari(s) { const d = pTgl(s); return d ? HARI[d.getUTCDay()] : ''; },
    bulan(ym) { const p = String(ym).split('-'); return BULAN[Number(p[1]) - 1] + ' ' + p[0]; },
    jam(s) { return s ? String(s).slice(0, 5) : '-'; },
    num(n) { return Number(n || 0).toLocaleString('id-ID'); },
    pct(n, d) { return Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: d === undefined ? 1 : d, minimumFractionDigits: 0 }) + '%'; },
    hp(s) { s = String(s || ''); return s.length > 8 && s.indexOf('•') < 0 ? s.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3') : s; },
    inisial(n) { const w = String(n || '?').replace(/[^A-Za-zÀ-ÿ\s]/g, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length > 2 && w[1].length <= 2 ? 2 : 1][0] : (w[0][1] || ''))).toUpperCase(); },
    avCls(n) { let x = 0; String(n || '').split('').forEach((c) => { x = (x * 31 + c.charCodeAt(0)) >>> 0; }); return 'av-' + (x % 6); },
    plural(n, s) { return F.num(n) + ' ' + s; }
  };
  const ymd = (d, zona) => new Intl.DateTimeFormat('en-CA', { timeZone: zona || 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const hms = (d, zona) => new Intl.DateTimeFormat('en-GB', { timeZone: zona || 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d);
  const addDays = (s, n) => { const d = pTgl(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  // ── Bus peristiwa ──────────────────────────────────────────────────────
  const Bus = {
    h: {},
    on(e, fn) { (this.h[e] = this.h[e] || []).push(fn); return () => { this.h[e] = this.h[e].filter((x) => x !== fn); }; },
    emit(e, d) { (this.h[e] || []).forEach((fn) => { try { fn(d); } catch (err) { console.error(err); } }); }
  };

  // ── Autentikasi ────────────────────────────────────────────────────────
  const Auth = {
    get token() { return localStorage.getItem('oas:token') || ''; },
    get user() { try { return JSON.parse(localStorage.getItem('oas:user') || 'null'); } catch (e) { return null; } },
    set(token, user) { localStorage.setItem('oas:token', token); if (user) localStorage.setItem('oas:user', JSON.stringify(user)); },
    clear() { localStorage.removeItem('oas:token'); localStorage.removeItem('oas:user'); }
  };

  // ── API ────────────────────────────────────────────────────────────────
  class ApiError extends Error { constructor(m, kode, data) { super(m); this.kode = kode || ''; this.data = data; } }
  const urlOk = () => /^https:\/\/script\.google(usercontent)?\.com\//.test(CFG.GAS_URL || '') || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(CFG.GAS_URL || '');

  async function rawCall(body, timeout) {
    if (!urlOk()) return { success: false, kode: 'CONFIG', message: 'GAS_URL belum diisi di js/config.js.' };
    if (!navigator.onLine) return { success: false, kode: 'NETWORK', message: 'Tidak ada koneksi internet.' };
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout || 30000);
    try {
      const res = await fetch(CFG.GAS_URL, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // WAJIB text/plain → tanpa CORS preflight
        body: JSON.stringify(body)
      });
      const txt = await res.text();
      try { return JSON.parse(txt); }
      catch (e) { return { success: false, kode: 'BAD_RESPONSE', message: 'Respons server tidak valid. Pastikan Web App di-deploy dengan akses "Anyone".' }; }
    } catch (e) {
      return { success: false, kode: 'NETWORK', message: e.name === 'AbortError' ? 'Server terlalu lama merespons. Coba lagi.' : 'Gagal terhubung ke server. Periksa koneksi.' };
    } finally { clearTimeout(t); }
  }

  const Api = {
    async call(action, data, opt) {
      opt = opt || {};
      const j = await rawCall({ action, data: data || {}, token: Auth.token }, opt.timeout);
      if (j && j.kode === 'AUTH' && action !== 'auth.login') Bus.emit('auth-expired', j.message);
      Bus.emit('net', j && j.kode !== 'NETWORK');
      return j || { success: false, message: 'Tidak ada respons' };
    },
    async run(action, data, opt) {
      const j = await Api.call(action, data, opt);
      if (!j.success) throw new ApiError(j.message, j.kode, j.data);
      return j.data;
    },
    // Baca: deduplikasi in-flight + batch otomatis dalam satu tick (gas-scale-turbo §4)
    _inflight: {}, _q: [], _t: null,
    read(action, data) {
      const k = action + '|' + JSON.stringify(data || {});
      if (Api._inflight[k]) return Api._inflight[k];
      const p = new Promise((res, rej) => {
        Api._q.push({ action, data: data || {}, res, rej });
        if (!Api._t) Api._t = setTimeout(Api._flush, 0);
      });
      Api._inflight[k] = p;
      const bersih = () => { delete Api._inflight[k]; };
      p.then(bersih, bersih);
      return p;
    },
    async _flush() {
      const items = Api._q.splice(0);
      Api._t = null;
      if (!items.length) return;
      if (items.length === 1) {
        const it = items[0];
        try { it.res(await Api.run(it.action, it.data)); } catch (e) { it.rej(e); }
        return;
      }
      const j = await Api.call('batch', { calls: items.map((x) => ({ action: x.action, data: x.data })) });
      items.forEach((it, i) => {
        const r = j.success ? j.data[i] : j;
        if (r && r.success) it.res(r.data); else it.rej(new ApiError((r && r.message) || 'Gagal', r && r.kode));
      });
    }
  };

  // ── Cache SWR per pengguna (memori + localStorage) ────────────────────
  const Store = {
    mem: new Map(),
    k(key) { const u = Auth.user; return 'oas:c:' + (u ? u.username : '_') + ':' + key; },
    get(key) {
      if (Store.mem.has(key)) return Store.mem.get(key);
      try { const e = JSON.parse(localStorage.getItem(Store.k(key)) || 'null'); if (e) Store.mem.set(key, e); return e; } catch (e) { return null; }
    },
    set(key, v) {
      const e = { t: Date.now(), v };
      Store.mem.set(key, e);
      try { localStorage.setItem(Store.k(key), JSON.stringify(e)); } catch (err) { /* kuota penuh → hanya memori */ }
      return v;
    },
    del(key) { Store.mem.delete(key); localStorage.removeItem(Store.k(key)); },
    clearAll() {
      Store.mem.clear();
      Object.keys(localStorage).filter((k) => k.indexOf('oas:c:') === 0).forEach((k) => localStorage.removeItem(k));
    }
  };
  /** Tampilkan cache seketika, lalu segarkan di latar (stale-while-revalidate). */
  function swr(key, action, data, opt) {
    opt = opt || {};
    const c = Store.get(key);
    if (c && opt.onData) opt.onData(c.v, { cached: true, t: c.t });
    if (!opt.force && c && Date.now() - c.t < (opt.maxAge || 0)) return Promise.resolve(c.v);
    return Api.read(action, data).then((v) => {
      const sama = c && JSON.stringify(c.v) === JSON.stringify(v);
      Store.set(key, v);
      if (!sama && opt.onData) opt.onData(v, { cached: false, t: Date.now() });
      return v;
    }).catch((e) => {
      if (opt.onError) opt.onError(e, !!c);
      else if (!c || opt.force) toast(e.message, 'err');
      return c ? c.v : null;
    });
  }

  // ── Antrean scan offline (F-24) ────────────────────────────────────────
  const OfflineQ = {
    key: 'oas:offq', syncing: false,
    list() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } },
    save(l) { localStorage.setItem(this.key, JSON.stringify(l)); Bus.emit('offq', l.length); },
    add(item) {
      const l = this.list();
      if (l.some((x) => x.eid === item.eid)) return false;
      l.push(item);
      this.save(l);
      return true;
    },
    async sync() {
      if (this.syncing || !navigator.onLine || !Auth.token) return;
      const l = this.list();
      if (!l.length) return;
      this.syncing = true;
      Bus.emit('offq-sync', true);
      try {
        const batch = l.slice(0, 40);
        const res = await Api.run('scan.sync', { items: batch }, { timeout: 60000 });
        const selesai = new Set();
        res.hasil.forEach((r) => {
          if (r.success || r.permanen) selesai.add(r.eid);
          if (r.permanen) toast('Scan offline ditolak: ' + r.message, 'warn', { ms: 7000 });
        });
        this.save(this.list().filter((x) => !selesai.has(x.eid)));
        const ok = res.hasil.filter((r) => r.success && !r.dup).length;
        if (ok) toast(ok + ' scan offline berhasil disinkronkan.', 'ok');
        Bus.emit('offq-done', res.hasil);
        if (this.list().length && selesai.size) setTimeout(() => this.sync(), 500);
      } catch (e) { /* coba lagi nanti */ }
      finally { this.syncing = false; Bus.emit('offq-sync', false); }
    }
  };
  window.addEventListener('online', () => { Bus.emit('net', true); OfflineQ.sync(); });
  window.addEventListener('offline', () => Bus.emit('net', false));
  setInterval(() => { if (OfflineQ.list().length) OfflineQ.sync(); }, 30000);

  // ── Toast ──────────────────────────────────────────────────────────────
  function toast(msg, type, opt) {
    opt = opt || {};
    let root = $('#toasts');
    if (!root) { root = h('<div id="toasts" class="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(root); }
    const icon = { ok: 'check-circle', err: 'alert-circle', warn: 'alert', info: 'info' }[type || 'info'];
    const el = h(`<div class="toast ${type || 'info'}">${ic(icon)}<div>${esc(msg)}</div>${opt.action ? `<button type="button">${esc(opt.action.label)}</button>` : ''}</div>`);
    if (opt.action) el.querySelector('button').onclick = () => { opt.action.fn(); el.remove(); };
    root.appendChild(el);
    while (root.children.length > 4) root.firstChild.remove();
    setTimeout(() => el.remove(), opt.ms || (type === 'err' ? 6000 : 3500));
  }

  // ── Modal & drawer ─────────────────────────────────────────────────────
  const Modal = {
    open(o) {
      const prevFocus = document.activeElement;
      const ov = h(`<div class="overlay ${o.drawer ? 'drawer-ov' : ''}" role="dialog" aria-modal="true" aria-labelledby="mdl-t"></div>`);
      const box = h(`<div class="${o.drawer ? 'drawer' : 'modal ' + (o.size || '')}">
        <div class="modal-head">${o.icon ? `<div class="title-ic">${ic(o.icon)}</div>` : ''}<h3 id="mdl-t">${esc(o.title || '')}${o.subtitle ? `<div class="fs-12" style="font-weight:600;opacity:.85">${esc(o.subtitle)}</div>` : ''}</h3>
        <button type="button" class="x-btn" aria-label="Tutup">${ic('x')}</button></div>
        <div class="modal-body"></div>${o.actions && o.actions.length ? '<div class="modal-foot"></div>' : ''}</div>`);
      const body = box.querySelector('.modal-body');
      if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
      ov.appendChild(box);
      document.body.appendChild(ov);
      document.body.style.overflow = 'hidden';
      const ctrl = {
        el: box, body, closed: false,
        close(v) {
          if (ctrl.closed) return; ctrl.closed = true;
          ov.remove();
          if (!$('.overlay')) document.body.style.overflow = '';
          document.removeEventListener('keydown', onKey);
          if (o.onClose) o.onClose(v);
          if (prevFocus && prevFocus.focus) prevFocus.focus();
        },
        busy(b, label) {
          $$('.modal-foot .btn', box).forEach((x) => { x.disabled = b; });
          const p = $('.modal-foot .btn[data-primary]', box);
          if (p) { if (b) { p.dataset.lbl = p.innerHTML; p.innerHTML = ic('refresh', 'spin') + ' ' + esc(label || 'Memproses…'); } else if (p.dataset.lbl) p.innerHTML = p.dataset.lbl; }
        }
      };
      const onKey = (e) => {
        if (e.key === 'Escape' && !o.persistent) ctrl.close();
        if (e.key === 'Tab') {
          const f = $$('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', box).filter((x) => x.offsetParent);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      };
      document.addEventListener('keydown', onKey);
      box.querySelector('.x-btn').onclick = () => ctrl.close();
      ov.addEventListener('mousedown', (e) => { if (e.target === ov && !o.persistent) ctrl.close(); });
      if (o.actions) {
        const foot = box.querySelector('.modal-foot');
        o.actions.forEach((a) => {
          const b = h(`<button type="button" class="btn ${a.kind || 'btn-ghost'}" ${a.primary ? 'data-primary' : ''}>${a.icon ? ic(a.icon) : ''}${esc(a.label)}</button>`);
          b.onclick = async () => {
            if (!a.onClick) return ctrl.close();
            try {
              ctrl.busy(true, a.busyLabel);
              const r = await a.onClick(ctrl);
              if (r !== false) ctrl.close(r);
            } catch (e) { toast(e.message || String(e), 'err'); }
            finally { if (!ctrl.closed) ctrl.busy(false); }
          };
          foot.appendChild(b);
        });
      }
      setTimeout(() => { const f = box.querySelector('[autofocus]') || box.querySelector('.modal-body input, .modal-body select, .modal-body textarea') || box.querySelector('.x-btn'); if (f) f.focus(); }, 30);
      return ctrl;
    }
  };
  function confirmDlg(o) {
    return new Promise((resolve) => {
      let hasil = false;
      Modal.open({
        title: o.title || 'Konfirmasi', size: 'sm', icon: o.danger ? 'alert' : 'help',
        body: `<p style="margin:0;line-height:1.6">${o.html || esc(o.message || '')}</p>`,
        actions: [
          { label: o.cancel || 'Batal', kind: 'btn-ghost' },
          { label: o.ok || 'Ya, lanjutkan', kind: o.danger ? 'btn-danger' : 'btn-primary', primary: true, onClick: () => { hasil = true; } }
        ],
        onClose: () => resolve(hasil)
      });
    });
  }
  function promptDlg(o) {
    return new Promise((resolve) => {
      let hasil = null;
      const id = 'pr' + Math.random().toString(36).slice(2, 7);
      Modal.open({
        title: o.title, size: 'sm', icon: o.icon || 'edit',
        body: `<div class="field"><label for="${id}">${esc(o.label || '')}</label>${o.multiline ? `<textarea id="${id}" class="txt" rows="3" placeholder="${esc(o.placeholder || '')}">${esc(o.value || '')}</textarea>` : `<input id="${id}" class="inp" value="${esc(o.value || '')}" placeholder="${esc(o.placeholder || '')}">`}${o.hint ? `<span class="hint">${esc(o.hint)}</span>` : ''}</div>`,
        actions: [{ label: 'Batal' }, {
          label: o.ok || 'Simpan', kind: o.danger ? 'btn-danger' : 'btn-primary', primary: true, onClick: () => {
            const v = $('#' + id).value.trim();
            if (o.required && v.length < (o.min || 1)) { toast(o.requiredMsg || 'Isian wajib diisi.', 'warn'); return false; }
            hasil = v;
          }
        }],
        onClose: () => resolve(hasil)
      });
    });
  }

  // ── Komponen kecil ─────────────────────────────────────────────────────
  const UI = {
    avatar(nama, size) { return `<span class="avatar ${size || ''} ${F.avCls(nama)}" aria-hidden="true">${esc(F.inisial(nama))}</span>`; },
    status(st, extra) {
      const m = {
        Hadir: ['t-hadir', 'check-circle', 'Hadir'], H: ['t-hadir', 'check-circle', 'Hadir'],
        Terlambat: ['t-telat', 'clock', 'Terlambat'], T: ['t-telat', 'clock', 'Terlambat'],
        Izin: ['t-izin', 'file', 'Izin'], I: ['t-izin', 'file', 'Izin'],
        Sakit: ['t-izin', 'medical', 'Sakit'], S: ['t-izin', 'medical', 'Sakit'],
        Dispensasi: ['t-dsp', 'award', 'Dispensasi'], D: ['t-dsp', 'award', 'Dispensasi'],
        Alpa: ['t-alpa', 'alert', 'Alpa'], A: ['t-alpa', 'alert', 'Alpa'],
        Pulang: ['t-violet', 'door', 'Pulang'], Belum: ['t-gray', 'hourglass', 'Belum Hadir'],
        Menunggu: ['t-telat', 'hourglass', 'Menunggu'], Disetujui: ['t-hadir', 'check-circle', 'Disetujui'], Ditolak: ['t-alpa', 'x-circle', 'Ditolak']
      }[st] || ['t-gray', 'dot', st || '-'];
      return `<span class="tag ${m[0]}">${ic(m[1])}${esc(extra || m[2])}</span>`;
    },
    metode(m) {
      const x = { QR: ['qr', 'QR Code', 't-izin'], RFID: ['nfc', 'RFID', 't-hadir'], WAJAH: ['face', 'Wajah', 't-violet'], MANUAL: ['keyboard', 'Manual', 't-telat'], SISTEM: ['cpu', 'Sistem', 't-gray'], MIGRASI: ['database', 'Migrasi', 't-gray'] }[m] || ['dot', m || '-', 't-gray'];
      return `<span class="tag ${x[2]}">${ic(x[0])}${esc(x[1])}</span>`;
    },
    kelas(k) { return `<span class="chip-kelas">${esc(k || '-')}</span>`; },
    empty(icon, title, text) { return `<div class="empty">${ic(icon || 'inbox')}<b>${esc(title || 'Belum ada data')}</b>${esc(text || '')}</div>`; },
    sk(n) { return Array.from({ length: n || 3 }, (_, i) => `<div class="sk sk-line" style="width:${90 - i * 12}%"></div>`).join(''); },
    seg(items, val, cls) {
      return `<div class="seg ${cls || ''}" role="tablist">${items.map((x) => `<button type="button" role="tab" data-v="${esc(x.v)}" aria-selected="${String(x.v) === String(val)}">${x.icon ? ic(x.icon) : ''}${esc(x.label)}${x.count !== undefined ? `<span class="count" style="${x.countStyle || 'background:var(--violet-100);color:var(--violet-dark)'}">${esc(x.count)}</span>` : ''}</button>`).join('')}</div>`;
    },
    bindSeg(root, fn) {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('.seg button[data-v]');
        if (!b || !root.contains(b)) return;
        $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-selected', String(x === b)));
        fn(b.dataset.v, b);
      });
    },
    kelasOptions(list, val, semua) {
      return (semua ? `<option value="">${esc(semua)}</option>` : '') + list.map((k) => `<option value="${esc(k.kelas || k)}" ${String(val) === String(k.kelas || k) ? 'selected' : ''}>${esc(k.kelas || k)}</option>`).join('');
    },
    btnBusy(b, on, label) {
      if (!b) return;
      if (on) { b.dataset.lbl = b.innerHTML; b.classList.add('busy'); b.innerHTML = ic('refresh', 'spin') + (label ? ' ' + esc(label) : ''); }
      else { b.classList.remove('busy'); if (b.dataset.lbl) b.innerHTML = b.dataset.lbl; }
    },
    pageHead(o) {
      return `<div class="page-head"><div class="ph-left"><div>${o.kicker ? `<div class="kicker">${o.kicker}</div>` : ''}<h1 class="page-title ${o.violet ? 'violet' : ''}">${esc(o.title)}${o.pill ? ` <span class="tag t-violet" style="vertical-align:middle;font-size:11.5px;letter-spacing:.04em">${esc(o.pill)}</span>` : ''}</h1>${o.sub ? `<p class="page-sub">${esc(o.sub)}</p>` : ''}</div>
        <div class="ph-actions">${o.add ? `<button type="button" class="btn btn-success fab" data-act="add" aria-label="${esc(o.add)}" title="${esc(o.add)}">${ic('plus')}</button>` : ''}${o.refresh !== false ? `<button type="button" class="btn btn-primary fab" data-act="refresh" aria-label="Segarkan data" title="Segarkan data">${ic('refresh')}</button>` : ''}</div></div>
        <div class="ph-right">${o.right || ''}</div></div>`;
    },
    spinRefresh(root, on) { const b = root.querySelector('[data-act="refresh"] .ic'); if (b) b.classList.toggle('spin', !!on); }
  };

  // ── Tabel berpaginasi (render ulang tbody saja, tanpa destroy) ────────
  class Table {
    constructor(el, o) {
      this.el = el; this.o = Object.assign({ size: 10, sizes: [10, 25, 50, 100], key: 'id', empty: ['inbox', 'Belum ada data', ''] }, o);
      this.rows = []; this.page = 1; this.size = this.o.size; this.sel = new Set(); this.sort = this.o.sort || null; this.open = null;
      el.addEventListener('click', (e) => this._click(e));
      el.addEventListener('change', (e) => this._change(e));
    }
    set(rows, keepPage) { this.rows = rows || []; if (!keepPage) this.page = 1; this._prune(); this.render(); }
    _prune() { const ada = new Set(this.rows.map((r) => String(r[this.o.key]))); this.sel.forEach((k) => { if (!ada.has(k)) this.sel.delete(k); }); }
    sorted() {
      if (!this.sort) return this.rows;
      const c = this.o.columns.find((x) => x.k === this.sort.k);
      const f = c && c.sortVal ? c.sortVal : (r) => r[this.sort.k];
      const d = this.sort.dir;
      return this.rows.slice().sort((a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * d; });
    }
    render() {
      const o = this.o, cols = o.columns.filter((c) => !c.hide);
      const all = this.sorted();
      const pages = Math.max(1, Math.ceil(all.length / this.size));
      if (this.page > pages) this.page = pages;
      const start = (this.page - 1) * this.size;
      const view = all.slice(start, start + this.size);
      const allSel = view.length && view.every((r) => this.sel.has(String(r[o.key])));
      const head = `<tr>${o.selectable ? `<th class="ck"><input type="checkbox" data-ck="all" aria-label="Pilih semua di halaman ini" ${allSel ? 'checked' : ''}></th>` : ''}${cols.map((c) => `<th class="${c.th || ''} ${c.sort ? 'sortable' : ''}" ${c.sort ? `data-sort="${c.k}" aria-sort="${this.sort && this.sort.k === c.k ? (this.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"` : ''} ${c.w ? `style="width:${c.w}"` : ''}>${esc(c.label)}${this.sort && this.sort.k === c.k ? (this.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr>`;
      const body = view.length ? view.map((r) => {
        const key = String(r[o.key]);
        const cls = [this.sel.has(key) ? 'sel' : '', this.open === key ? 'open' : '', o.rowClass ? o.rowClass(r) : ''].join(' ');
        let tr = `<tr class="${cls}" data-key="${esc(key)}">${o.selectable ? `<td class="ck"><input type="checkbox" data-ck="${esc(key)}" aria-label="Pilih baris" ${this.sel.has(key) ? 'checked' : ''}></td>` : ''}${cols.map((c) => `<td class="${c.td || ''}">${c.r ? c.r(r) : esc(r[c.k])}</td>`).join('')}</tr>`;
        if (this.open === key && o.expand) tr += `<tr class="sub"><td colspan="${cols.length + (o.selectable ? 1 : 0)}">${o.expand(r)}</td></tr>`;
        return tr;
      }).join('') : `<tr><td colspan="${cols.length + (o.selectable ? 1 : 0)}">${UI.empty.apply(null, o.empty)}</td></tr>`;
      const pg = this._pager(all.length, pages);
      this.el.innerHTML = `<div class="tbl-wrap"><table class="tbl ${o.cls || ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>${o.pager === false ? '' : pg}`;
      if (o.onRender) o.onRender(view);
    }
    _pager(total, pages) {
      const p = this.page, nums = [];
      for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
      const from = total ? (p - 1) * this.size + 1 : 0, to = Math.min(total, p * this.size);
      return `<div class="pager"><div class="pages"><button type="button" class="pg" data-pg="${p - 1}" ${p <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">${ic('chevron-left', 'ic-sm')}</button>${nums.map((n) => n === '…' ? '<span style="padding:0 4px">…</span>' : `<button type="button" class="pg" data-pg="${n}" ${n === p ? 'aria-current="page"' : ''}>${n}</button>`).join('')}<button type="button" class="pg" data-pg="${p + 1}" ${p >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">${ic('chevron-right', 'ic-sm')}</button></div>
        <div class="row row-wrap gap-12"><label class="row">Baris per halaman: <select class="sel" data-size aria-label="Baris per halaman">${this.o.sizes.map((s) => `<option ${s === this.size ? 'selected' : ''}>${s}</option>`).join('')}</select></label><span>Menampilkan <b>${from}–${to}</b> dari <b>${F.num(total)}</b> ${esc(this.o.unit || 'data')}</span></div></div>`;
    }
    _click(e) {
      const pg = e.target.closest('[data-pg]');
      if (pg && !pg.disabled) { this.page = Number(pg.dataset.pg); this.render(); this.el.querySelector('.tbl-wrap').scrollIntoView({ block: 'nearest' }); return; }
      const th = e.target.closest('th[data-sort]');
      if (th) { const k = th.dataset.sort; this.sort = this.sort && this.sort.k === k ? { k, dir: -this.sort.dir } : { k, dir: 1 }; this.render(); return; }
      const act = e.target.closest('[data-act]');
      if (act && this.o.onAction) {
        const tr = act.closest('tr[data-key]');
        const key = tr ? tr.dataset.key : act.dataset.key;
        const row = this.rows.find((r) => String(r[this.o.key]) === key);
        if (act.dataset.act === 'expand') { this.open = this.open === key ? null : key; this.render(); return; }
        this.o.onAction(act.dataset.act, row, act, e);
      }
    }
    _change(e) {
      const ck = e.target.closest('[data-ck]');
      if (ck) {
        const start = (this.page - 1) * this.size;
        if (ck.dataset.ck === 'all') this.sorted().slice(start, start + this.size).forEach((r) => { const k = String(r[this.o.key]); if (ck.checked) this.sel.add(k); else this.sel.delete(k); });
        else if (ck.checked) this.sel.add(ck.dataset.ck); else this.sel.delete(ck.dataset.ck);
        this.render();
        if (this.o.onSelect) this.o.onSelect(this.sel);
        return;
      }
      if (e.target.matches('[data-size]')) { this.size = Number(e.target.value); this.page = 1; this.render(); }
    }
    clearSel() { this.sel.clear(); this.render(); if (this.o.onSelect) this.o.onSelect(this.sel); }
  }

  // ── Pemuat pustaka pihak ketiga (lazy, sekali) ─────────────────────────
  const LIBS = {
    qr: ['https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'],
    face: ['https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js'],
    xlsx: ['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'],
    pdf: ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'],
    qrgen: ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js']
  };
  const FACE_MODEL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/';
  const _scripts = {};
  function loadScript(src) {
    if (_scripts[src]) return _scripts[src];
    _scripts[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => res(); s.onerror = () => { delete _scripts[src]; rej(new Error('Gagal memuat pustaka. Periksa koneksi internet.')); };
      document.head.appendChild(s);
    });
    return _scripts[src];
  }
  const Lib = { async need(name) { for (const src of LIBS[name]) await loadScript(src); }, FACE_MODEL };

  // ── Ekspor Excel & PDF ─────────────────────────────────────────────────
  async function exportXlsx(sheets, filename) {
    await Lib.need('xlsx');
    const wb = XLSX.utils.book_new();
    sheets.forEach((s) => {
      const ws = XLSX.utils.aoa_to_sheet(s.rows);
      ws['!cols'] = (s.rows[0] || []).map((_, i) => ({ wch: Math.min(40, Math.max(8, ...s.rows.slice(0, 200).map((r) => String(r[i] === undefined ? '' : r[i]).length + 2))) }));
      XLSX.utils.book_append_sheet(wb, ws, String(s.name).slice(0, 31));
    });
    XLSX.writeFile(wb, filename.replace(/[^\w\-. ]+/g, '_') + '.xlsx');
  }
  async function exportPdf(o) {
    await Lib.need('pdf');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: o.landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(108, 95, 199); doc.rect(0, 0, W, 22, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(o.title, 12, 10);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(o.subtitle || '', 12, 16);
    doc.setTextColor(46, 42, 82);
    doc.autoTable({
      head: [o.head], body: o.body, startY: 28, styles: { fontSize: o.fontSize || 8, cellPadding: 1.8, textColor: [46, 42, 82] },
      headStyles: { fillColor: [108, 95, 199], textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [247, 246, 253] },
      margin: { left: 10, right: 10 }, didDrawPage: () => {
        doc.setFontSize(8); doc.setTextColor(98, 94, 135);
        doc.text('OAS · Online Attendance System · dicetak ' + new Date().toLocaleString('id-ID'), 10, doc.internal.pageSize.getHeight() - 6);
      }
    });
    doc.save(o.filename.replace(/[^\w\-. ]+/g, '_') + '.pdf');
  }
  function downloadText(text, name, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ── Berkas → base64 (gambar dikompres) ─────────────────────────────────
  function fileToB64(file, maxDim) {
    return new Promise((resolve, reject) => {
      if (file.size > 10 * 1024 * 1024) return reject(new Error('Berkas lebih dari 10 MB.'));
      const rd = new FileReader();
      rd.onerror = () => reject(new Error('Gagal membaca berkas.'));
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        rd.onload = () => resolve({ nama: file.name, mime: file.type, b64: String(rd.result).split(',')[1], size: file.size });
        return rd.readAsDataURL(file);
      }
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, (maxDim || 1600) / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/jpeg', 0.82);
          resolve({ nama: file.name.replace(/\.\w+$/, '.jpg'), mime: 'image/jpeg', b64: url.split(',')[1], size: Math.round(url.length * 0.75) });
        };
        img.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  // ── Bunyi & getar (umpan balik scan) ───────────────────────────────────
  let _ac = null;
  const Beep = {
    on: localStorage.getItem('oas:beep') !== '0',
    set(v) { this.on = v; localStorage.setItem('oas:beep', v ? '1' : '0'); },
    play(kind) {
      if (navigator.vibrate) navigator.vibrate(kind === 'err' ? [80, 60, 80] : 60);
      if (!this.on) return;
      try {
        _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
        const tones = kind === 'err' ? [[260, 0], [200, 0.16]] : kind === 'warn' ? [[620, 0], [520, 0.12]] : [[880, 0], [1320, 0.09]];
        tones.forEach(([f, d]) => {
          const o = _ac.createOscillator(), g = _ac.createGain();
          o.frequency.value = f; o.type = 'sine';
          g.gain.setValueAtTime(0.0001, _ac.currentTime + d);
          g.gain.exponentialRampToValueAtTime(0.25, _ac.currentTime + d + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, _ac.currentTime + d + 0.14);
          o.connect(g); g.connect(_ac.destination); o.start(_ac.currentTime + d); o.stop(_ac.currentTime + d + 0.16);
        });
      } catch (e) { /* abaikan */ }
    }
  };

  // ── Polling adaptif (aktif 20 dtk, diam 60 dtk, berhenti saat tab tersembunyi) ─
  let _lastInput = Date.now();
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { _lastInput = Date.now(); }, { passive: true }));
  function poller(fn, activeMs, idleMs) {
    let t = null, on = false;
    const tick = async () => {
      if (!on) return;
      if (document.visibilityState === 'visible' && navigator.onLine) { try { await fn(); } catch (e) { /* abaikan */ } }
      const idle = Date.now() - _lastInput > 120000;
      t = setTimeout(tick, idle ? (idleMs || 60000) : (activeMs || 20000));
    };
    return {
      start(now) { if (on) return; on = true; t = setTimeout(tick, now ? 0 : (activeMs || 20000)); },
      stop() { on = false; clearTimeout(t); }
    };
  }

  Object.assign(OAS, { CFG, $, $$, esc, ic, h, debounce, sleep, F, BULAN, BLN, HARI, ymd, hms, addDays, Bus, Auth, Api, ApiError, Store, swr, OfflineQ, toast, Modal, confirmDlg, promptDlg, UI, Table, Lib, exportXlsx, exportPdf, downloadText, fileToB64, Beep, poller, urlOk });
})();
