# Owner Console — Nexus Reference Parity

Audit dan implementasi: 20 Desember 2026  
Target repository: `aryaandrayugabali01-hue/shar`  
Work branch: `recovery/owner-console-nexus-parity`  
Reference repository: `aryaandrayugabali01-hue/nexus`, branch `main`, commit `3c19ceea32ff58c205dd5e90fad41406a1729fba` (read-only)

## Referensi Nexus yang telah diverifikasi

Nexus merupakan aplikasi Cloudflare Worker + D1. Owner UI aktual berada pada `src/ui.js`, backend ada pada `src/index.js`, dan pause persistence ada pada `migrations/0005_system_control.sql`. File-file `src/components/views/owner-view.tsx`, `src/app/owner/page.tsx`, dan `src/lib/owner-auth.ts` yang tercantum di reference map tidak ditemukan pada commit Nexus tersebut (HTTP 404); referensi diambil dari source aktual, bukan dari path yang tidak ada.

Temuan rinci dan tautan source disimpan pada `docs/NEXUS_OWNER_REFERENCE.md`.

Nexus Owner mempunyai empat tab: Home, Transaksi, Kelola Admin, Kontrol Sistem. Source Nexus menunjukkan:
- Home: total transaksi selesai, deposit, withdrawal, jumlah Admin aktif, dan status pause.
- Transaksi: filter tipe/tanggal/pencarian, pagination, waktu persetujuan, IP dan estimasi lokasi User serta Admin, bukti deposit dan bukti payout withdrawal.
- Kelola Admin: membuat dan menonaktifkan akun Admin, melindungi akun Admin aktif terakhir, serta mencabut sesi Admin yang dinonaktifkan.
- Kontrol Sistem: pause dengan alasan minimal lima karakter, resume, status dan waktu perubahan, serta audit log.
- Semua endpoint Owner memakai pemeriksaan role di backend.

Nexus menggunakan Worker + D1 dengan tabel `system_control` dari migration `0005_system_control.sql`. Desain dan model tersebut bukan schema ShariaEarn++.

## Bukti deployment ShariaEarn++ yang lebih baru

Recovery ZIP yang diberikan berisi source v94 (deployment 13 November 2026). Pemeriksaan Cloudflare read-only pada 20 Desember 2026 menemukan Worker ShariaEarn++ live menjalankan versi v99:
- Version ID: `4c5ab4fa-8669-4add-ac7a-4beed59acca7`
- Deployment ID: `5b7128de-62f3-4c5d-bcb4-ea845cea7558`
- Annotation: `ShariaEarn Owner Console v99 - Nexus-inspired Home, Transactions, Audit, System Control`
- Version dibuat 19 Desember 2026 15:29:49 UTC; deployment dibuat 15:31:08 UTC.

Wrapper v99 dan Owner panel telah diarsipkan dari Cloudflare melalui GET read-only pada `recovery/worker-v99/index.js` dan `recovery/worker-v99/OWNER_PANEL_SCRIPT.html`. Artefak itu adalah compiled deployment output, bukan source TypeScript/Prisma atau build workspace asli.

Fungsi yang terbukti ada pada wrapper v99:
- `GET/POST /api/owner/control`: membaca dan mengubah `AdminSettings.isGlobalFrozen`; mencatat aksi pause/resume ke `AdminActionLog`.
- `GET /api/owner/access`: membaca login sukses User/Admin, termasuk IP dan metadata lokasi jika tersedia.
- `GET /api/owner/monitor`: memantau transaksi completed dan menggabungkan metadata request User serta review Admin dari `AdminActionLog`.
- `GET /api/owner/audit`: membaca audit log dengan actor, action, target, detail, metadata, IP, waktu.
- `GET /api/owner/proof`: mengambil bukti untuk transaksi completed bertipe deposit atau withdrawal jika `proofUrl` tersedia.
- `GET /api/app/status`: membaca status pause.

Dengan demikian, pernyataan v94 bahwa tidak ada kontrol pause/resume di source yang dipulihkan tetap benar untuk ZIP, tetapi tidak menggambarkan kemampuan Worker v99 yang sedang live. Snapshot v99 membuktikan perilaku deployment, namun belum memulihkan schema Prisma, migration, atau source module yang dapat dibangun ulang.

