import { db, jsonResponse, errorResponse } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { getCurrentAdmin, getCurrentAdminUsername, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { WalletService, isWalletAsset } from "@/lib/wallet-service";
import { invalidateCache } from "@/lib/cache";

export async function POST(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const ip = getRequestIp(request);
    const body = await request.json();
    const { transactionId, reason } = body as {
      transactionId?: string;
      reason?: string;
    };

    if (!transactionId) {
      return errorResponse("transactionId wajib diisi");
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";

    // Use idempotency protection
    const idempotencyKey = `reject_withdraw:${transactionId}`;

    await WalletService.withIdempotency(idempotencyKey, "reject_withdraw", async (tx) => {
      // AUDIT-FIX: Single atomic transaction for refund + status update
      
        const txRecord = await tx.transaction.findUnique({
          where: { id: transactionId },
        });
        if (!txRecord) throw new Error("Transaksi tidak ditemukan");
        if (txRecord.type !== "withdraw") throw new Error("Bukan transaksi withdraw");
        if (txRecord.status !== "pending") throw new Error("Transaksi sudah diproses");

        const asset = txRecord.asset || "idr";
        if (!isWalletAsset(asset)) throw new Error("Aset tidak valid");

        const amountDecimal = new Decimal(txRecord.amount.toString());
        if (!amountDecimal.isFinite() || !amountDecimal.gt(0)) {
          throw new Error("Nominal withdrawal tidak valid");
        }
        const amount = amountDecimal.toString();

        // AUDIT-FIX: Use WalletService.credit() with shared tx
        await WalletService.credit({
          userId: txRecord.userId,
          asset: asset as "usdt" | "btc" | "eth" | "ht" | "idr" | "test",
          amount: amountDecimal.toString(),
          refType: "withdraw_reject_refund",
          refId: transactionId,
          description: `Refund withdraw ${asset.toUpperCase()} ${amount} — penarikan ditolak`,
          createdBy: adminName,
        }, tx);  // AUDIT-FIX: pass shared transaction client

        // Update transaction status in the SAME transaction
        await tx.transaction.update({
          where: { id: transactionId },
          data: {
            status: "rejected",
            reviewedBy: adminName,
            reviewedAt: new Date(),
            rejectReason: reason || null,
          },
        });

        await tx.userNotification.create({
          data: {
            userId: txRecord.userId,
            title: "Penarikan Ditolak",
            body: `Penarikan ${asset.toUpperCase()} ${amount} ditolak dan dikembalikan ke saldo. ${reason ? `Alasan: ${reason}` : ""}`,
            type: "warning",
            refType: "withdraw",
            refId: transactionId,
          },
        });

        await tx.adminActionLog.create({
          data: {
            adminName,
            action: "reject_withdraw",
            targetType: "transaction",
            targetTxId: transactionId,
            targetUserId: txRecord.userId,
            amount,
            asset,
            detail: `Withdraw ${asset.toUpperCase()} ${amount} rejected. Refunded.`,
            metadata: JSON.stringify({ reason: reason || null, role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
            ipAddress: ip,
          },
        });

        return { userId: txRecord.userId, amount, asset };
    });

    invalidateCache("admin:stats:");
    invalidateCache("owner:activity:");

    return jsonResponse({ ok: true, data: { status: "rejected" } });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error";
    console.error("[admin/withdraw/reject] error:", e);
    return errorResponse(message);
  }
}