# ShariaEarn++

Repository utama untuk pemulihan, pengembangan, audit, dan pemeliharaan ShariaEarn++.

## Recovery baseline

Struktur ini disusun dari paket ekspor Cloudflare Worker produksi yang diberikan:

- `src/`: 95 file source baseline yang dipulihkan dari embedded source maps. Branch review menambahkan lima route API Owner (`access`, `admins`, `audit`, `control`, `proof`) sehingga total working tree `src/` menjadi 100 file.
- `recovery/worker-export/shariaearn/`: 271 file hasil ekspor Worker produksi.
- `recovery/recovery-manifest.json`: identitas Worker, deployment referensi, dan daftar binding.
- `recovery/recovered-source-index.json`: indeks source aplikasi yang dipulihkan.

Baseline source adalah hasil pemulihan dari source map, bukan klaim salinan byte-for-byte dari Git repository lama.

## Status kelengkapan

Paket recovery tidak mencakup `package.json`, package lock, konfigurasi build/TypeScript, SQL migration asli, generated Prisma `enums/models`, serta seluruh aset publik yang disediakan oleh binding `ASSETS`. Prisma schema asli telah dipulihkan byte-identik dari bundle Worker v94 dan v99 ke `prisma/schema.prisma`. Build/deploy masih menunggu artefak lain dan validasi lengkap.

## Batas produksi

Import paket ini ke GitHub hanya mengubah repository. Tidak ada deployment Cloudflare dari paket ini. Worker `shariaearn`, domain `https://shariaearn.web.id`, database, binding, secrets, routing, dan konfigurasi produksi tidak disentuh.

Lihat `RECOVERY_STATUS.md` dan `recovery/README_RECOVERY.md`.

## Prisma schema recovery

`prisma/schema.prisma` is the exact 5,641-byte schema embedded in the generated Prisma Client bundle in both the supplied Worker v94 archive and deployed Worker v99. SHA-256: `2a96ce4dee39b443084fddd78918b9d93a2f381d553bbfbd1fa024b6efaaff10`. The recovered generated client still references missing `src/generated/prisma/enums.ts` and `src/generated/prisma/models/`; those modules have not yet been regenerated because Prisma CLI 6.19.3 is not available in the current runtime and the branch-only workflow could not be triggered without modifying `main`.

## Review work

- Foundation gaps and source provenance: [docs/FOUNDATION_RECOVERY.md](docs/FOUNDATION_RECOVERY.md)
- Nexus-referenced Owner Console scope and limitations: [docs/OWNER_CONSOLE_PARITY.md](docs/OWNER_CONSOLE_PARITY.md)
- Static Owner contract tests: `tests/owner-console-readiness.test.mjs`

Owner Console development is isolated in branch `recovery/owner-console-nexus-parity`. It is not a production deployment.
