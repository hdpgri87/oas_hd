/* OAS · Scan Absensi (F-01…F-04, F-13, F-24) — layar gerbang yang dioptimalkan untuk HP. */
(function () {
  'use strict';
  const { $, $$, esc, ic, F, UI, Api, Store, OfflineQ, Bus, toast, Beep, Lib, poller } = OAS;
  const App = () => OAS.App;
  let el, mode = localStorage.getItem('oas:scanmode') || 'QR', qr = null, nfcAbort = null, face = null, clock = null, feedPoll = null, clearT = null;
  let sesi = [];          // hasil scan sesi ini (paling baru di depan)
  let feedServer = [];
  const lastCode = {};    // debounce lokal: kode → waktu

  // ── Pengiriman scan (dipakai juga oleh dialog manual) ─────────────────
  function siswaDari(p) {
    const st = App().state;
    if (p.nis) return App().siswaByNis.get(p.nis);
    if (p.qr) { const x = String(p.qr).split('|'); return App().siswaByNis.get(x[0] === 'OAS1' ? x[1] : String(p.qr).trim()); }
    if (p.payload) { const x = String(p.payload).split('|'); return App().siswaByNis.get(x[1]); }
    if (p.uid) { const u = String(p.uid).toUpperCase().replace(/[^0-9A-F]/g, ''); return st.siswa.find((s) => s.u && s.u === u); }
    return null;
  }
  function prediksi() {
    const j = App().jadwal(), jam = App().jamKini();
    if (jam.slice(0, 5) >= j.pulang) return { jenis: 'PULANG', status: 'Pulang', jam };
    return { jenis: 'MASUK', status: jam.slice(0, 5) <= j.batas ? 'Hadir' : 'Terlambat', jam };
  }

  async function kirim(p, sLokal) {
    const s = sLokal || siswaDari(p);
    const pr = prediksi();
    const kunci = s ? s.n : (p.uid || p.qr || '').slice(0, 24);
    const eid = App().today().replace(/-/g, '') + '-' + kunci + '-' + pr.jenis;
    tampil({ state: 'wait', s, pr, metode: p.mode });
    const j = await Api.call('scan.submit', p, { timeout: 15000 });
    if (j.success) {
      const d = j.data;
      const st = d.dup ? 'dup' : d.jenis === 'PULANG' ? 'out' : d.status === 'Terlambat' ? 'late' : 'ok';
      Beep.play(d.dup ? 'warn' : st === 'late' ? 'warn' : 'ok');
      tampil({ state: st, d, msg: j.message });
      if (!d.dup) catat(d);
      return d;
    }
    if (j.kode === 'NETWORK' || j.kode === 'BAD_RESPONSE') {
      const item = Object.assign({}, p, { eid, ts: App().now().getTime(), offline: true, _nama: s ? s.m : '', _kelas: s ? s.k : '' });
      const baru = OfflineQ.add(item);
      Beep.play(baru ? 'ok' : 'warn');
      tampil({ state: 'off', s, pr, metode: p.mode, msg: baru ? 'Disimpan di perangkat. Akan dikirim otomatis saat koneksi pulih.' : 'Scan ini sudah ada di antrean offline.' });
      if (baru && s) catat({ nis: s.n, nama: s.m, kelas: s.k, jam: pr.jam, status: pr.status === 'Pulang' ? 'Hadir' : pr.status, metode: p.mode, jenis: pr.jenis, offline: true });
      return null;
    }
    Beep.play(j.kode === 'COOLDOWN' ? 'warn' : 'err');
    if (j.kode === 'COOLDOWN' && j.data) tampil({ state: 'dup', d: Object.assign({ metode: p.mode }, j.data), msg: j.message });
    else tampil({ state: 'err', s, msg: j.message, metode: p.mode });
    return null;
  }
  OAS.Scan = { kirim };

  function terima(p) {
    const k = p.qr || p.uid || p.nis;
    const now = Date.now();
    if (lastCode[k] && now - lastCode[k] < 4000) return;   // cegah pembacaan beruntun kamera
    lastCode[k] = now;
    kirim(p);
  }

  // ── Panel hasil ────────────────────────────────────────────────────────
  function tampil(o) {
    if (!el || el.hidden) {
      if (o.state === 'wait') return;
      const nm = o.d ? o.d.nama : (o.s ? o.s.m : '');
      toast((nm ? nm + ': ' : '') + (o.msg || ''), o.state === 'err' ? 'err' : (o.state === 'dup' || o.state === 'off') ? 'warn' : 'ok');
      return;
    }
    const box = $('#sc-res', el);
    if (!box) return;
    clearTimeout(clearT);
    const s = o.d ? { m: o.d.nama, n: o.d.nis, k: o.d.kelas } : o.s;
    const B = {
      wait: ['rb-wait', 'refresh', 'Memverifikasi…', 'Mengirim ke server'],
      ok: ['rb-ok', 'check-circle', 'Absensi berhasil dicatat!', 'Hadir tepat waktu'],
      late: ['rb-late', 'clock', 'Tercatat terlambat', 'Melewati batas jam masuk'],
      out: ['rb-out', 'door', 'Absen pulang tercatat', 'Hati-hati di jalan'],
      dup: ['rb-dup', 'info', 'Sudah tercatat sebelumnya', 'Tidak dicatat ulang'],
      err: ['rb-err', 'x-circle', 'Scan ditolak', 'Periksa kartu / data siswa'],
      off: ['rb-off', 'cloud-off', 'Disimpan offline', 'Sinkron otomatis saat online']
    }[o.state];
    const stTag = o.d ? (o.d.jenis === 'PULANG' && !o.d.dup ? UI.status('Pulang') : UI.status(o.d.status)) : (o.pr ? UI.status(o.pr.status === 'Pulang' ? 'Pulang' : o.pr.status, (o.pr.status === 'Pulang' ? 'Pulang' : o.pr.status) + ' (perkiraan)') : '');
    const jam = o.d ? o.d.jam : (o.pr ? o.pr.jam : App().jamKini());
    const met = o.d ? o.d.metode : o.metode;
    box.innerHTML = `<div class="result" aria-live="assertive">
      <div class="res-banner ${B[0]}">${ic(B[1], o.state === 'wait' ? 'spin' : '')}<div>${esc(B[2])}<small>${esc(o.msg || B[3])}</small></div></div>
      ${s ? `<div class="res-who">${UI.avatar(s.m, 'xl')}<h3>${esc(s.m)}</h3><div class="muted fs-13">Nomor Induk Siswa: <b class="mono">${esc(s.n)}</b></div><div class="row row-wrap mt-8" style="justify-content:center">${UI.kelas(s.k)}${stTag}</div></div>` : `<div class="res-who">${UI.avatar('?', 'xl')}<h3>Siswa tidak dikenali</h3></div>`}
      <div class="res-tiles"><div class="tile"><span class="lbl">Waktu pemindaian</span><b class="mono">${esc(jam)} WIB</b>${o.d && o.d.jenis === 'MASUK' && !o.d.dup ? `<span class="fs-12 ${o.d.status === 'Hadir' ? '' : ''}" style="color:${o.d.status === 'Hadir' ? 'var(--green-ink)' : 'var(--amber-ink)'};font-weight:700">Batas ${esc(o.d.batas)}</span>` : ''}</div><div class="tile"><span class="lbl">Metode presensi</span><b style="color:var(--violet-dark)">${esc({ QR: 'QR / Barcode', RFID: 'Kartu RFID', WAJAH: 'Wajah', MANUAL: 'Input Manual' }[met] || met || '-')}</b></div></div>
      ${(o.state === 'ok' || o.state === 'late' || o.state === 'out') && App().set('NOTIF_WA_AKTIF') === 'YA' ? `<div class="note note-info">${ic('message')}<span>Notifikasi WhatsApp ke orang tua masuk antrean pengiriman.</span></div>` : ''}
      <div class="row fs-12 muted" style="justify-content:space-between;margin-top:auto"><button type="button" class="btn btn-ghost btn-sm" id="sc-beep">${ic(Beep.on ? 'volume' : 'volume-x')}Suara ${Beep.on ? 'aktif' : 'mati'}</button><span>${o.state === 'wait' ? '' : 'Bersih otomatis dalam 6 detik'}</span></div></div>`;
    if (o.state !== 'wait') clearT = setTimeout(idle, 6000);
  }
  function idle() {
    const box = el && $('#sc-res', el);
    if (!box) return;
    box.innerHTML = `<div class="result"><div class="res-idle"><div>${ic(mode === 'QR' ? 'qr' : mode === 'RFID' ? 'nfc' : 'face')}<b style="display:block;color:var(--ink);font-size:15px">Siap menerima input</b><span class="fs-13">${mode === 'QR' ? 'Arahkan QR kartu siswa ke kamera, atau gunakan scanner barcode USB.' : mode === 'RFID' ? 'Tempelkan kartu RFID ke belakang HP (Web NFC) atau ke reader USB.' : 'Minta siswa menatap kamera sejenak.'}</span></div></div>
      <div class="row fs-12 muted" style="justify-content:space-between"><button type="button" class="btn btn-ghost btn-sm" id="sc-beep">${ic(Beep.on ? 'volume' : 'volume-x')}Suara ${Beep.on ? 'aktif' : 'mati'}</button><span>Jadwal hari ini: ${esc(App().jadwal().masuk)} · batas ${esc(App().jadwal().batas)} · pulang ${esc(App().jadwal().pulang)}</span></div></div>`;
  }

  // ── Riwayat (sesi lokal + server) ──────────────────────────────────────
  function catat(d) {
    sesi = [d].concat(sesi.filter((x) => !(x.nis === d.nis && x.jenis === d.jenis))).slice(0, 30);
    renderLog();
  }
  function renderLog() {
    if (!el) return;
    const map = new Map();
    feedServer.forEach((x) => map.set(x.nis + x.jenis, x));
    sesi.forEach((x) => map.set(x.nis + x.jenis, Object.assign({}, map.get(x.nis + x.jenis) || {}, x)));
    const rows = Array.from(map.values()).sort((a, b) => (a.jam < b.jam ? 1 : -1)).slice(0, 10);
    const h = rows.filter((x) => x.status === 'Hadir').length, t = rows.filter((x) => x.status === 'Terlambat').length;
    const bisa = App().can(['ADMIN', 'PIKET']);
    $('#sc-log', el).innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Jam</th><th>NIS</th><th>Nama Siswa</th><th>Kelas</th><th>Metode</th><th>Status Kehadiran</th>${bisa ? '<th class="act">Aksi</th>' : ''}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr><td class="mono fw-8" style="color:${r.status === 'Terlambat' ? 'var(--amber-ink)' : 'var(--violet-dark)'}">${esc(r.jam)}</td><td class="mono">${esc(r.nis)}</td><td><div class="cell-user" style="min-width:150px">${UI.avatar(r.nama, 'sm')}<span class="nm">${esc(r.nama)}</span></div></td><td>${esc(r.kelas)}</td><td>${UI.metode(r.metode)}</td><td>${r.jenis === 'PULANG' ? UI.status('Pulang') : UI.status(r.status)}${r.offline ? ' <span class="tag t-violet">' + ic('cloud-off') + 'Offline</span>' : ''}</td>${bisa ? `<td class="act"><button type="button" class="btn btn-success ib" data-kor="${esc(r.nis)}" aria-label="Koreksi ${esc(r.nama)}" title="Koreksi">${ic('edit')}</button></td>` : ''}</tr>`).join('') : `<tr><td colspan="7">${UI.empty('history', 'Belum ada scan hari ini', 'Riwayat terbaru tampil di sini secara real-time.')}</td></tr>`}</tbody></table></div>`;
    $('#sc-cnt', el).innerHTML = `<span class="tag t-hadir">Hadir: ${h}</span><span class="tag t-telat">Terlambat: ${t}</span>`;
  }
  async function loadFeed() {
    try { const d = await Api.read('scan.feed', { limit: 15 }); feedServer = d.items; renderLog(); } catch (e) { /* offline */ }
  }

  // ── Mode QR (kamera) ───────────────────────────────────────────────────
  let facing = localStorage.getItem('oas:cam') || 'environment';
  async function mulaiQR() {
    const st = $('#sc-stage', el);
    st.innerHTML = `<div id="qr-reader"></div><div class="scan-frame"></div><div class="stage-badge"><span class="rec">● LIVE</span><span id="sc-cam-lbl">${facing === 'user' ? 'Kamera depan' : 'Kamera belakang'}</span></div>
      <div class="stage-ctrl"><button type="button" id="sc-flip" aria-label="Ganti kamera" title="Ganti kamera">${ic('switch-camera')}</button></div><div class="stage-foot"><span>${ic('scan', 'ic-sm')}SIAP MENERIMA INPUT</span></div>`;
    try {
      await Lib.need('qr');
      if (mode !== 'QR' || !el || el.hidden) return;
      qr = new Html5Qrcode('qr-reader', { verbose: false });
      await qr.start({ facingMode: facing }, { fps: 12, aspectRatio: 1.333, disableFlip: false }, (text) => terima({ mode: 'QR', qr: text }), () => {});
    } catch (e) {
      qr = null;
      st.innerHTML = `<div class="stage-msg">${ic('camera')}<b>Kamera tidak dapat dibuka</b><p class="fs-13" style="opacity:.9">${esc(/Permission|NotAllowed/i.test(String(e)) ? 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser untuk situs ini.' : (e && e.message) || String(e))}</p><button type="button" class="btn btn-white btn-sm" id="sc-retry">${ic('refresh')}Coba lagi</button><p class="fs-12" style="opacity:.8;margin-top:12px">Scanner barcode USB tetap berfungsi tanpa kamera.</p></div>`;
    }
  }
  async function stopQR() { if (qr) { try { await qr.stop(); qr.clear(); } catch (e) { /* abaikan */ } qr = null; } }

  // ── Mode RFID (Web NFC + reader USB keyboard) ──────────────────────────
  function stageRFID() {
    const ada = 'NDEFReader' in window;
    $('#sc-stage', el).innerHTML = `<div class="stage-msg"><div class="nfc-anim">${ic('nfc')}</div><b style="font-size:16px">${ada ? 'Tap kartu RFID ke belakang HP' : 'Tempelkan kartu pada reader USB'}</b>
      <p class="fs-13" style="opacity:.9">${ada ? 'Web NFC tersedia di perangkat ini.' : 'Web NFC hanya tersedia di Chrome Android. Reader RFID USB (mode keyboard) tetap dapat dipakai.'}</p>
      ${ada ? `<button type="button" class="btn btn-white" id="sc-nfc">${ic('play')}${nfcAbort ? 'NFC aktif — membaca…' : 'Mulai baca NFC'}</button>` : ''}</div>
      <div class="stage-foot"><span>${ic('keyboard', 'ic-sm')}READER USB: SIAP</span></div>`;
  }
  async function mulaiNFC() {
    if (nfcAbort) return;
    try {
      const reader = new NDEFReader();
      nfcAbort = new AbortController();
      await reader.scan({ signal: nfcAbort.signal });
      reader.onreading = (ev) => {
        let payload = '';
        for (const r of ev.message.records) {
          if (r.recordType === 'text' || r.recordType === 'url' || r.recordType === 'mime') {
            try { payload = new TextDecoder(r.encoding || 'utf-8').decode(r.data); } catch (e) { /* abaikan */ }
            if (payload.indexOf('OAS1|') === 0) break;
          }
        }
        terima({ mode: 'RFID', uid: ev.serialNumber, payload: payload.indexOf('OAS1|') === 0 ? payload : '' });
      };
      reader.onreadingerror = () => toast('Kartu tidak terbaca. Tempelkan lebih lama.', 'warn');
      stageRFID();
      toast('Pembaca NFC aktif.', 'ok');
    } catch (e) {
      nfcAbort = null;
      toast(/NotAllowed/i.test(e.name) ? 'Izin NFC ditolak. Aktifkan NFC di pengaturan HP.' : 'NFC tidak dapat dimulai: ' + e.message, 'err');
    }
  }
  function stopNFC() { if (nfcAbort) { nfcAbort.abort(); nfcAbort = null; } }

  /** Penangkap input "keyboard wedge" (scanner barcode / reader RFID USB): rentetan karakter cepat diakhiri Enter.
   *  Dibedakan dari ketikan manusia lewat kecepatan rata-rata (< 60 ms/karakter), toleran terhadap jeda sesaat. */
  let wedgeBuf = '', wedgeT = 0, wedgeStart = 0;
  function onKey(e) {
    if (!el || el.hidden) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if ((tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) && !e.target.classList.contains('wedge')) return;
    const now = Date.now();
    if (now - wedgeT > 400) { wedgeBuf = ''; wedgeStart = now; }
    wedgeT = now;
    if (e.key === 'Enter') {
      const v = wedgeBuf.trim();
      const cepat = v.length && (now - wedgeStart) / v.length < 60;
      wedgeBuf = '';
      if (v.length >= 4 && cepat) {
        e.preventDefault();
        if (v.indexOf('OAS1|') === 0 || App().siswaByNis.has(v)) terima({ mode: 'QR', qr: v });
        else terima({ mode: 'RFID', uid: v });
      }
      return;
    }
    if (e.key.length === 1) { if (!wedgeBuf) wedgeStart = now; wedgeBuf += e.key; }
  }

  // ── Mode Wajah (face-api.js di browser; hanya descriptor dikirim) ──────
  async function wajahSiap() {
    await Lib.need('face');
    const fa = window.faceapi;
    if (!fa.nets.tinyFaceDetector.isLoaded) {
      await fa.nets.tinyFaceDetector.loadFromUri(Lib.FACE_MODEL);
      await fa.nets.faceLandmark68TinyNet.loadFromUri(Lib.FACE_MODEL);
      await fa.nets.faceRecognitionNet.loadFromUri(Lib.FACE_MODEL);
    }
    return fa;
  }
  OAS.Wajah = { siap: wajahSiap };
  async function mulaiWajah() {
    const st = $('#sc-stage', el);
    st.innerHTML = `<div class="stage-msg" id="fw-msg"><div class="loader"></div><p class="fs-13">Memuat model pengenalan wajah (±7 MB, sekali saja)…</p></div>`;
    try {
      const fa = await wajahSiap();
      const ver = App().state.ver ? App().state.ver.FACE : '';
      let fl = Store.get('faces');
      if (!fl || fl.v.ver !== ver) fl = { v: Store.set('faces', await Api.run('siswa.faceList')) };
      if (mode !== 'WAJAH' || !el || el.hidden) return;
      const items = fl.v.items || [];
      if (!items.length) { st.innerHTML = `<div class="stage-msg">${ic('face')}<b>Belum ada wajah terdaftar</b><p class="fs-13">Daftarkan wajah siswa melalui Data Siswa → Detail → Daftarkan Wajah (dengan persetujuan orang tua).</p></div>`; return; }
      const matcher = new fa.FaceMatcher(items.map(([nis, d]) => new fa.LabeledFaceDescriptors(nis, [new Float32Array(d)])), Number(App().set('WAJAH_AMBANG')) || 0.5);
      st.innerHTML = `<video id="fw-v" autoplay muted playsinline></video><canvas class="face-canvas" id="fw-c"></canvas><div class="stage-badge"><span class="rec">● LIVE</span><span>${items.length} wajah terdaftar</span></div><div class="stage-foot"><span id="fw-st">${ic('face', 'ic-sm')}MENCARI WAJAH…</span></div>`;
      const video = $('#fw-v', st), cv = $('#fw-c', st);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      video.srcObject = stream;
      face = { stream, run: true, streak: { nis: '', n: 0 }, cool: {} };
      const opt = new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
      const loop = async () => {
        if (!face || !face.run) return;
        if (video.readyState >= 2) {
          const r = await fa.detectSingleFace(video, opt).withFaceLandmarks(true).withFaceDescriptor();
          const ctx = cv.getContext('2d');
          cv.width = video.videoWidth; cv.height = video.videoHeight;
          ctx.clearRect(0, 0, cv.width, cv.height);
          if (r && face) {
            const m = matcher.findBestMatch(r.descriptor);
            const kenal = m.label !== 'unknown';
            const b = r.detection.box;
            ctx.lineWidth = 4; ctx.strokeStyle = kenal ? '#3FCB78' : '#F5A03C';
            ctx.strokeRect(b.x, b.y, b.width, b.height);
            const s = kenal ? App().siswaByNis.get(m.label) : null;
            $('#fw-st', st).innerHTML = kenal ? ic('check', 'ic-sm') + esc((s ? s.m : m.label) + ' · ' + (1 - m.distance).toFixed(2)) : ic('face', 'ic-sm') + 'WAJAH TIDAK DIKENALI';
            if (kenal) {
              face.streak = face.streak.nis === m.label ? { nis: m.label, n: face.streak.n + 1 } : { nis: m.label, n: 1 };
              if (face.streak.n >= 2 && !(face.cool[m.label] > Date.now())) {
                face.cool[m.label] = Date.now() + 8000;
                face.streak = { nis: '', n: 0 };
                terima({ mode: 'WAJAH', nis: m.label, desc: Array.from(r.descriptor).map((x) => Math.round(x * 10000) / 10000) });
              }
            } else face.streak = { nis: '', n: 0 };
          } else if (face) $('#fw-st', st).innerHTML = ic('face', 'ic-sm') + 'MENCARI WAJAH…';
        }
        if (face && face.run) setTimeout(loop, 280);
      };
      video.onloadeddata = loop;
    } catch (e) {
      stopWajah();
      st.innerHTML = `<div class="stage-msg">${ic('alert')}<b>Pengenalan wajah tidak dapat dimulai</b><p class="fs-13">${esc(e.message || String(e))}</p><button type="button" class="btn btn-white btn-sm" id="sc-retry">${ic('refresh')}Coba lagi</button></div>`;
    }
  }
  function stopWajah() { if (face) { face.run = false; if (face.stream) face.stream.getTracks().forEach((t) => t.stop()); face = null; } }

  // ── Siklus halaman ─────────────────────────────────────────────────────
  async function setMode(m) {
    await stopQR(); stopNFC(); stopWajah();
    mode = m;
    localStorage.setItem('oas:scanmode', m);
    if (m === 'QR') mulaiQR(); else if (m === 'RFID') stageRFID(); else mulaiWajah();
    idle();
  }
  function updPills() {
    if (!el) return;
    const on = navigator.onLine, q = OfflineQ.list().length;
    $('#sc-pills', el).innerHTML = `<span class="tag ${on ? 't-hadir' : 't-alpa'}"><span class="d"></span>${on ? 'Online · server terhubung' : 'Offline · simpan lokal'}</span><span class="tag t-violet">${ic('database')}Antrean offline: ${q}</span>${q && on ? `<button type="button" class="btn btn-soft btn-sm" id="sc-sync">${ic('refresh', OfflineQ.syncing ? 'spin' : '')}Sinkron</button>` : ''}`;
  }

  function mount(root) {
    el = root;
    const j = App().jadwal();
    el.innerHTML = `<div class="page-head"><div class="ph-left"><div><div class="kicker">Terminal Gerbang · ${esc(App().set('NAMA_SEKOLAH'))}</div><h1 class="page-title">Scan Absensi Gerbang</h1></div></div>
      <div class="ph-right"><button type="button" class="btn btn-success" data-act="manual">${ic('plus')}Input Presensi Manual</button><button type="button" class="btn btn-primary fab" data-act="refresh" aria-label="Segarkan">${ic('refresh')}</button></div></div>
      <div class="card" style="padding:14px 16px"><div class="toolbar mb-0">${UI.seg([{ v: 'QR', label: 'Kamera QR / Barcode', icon: 'qr' }, { v: 'RFID', label: 'Tap Kartu RFID', icon: 'nfc' }, { v: 'WAJAH', label: 'Pengenalan Wajah', icon: 'face' }], mode)}
      <div class="row row-wrap"><span id="sc-pills" class="row row-wrap"></span><span class="pill dark" id="sc-clock" aria-label="Jam server">${ic('clock', 'ic-sm')}--:--:--</span></div></div></div>
      <div class="grid g-12 mt-16" style="align-items:stretch">
        <div class="card span-7"><div class="card-head"><div class="row"><div class="title-ic">${ic('camera')}</div><div><h2 class="card-title">Sensor Pemindai</h2><p class="card-sub" id="sc-sub">Masuk ${esc(j.masuk)} · batas terlambat ${esc(j.batas)} · pulang ${esc(j.pulang)}</p></div></div></div>
          <div class="scan-stage" id="sc-stage"></div>
          <div class="note note-violet mt-12">${ic('info')}<span>Arahkan kartu pelajar/QR siswa ke bingkai kamera, tempelkan kartu RFID, atau gunakan scanner USB. Halaman ini tetap mencatat walau internet terputus.</span></div>
          <input class="wedge" aria-hidden="true" tabindex="-1"></div>
        <div class="card span-5" id="sc-res"></div>
      </div>
      <div class="card flush mt-16"><div class="card-head pad"><div class="row"><div class="title-ic">${ic('history')}</div><div><h2 class="card-title caps">Riwayat Scan Terakhir</h2><p class="card-sub">Pembaruan otomatis dari semua perangkat gerbang</p></div></div><span class="row" id="sc-cnt"></span></div><div id="sc-log" class="mt-12"></div></div>`;
    UI.bindSeg(el, (v) => setMode(v));
    el.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.act === 'manual') App().manualDialog();
      if (t.dataset.act === 'refresh') { UI.spinRefresh(el, true); await loadFeed(); UI.spinRefresh(el, false); }
      if (t.id === 'sc-nfc') mulaiNFC();
      if (t.id === 'sc-retry') setMode(mode);
      if (t.id === 'sc-sync') OfflineQ.sync();
      if (t.id === 'sc-beep') { Beep.set(!Beep.on); t.innerHTML = ic(Beep.on ? 'volume' : 'volume-x') + 'Suara ' + (Beep.on ? 'aktif' : 'mati'); }
      if (t.id === 'sc-flip') { facing = facing === 'user' ? 'environment' : 'user'; localStorage.setItem('oas:cam', facing); await stopQR(); mulaiQR(); }
      if (t.dataset.kor) {
        const r = sesi.concat(feedServer).find((x) => x.nis === t.dataset.kor);
        App().koreksiDialog(r, App().today(), loadFeed);
      }
    });
    Bus.on('offq', updPills); Bus.on('net', updPills); Bus.on('offq-sync', updPills);
    Bus.on('offq-done', loadFeed);
    feedPoll = poller(loadFeed, 20000, 60000);
  }

  OAS.App.page('scan', {
    mount,
    show() {
      document.addEventListener('keydown', onKey, true);
      setMode(mode);
      updPills();
      renderLog();
      loadFeed();
      feedPoll.start();
      const tick = () => { const c = el && $('#sc-clock', el); if (c) c.innerHTML = ic('clock', 'ic-sm') + App().jamKini() + ' WIB'; };
      tick(); clock = setInterval(tick, 1000);
    },
    hide() {
      document.removeEventListener('keydown', onKey, true);
      stopQR(); stopNFC(); stopWajah();
      clearInterval(clock); feedPoll.stop(); clearTimeout(clearT);
    }
  });
})();
