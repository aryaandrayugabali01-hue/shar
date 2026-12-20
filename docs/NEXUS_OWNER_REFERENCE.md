# Nexus Owner Console Reference — read-only findings

Audit date: 20 December 2026 (WIB)  
Reference repository: `aryaandrayugabali01-hue/nexus`  
Reference branch: `main`  
Pinned commit inspected: `3c19ceea32ff58c205dd5e90fad41406a1729fba`

## Actual Nexus source locations

Nexus is a Cloudflare Worker + D1 application. Its Owner UI is in `src/ui.js`, backend routes are in `src/index.js`, and system-control table setup is in `migrations/0005_system_control.sql`. The paths `src/components/views/owner-view.tsx`, `src/app/owner/page.tsx`, and `src/lib/owner-auth.ts` listed in one reference-map table are not present at that Nexus commit; direct fetch returned 404. This review therefore uses the actual source locations above.

- UI source: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/src/ui.js
- API/Worker source: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/src/index.js
- System-control migration: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/migrations/0005_system_control.sql
- Owner navigation regression test: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/tests/owner-user-portal-navigation.test.mjs
- Owner scope and system-pause tests: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/tests/owner-scope.test.mjs
- Owner pause-screen tests: https://github.com/aryaandrayugabali01-hue/nexus/blob/3c19ceea32ff58c205dd5e90fad41406a1729fba/tests/owner-pause-white-screen.test.mjs

## Nexus Owner behavior established by source

The Owner navigation has four sections in this order: **Home → Transaksi → Kelola Admin → Kontrol Sistem**.

| Section | Behavior verified in Nexus source |
|---|---|
| Home | Summary cards for completed transactions, approved deposits, approved withdrawals, active Admin count, and system pause state/reason. |
| Transaksi | Completed deposit/withdrawal list; type, date, and text filters; pagination; approval timestamp; separate User and reviewing Admin IP/location; deposit proof and withdrawal payout-proof actions. |
| Kelola Admin | Lists Admin accounts; creates an Admin with ID and password; deactivates an Admin; protects the last active Admin; invalidates that Admin's sessions after deactivation. |
| Kontrol Sistem | Reads pause state/reason; pause requires a reason of at least five characters; Resume restores application access; control action is audited. |

Relevant Nexus routes in `src/index.js` include:
- `GET/POST /api/owner/system`
- `GET/POST /api/owner/admins`
- `DELETE /api/owner/admins/:id`
- `GET /api/owner/audit`
- Owner-only deposit and withdrawal proof routes.

Owner authorization is checked server-side. Nexus uses separate User/Admin/Owner sessions.

## Nexus system-control persistence and enforcement

Migration `0005_system_control.sql` creates a singleton `system_control` row with `is_paused`, `reason`, `updated_by`, and `updated_at`. The Worker checks this state before processing normal application APIs. When paused, it blocks non-GET actions and non-Owner application APIs with `503 SYSTEM_PAUSED`; Owner login/logout and Owner routes remain reachable so the Owner can resume the application. The public page is intentionally rendered as a blank white page while paused. Tests in Nexus explicitly cover these conditions.

## Adaptation boundary for ShariaEarn++

Nexus is a reference only and has not been modified. Its implementation cannot be copied verbatim into ShariaEarn++:

1. Nexus uses Cloudflare Worker + D1, with an explicit `system_control` migration and Admin accounts stored as rows in `users` with sessions in D1.
2. ShariaEarn++ uses Next.js/Vinext + Prisma + Neon PostgreSQL in its deployed build. The supplied recovery archive does not include the original Prisma schema, migration history, generated model output, package manifest, or build configuration.
3. Recovered ShariaEarn source v94 authenticates Admin through two static Worker Secret pairs. The current deployed ShariaEarn Worker v99 metadata read on 20 December 2026 lists one `ADMIN_USERNAME`/`ADMIN_PASSWORD` pair. This difference is recorded as a source/deployment discrepancy, not reconciled by guesswork.
4. Therefore Nexus-style dynamic Admin create/deactivate is not enabled in this ShariaEarn branch. It needs an authoritative model/auth migration and a migration test.
5. The ShariaEarn Worker v99 deployment artifact independently confirms a deployed pause/resume implementation using `AdminSettings.isGlobalFrozen`, plus Owner monitor/audit/proof handlers. The full snapshot is archived in `recovery/worker-v99/`. This is compiled deployment output, not the original Prisma schema or editable project source. The branch does not replace the missing schema or claim that the implementation is rebuildable yet.

## Safety and change boundary

- Nexus repository, Worker, D1 database, secrets, and domain were inspected read-only; no mutation was made.
- ShariaEarn production Worker and database were inspected read-only; no deployment, route, binding, secret, domain, or database change was made.
- This comparison informs the review branch only. Any merge or production release remains a separate approval gate.
