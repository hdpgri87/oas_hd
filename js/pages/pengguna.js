/* OAS · Manajemen Pengguna (RBAC, PRD §3). */
(function () {
  'use strict';
  const { $, esc, ic, h, UI, Api, swr, toast, Modal, confirmDlg, Table } = OAS;
  const App = () => OAS.App;
  let el, tbl, users = [];
  const ROLES = [['ADMIN', 'Admin'], ['PIKET', 'Piket'], ['WALI', 'Wali Kelas'], ['KEPSEK', 'Kepala Sekolah']];
  const roleTag = (r) => `<span class="tag ${{ ADMIN: 't-solid', PIKET: 't-izin', WALI: 't-violet', KEPSEK: 't-telat' }[r] || 't-gray'}">${esc((ROLES.find((x) => x[0] === r) || [0, r])[1])}</span>`;

  function sandiInfo(username, sandi) {
    Modal.open({
      title: 'Sandi sementara', icon: 'key', size: 'sm',
      body: `<p style="margin-top:0">Berikan sandi berikut kepada <b>@${esc(username)}</b>. Sandi hanya ditampilkan <b>sekali</b>; minta pengguna menggantinya setelah masuk.</p><div class="row" style="background:var(--violet-50);border-radius:12px;padding:12px"><code class="mono grow" style="font-size:18px;color:var(--violet-dark)" id="sd">${esc(sandi)}</code><button type="button" class="btn btn-soft btn-sm" id="sd-c">${ic('copy')}Salin</button></div>`,
      actions: [{ label: 'Selesai', kind: 'btn-primary', primary: true }]
    });
    $('#sd-c').onclick = () => { navigator.clipboard.writeText(sandi).then(() => toast('Sandi disalin.', 'ok')); };
  }

  function form(u) {
    const baru = !u;
    u = u || { role: 'PIKET', status: 'Aktif' };
    const body = h(`<form class="form-grid">
      <div class="field"><label for="u-n">Username *</label><input id="u-n" class="inp mono" value="${esc(u.username || '')}" ${baru ? '' : 'readonly'} autocapitalize="none" autocomplete="off" placeholder="huruf kecil, mis. piket.pagi"></div>
      <div class="field"><label for="u-r">Peran *</label><select id="u-r" class="sel">${ROLES.map((r) => `<option value="${r[0]}" ${r[0] === u.role ? 'selected' : ''}>${r[1]}</option>`).join('')}</select></div>
      <div class="field full"><label for="u-nm">Nama lengkap *</label><input id="u-nm" class="inp" value="${esc(u.nama || '')}"></div>
      <div class="field full" id="u-kb-w"><label>Kelas binaan (Wali Kelas)</label><div class="row row-wrap" id="u-kb" style="gap:6px">${App().kelasList().map((k) => `<label class="tag t-violet" style="cursor:pointer"><input type="checkbox" value="${esc(k)}" ${String(u.kelasBinaan || '').split(',').map((s) => s.trim()).indexOf(k) > -1 ? 'checked' : ''} style="accent-color:var(--violet)"> ${esc(k)}</label>`).join('') || '<span class="muted fs-12">Belum ada kelas.</span>'}</div></div>
      <div class="field"><label for="u-e">Email</label><input id="u-e" class="inp" type="email" value="${esc(u.email || '')}"></div>
      <div class="field"><label for="u-p">${baru ? 'Kata sandi awal' : 'Ganti kata sandi'}</label><input id="u-p" class="inp" type="password" autocomplete="new-password" placeholder="${baru ? 'Kosongkan = dibuatkan otomatis' : 'Kosongkan = tidak berubah'}"><span class="hint">Min. 8 karakter, huruf & angka.</span></div>
      <label class="check full"><input type="checkbox" id="u-s" ${u.status !== 'Nonaktif' ? 'checked' : ''}><span><b>Akun aktif</b> — menonaktifkan akun langsung mencabut semua sesinya.</span></label></form>`);
    const sync = () => { $('#u-kb-w', body).hidden = $('#u-r', body).value !== 'WALI'; };
    $('#u-r', body).onchange = sync; sync();
    Modal.open({
      title: baru ? 'Tambah Pengguna' : 'Ubah Pengguna @' + u.username, icon: baru ? 'user-plus' : 'edit', body,
      actions: [{ label: 'Batal' }, {
        label: 'Simpan', kind: 'btn-primary', icon: 'save', primary: true, onClick: async () => {
          const data = { username: $('#u-n', body).value.trim().toLowerCase(), role: $('#u-r', body).value, nama: $('#u-nm', body).value.trim(), email: $('#u-e', body).value.trim(), password: $('#u-p', body).value, status: $('#u-s', body).checked ? 'Aktif' : 'Nonaktif', kelasBinaan: Array.from(body.querySelectorAll('#u-kb input:checked')).map((i) => i.value).join(', ') };
          const r = await Api.run('users.save', { data, baru });
          toast('Pengguna disimpan.', 'ok');
          load(true);
          if (r.sandiSementara) setTimeout(() => sandiInfo(r.username, r.sandiSementara), 60);
        }
      }]
    });
  }

  function load(force) {
    UI.spinRefresh(el, true);
    return swr('users', 'users.list', {}, { force, maxAge: force ? 0 : 30000, onData: (d) => { users = d; tbl.set(d, true); $('#us-n', el).textContent = d.length + ' akun'; } }).finally(() => UI.spinRefresh(el, false));
  }

  function mount(root) {
    el = root;
    el.innerHTML = `${UI.pageHead({ title: 'Manajemen Pengguna', violet: true, sub: 'Akun petugas sekolah dan hak aksesnya. Setiap permintaan diverifikasi token & peran di server.', add: 'Tambah pengguna' })}
      <div class="card flush"><div class="card-head pad"><div class="row"><h2 class="card-title">Daftar Akun</h2><span class="tag t-violet" id="us-n"></span></div></div><div id="us-tbl" class="mt-12"></div></div>
      <div class="card mt-16"><div class="card-head"><h2 class="card-title">${ic('shield')}Matriks Hak Akses (RBAC)</h2></div><div class="tbl-wrap"><table class="tbl inner rbac"><thead><tr><th>Menu / Aksi</th><th>Admin</th><th>Piket</th><th>Wali Kelas</th><th>Kepala Sekolah</th></tr></thead><tbody>
        ${[['Dashboard harian', 1, 1, 'Kelas binaan', 1], ['Scan absensi & input manual', 1, 1, 0, 0], ['Tulis kartu RFID', 1, 1, 0, 0], ['Data siswa', 'Kelola', 0, 0, 'Lihat'], ['Kelas & jadwal', 'Kelola', 0, 'Kelas binaan', 'Lihat'], ['Izin / sakit', 'Kelola', 'Input & verifikasi', 'Lihat kelas binaan', 'Lihat'], ['Rekap, ekspor & peringkat', 1, 0, 'Kelas binaan', 1], ['CRM & WhatsApp, pengguna, pengaturan', 1, 0, 0, 0]].map((r) => `<tr><td class="fw-7">${r[0]}</td>${r.slice(1).map((c) => `<td>${c === 1 ? `<span class="tag t-hadir">${ic('check')}Ya</span>` : c === 0 ? '<span class="muted">—</span>' : `<span class="fs-12 fw-7">${c}</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="fs-12 muted" style="margin:10px 0 0">Orang tua tidak login; mereka menerima notifikasi WhatsApp. Akun <b>darurat</b> hanya ada di Script Properties (lihat panduan).</p></div>`;
    tbl = new Table($('#us-tbl', el), {
      key: 'username', unit: 'akun', size: 10, empty: ['users', 'Belum ada pengguna'],
      columns: [
        { k: 'nama', label: 'Pengguna', sort: true, r: (u) => `<div class="cell-user">${UI.avatar(u.nama)}<div><div class="nm">${esc(u.nama)}${u.username === App().state.user.username ? ' <span class="tag t-violet" style="font-size:10.5px">Anda</span>' : ''}</div><div class="sub mono">@${esc(u.username)}</div></div></div>` },
        { k: 'role', label: 'Peran', sort: true, r: (u) => roleTag(u.role) },
        { k: 'kelasBinaan', label: 'Kelas binaan', r: (u) => u.kelasBinaan ? u.kelasBinaan.split(',').map((k) => UI.kelas(k.trim())).join(' ') : '<span class="muted">—</span>' },
        { k: 'email', label: 'Email', r: (u) => `<span class="fs-12">${esc(u.email || '-')}</span>` },
        { k: 'status', label: 'Status', r: (u) => (u.status === 'Nonaktif' ? '<span class="tag t-gray">Nonaktif</span>' : UI.status('Hadir', 'Aktif')) },
        { k: 'loginTerakhir', label: 'Login terakhir', sort: true, r: (u) => `<span class="fs-12 mono">${esc(u.loginTerakhir || '-')}</span>` },
        { k: 'act', label: 'Aksi', th: 'act', td: 'act', r: (u) => `<span class="acts"><button type="button" class="btn btn-success ib" data-act="edit" aria-label="Ubah @${esc(u.username)}" title="Ubah">${ic('edit')}</button><button type="button" class="btn btn-teal ib" data-act="reset" aria-label="Reset sandi @${esc(u.username)}" title="Reset sandi">${ic('key')}</button><button type="button" class="btn btn-danger ib" data-act="hapus" aria-label="Hapus @${esc(u.username)}" title="Hapus">${ic('trash')}</button></span>` }
      ],
      onAction: async (act, u) => {
        if (act === 'edit') form(u);
        if (act === 'reset') {
          if (!(await confirmDlg({ title: 'Reset sandi @' + u.username + '?', message: 'Sandi lama tidak berlaku dan semua sesi akun ini berakhir.', ok: 'Reset sandi' }))) return;
          try { const r = await Api.run('users.resetSandi', { username: u.username }); sandiInfo(u.username, r.sandiSementara); } catch (e) { toast(e.message, 'err'); }
        }
        if (act === 'hapus') {
          if (!(await confirmDlg({ title: 'Hapus akun @' + u.username + '?', message: 'Akun dihapus permanen dan sesinya dicabut.', danger: true, ok: 'Hapus' }))) return;
          try { await Api.run('users.delete', { username: u.username }); toast('Akun dihapus.', 'ok'); load(true); } catch (e) { toast(e.message, 'err'); }
        }
      }
    });
    el.addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (!a || a.closest('.tbl')) return; if (a.dataset.act === 'add') form(null); if (a.dataset.act === 'refresh') load(true); });
  }

  OAS.App.page('pengguna', { mount, show() { load(false); } });
})();
