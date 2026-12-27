# TRAVELREIM: desain perbaikan menuju UAT

Status: disetujui Iwan, 27 Desember 2026.

## Tujuan
Membuat starter TRAVELREIM benar-benar bisa dibangun, dijalankan, dan diuji di server OCI tanpa Docker. Laptop hanya dipakai untuk editor, browser, dan SSH karena sisa storage 2 GB.

## Batasan
- Server: OCI Always Free, Ubuntu 24.04 ARM64, 2 OCPU / 12 GB. Diposisikan sebagai **UAT dengan data contoh**, bukan production.
- Stack tetap: Next.js, NestJS, PostgreSQL, Prisma, PDFKit, Nginx, systemd.
- Di luar cakupan: OCR, multi-tenant, integrasi ERP, bukti berformat PDF.

## Pendekatan
1. **Perbaiki source yang ada (dipilih).** Struktur API sudah cukup baik; masalahnya terlokalisasi.
2. Tulis ulang sebagai satu aplikasi Next.js. Lebih ringan dirawat, tetapi membuang API yang ada.

## Tahap

### 1. Fondasi
Lima penghambat diperbaiki dan dijaga tes otomatis:
- Build API berhasil dan menghasilkan `apps/api/dist/main.js`, sesuai unit systemd.
- Migrasi awal Prisma tersedia, sehingga `prisma migrate deploy` membuat semua tabel.
- Biaya dapat disimpan dengan atau tanpa `merchant`.
- PDF terbentuk dengan jumlah halaman = 1 ringkasan + ceil(kwitansi / per halaman).
- `package-lock.json` di-commit; instalasi memakai `npm ci`.

Workflow GitHub yang men-deploy lewat SSH dihapus, karena deploy dijalankan dari server.

### 2. Aturan uang
- Revisi hanya dari SUBMITTED atau MANAGER_APPROVED, oleh role yang sedang mendapat giliran. PAID terkunci.
- Tidak seorang pun, termasuk ADMIN, dapat menyetujui atau membayar pengajuannya sendiri.
- Jalur approval ditentukan admin, bukan pegawai. Pengajuan berjalan mempertahankan jalurnya.
- Manager melihat antrean pengajuan yang menunggu persetujuannya.
- Setiap transisi status dan perubahan biaya menulis `AuditLog` dalam transaksi yang sama.
- File upload yang ditolak tidak meninggalkan sisa di disk dan menghasilkan 400, bukan 500.

### 3. Web
Login, pengajuan, biaya, upload, antrean approval, pembayaran, dan PDF tersambung ke API. Kwitansi diunduh lewat endpoint yang memeriksa hak akses.

### 4. Operasional
- Folder, database, dan user Linux UAT terpisah dari area kerja pengembangan dan Claude Code.
- Akun database migrasi dan akun aplikasi dipisah (NST-412).
- Deploy dijalankan dari server; akses publik lewat Cloudflare Tunnel.
- Backup database dan kwitansi disalin ke luar server, lalu diuji restore-nya.
- Pembatasan percobaan login, perintah pembuatan user, dan pembaruan dependency yang rentan.

## Keputusan yang masih terbuka
Tahap 2: apakah manager melihat semua pengajuan atau hanya bawahannya. Skema saat ini tidak menyimpan relasi atasan.
