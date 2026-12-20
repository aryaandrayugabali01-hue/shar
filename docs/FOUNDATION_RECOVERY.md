# ShariaEarn++ Foundation Recovery Audit

Audit date: 20 December 2026
Repository: `aryaandrayugabali01-hue/shar`
Reference branch: `main`
Work branch: `recovery/owner-console-nexus-parity`

## Recovery facts

The recovered package contains the application source recovered from Worker source maps and the full Worker script export. It is not a Git clone and does not contain the original repository scaffold.

Verified inventory:
- The recovery index retains all 95 original application source paths under `src/`.
- This review branch adds two explicitly identified Owner API routes, so the working `src/` tree contains 97 source files (95 recovered baseline + 2 new Owner routes).
- 271 production Worker export files under `recovery/worker-export/shariaearn/`.
- 373 files in the source recovery ZIP, including its recovery documentation and indexes.
- The ZIP passed its CRC check during the GitHub Actions recovery run.
- `scripts/verify-recovery.sh` verifies the 95/271 file counts.

## Available technical evidence

- `src/app/layout.tsx` imports Next.js font and metadata modules and the application stylesheet.
- Application source uses React, lucide-react, Tailwind utility classes, and the existing local UI components.
- `src/lib/db.ts` imports Prisma Client, `@prisma/adapter-neon`, and the Prisma Decimal runtime.
- The recovered generated Prisma client identifies Prisma Client version `6.19.3`.
- `src/lib/db.ts` reads `DATABASE_URL` from the runtime environment. No database credential value is stored in this repository.
- The Worker export contains Vinext runtime/manifests, but that compiled deployment output does not establish the original package manifest or build scripts.

## Missing foundation

The recovery archive and current repository tree do not include:
- `package.json` or a package lockfile.
- The original Next.js/Vinext build configuration and TypeScript configuration.
- `prisma/schema.prisma` and the original Prisma migrations.
- The generated Prisma `enums` and `models` modules referenced by `src/generated/prisma/client.ts` and `src/generated/prisma/internal/class.ts`.
- The complete public/static asset set that was served through the Worker `ASSETS` binding.
- The original Git history and refs.

The incomplete generated Prisma client is a concrete build blocker: `client.ts` imports `./enums`, while the generated internal class and namespace import model definitions from `../models`; those paths are absent from the recovered repository tree.

## Recovery decision

No package manifest, lockfile, build configuration, Prisma schema, migration, or generated model output has been synthesized in this branch. The known Prisma Client version is recorded as evidence only; it is not sufficient to infer the complete dependency set or database schema.

To complete foundation recovery, obtain the original files from an authoritative source such as the prior repository history, the original deployment/build workspace, or a retained project artifact. Any recovered file must be checked against the source that supplied it before being accepted.

## Validation boundary

The recovery verifier can validate the preserved source/export counts. A full TypeScript typecheck, package install, app build, local database integration test, and Worker packaging test are not currently reproducible because the package manifest, build configuration, Prisma schema/generated models, migrations, and public assets are missing.

No deployment or production infrastructure operation is part of this audit. This branch must remain a pre-production review artifact until foundation blockers are resolved and the owner approves a separately reviewed change.
