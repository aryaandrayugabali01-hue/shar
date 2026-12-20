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

