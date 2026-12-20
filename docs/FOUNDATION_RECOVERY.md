# ShariaEarn++ Foundation Recovery Audit

Audit date: 20 December 2026  
Repository: `aryaandrayugabali01-hue/shar`  
Base branch: `main`  
Work branch: `recovery/owner-console-nexus-parity`

## 1. Recovery ZIP inventory

The supplied ZIP `ShariaEarn_Production_Recovery_c39628d (1).zip` was checked against its recovery index and CRC. Its original recovered baseline contains:
- 95 application source paths under `src/`.
- 271 Worker export files under `recovery/worker-export/shariaearn/`.
- Additional recovery indexes, manifest and documentation; 369 ZIP entries in the supplied file; 3 supporting files are the recovery README, manifest, and source index.

The review branch retains all 95 baseline source paths and all 271 Worker export files. Five additional Owner API source files are added by this branch (`access`, `admins`, `audit`, `control`, `proof`), making 100 files under `src/`. The verifier explicitly checks the baseline 95 source paths, the five Owner routes, and the 271 Worker export files.

## 2. Available source/build evidence

- `src/app/layout.tsx` imports Next.js font/metadata modules and application CSS.
- Application source uses React, lucide-react, Tailwind utility classes, and local UI components.
- `src/lib/db.ts` imports Prisma Client, `@prisma/adapter-neon`, and Prisma Decimal.
- The recovered generated Prisma client identifies Prisma Client `6.19.3`.
- `src/lib/db.ts` reads `DATABASE_URL` from the runtime environment; no DB credential value is stored in source.
- The supplied archive describes source recovered from Worker source maps for ShariaEarn Worker v94 and includes Worker export content.
- The ZIP passed CRC verification in the recovery CI run.

## 3. Additional live Worker v99 evidence (read-only)

A separate read-only Cloudflare inspection on 20 December 2026 found that the live Worker `shariaearn` is on version `4c5ab4fa-8669-4add-ac7a-4beed59acca7`, deployed by deployment `5b7128de-62f3-4c5d-bcb4-ea845cea7558` at 100% traffic. Its annotation is `ShariaEarn Owner Console v99 - Nexus-inspired Home, Transactions, Audit, System Control`. This is newer than the supplied v94 recovery ZIP.

The v99 Worker script content was retrieved with Cloudflare GET only. The multipart content is 3,958,438 bytes across 142 modules/resources; it contains no original source map files. The Worker entry wrapper (33,061 bytes) and extracted Owner panel script (15,181 characters) are stored as evidence:
- `recovery/worker-v99/index.js`
- `recovery/worker-v99/OWNER_PANEL_SCRIPT.html`
- `recovery/worker-v99/README.md`

The wrapper confirms the deployed endpoints `/api/owner/control`, `/api/owner/access`, `/api/owner/monitor`, `/api/owner/audit`, `/api/owner/proof`, and `/api/app/status`. It reads/writes `AdminSettings.isGlobalFrozen`, reads `AdminActionLog` events and metadata, correlates completed transactions with User/reviewer IP and location metadata, and resolves completed deposit/withdrawal proof links. The v99 version metadata lists `ADMIN_USERNAME` and `ADMIN_PASSWORD`; the v94 source login route uses two static Admin credential pairs. This source/deployment discrepancy is recorded for review.

These are compiled deployment artifacts, not a full source repository. They do not restore original source maps or exact package metadata, and do not establish the complete DDL or migration history. Do not use these output bundles as a substitute for the original editable source or schema.



## 3A. Exact Prisma schema recovered from v94 and v99

The original schema is now recovered, not inferred. The ZIP's v94 Worker export contains `deployment/shariaearn/_next/static/db-oclyKaxm.js`, whose Prisma Client metadata embeds the complete `inlineSchema`. The same 5,641-byte schema was independently extracted from the currently deployed v99 `db-oclyKaxm.js` bundle. Both byte sequences have the same SHA-256:

