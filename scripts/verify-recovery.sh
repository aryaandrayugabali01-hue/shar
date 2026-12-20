#!/usr/bin/env bash
set -euo pipefail

worker_count="$(find recovery/worker-export/shariaearn -type f | wc -l | tr -d ' ')"
source_count="$(find src -type f | wc -l | tr -d ' ')"

node <<'NODE'
const fs = require("node:fs");
const path = require("node:path");

const index = JSON.parse(fs.readFileSync("recovery/recovered-source-index.json", "utf8"));
const recovered = new Set(index.files.map((file) => file.replace(/^recovered-project\//, "")));

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath.replaceAll("\\", "/")];
  });
}

const actual = walk("src");
const missing = [...recovered].filter((file) => !fs.existsSync(file));
const additions = actual.filter((file) => !recovered.has(file)).sort();
const expectedAdditions = [
  "src/app/api/owner/access/route.ts",
  "src/app/api/owner/admins/route.ts",
  "src/app/api/owner/audit/route.ts",
  "src/app/api/owner/control/route.ts",
  "src/app/api/owner/proof/route.ts",
].sort();

if (index.files.length !== 95) {
  throw new Error("Recovered source index must retain 95 original entries; found " + index.files.length);
}
if (missing.length) {
  throw new Error("Recovered source files missing: " + missing.join(", "));
}
if (JSON.stringify(additions) !== JSON.stringify(expectedAdditions)) {
  throw new Error("Unexpected source additions: " + additions.join(", "));
}

console.log("Recovered source baseline files: " + index.files.length);
console.log("Owner Console source additions: " + additions.length);
NODE

printf 'Source files in src/: %s\nWorker export files: %s\n' "$source_count" "$worker_count"
test "$source_count" = "100"
test "$worker_count" = "271"

expected_schema_sha="2a96ce4dee39b443084fddd78918b9d93a2f381d553bbfbd1fa024b6efaaff10"
actual_schema_sha="$(sha256sum prisma/schema.prisma | awk '{print $1}')"
if [ "$actual_schema_sha" != "$expected_schema_sha" ]; then
  echo "Recovered Prisma schema SHA-256 mismatch: $actual_schema_sha" >&2
  exit 1
fi
printf 'Recovered Prisma schema SHA-256: %s' "$actual_schema_sha"; printf '\n'
