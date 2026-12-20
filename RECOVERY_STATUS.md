# ShariaEarn++ Recovery Status

Tanggal pencatatan: 20 Desember 2026

## Sumber yang diperiksa

Arsip: `ShariaEarn_Production_Recovery_c39628d (1).zip`

- 369 file dalam arsip recovery (95 source, 271 Worker export, dan 3 file pendukung).
- 95 file source aplikasi dipulihkan ke `src/`.
- 271 file ekspor Worker dipertahankan di `recovery/worker-export/shariaearn/`.
- Secret values tidak disertakan pada manifest recovery.
- Pemeriksaan pola umum untuk private key dan token pada source yang dipulihkan tidak menemukan kecocokan.

## Belum tersedia dalam arsip

1. `package.json` dan package lock.
2. Konfigurasi build dan TypeScript.
3. SQL migration Prisma asli. `prisma/schema.prisma` telah dipulihkan dari inline schema Prisma Client pada Worker v94 dan diverifikasi byte-identik dengan Worker v99.
4. Seluruh file static/public dari binding `ASSETS`.
5. Git history dan refs dari repository lama tidak tersedia; pemulihan dilanjutkan dari ZIP recovery, Worker v99 read-only, dan bukti schema Neon tanpa menjadikan repository lama sebagai prasyarat.

## Status generated Prisma modules

Source map v94 memulihkan `client.ts`, `internal/class.ts`, `internal/prismaNamespace.ts`, dan query compiler WASM. `enums.ts` serta folder `models/` tidak terdapat pada source map maupun tree branch. Workflow verifikasi sementara tidak berhasil dipicu karena repository `main` belum menyediakan workflow GitHub Actions; file workflow sementara sudah dihapus. Prisma CLI 6.19.3 juga tidak terpasang di runtime lokal. Karena itu kedua modul masih belum tersedia dan belum diakui selesai.

## Gerbang sebelum build/deploy

Build belum dapat dinyatakan valid sebelum dependency manifest, build config, SQL migrations asli, generated Prisma `enums/models`, dan aset publik dilengkapi. Prisma schema telah dipulihkan, tetapi belum menggantikan migration historis. Setelah itu perlu verifikasi build, route/API, integrasi database, dan konfigurasi Worker di lingkungan non-produksi.

## Isolasi produksi

Paket ini tidak menjalankan perintah Cloudflare. Tidak ada perubahan terhadap Worker `shariaearn`, domain `shariaearn.web.id`, database, bindings, secrets, routing, custom domain, atau deployment aktif. Semua file dalam paket ini ditujukan untuk repository `aryaandrayugabali01-hue/shar`.

## Pekerjaan Owner Console (branch review)

Branch `recovery/owner-console-nexus-parity` berisi navigasi Owner empat bagian, ringkasan Home, filter/pencarian/pagination transaksi, metadata IP/lokasi User dan Admin dari `AdminActionLog`, endpoint bukti untuk transaksi completed deposit/withdrawal, audit log, riwayat login, status slot kredensial Admin, serta kontrol flag Pause/Resume. Total `src/` menjadi 100 file (95 baseline + lima route API Owner tambahan). 17 static contract tests disiapkan, tetapi belum dijalankan pada head terbaru. Dynamic Admin CRUD tidak diimplementasikan karena source autentikasi menggunakan Worker Secrets statis dan belum tersedia model sesi/akun Admin terpisah. Efek flag Pause terhadap seluruh alur aplikasi masih menunggu runtime validation non-production. Hanya Owner view/API dan dokumen verifikasi yang menjadi target perubahan; halaman User/Admin ShariaEarn tetap di luar cakupan, dan Nexus tetap read-only. Lihat `docs/OWNER_CONSOLE_PARITY.md` dan `docs/FOUNDATION_RECOVERY.md`.


## Follow-up audit — Owner and Admin views (20 December 2026)

The latest review branch extends Owner monitoring to pending and completed deposit/withdrawal transactions, prioritizes pending items, and allows Owner proof lookup for both statuses. The Home preview displays the pending/completed badge.

User request and Admin review request contexts are stored in `AdminActionLog` with transaction correlation, IP, and Cloudflare approximate network location when available. Owner audit displays the latest 100 important Admin actions, including login/logout, deposit/withdrawal approval/rejection, trade settlement, User freeze/unfreeze, balance changes, and feed injection. Admin identity is read from newly issued signed Admin sessions; legacy sessions remain valid but lack identity until re-login.

Admin transaction screens now display full phone, bank-account number, and account-name values, including fallback to the User record when transaction-level bank details are absent. Owner monitoring retains its existing masking of contact/bank fields. A final scan of 10 Admin view components found no remaining masking or truncated User IDs; Admin User management, approval/trade queues, transaction logs, and audit trail now display complete IDs.

The branch test suite contains 17 source-contract tests. Current head has no CI workflow run or commit status; the new tests have not been executed on the current head. Dependency installation, typecheck, full build, and runtime integration remain blocked by missing original package/build artifacts, SQL migration source, generated Prisma modules, and public assets. All changes remain on the review branch and draft PR; production and Nexus are untouched.
