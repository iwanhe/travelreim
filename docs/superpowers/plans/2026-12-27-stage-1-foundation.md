# Tahap 1 Fondasi: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** API dapat dibangun, dimigrasi, dan lulus tes alur utama dari clone bersih.

**Architecture:** Source dipertahankan. Tes integrasi menjalankan `AppModule` asli terhadap PostgreSQL sungguhan lewat HTTP.

**Tech Stack:** NestJS 10, Prisma 6, PostgreSQL 16, PDFKit, Jest, Supertest.

**Spec:** `docs/superpowers/specs/2026-12-27-travelreim-design.md`

## Global Constraints
- Tanpa Docker. Node.js 22. Harus jalan di Linux ARM64 dan x64.
- Tes hanya boleh memakai database yang namanya berakhiran `_test`.

## Review Focus
- Tanpa `merchant`: biaya tetap tersimpan (`flow.e2e-spec.ts`).
- Upload WebP: tersimpan sebagai JPEG dan tampil di PDF (`flow.e2e-spec.ts`).
- Tipe file tidak didukung: 400, bukan 500 (`flow.e2e-spec.ts`).
- Kwitansi mengisi sel terbawah: tidak memicu halaman tambahan (`pdf.spec.ts`).
- File kwitansi hilang dari disk: PDF tetap terbentuk (`pdf.spec.ts`).

### Task 1: Build
**Files:** `apps/api/tsconfig.json`, `apps/api/tsconfig.build.json`, `apps/api/src/receipts.controller.ts`
**Produces:** `apps/api/dist/main.js`
- [x] `npm run build --workspace=travelreim-api` gagal dengan TS2554 dan TS2339
- [x] Aktifkan `esModuleInterop`; batasi build ke `src`; perbaiki `fileFilter` dan import `sharp`
- [x] Build sukses dan `dist/main.js` ada

### Task 2: Migrasi awal
**Files:** `apps/api/prisma/migrations/`
- [x] `prisma migrate deploy` pada database kosong tidak membuat tabel aplikasi
- [x] Buat migrasi `init` dari `schema.prisma`
- [x] `migrate deploy` membuat enam tabel; `migrate diff` tidak menemukan selisih

### Task 3: Biaya dan alur utama
**Files:** `apps/api/src/travels.controller.ts`, `apps/api/test/flow.e2e-spec.ts`
- [x] Tes menyimpan biaya dengan dan tanpa `merchant` gagal dengan 400
- [x] Beri validator `@IsOptional() @IsString()` pada `merchant`
- [x] Tes alur utama lulus (alur approval kemudian dihapus di tahap 2)

### Task 4: PDF
**Files:** `apps/api/src/pdf.service.ts`, `apps/api/test/pdf.spec.ts`
- [x] Tes jumlah halaman (0, 1, 4, 5, 6, 10, 12, 20 kwitansi; 2, 4, 6 per halaman) gagal
- [x] Tinggi grid mengikuti margin bawah halaman
- [x] Semua kombinasi menghasilkan 1 + ceil(n / perPage)

### Task 5: Lockfile, CI, dan deploy
**Files:** `package-lock.json`, `.github/workflows/`, `scripts/deploy-oci.sh`, `README.md`
- [x] CI: `npm ci`, migrasi, tes terhadap PostgreSQL, build API dan web, cek `dist/main.js`
- [x] Hapus `deploy-production.yml`; script deploy memakai `npm ci`
