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
| Home | Implemented | Ringkasan approved deposit/withdrawal dan audit terbaru dari sumber yang ada. |
| Transaksi | Partial | Filter tipe/tanggal/pencarian, pagination, tabel desktop, accordion mobile, dan penyamaran data diterapkan. Data lokasi IP User/reviewer belum dihubungkan. |
| Bukti transaksi | Partial | Modal proof yang diizinkan hanya untuk HTTPS Cloudinary dari field `Transaction.proofUrl` yang dipulihkan. Endpoint branch belum mengadaptasi proof lookup deposit/withdraw v99 sepenuhnya. |
| Kelola Admin | Partial / constrained | Menampilkan status kelengkapan pasangan credential statis pada source recovery. Ini bukan dynamic Admin CRUD seperti Nexus. Source v94 mencantumkan dua pasangan secret, sedangkan metadata Worker v99 yang diperiksa hanya mencantumkan satu pasangan; perbedaan dicatat untuk review, bukan ditebak. |
| Audit | Implemented, read-only | Endpoint Owner baru memeriksa sesi Owner, memilih kolom allowlist dari `AdminActionLog`, dan tidak mengembalikan metadata opaque. |
| Kelola Admin | Partial / constrained | Readiness konfigurasi statis tetap read-only. Riwayat akses login v99 dipulihkan melalui endpoint GET `/api/owner/access` dan ditampilkan maksimal 100 login sukses terakhir. Dynamic Admin CRUD belum tersedia. |
| Kontrol Sistem | Ported, pending runtime validation | Handler GET/POST `/api/owner/control` dipindahkan dari wrapper v99 ke route TypeScript; membaca/menulis `AdminSettings.isGlobalFrozen` dan mencatat pause/resume ke `AdminActionLog`. Efek flag pada seluruh alur aplikasi belum dapat dipastikan dari source yang dipulihkan dan harus diuji pada environment non-production. |

## Security dan compatibility

- Semua endpoint Owner baru memeriksa sesi dengan helper Owner yang sudah ada.
- Audit branch bersifat read-only dan hanya mengeluarkan kolom yang diizinkan.
- Endpoint konfigurasi Admin hanya mengembalikan status configured; tidak mengembalikan username atau secret.
- URL bukti dibatasi ke HTTPS `res.cloudinary.com` di UI branch.
- Login/logout Owner yang sudah ada dipertahankan.
- Tidak ada perubahan Nexus.
- Tidak ada Worker, binding, secret, database, domain, route, atau konfigurasi produksi ShariaEarn++ yang diubah.

## Blocker dan gate sebelum merge/deploy

1. Pulihkan package manifest, lockfile, konfigurasi Next.js/Vinext/TypeScript, SQL migration asli, generated Prisma `enums/models`, dan static assets dari sumber otoritatif. Prisma schema sudah dipulihkan dari bundle v94/v99 dan disimpan di `prisma/schema.prisma`.
2. Jalankan build, typecheck, auth/API dan DB integration test non-production untuk route Owner yang baru dipulihkan. Khusus kontrol Pause, buktikan bahwa flag benar-benar diberlakukan oleh setiap alur yang harus berhenti sebelum menganggap kontrol operasional selesai.
2. Rekonsiliasi perbedaan source v94 dengan Worker v99, termasuk daftar Admin credential binding.
3. Adaptasikan kontrol pause/resume v99 dan bukti User/reviewer ke source branch, lalu uji enforcement terhadap halaman dan API User/Admin. Jangan hanya menambahkan tombol UI.
4. Tentukan apakah dynamic Admin management Nexus sesuai dengan model autentikasi ShariaEarn++; current source menggunakan static Worker Secrets dan tidak setara dengan tabel Admin Nexus.
5. Jalankan dependency install, typecheck, build, unit/API tests, serta DB integration tests menggunakan konfigurasi asli.
6. Lakukan acceptance test Owner pada environment non-production.
7. Review dan approve PR sebelum tindakan produksi apa pun.

Branch ini adalah review candidate; bukan release produksi. PR tetap draft dan belum merge.


## Pembedaan dua lapisan Owner pada Worker v99

Pemeriksaan langsung atas multipart Worker v99 menemukan dua bagian yang berbeda. Keduanya tidak boleh digabung sebagai satu halaman:

1. **Panel modern yang disisipkan Worker pada route `GET /owner`.** Wrapper memanggil `htmlWithScript(response, OWNER_PANEL_SCRIPT)` khusus untuk path `/owner`. Panel yang disisipkan mempunyai empat tab: **Home, Transaksi, Audit, Sistem**. Home membaca ringkasan `/api/owner/activity` dan status `/api/owner/control`; Transaksi membaca `/api/owner/monitor?limit=50&offset=0`; Audit membaca `/api/owner/audit?limit=100&offset=0`; Sistem membaca dan mengubah `/api/owner/control`. Tidak ada tab Kelola Admin dan tidak ada UI akses/login pada panel itu. `GET /api/owner/access` memang tersedia di wrapper, tetapi tidak digunakan oleh empat tab panel.
2. **Komponen React SSR `Owner Activity`.** Bundle `ssr/_next/static/owner-view-477AG1y3.js` adalah layar Owner Activity terpisah yang memeriksa sesi, menampilkan ringkasan deposit/withdrawal selesai, serta tabel desktop dan kartu mobile untuk aktivitas. Ini bukan panel empat-tab. Bundle hasil build tersebut disimpan sebagai `recovery/worker-v99/ssr/owner-view-compiled.js` untuk bukti pembanding.

Ketika sesi Owner valid, script yang disisipkan membuat panel modern dan menyembunyikan elemen `main` yang sudah dirender. Ketika sesi tidak valid/401, script menghapus panel dan memulihkan tampilan utama. Ini menjelaskan mengapa bundle React Owner Activity dan panel modern hadir bersamaan dalam artefak v99.

Perbedaan yang relevan terhadap Nexus:
- Nexus Owner mempunyai tab `Kelola Admin`; panel modern v99 justru memakai tab `Audit` dan tidak menyediakan UI CRUD Admin.
- Panel v99 menampilkan lokasi User/reviewer dengan data konteks yang dicatat pada `AdminActionLog.metadata`, sedangkan source branch saat ini belum menghubungkan data tersebut.
- Form catatan pause pada panel v99 bersifat opsional dan maksimum 180 karakter; Nexus mensyaratkan alasan minimal lima karakter. Ini bukan perilaku identik.
- Panel transaksi v99 mengambil 50 transaksi pertama pada permintaan yang tercatat; tidak ditemukan kontrol filter atau pagination di panel modern ini. Komponen React Owner Activity yang mendasarinya mempunyai filter dan pagination terpisah.

Karena itu v99 adalah bukti kemampuan deployment, bukan bukti bahwa semua fitur Nexus sudah lengkap di produksi atau bahwa source branch sekarang identik dengannya. Implementasi branch review tetap mengikuti struktur referensi Nexus; fitur yang belum dapat dihubungkan ke source/schema yang dipulihkan tetap ditandai partial atau blocked.
