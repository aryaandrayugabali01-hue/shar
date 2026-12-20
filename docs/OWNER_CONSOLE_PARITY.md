# Owner Console — Nexus Reference Parity

Audit and implementation date: 20 December 2026
Target repository: `aryaandrayugabali01-hue/shar`
Work branch: `recovery/owner-console-nexus-parity`
Reference repository: `aryaandrayugabali01-hue/nexus`, read-only

## Reference boundary

Nexus is used only as a reference for navigation, layout, transaction monitoring, proof viewing, audit visibility, Admin controls, and system controls. No Nexus repository file or resource is changed by this work.

## Implemented on this branch

The 95 recovered baseline source paths remain present. Two new Owner API files are added in this branch: `src/app/api/owner/audit/route.ts` and `src/app/api/owner/admins/route.ts`.

| Area | Implementation | Data boundary |
|---|---|---|
| Home | Summary of approved deposit/withdrawal and recent Admin audit entries | Existing Owner activity SQL and `AdminActionLog` |
| Transaksi | Type/date/search filters, pagination, desktop table, mobile accordion, masked account/phone data | Existing completed `Transaction` records |
| Deposit proof | Image viewer when a valid HTTPS Cloudinary proof URL exists on the completed deposit record | Existing `Transaction.proofUrl`; Owner session required |
| Audit | Read-only Admin action log, actor, action, target type, details, timestamp, recorded IP | Existing `AdminActionLog`; Owner session required |
| Kelola Admin | Read-only readiness of the two existing static Admin credential pairs | Boolean configured status only; secret values and usernames are never returned |
| Kontrol Sistem | Explicit readiness/blocker panel, no false pause/resume switch | No recovered persistent system-control model or route |

## Known feature gaps against Nexus

1. Dynamic create/disable Admin accounts are not implemented. ShariaEarn++ currently authenticates two static Admin credential pairs from Worker Secrets; no recovered Admin-account persistence or role/session-management schema is available.
2. Pause/resume is not implemented. The recovered source contains no verified persistent system-control model/route, and the original Prisma schema/migrations are missing.
3. ShariaEarn++ AdminActionLog records the Admin IP address, but the recovered log model does not establish user IP, reviewer location, or Cloudflare city/region fields. These are not fabricated in the Owner UI.
4. The recovered transaction model exposes a deposit proof URL. The available source does not establish a withdrawal payout-proof field or workflow, so withdrawal proof viewing is not added.
5. The Owner activity feed currently reports completed deposits and withdrawals. It does not provide an invented status-history model.

## Security and compatibility choices

- Every new Owner API route checks the existing `isOwner(request)` session.
- Audit route is read-only and selects an explicit allowlist of audit fields; opaque metadata is not returned.
- Admin slot endpoint returns only whether each static credential pair is configured. It never returns secret values or usernames.
- Proof viewing accepts only HTTPS Cloudinary image URLs from the existing deposit proof field.
- Existing Owner login/logout, activity filtering, search, pagination, and redaction behavior are retained.
- No database schema, Prisma model, migration, Cloudflare binding, secret, Worker, domain, or production route is changed by this branch.

## Review gates before any production action

1. Restore the missing original package/build files, Prisma schema/generated models/migrations, and ASSETS files from an authoritative source.
2. Run dependency installation, typecheck, build, API/auth tests, and isolated database integration tests using the recovered original configuration.
3. Review the Admin management and system-control architecture. Those capabilities require an explicit schema/authentication design and migration source; they are intentionally not represented as working controls here.
4. Perform Owner acceptance testing in a non-production environment.
5. Review and approve a pull request before any separately authorized production deployment.

This branch is a review candidate, not a production release.
