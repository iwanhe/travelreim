# TRAVELREIM: desain aplikasi pribadi

Status: arah disetujui Iwan, 27 Desember 2026. Direvisi di hari yang sama: aplikasi dipakai sendiri dan tidak memerlukan approval.

## Tujuan
Mencatat biaya perjalanan dinas dan foto kwitansi dari ponsel atau laptop, lalu mencetaknya menjadi satu PDF A4. Laptop hanya dipakai untuk editor, browser, dan SSH karena sisa storage 2 GB.

## Alur
Buat perjalanan → isi biaya → unggah kwitansi → unduh PDF. Status Draft, Diajukan, dan Dibayar hanya catatan pribadi dan bebas diubah.

## Keputusan
- Tanpa role, approval, antrean manager, dan audit log.
- Login tetap ada, karena aplikasi dapat diakses dari internet. Tidak ada pendaftaran; akun dibuat dari server. Sesi disimpan dalam cookie HttpOnly dan SameSite=Strict selama 30 hari.
- Server: OCI Always Free, Ubuntu 24.04 ARM64. Tanpa Docker.
- Stack tetap: Next.js, NestJS, PostgreSQL, Prisma, PDFKit, Nginx, systemd. Menulis ulang menjadi satu aplikasi Next.js dengan SQLite akan lebih ringan, tetapi API ini sudah berfungsi dan teruji.
- Di luar cakupan: OCR, multi-user, integrasi ERP, bukti berformat PDF.

## Formulir LPJ
- Halaman pertama PDF mengikuti formulir klaim (LPJ); versi Excel memakai sel yang sama dengan formulir asli.
- Enam komponen biaya: transportasi, hotel, transport bandara/stasiun, makan, laundry, BBM.
- Qty: hotel = jumlah malam; makan = jumlah hari yang diisi, atau jumlah tanggal yang memiliki biaya makan; BBM = liter jika semua struk mencantumkannya, selain itu jumlah struk.
- Plafon makan dan laundry berlaku per tanggal dan disimpan per perjalanan. Sisa plafon satu hari tidak menutup kelebihan hari lain. Struk untuk beberapa hari menaikkan plafon sesuai jumlah harinya. Selisih dengan total struk dijelaskan di keterangan formulir.
- Tanggal tanda tangan kosong selama Draft, dan memakai tanggal pengajuan setelah status Diajukan.

## Tahap
1. **Fondasi (selesai).** Build, migrasi, PDF, tes otomatis di x64 dan ARM64.
2. **API pribadi (selesai).** Approval dibuang; edit, hapus, dan lihat kwitansi ditambah; login dibatasi; dependency diperbarui.
3. **Web (selesai).** Login, daftar perjalanan, biaya, kamera/unggah kwitansi, status, dan PDF. Mengutamakan ponsel.
4. **Server.** Pemasangan di OCI, HTTPS lewat Cloudflare Tunnel, akun database migrasi dan aplikasi terpisah, backup harian ke luar server beserta uji restore.