`2a96ce4dee39b443084fddd78918b9d93a2f381d553bbfbd1fa024b6efaaff10`

The exact file is restored at `prisma/schema.prisma`. The v99 evidence copy is retained at `recovery/worker-v99/prisma/schema.prisma`.

Generated-client metadata embedded beside the schema records:
- Prisma Client: `6.19.3`
- Engine: `c2990dca591cba766e3b7ef5d9e8a84796e47ab7`
- Generator: `prisma-client`
- Output: `../src/generated/prisma`
- Engine type: `client`; runtime: `cloudflare`; module format: `esm`
- Datasource: PostgreSQL; `DATABASE_URL` and `DIRECT_URL` environment references
- Original schema path in generated-client metadata: `/home/runner/work/s/s/prisma/schema.prisma`

The schema defines these ten Prisma models: `User`, `Wallet`, `WalletLedger`, `Transaction`, `AdminSettings`, `NewsFeed`, `AdminActionLog`, `UserNotification`, `IdempotencyKey`, and `InvestmentAgreement`. The inline schema hash is identical in v94 and v99, so this recovery is anchored to both the supplied archive and the later deployed build.

## 3B. Current Neon schema comparison (read-only)

Neon introspection returned 13 public tables: the ten mapped application model tables, `OwnerAuditEvent`, `TransactionStatusHistory`, and `_prisma_migrations`. The first two are not declared in the embedded schema; they are recorded as current-database additions whose origin is not established by the archived Prisma schema. They are not appended to `prisma/schema.prisma`.

The migration ledger contains one successful entry, `20261112070000_init_shariaearn`, with checksum `fb53f03b543f0165033df3d853edc6247f6fedb9863bc9790007d2d9d6eb3fed`. Its SQL file is still unavailable. The checksum and live catalog do not reconstruct the original migration source/history.

The live database column check was read-only. `AdminSettings.isGlobalFrozen` is present as a non-null boolean with default false. `AdminActionLog` contains the fields used by the ported control/access routes: `adminName`, `action`, `detail`, `metadata`, `ipAddress`, and `createdAt`. This confirms column availability only; no write or runtime integration test was performed.

## 4. Missing original foundation (still blocking reproducible build)

The supplied recovery archives and current repository tree do not include:
- `package.json` or a package lockfile.
- Original Next.js/Vinext build configuration and TypeScript configuration.
- Original Prisma SQL migrations.
- Generated Prisma `enums` and `models` modules referenced by the recovered generated client.
- The complete public/static asset set served through the Worker `ASSETS` binding.
- Original Git history and refs.

The exact schema is restored at `prisma/schema.prisma`; its SHA-256 matches the inline schema extracted from v94 and v99. The generated Prisma client is still incomplete: `src/generated/prisma/client.ts` imports `./enums`, while generated internal class/namespace files import `../models`; those modules are absent from the recovered tree and original source maps. Prisma CLI 6.19.3 is not installed in the current runtime. A temporary branch-only Action workflow could not be triggered because the repository's default `main` has no existing workflow and was left unchanged; the temporary workflow was removed. No generated module has been fabricated.

The original Prisma schema has now been recovered byte-identically from the v94 export bundle and independently matched to the v99 bundle; see Section 3A. Original SQL migrations, generated Prisma `enums/models` files, and exact package/build configuration remain unavailable.

## 5. Validation status