## Implementasi pada branch review

| Area | Status branch | Hasil |
|---|---|---|
| Home | Implemented, pending runtime validation | Ringkasan deposit/withdrawal selesai, total transaksi disetujui, audit terbaru, dan status `isGlobalFrozen`. |
| Transaksi | Implemented at source level | Filter tipe/tanggal/pencarian, pagination, tabel desktop, accordion mobile, masking data, IP dan lokasi User/Admin dari event `AdminActionLog`. Nilai yang tidak ada di histori ditampilkan sebagai “Belum tercatat”. |
| Bukti transaksi | Implemented at source level | Endpoint Owner terproteksi membaca bukti hanya untuk transaksi completed bertipe deposit/withdrawal. UI membuka modal hanya untuk URL HTTPS `res.cloudinary.com`. |
| Kelola Admin | Partial / constrained | Menampilkan status kelengkapan pasangan credential statis pada source recovery. Ini bukan dynamic Admin CRUD seperti Nexus. Source v94 mencantumkan dua pasangan secret, sedangkan metadata Worker v99 yang diperiksa hanya mencantumkan satu pasangan; perbedaan dicatat untuk review, bukan ditebak. |
| Audit | Implemented, read-only | Endpoint Owner baru memeriksa sesi Owner, memilih kolom allowlist dari `AdminActionLog`, dan tidak mengembalikan metadata opaque. |
| Akses login | Implemented, read-only | Endpoint GET `/api/owner/access` membaca maksimal 100 login sukses terakhir dari `AdminActionLog`, termasuk IP dan metadata lokasi jika tersedia; ditampilkan pada tab Kelola Admin. |
| Kontrol Sistem | Ported, pending runtime validation | Handler GET/POST `/api/owner/control` dipindahkan dari wrapper v99 ke route TypeScript; membaca/menulis `AdminSettings.isGlobalFrozen` dan mencatat pause/resume ke `AdminActionLog`. Efek flag pada seluruh alur aplikasi belum dapat dipastikan dari source yang dipulihkan dan harus diuji pada environment non-production. |

## Validasi teknis tambahan

- Query monitoring yang menggabungkan transaksi completed dengan konteks User/Admin pada `AdminActionLog` berhasil diproses PostgreSQL planner melalui `EXPLAIN` (`ANALYZE=false`) pada database ShariaEarn. Ini memvalidasi sintaks SQL, nama tabel, dan kolom yang direferensikan; tidak membaca hasil/baris transaksi dan bukan integration test.
- Skema `AdminActionLog` saat diperiksa berukuran 24 kB; katalog index belum menunjukkan index pada `targetTxId`. Query saat ini memakai sequential scan pada tabel yang masih kecil. Kebutuhan index perlu dievaluasi lagi bila volume audit tumbuh; tidak ada index atau schema yang diubah.
- 17 static contract tests sudah disiapkan pada branch, tetapi belum dieksekusi pada head terbaru karena workflow CI belum berjalan. Dependency install, typecheck, full build, dan runtime acceptance test tetap belum lulus/belum tersedia.

## Security dan compatibility

- Semua endpoint Owner baru memeriksa sesi dengan helper Owner yang sudah ada.
- Audit branch bersifat read-only dan hanya mengeluarkan kolom yang diizinkan.
- Endpoint konfigurasi Admin hanya mengembalikan status configured; tidak mengembalikan username atau secret.
- URL bukti dibatasi ke HTTPS `res.cloudinary.com` di UI branch; endpoint hanya mengembalikan record transaksi completed bertipe deposit/withdrawal.
- Data IP/lokasi transaksi diambil melalui korelasi `AdminActionLog.targetTxId`; metadata hanya dipetakan ke field city/region/country dan tidak diteruskan mentah ke UI.
- Scope perubahan adalah Owner view dan API pendukung pada branch review. Halaman User dan Admin ShariaEarn tidak menjadi target perubahan; repository dan resource Nexus tetap read-only.
- Login/logout Owner yang sudah ada dipertahankan.
- Tidak ada perubahan Nexus.
- Tidak ada Worker, binding, secret, database, domain, route, atau konfigurasi produksi ShariaEarn++ yang diubah.

