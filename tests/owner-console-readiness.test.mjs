import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const view = read("src/components/views/owner-view.tsx");
const activity = read("src/app/api/owner/activity/route.ts");
const audit = read("src/app/api/owner/audit/route.ts");
const admins = read("src/app/api/owner/admins/route.ts");
const control = read("src/app/api/owner/control/route.ts");
const access = read("src/app/api/owner/access/route.ts");
const proof = read("src/app/api/owner/proof/route.ts");

test("Owner Console follows the four reference navigation sections", () => {
  for (const tab of ['home', 'transactions', 'admins', 'system']) {
    assert.ok(view.includes('key: "' + tab + '"'), "Missing Owner navigation tab: " + tab);
  }
  assert.match(view, /aria-label="Navigasi Owner"/);
  assert.match(view, /owner|Owner Console/);
});

test("transaction monitoring keeps filters, pagination, masking, and mobile accordion", () => {
  assert.match(view, /\/api\/owner\/activity/);
  assert.match(view, /from/);
  assert.match(view, /to/);
  assert.match(view, /search/);
  assert.match(view, /Sebelumnya/);
  assert.match(view, /Berikutnya/);
  assert.match(view, /<details key=\{item\.id\}/);
  assert.match(activity, /t\."status" = 'completed'/);
  assert.match(activity, /RIGHT\(p\.user_phone, 4\)/);
  assert.match(activity, /RIGHT\(p\."accountNumber", 4\)/);
});

test("completed deposit and withdrawal proofs use the protected Owner proof endpoint", () => {
  assert.match(proof, /isOwner\(request\)/);
  assert.match(proof, /transaction\.findUnique/);
  assert.match(proof, /transaction\.status !== "completed"/);
  assert.match(proof, /transaction\.type !== "deposit"/);
  assert.match(proof, /transaction\.type !== "withdraw"/);
  assert.match(proof, /proofUrl: transaction\.proofUrl/);
  assert.ok(view.includes("/api/owner/proof?id="));
  assert.ok(view.includes("item.proofAvailable"));
  assert.match(view, /safeProofUrl/);
  assert.match(view, /res\.cloudinary\.com/);
  assert.match(view, /role="dialog"/);
});

test("transaction monitoring enriches records with logged User and Admin IP/geo metadata", () => {
  assert.ok(activity.includes("OWNER_USER_REQUEST_CONTEXT"));
  assert.ok(activity.includes("OWNER_ADMIN_REVIEW_CONTEXT"));
  assert.ok(activity.includes("targetTxId"));
  assert.ok(activity.includes('request_context."ipAddress"'));
  assert.ok(activity.includes('review_context."ipAddress"'));
  assert.ok(activity.includes("parseMetadata"));
  assert.ok(activity.includes("userCity: metadataString"));
  assert.ok(activity.includes("reviewerCity: metadataString"));
  assert.ok(view.includes("IP User"));
  assert.ok(view.includes("Lokasi User"));
  assert.ok(view.includes("IP Admin"));
  assert.ok(view.includes("Lokasi Admin"));
  assert.ok(activity.includes("'proofAvailable', p.proof_url IS NOT NULL"));
});

test("Owner audit API is session-protected and read-only", () => {
  assert.match(audit, /isOwner\(request\)/);
  assert.match(audit, /adminActionLog\.findMany/);
  assert.match(audit, /adminActionLog\.count/);
  assert.match(audit, /orderBy: \{ createdAt: "desc" \}/);
  assert.doesNotMatch(audit, /adminActionLog\.(create|update|upsert|delete)/);
  assert.doesNotMatch(audit, /metadata:/);
});

test("Admin slot API reports readiness only and does not return credential values", () => {
  assert.match(admins, /isOwner\(request\)/);
  assert.match(admins, /ADMIN_USERNAME/);
  assert.match(admins, /ADMIN_PASSWORD/);
  assert.match(admins, /ADMIN_USERNAME2/);
  assert.match(admins, /ADMIN_PASSWORD2/);
  assert.match(admins, /configured: Boolean/);
  assert.doesNotMatch(admins, /username:\s*process\.env|password:\s*process\.env/);
  assert.doesNotMatch(admins, /JSON\.stringify\([^)]*process\.env/);
});

test("system pause/resume uses the verified Owner control endpoint with explicit confirmation", () => {
  assert.match(view, /Kontrol Sistem/);
  assert.match(view, /\/api\/owner\/control/);
  assert.match(view, /window\.confirm/);
  assert.match(view, /method: "POST"/);
  assert.match(view, /handleSystemControl/);
  assert.match(control, /isGlobalFrozen: body\.paused/);
  assert.match(control, /GLOBAL_APP_PAUSED/);
  assert.match(control, /GLOBAL_APP_RESUMED/);
  assert.doesNotMatch(view, /\/api\/owner\/system/);
});

test("recovery gaps are not papered over with invented foundation files", () => {
  assert.equal(existsSync(new URL("../package.json", import.meta.url)), false);
  assert.equal(existsSync(new URL("../package-lock.json", import.meta.url)), false);
  assert.equal(existsSync(new URL("../prisma/schema.prisma", import.meta.url)), true);
  assert.equal(existsSync(new URL("../prisma/migrations", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/generated/prisma/enums.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/generated/prisma/models", import.meta.url)), false);
});

test("Prisma schema is byte-identical to the v94 and v99 deployed inline schema", () => {
  const schema = read("prisma/schema.prisma");
  const sha256 = createHash("sha256").update(schema, "utf8").digest("hex");
  assert.equal(sha256, "2a96ce4dee39b443084fddd78918b9d93a2f381d553bbfbd1fa024b6efaaff10");
  const models = schema.split("\n").filter((line) => line.startsWith("model ")).map((line) => line.slice(6).split(" ")[0]);
  assert.deepEqual(models, [
    "User",
    "Wallet",
    "WalletLedger",
    "Transaction",
    "AdminSettings",
    "NewsFeed",
    "AdminActionLog",
    "UserNotification",
    "IdempotencyKey",
    "InvestmentAgreement",
  ]);
});

test("Owner system control ports the verified v99 flag handler and records audit events", () => {
  assert.match(control, /isOwner\(request\)/);
  assert.match(control, /export async function GET/);
  assert.match(control, /export async function POST/);
  assert.match(control, /typeof body\.paused !== "boolean"/);
  assert.match(control, /adminSettings\.findFirst/);
  assert.match(control, /adminSettings\.update/);
  assert.match(control, /adminSettings\.create/);
  assert.match(control, /isGlobalFrozen: body\.paused/);
  assert.match(control, /GLOBAL_APP_PAUSED/);
  assert.match(control, /GLOBAL_APP_RESUMED/);
  assert.match(control, /adminActionLog\.create/);
  assert.match(control, /getRequestIp\(request\)/);
  assert.match(control, /slice\(0, 180\)/);
});

test("Owner login access endpoint is session-protected, bounded, and read-only", () => {
  assert.match(access, /isOwner\(request\)/);
  assert.match(access, /USER_LOGIN_SUCCESS/);
  assert.match(access, /ADMIN_LOGIN_SUCCESS/);
  assert.match(access, /orderBy: \{ createdAt: "desc" \}/);
  assert.match(access, /take: 100/);
  assert.match(access, /parseMetadata/);
  assert.doesNotMatch(access, /adminActionLog\.(create|update|upsert|delete)/);
  assert.match(view, /\/api\/owner\/access/);
  assert.match(view, /Riwayat akses login/);
  assert.match(view, /\/api\/owner\/control/);
  assert.match(view, /handleSystemControl/);
});
