# Recovered Prisma schema — Worker v99

This file is the exact `inlineSchema` text embedded in the Prisma Client runtime bundle from the active ShariaEarn++ Worker v99. The same byte sequence was independently extracted from the supplied v94 Worker archive. It was extracted using a Cloudflare read-only GET on 20 December 2026.

Evidence:
- Worker: `shariaearn`
- Version: `99`
- Version ID: `4c5ab4fa-8669-4add-ac7a-4beed59acca7`
- Worker bundle module: `_next/static/db-oclyKaxm.js`
- Prisma Client version: `6.19.3`
- Prisma schema source path recorded in the generated client: `/home/runner/work/s/s/prisma/schema.prisma`
- Embedded schema byte length: `5641`
- SHA-256 (v94 and v99 match): `2a96ce4dee39b443084fddd78918b9d93a2f381d553bbfbd1fa024b6efaaff10`
- Models: `User`, `Wallet`, `WalletLedger`, `Transaction`, `AdminSettings`, `NewsFeed`, `AdminActionLog`, `UserNotification`, `IdempotencyKey`, `InvestmentAgreement`

This is a recovered source artifact from the deployed v99 build, not a schema synthesized from database catalog tables. The contents are preserved separately from any project migration history. The active Neon database also contains `OwnerAuditEvent` and `TransactionStatusHistory` tables that are not declared in this embedded schema, plus Prisma's `_prisma_migrations` ledger. Those tables are recorded as a database/schema discrepancy and must not be silently appended to this file.

The canonical project path `prisma/schema.prisma` now contains the same exact text. This file does not recover the original SQL migration files, package manifest, lockfile, build configuration, or the generated Prisma `enums` and `models` source modules. The generated client runtime references Prisma Client `6.19.3`; no claim is made that the full project build is reproducible yet.

No Worker, deployment, secret, binding, database, route, domain, or Nexus resource was modified while extracting this schema.
