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
    const body = await request.json();
    const { transactionId } = body as { transactionId?: string };

    if (!transactionId) {
      return errorResponse("transactionId wajib diisi");
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";

    // Use idempotency protection
    const idempotencyKey = `approve_withdraw:${transactionId}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "approve_withdraw", async (tx) => {
      
        const txRecord = await tx.transaction.findUnique({
          where: { id: transactionId },
        });
        if (!txRecord) throw new Error("Transaksi tidak ditemukan");
        if (txRecord.type !== "withdraw") throw new Error("Bukan transaksi withdraw");
        if (txRecord.status !== "pending") throw new Error("Transaksi sudah diproses");

        const amountDecimal = new Decimal(txRecord.amount.toString());
        const amount = amountDecimal.toString();
        const asset = txRecord.asset || "idr";
        const now = new Date();

        // Withdrawal balance was deducted when requested; approval only changes status.
        const updated = await tx.transaction.update({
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
            title: "Penarikan Diproses",
            body: `Penarikan ${asset.toUpperCase()} ${amount} telah disetujui dan sedang diproses.`,
            type: "success",
            refType: "withdraw",
            refId: transactionId,
          },
        });

        await tx.adminActionLog.create({
          data: {
            adminName,
            action: "approve_withdraw",
            targetType: "transaction",
            targetTxId: transactionId,
            targetUserId: txRecord.userId,
            amount: amountDecimal.toString(),
            asset,
            detail: `Withdraw ${asset.toUpperCase()} ${amount} approved`,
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
            detail: "Admin withdrawal review context",
            metadata: JSON.stringify({ role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
            ipAddress: ip || "unknown",
          },
        });

        return updated;
    });

    invalidateCache("admin:stats:");
    invalidateCache("owner:activity:");

    return jsonResponse({ ok: true, data: { status: result.status } });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error";
    console.error("[admin/withdraw/approve] error:", e);
    return errorResponse(message);
  }
}

