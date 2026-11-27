/* OAS · Bantuan — panduan singkat per peran, FAQ, privasi, pemasangan aplikasi. */
(function () {
  'use strict';
  const { esc, ic, UI } = OAS;
  const App = () => OAS.App;
  const faq = (q, a) => `<details><summary>${esc(q)}${ic('chevron-down')}</summary>${a}</details>`;

  OAS.App.page('bantuan', {
    mount(el) {
      const r = App().role();
      const panduan = {
        PIKET: ['Buka menu <b>Scan Absensi</b> di HP/laptop gerbang.', 'Pilih metode: Kamera QR, Tap Kartu RFID, atau Wajah.', 'Lihat kartu hasil: hijau = hadir, oranye = terlambat, ungu = pulang, merah = ditolak.', 'Siswa lupa kartu → <b>Input Presensi Manual</b> (alasan wajib).', 'Catat izin/sakit di menu <b>Izin / Sakit</b> beserta foto surat.'],
        ADMIN: ['Isi <b>Pengaturan</b> (nama sekolah, jam, hari libur) dan <b>Kelas &amp; Jadwal</b>.', 'Impor siswa dari Excel di <b>Data Siswa</b>, lalu cetak kartu QR massal.', 'Tulis kartu RFID di <b>Tulis Kartu</b> (HP Android + Chrome).', 'Buat akun Piket/Wali/Kepsek di <b>Pengguna</b>.', 'Aktifkan WhatsApp di <b>Pengaturan → Notifikasi WA</b>.'],
        WALI: ['<b>Dashboard</b> menampilkan kelas binaan Anda.', '<b>Kelas &amp; Jadwal</b> berisi matriks presensi bulanan & ekspor.', '<b>Rekap &amp; Laporan</b> untuk unduhan Excel/PDF.', '<b>Peringkat</b> untuk memantau kedisiplinan siswa.'],
        KEPSEK: ['<b>Dashboard</b> untuk ringkasan seluruh sekolah hari ini.', '<b>Rekap &amp; Laporan</b> untuk tren dan ekspor.', '<b>Peringkat Disiplin</b> per kelas, siswa, dan angkatan.']
      }[r] || [];
      el.innerHTML = `${UI.pageHead({ title: 'Bantuan & Panduan', violet: true, sub: 'Jawaban cepat untuk penggunaan harian OAS.', refresh: false })}
        <div class="grid g-12" style="align-items:start"><div class="span-5 stack gap-16"><div class="card"><div class="card-head"><h2 class="card-title">${ic('sparkles')}Langkah cepat untuk ${esc(App().state.user.roleLabel)}</h2></div><ol style="margin:0;padding-left:20px;line-height:1.9">${panduan.map((x) => `<li>${x}</li>`).join('')}</ol></div>
          <div class="card"><div class="card-head"><h2 class="card-title">${ic('smartphone')}Pasang di HP</h2></div><p style="margin-top:0">OAS adalah aplikasi web progresif (PWA): bisa dipasang ke layar utama dan tetap mencatat scan saat sinyal hilang.</p><button type="button" class="btn btn-primary" onclick="OAS.App.doInstall()">${ic('smartphone')}Pasang aplikasi</button></div>
          <div class="card"><div class="card-head"><h2 class="card-title">${ic('shield')}Privasi data (UU PDP)</h2></div><p style="margin:0;line-height:1.7">Data wajah disimpan sebagai <b>descriptor angka</b>, bukan foto, dan hanya didaftarkan dengan persetujuan tertulis orang tua. Siswa yang tidak setuju tetap dapat memakai QR/RFID. Bukti izin/sakit tersimpan privat di Google Drive sekolah.</p></div></div>
        <div class="span-7"><div class="card faq"><div class="card-head"><h2 class="card-title">${ic('help')}Pertanyaan umum</h2></div>
          ${faq('Kamera tidak mau terbuka di halaman Scan', '<ol><li>Pastikan alamat diawali <b>https://</b>.</li><li>Klik ikon gembok di bilah alamat → izinkan <b>Kamera</b>.</li><li>Tutup aplikasi lain yang sedang memakai kamera, lalu tekan Coba lagi.</li></ol>')}
          ${faq('Tap kartu RFID tidak terbaca', '<p>Web NFC hanya berjalan di <b>Chrome Android</b> dengan NFC aktif (Pengaturan HP → Koneksi → NFC). Tempelkan kartu di bagian belakang HP sekitar 1–2 detik. Di laptop, gunakan reader RFID USB mode keyboard.</p>')}
          ${faq('Internet terputus saat jam masuk', '<p>Tetap scan seperti biasa. Hasil disimpan di perangkat (lihat indikator <b>antrean</b> di kanan atas) dan dikirim otomatis saat koneksi pulih, dengan jam scan asli. Server menolak data ganda.</p>')}
          ${faq('Siswa scan dua kali', '<p>Scan kedua dalam masa cooldown ditolak server. Setelah tercatat masuk, scan berikutnya sebelum jam pulang hanya menampilkan "Sudah tercatat". Scan setelah jam pulang dicatat sebagai pulang.</p>')}
          ${faq('Kapan siswa ditandai Alpa?', '<p>Setiap hari sekolah pada jam yang diatur (Pengaturan → Tandai Alpa otomatis), siswa aktif yang belum scan dan tidak memiliki izin disetujui ditandai Alpa. Jika siswa datang setelahnya, statusnya otomatis menjadi Terlambat.</p>')}
          ${faq('Kartu siswa hilang', '<p>Buka <b>Tulis Kartu</b>, pilih siswa, klik <b>Blokir kartu lama</b> (kartu lama langsung tidak berlaku), lalu tulis kartu baru dengan alasan "Pengganti kartu hilang". Semua perubahan tercatat di riwayat.</p>')}
          ${faq('Notifikasi WhatsApp tidak terkirim', '<ul><li>Pastikan saklar utama WA aktif dan token Fonnte tersimpan.</li><li>Perangkat WhatsApp di dashboard Fonnte harus berstatus <i>connected</i>.</li><li>Periksa CRM → Antrean &amp; Log untuk pesan berstatus Gagal beserta alasannya.</li></ul>')}
          ${faq('Lupa kata sandi', '<p>Minta Admin melakukan <b>Reset sandi</b> di menu Pengguna. Jika Admin lupa sandinya sendiri, pemilik skrip menjalankan fungsi <code>resetSandiAdmin()</code> di editor Apps Script.</p>')}
        </div><div class="card mt-16"><div class="row" style="justify-content:space-between"><span class="muted fs-13">OAS · Online Attendance System</span><span class="tag t-violet">Frontend v1.0.0 · Backend v${esc((App().state.server || {}).versi || '-')}</span></div></div></div></div>`;
    }
  });
})();
