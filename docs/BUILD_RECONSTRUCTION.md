# Build Reconstruction Plan

Status: reconstructed recovery, not yet build-ready  
Target: `aryaandrayugabali01-hue/shar`  
Work branch: `recovery/owner-console-nexus-parity`

## Recovery source of truth

The former GitHub repository/account is unavailable. This recovery therefore uses only the supplied production recovery ZIP, the read-only Cloudflare Worker v99 export, and read-only Neon schema evidence. Access to the former GitHub account is not a prerequisite for continuing.

Recovered source files are preserved as a baseline. Any newly authored build configuration must be labeled reconstructed, not presented as recovered original configuration.

## Confirmed framework and runtime evidence

- The deployed Worker bundle contains Vinext-generated resources, including `worker-entry`, `__vinext_cacheability_manifest`, `__vite_rsc_assets_manifest`, and other `__vinext_*` files.
- The ZIP source imports Next.js App Router APIs, React, and `next/font/google`. The Next.js source bundle includes an upstream comment identifying `next@16.2.7`; this is version evidence from the v94 artifact, not a recovered lockfile or a definitive statement about v99.
- Recovered Prisma client metadata identifies Prisma Client **6.19.3**, generator `prisma-client`, runtime `cloudflare`, ESM output `src/generated/prisma`, and PostgreSQL datasource variables `DATABASE_URL` and `DIRECT_URL`.
- The exact Prisma schema is stored in `prisma/schema.prisma` and verified byte-identical to the schema embedded in v94 and v99.
- The production v99 Worker uses compatibility date `2026-11-11`, `nodejs_compat`, and an `ASSETS` binding. These are observed Worker settings, not a complete copy of the original build configuration.

## Dependency inventory from the 95 recovered source files

The following external package roots are referenced by source imports:

- `react`, `next`
- `@prisma/client`, `@prisma/adapter-neon`
- `lucide-react`, `sonner`
- `@radix-ui/react-dialog`, `@radix-ui/react-slot`
- `class-variance-authority`, `clsx`, `tailwind-merge`
- `zustand`

`node:crypto` is a runtime built-in import, not an npm package dependency. This import inventory is derived from source references only. It does not prove exact package versions, optional peer dependencies, or original devDependencies.

## Missing original artifacts

The supplied ZIP and live Worker export do not provide:

- Original `package.json` and lockfile.
- Original `vite.config.ts`, `cloudflare.config.ts`, `tsconfig.json`, Next/Vinext configuration, and CSS tooling configuration.
- Original SQL migration source.
- Generated Prisma `enums.ts` and `models/` modules.
- Full public/static asset files from the Worker `ASSETS` binding.

The original SQL migration checksum in Neon is evidence of a migration record, not a reversible copy of its SQL. The two extra Neon tables outside the embedded Prisma schema remain unexplained and must be reconciled before release.

## Reconstruction approach

1. Preserve the recovered application source and exact Prisma schema.
2. Rebuild a minimal package/build scaffold from observed imports, deployed Worker metadata, and official Vinext setup guidance. Record every inferred version and setting as reconstructed.
3. Run Vinext compatibility checks, dependency installation, Prisma generation with the matching 6.19.3 CLI, typecheck, and build on an isolated non-production environment.
4. Compare generated Worker bindings, asset routing, compatibility settings, and route behavior with the read-only v99 evidence.
5. Add acceptance tests for login/session compatibility, Owner audit/access, Pause/Resume enforcement, transactions, proofs, and database integration.
6. Keep the production Worker, production data, secrets, bindings, domains, and Nexus resources unchanged until review approval.

## Official setup references

- Cloudflare Next.js on Workers: https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- Vinext deployment to Cloudflare Workers: https://vinext.dev/docs/deploying/cloudflare
- Vinext migration/compatibility guide: https://vinext.dev/docs/getting-started/migrating

The official Cloudflare documentation recommends using Vinext for Next.js on Workers and running the compatibility check before adopting it. The generated `vite.config.ts`, `cloudflare.config.ts`, and package scripts must be reviewed against this recovered application and the existing v99 Worker settings before they are accepted.

## Release boundary

This document records a reconstruction plan only. It does not authorize deployment. The review branch remains separate from `main`, and no production Worker, database, secret, binding, domain, route, or Nexus resource is changed by this plan.
