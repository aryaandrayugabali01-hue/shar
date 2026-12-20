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
const ownerAudit = read("src/app/api/owner/audit/route.ts");
const adminApproval = read("src/app/api/admin/approve-deposit/route.ts");
const adminWithdrawApproval = read("src/app/api/admin/withdraw/approve/route.ts");
const adminWithdrawReject = read("src/app/api/admin/withdraw/reject/route.ts");
const adminTradeResolve = read("src/app/api/admin/trade/resolve/route.ts");
const adminFreeze = read("src/app/api/admin/user/freeze/route.ts");
const adminBalance = read("src/app/api/admin/user/balance/route.ts");
const adminFeed = read("src/app/api/admin/feed/inject/route.ts");
const adminLogin = read("src/app/api/admin/login/route.ts");
const adminLogout = read("src/app/api/admin/logout/route.ts");
const userLogin = read("src/app/api/auth/login/route.ts");
const depositRequest = read("src/app/api/wallet/deposit/route.ts");
const withdrawRequest = read("src/app/api/withdraw/request/route.ts");
const approvalQueues = read("src/components/admin/approval-queues.tsx");
const adminLogs = read("src/components/admin/admin-logs.tsx");
const adminUsers = read("src/components/admin/admin-users.tsx");
const adminAuditTrail = read("src/components/admin/audit-trail.tsx");
const adminTradePending = read("src/components/admin/trade-pending.tsx");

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
  assert.match(activity, /t\."status" IN \('pending', 'completed'\)/);
  assert.match(activity, /WHERE "status" = 'completed'/);
  assert.match(activity, /RIGHT\(p\.user_phone, 4\)/);
  assert.match(activity, /RIGHT\(p\."accountNumber", 4\)/);
});

test("pending and completed deposit/withdrawal proofs use the protected Owner proof endpoint", () => {
  assert.match(proof, /isOwner\(request\)/);
  assert.match(proof, /transaction\.findUnique/);
  assert.match(proof, /transaction\.status !== "pending" && transaction\.status !== "completed"/);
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
  assert.match(audit, /metadata: true/);
  assert.match(audit, /location:/);
  assert.doesNotMatch(audit, /metadata: row\\.metadata/);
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


test("Owner transaction feed includes pending and completed deposits and withdrawals", () => {
  assert.match(activity, /t\."status" IN \('pending', 'completed'\)/);
  assert.match(activity, /completed AS \([\s\S]*?WHERE "status" = 'completed'/);
  assert.match(activity, /ORDER BY CASE WHEN "status" = 'pending' THEN 0 ELSE 1 END/);
  assert.match(view, /Pending/);
  assert.match(view, /Completed/);
  assert.match(view, /Waktu transaksi \/ review/);
  assert.match(proof, /transaction\.status !== "pending" && transaction\.status !== "completed"/);
});

test("Admin screens reveal complete User identity and bank details", () => {
  const adminScreens = [approvalQueues, adminLogs, adminUsers, adminAuditTrail, adminTradePending];
  for (const source of adminScreens) {
    assert.doesNotMatch(source, /•••|slice\(-4\)|slice\(0,\s*8\)|…/);
  }
  assert.match(approvalQueues, /No\. rekening \{item\.user\.accountNumber\}/);
  assert.match(approvalQueues, /No\. rekening \{item\.accountNumber\}/);
  assert.match(adminLogs, /Rekening \{item\.accountNumber \|\| item\.user\?\.accountNumber\}/);
  assert.match(adminLogs, /item\.user\?\.accountName/);
  assert.match(adminUsers, /\{u\.id\}/);
  assert.match(adminAuditTrail, /UID: \{item\.targetUserId\}/);
  assert.match(adminTradePending, /item\.userId \|\| "—"/);
});

test("User and Admin transaction request/review locations are stored against the transaction", () => {
  for (const source of [depositRequest, withdrawRequest]) {
    assert.match(source, /OWNER_USER_REQUEST_CONTEXT/);
    assert.match(source, /getRequestGeoMetadata\(request\)/);
    assert.match(source, /targetTxId:/);
  }
  for (const source of [adminApproval, adminWithdrawApproval]) {
    assert.match(source, /OWNER_ADMIN_REVIEW_CONTEXT/);
    assert.match(source, /getRequestGeoMetadata\(request\)/);
    assert.match(source, /targetTxId:/);
  }
});

test("Owner audit exposes important Admin actions and safe location fields", () => {
  assert.match(ownerAudit, /isOwner\(request\)/);
  assert.match(ownerAudit, /metadata: true/);
  assert.match(ownerAudit, /location:/);
  assert.match(ownerAudit, /OWNER_USER_REQUEST_CONTEXT/);
  assert.match(view, /Audit Admin terbaru/);
  assert.match(view, /Lokasi: \{item\.location/);
  for (const action of ["approve_deposit", "reject_deposit", "approve_withdraw", "reject_withdraw", "settle_trade", "freeze_user", "unfreeze_user", "set_user_balance", "inject_feed", "ADMIN_LOGIN_SUCCESS", "ADMIN_LOGOUT"]) {
    const sources = [adminApproval, adminWithdrawApproval, adminWithdrawReject, adminTradeResolve, adminFreeze, adminBalance, adminFeed, adminLogin, adminLogout].join("\\n");
    assert.ok(sources.includes(action), "Owner audit source does not record " + action);
  }
});

test("Owner login history uses aligned User and Admin success event names", () => {
  assert.match(userLogin, /USER_LOGIN_SUCCESS/);
  assert.match(adminLogin, /ADMIN_LOGIN_SUCCESS/);
  assert.match(adminLogin, /setAdminCookie\(matchedAdmin\.username\)/);
  assert.match(access, /USER_LOGIN_SUCCESS/);
  assert.match(access, /ADMIN_LOGIN_SUCCESS/);
  assert.match(adminLogin, /getRequestGeoMetadata\(request\)/);
  assert.match(userLogin, /getRequestGeoMetadata\(request\)/);
});

test("Admin audit records use the authenticated Admin identity, not the default Admin slot", () => {
  for (const source of [adminApproval, adminWithdrawApproval, adminWithdrawReject, adminTradeResolve, adminFreeze, adminBalance, adminFeed]) {
    assert.match(source, /getCurrentAdminUsername\(request\)/);
    assert.match(source, /getRequestGeoMetadata\(request\)/);
  }
  assert.match(adminLogin, /setAdminCookie\(matchedAdmin\.username\)/);
  assert.match(adminLogout, /getCurrentAdminUsername\(request\)/);
});
