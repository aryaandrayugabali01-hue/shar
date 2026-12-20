# ShariaEarn++

Repository utama untuk pemulihan, pengembangan, audit, dan pemeliharaan ShariaEarn++.

## Recovery baseline

Struktur ini disusun dari paket ekspor Cloudflare Worker produksi yang diberikan:

- `src/`: 95 file source baseline yang dipulihkan dari embedded source maps. Branch review Owner menambahkan dua route API baru sehingga total working tree `src/` menjadi 97 file.
- `recovery/worker-export/shariaearn/`: 271 file hasil ekspor Worker produksi.
- `recovery/recovery-manifest.json`: identitas Worker, deployment referensi, dan daftar binding.
- `recovery/recovered-source-index.json`: indeks source aplikasi yang dipulihkan.

Baseline source adalah hasil pemulihan dari source map, bukan klaim salinan byte-for-byte dari Git repository lama.

## Status kelengkapan

Paket recovery tidak mencakup `package.json`, package lock, konfigurasi build/TypeScript, `prisma/schema.prisma`, migrations Prisma, serta seluruh aset publik yang disediakan oleh binding `ASSETS`. File-file ini harus dipulihkan atau direkonstruksi dan diuji sebelum build/deploy dinyatakan siap.

## Batas produksi

Import paket ini ke GitHub hanya mengubah repository. Tidak ada deployment Cloudflare dari paket ini. Worker `shariaearn`, domain `https://shariaearn.web.id`, database, binding, secrets, routing, dan konfigurasi produksi tidak disentuh.

Lihat `RECOVERY_STATUS.md` dan `recovery/README_RECOVERY.md`.

## Review work

- Foundation gaps and source provenance: [docs/FOUNDATION_RECOVERY.md](docs/FOUNDATION_RECOVERY.md)
- Nexus-referenced Owner Console scope and limitations: [docs/OWNER_CONSOLE_PARITY.md](docs/OWNER_CONSOLE_PARITY.md)
- Static Owner contract tests: `tests/owner-console-readiness.test.mjs`

Owner Console development is isolated in branch `recovery/owner-console-nexus-parity`. It is not a production deployment.