| Check | Result |
|---|---|
| 95 recovered source paths retained | PASS |
| 271 Worker export files retained | PASS |
| Recovery ZIP CRC | PASS |
| 7 static contract tests | PASS (0 failures) on earlier CI commit `1b2d0cf10e7ae1edeb298936a89d49e5d1a84e71`; current suite has 11 tests and has not been run by CI on the latest head |
| Current source contract review | 15 direct assertions passed on earlier head; the new control/access API and UI ports are not yet CI-tested |
| Owner TSX/API syntax parsing in prior CI | PASS on the earlier CI commit; not re-run on the latest head |
| Prisma schema identity | PASS — v94 and v99 embedded schema payloads have identical SHA-256 |
| Package install | BLOCKED — package manifest/lockfile absent |
| Full TypeScript typecheck | BLOCKED — build config and generated Prisma `enums/models` modules absent |
| Full application build | BLOCKED — package/build scaffold, generated Prisma `enums/models`, and static assets absent |
| DB integration test | BLOCKED — original SQL migration and reproducible isolated DB setup absent |
| Owner control/access/monitor/proof source ports | Added from verified Worker v99 handlers and schema evidence; live DB columns confirmed read-only; runtime/build integration not yet tested |
| Production deployment | NOT PERFORMED |

The passing recovery checks validate the preserved paths, export inventory and static source contracts only. They are not a full application build or production end-to-end test.

## 6. Repository and production boundary

- ShariaEarn `main` remains unchanged.
- Work is isolated to `recovery/owner-console-nexus-parity` and draft PR #1.
- Nexus repository `main` was read-only inspected; no file, Worker or D1 resource was changed.
- ShariaEarn User and Admin pages are outside this change scope; only Owner view/API files are modified in application source.
- ShariaEarn live Worker v99, database, secrets, bindings, routes and domain were inspected read-only. No upload, deployment, migration, DB write, secret update, route update or domain update was performed.

## 7. Completion condition

The recoverable portion is preserved and documented, but **full foundation recovery and reproducible build are not complete**. The exact Prisma schema is already restored at `prisma/schema.prisma` and matches the v94/v99 inline schema SHA-256. Remaining required artifacts are the original package manifest/lockfile, Next.js/Vinext/TypeScript build configuration, original SQL migration, generated Prisma `enums.ts` and `models/` modules, and the static assets served by the `ASSETS` binding. The Prisma CLI 6.19.3 was not available in the local runtime, and the temporary branch-only workflow could not be triggered because `main` has no existing GitHub Actions workflow; that temporary workflow was removed without altering `main`. The public asset URLs could not be fetched through the available Cloudflare/web read-only paths. No generated module, configuration, or migration was fabricated.


## 5A. Read-only Neon database evidence

Read-only inspection of the ShariaEarn++ Neon project on 20 December 2026 confirmed PostgreSQL 16, the default `main` branch, database `shariaearn`, and 13 public application tables. The database's `_prisma_migrations` ledger contains one successfully applied migration record:

- Migration name: `20261112070000_init_shariaearn`
- Checksum: `fb53f03b543f0165033df3d853edc6247f6fedb9863bc9790007d2d9d6eb3fed`
- Started/finished: `2026-11-11T23:43:24.465Z`
- Rolled back: no
- Applied steps: 1

The actual table definitions were inspected read-only for structural consistency. No table rows, personal data, connection strings, or credential values were retrieved. No SQL writes or migration operations were executed.

This gives an authoritative migration identifier and current database structure to help locate the original SQL file, but **does not recover the migration SQL itself, the original Prisma schema, model relations as declared in Prisma, or historical schema changes**. The migration checksum cannot be reversed into the missing SQL. No Prisma schema or migration file has been generated from this inspection.

## 5B. Exact separation of Worker v99 UI bundles

- The injected script at `GET /owner` renders four tabs: Home, Transaksi, Audit, Sistem. It has no Kelola Admin tab; `/api/owner/access` exists but is not wired into that panel.
- The separate SSR React component is `Owner Activity`, a completed-transaction monitoring/login surface. Its compiled bundle is archived at `recovery/worker-v99/ssr/owner-view-compiled.js`.
- The wrapper injects the modern panel when the Owner session is valid and hides the existing `main` content; unauthorized sessions cause the injected panel to remove itself and restore the main content.
- The two UI layers are compiled deployment output. Neither is the original TSX source or a source map.
