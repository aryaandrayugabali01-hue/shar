# ShariaEarn++ Production Recovery Package

Source of truth: Cloudflare production Worker shariaearn, version 94 (100% deployment).
Deployment annotation: ShariaEarn++ production c39628d10407dd1b4f595dcbb4d012f6d8fbad62.

## Contents
- deployment/shariaearn/: all 271 files returned by the Cloudflare Worker Script export, including JavaScript modules and source maps.
- recovered-project/src/: 95 application source files recovered from embedded source maps.
- recovery-manifest.json: deployment identifiers, bindings, and recovery limits.

## Recovery limits
This package is a production-deployment recovery archive, not a byte-for-byte Git repository clone. Source maps expose the original source for 95 project files, but the Worker export does not include the full repository scaffolding. The following items were not present in the Worker Script export and are not represented as recovered originals in this archive: Git history and refs, package manifest/lockfile, build configuration, Prisma schema and migrations, and the complete public/static asset directory from the Assets binding.

The production Worker bindings are listed in the manifest. Secret values and database credentials are intentionally excluded. Do not treat this archive as a ready-to-deploy replacement until missing project scaffolding and static assets are restored and a local build is verified.
