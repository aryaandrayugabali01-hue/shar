# Worker v99 recovery evidence (read-only)

Source: Cloudflare Worker `shariaearn`, account ID `1ecf2f518a6c8f63445ceebe2046a899`.

Observed deployed version:
- Version ID: `4c5ab4fa-8669-4add-ac7a-4beed59acca7`
- Deployment ID: `5b7128de-62f3-4c5d-bcb4-ea845cea7558`
- Deployment annotation: `ShariaEarn Owner Console v99 - Nexus-inspired Home, Transactions, Audit, System Control`
- Version created: `2026-12-19T15:29:49.220347Z`
- Deployment created: `2026-12-19T15:31:08.091913Z`
- Runtime compatibility date: `2026-11-11`, flag: `nodejs_compat`

Files:
- `index.js`: exact Worker entry wrapper extracted from the deployed multipart script content. It references bundled modules such as `worker-entry`, `db`, and `owner-auth`; it is compiled deployment output, not original project source.
- `OWNER_PANEL_SCRIPT.html`: the injected Owner Console panel source string decoded from the same deployed wrapper.

Evidence boundary:
- Retrieved via Cloudflare read-only GET on 20 December 2026. No Worker upload, version creation, deployment, binding, secret, database, route, or domain mutation was performed.
- The wrapper confirms deployed handlers for `/api/owner/control`, `/api/owner/access`, `/api/owner/monitor`, `/api/owner/audit`, `/api/owner/proof`, and `/api/app/status`.
- The pause/resume handler reads/writes `AdminSettings.isGlobalFrozen`; it logs control actions in `AdminActionLog`. The monitor reads completed `Transaction` rows and correlates request/reviewer context from `AdminActionLog`. Access reads successful User/Admin login events. Proof lookup supports completed deposit or withdrawal transactions when `proofUrl` exists.
- These files are retained strictly as deployment evidence and recovery references. They do not restore the original `package.json`, lockfile, Next.js/Vinext/TypeScript configuration, Prisma schema, migrations, generated Prisma model files, original source maps, or full static ASSETS directory. Do not treat these bundles as editable source or synthesize missing foundation from them.
- This snapshot is not a source of secret values. It includes runtime references to environment variable names only.



## UI layers verified from the v99 build

The wrapper injects `OWNER_PANEL_SCRIPT` only on HTML response for `GET /owner`. That panel has four tabs: **Home, Transaksi, Audit, Sistem**. It does not have Kelola Admin, and although the wrapper exposes `GET /api/owner/access`, the access endpoint is not wired into one of those panel tabs.

A separate compiled React SSR module named `ssr/_next/static/owner-view-477AG1y3.js` renders the older/fallback `Owner Activity` screen: Owner login/session checks, completed deposit/withdrawal summary, date/type/search filters, desktop transaction table and mobile cards. This is a different UI layer from the injected four-tab panel. The exact compiled module retrieved by read-only GET is archived at `ssr/owner-view-compiled.js` (16,402 bytes). It contains no secret-like patterns or environment-variable references in the inspected bundle.

On a valid Owner session, the injected script creates the modern panel and hides the already-rendered `main` element; on an unauthorized session it removes the injected panel and restores the main content. This accounts for both bundles being present in the same deployment.

Compatibility differences from Nexus remain: v99 panel's fourth tab is Audit rather than Kelola Admin; its pause reason is optional (max 180 characters), while Nexus requires at least five characters; and the panel does not expose an admin-management screen. Its transaction panel reads the first 50 results without visible filter/pagination controls, while the separate Owner Activity component has its own filters and pagination.

The multipart deployment had 142 resources (~3.9 MB) and no source-map files. Only the Worker entry wrapper, injected panel script, and Owner Activity SSR component are archived here. The archived files are compiled evidence, not the full output set or editable project source.
