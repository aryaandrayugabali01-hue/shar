import { db, jsonResponse, errorResponse } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { getCurrentAdmin, getCurrentAdminUsername, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { WalletService } from "@/lib/wallet-service";
import { invalidateCache } from "@/lib/cache";

export async function POST(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const ip = getRequestIp(request);
    let body: { transactionId?: unknown; action?: unknown; reason?: unknown };
    try {
      body = await request.json();
    } catch {
      return errorResponse("Format JSON permintaan tidak valid", 400);
    }

    const transactionId = typeof body.transactionId === "string"
      ? body.transactionId.trim()
      : "";
    const action = body.action;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!transactionId || transactionId.length > 128 || !action) {
      return errorResponse("transactionId dan action wajib diisi dengan format valid", 400);
    }

    if (action !== "approve" && action !== "reject") {
      return errorResponse("action harus approve atau reject", 400);
    }
    if (reason.length > 500) {
      return errorResponse("Alasan penolakan maksimal 500 karakter", 400);
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";
    const now = new Date();

    // Use idempotency key based on transactionId + action
    const idempotencyKey = `approve_deposit:${transactionId}:${action}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "approve_deposit", async (tx) => {
      // AUDIT-FIX: Single atomic transaction for the entire approve/reject flow
      
        const txRecord = await tx.transaction.findUnique({
          where: { id: transactionId },
        });
        if (!txRecord) throw new Error("Transaksi tidak ditemukan");
        if (txRecord.type !== "deposit") throw new Error("Bukan transaksi deposit");
        if (txRecord.status !== "pending") throw new Error("Transaksi sudah diproses");

        const amountDecimal = new Decimal(txRecord.amount.toString());
        if (!amountDecimal.isFinite() || !amountDecimal.gt(0) || !amountDecimal.isInteger()) {
          throw new Error("Nominal deposit tidak valid");
        }
        const amount = amountDecimal.toNumber();

        if (action === "approve") {
          // ── APPROVE: Credit IDR via WalletService.credit() with shared tx ──
          await WalletService.credit({
            userId: txRecord.userId,
            asset: "idr",
            amount: amountDecimal.toString(),
            refType: "deposit_approve",
            refId: transactionId,
            description: `Deposit IDR ${amount.toLocaleString("id-ID")} disetujui`,
            createdBy: adminName,
          }, tx);  // AUDIT-FIX: pass shared transaction client

          // Update the original deposit transaction status in the SAME transaction
          await tx.transaction.update({
            where: { id: transactionId },
            data: {
              status: "completed",
              reviewedBy: adminName,
              reviewedAt: now,
            },
          });

          await tx.userNotification.create({
            data: {
              userId: txRecord.userId,
              title: "Deposit Disetujui",
              body: `Deposit IDR ${amount.toLocaleString("id-ID")} telah disetujui dan ditambahkan ke saldo Anda.`,
              type: "success",
              refType: "deposit",
              refId: transactionId,
            },
          });

          await tx.adminActionLog.create({
            data: {
              adminName,
              action: "approve_deposit",
              targetType: "transaction",
              targetTxId: transactionId,
              targetUserId: txRecord.userId,
              amount,
              detail: `Deposit IDR ${amount} approved`,
              metadata: JSON.stringify({ role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
              ipAddress: ip,
            },
          });

          await tx.adminActionLog.create({
            data: {
              adminName,
              action: "OWNER_ADMIN_REVIEW_CONTEXT",
              targetType: "transaction",
              targetTxId: transactionId,
              targetUserId: txRecord.userId,
              detail: "Admin deposit review context",
              metadata: JSON.stringify({ role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
              ipAddress: ip || "unknown",
            },
          });

          return { status: "completed" as const, credited: amount, userId: txRecord.userId };
        } else {
          // ── REJECT: just update status, no balance change ──
          await tx.transaction.update({
            where: { id: transactionId },
            data: {
              status: "rejected",
              reviewedBy: adminName,
              reviewedAt: now,
              rejectReason: reason || null,
            },
          });

          // Notification for rejection (no balance change, so not through WalletService)
          await tx.userNotification.create({
            data: {
              userId: txRecord.userId,
              title: "Deposit Ditolak",
              body: `Deposit IDR ${amount.toLocaleString("id-ID")} ditolak. ${reason ? `Alasan: ${reason}` : ""}`,
              type: "error",
              refType: "deposit",
              refId: transactionId,
            },
          });

          // Audit log for rejection (inside tx for consistency)
          await tx.adminActionLog.create({
            data: {
              adminName,
              action: "reject_deposit",
              targetType: "transaction",
              targetTxId: transactionId,
              targetUserId: txRecord.userId,
              amount,
              detail: reason || "Deposit rejected",
              // CRITICAL FIX: metadata column is String?, must serialize object to JSON
              metadata: JSON.stringify({ action: "reject", reason: reason || null, role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
              ipAddress: ip,
            },
          });

          return { status: "rejected" as const, credited: 0, userId: txRecord.userId };
        }
    });

    invalidateCache("admin:stats:");
    invalidateCache("owner:activity:");

    return jsonResponse({ ok: true, data: { status: result.status } });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error";
    console.error("[admin/approve-deposit] error:", e);

    if (message === "Transaksi tidak ditemukan") {
      return errorResponse(message, 404);
    }
    if (message === "Nominal deposit tidak valid") {
      return errorResponse(message, 409);
    }
    if (
      message === "Bukan transaksi deposit" ||
      message === "Transaksi sudah diproses" ||
      message === "Permintaan sedang diproses (idempotent)"
    ) {
      return errorResponse(message, 409);
    }
    return errorResponse(
      "Gagal memproses deposit. Status transaksi tetap harus diperiksa sebelum mencoba ulang.",
      500
    );
  }
}