## Blocker dan gate sebelum merge/deploy

1. Pulihkan package manifest, lockfile, konfigurasi Next.js/Vinext/TypeScript, SQL migration asli, generated Prisma `enums/models`, dan static assets dari sumber otoritatif. Prisma schema sudah dipulihkan dari bundle v94/v99 dan disimpan di `prisma/schema.prisma`.
2. Rekonsiliasi perbedaan source v94 dengan Worker v99, termasuk daftar Admin credential binding dan ketersediaan bukti deposit/withdrawal.
3. Jalankan dependency install, typecheck, build, unit/API tests, serta DB integration tests menggunakan konfigurasi asli dan environment non-production.
4. Buktikan efek flag `isGlobalFrozen` terhadap seluruh alur aplikasi yang harus berhenti. Handler flag sudah dipulihkan, tetapi enforcement runtime belum tervalidasi dari source branch.
5. Tentukan apakah dynamic Admin management Nexus sesuai dengan model autentikasi ShariaEarn++; current source menggunakan static Worker Secrets dan tidak setara dengan tabel Admin Nexus.
6. Jalankan 17 static contract tests, lalu acceptance test Owner pada environment non-production dan review/approval PR sebelum tindakan produksi apa pun.

Branch ini adalah review candidate; bukan release produksi. PR tetap draft dan belum merge.


## Follow-up audit — pending transactions and Admin activity

Update branch: `recovery/owner-console-nexus-parity`

- Owner transaction monitoring now returns deposit and withdrawal records in `pending` and `completed` states. Pending items are sorted before completed items so the unresolved queue remains visible. KPI totals remain based on completed transactions only.
- Owner proof lookup accepts pending or completed deposit/withdrawal records, remains Owner-session protected, and the UI still accepts only HTTPS Cloudinary proof URLs.
- The transaction list shows status, User IP and approximate network location, Admin IP and approximate network location, Admin identity, transaction/review time, bank details, and proof availability. Pending records correctly show that Admin review is still waiting.
- New deposit/withdrawal requests write `OWNER_USER_REQUEST_CONTEXT` into `AdminActionLog`, correlated by `targetTxId`. Successful Admin decisions write `OWNER_ADMIN_REVIEW_CONTEXT`. Location comes from Cloudflare request metadata (city/region/country/timezone) and request IP; it is network geolocation, not GPS or a street address. Existing records without context remain “Belum tercatat”.
- Owner audit displays actor, action, detail, IP, location, and timestamp for the latest 100 records. Internal correlation events are excluded from the visible audit feed. Logged operational actions include Admin login/logout, deposit/withdraw approve/reject, trade settlement, freeze/unfreeze User, balance adjustment, and feed injection.
- New Admin sessions carry the authenticated Admin username in the signed cookie. Existing legacy Admin sessions remain verifiable but do not carry identity; after those sessions expire/re-login, subsequent actions are attributed to the correct Admin account. Owner Admin management remains a status-only view because the deployed model uses static Worker Secrets; dynamic create/deactivate is not implemented.
- Admin transaction screens no longer mask phone numbers, bank account numbers, or account names. Admin logs fall back to User bank details when the transaction-level copy is empty. This applies to the Admin interface; Owner monitor retains its existing masking for contact and bank-account fields.
- A final scan across all 10 Admin view components found no remaining phone/account masking or truncated User IDs. User IDs are shown in full in User management, approval/trade queues, Admin transaction logs, and the Admin audit trail.
- The source regression suite now contains 17 tests covering the above contracts. The current branch head has no GitHub Actions workflow run and no commit status checks. Tests have been authored but not executed on the current head; no typecheck, dependency install, full build, or runtime integration result is claimed.

## Current release gate

This remains a draft review candidate, not a production release. The missing package manifest/lockfile, original build configuration, SQL migration source, generated Prisma modules, and static assets still prevent a reproducible full build. Production Worker, database, bindings, secrets, routes, and domain remain untouched.
