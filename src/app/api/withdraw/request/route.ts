import { db, jsonResponse, errorResponse } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { getCurrentUser, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { WalletService, isWalletAsset } from "@/lib/wallet-service";
import { checkTxRateLimit } from "@/lib/rate-limit";
import { invalidateCache } from "@/lib/cache";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);
    if (user.isFrozen) return errorResponse("Akun dibekukan", 403);
    if (!user.isVerified) return errorResponse("Akun belum terverifikasi. Silakan deposit terlebih dahulu.", 403);
    if (!user.bank || !user.accountNumber || !user.accountName) {
      return errorResponse("Akun bank belum terikat", 403);
    }

    // CRITICAL SECURITY FIX: rate-limit withdraw attempts per user.
    // Stricter limit (5/min) because withdraw moves funds out of the system.
    const rl = checkTxRateLimit(user.id, "withdraw");
    if (!rl.ok) return errorResponse(rl.message || "Rate limit exceeded", 429);

    const body = await request.json();
    const { asset, quantity } = body as { asset?: string; quantity?: string | number };

    if (!asset || !isWalletAsset(asset)) {
      return errorResponse("Aset tidak valid");
    }
    if (asset !== "idr") {
      return errorResponse("Saat ini hanya penarikan IDR yang tersedia", 400);
    }

    if (quantity === undefined || quantity === null || quantity === "") {
      return errorResponse("Jumlah penarikan wajib diisi");
    }

    const precision = 0;
    let quantityDecimal: Decimal;
    try {
      quantityDecimal = new Decimal(String(quantity));
    } catch {
      return errorResponse("Jumlah penarikan tidak valid", 400);
    }

    if (!quantityDecimal.isFinite() || !quantityDecimal.gt(0)) {
      return errorResponse("Jumlah penarikan tidak valid", 400);
    }
    if (quantityDecimal.decimalPlaces() > precision) {
      return errorResponse(`Jumlah ${asset.toUpperCase()} maksimal memiliki ${precision} angka desimal`, 400);
    }
    if (quantityDecimal.gt("1000000000000000")) {
      return errorResponse("Jumlah penarikan melebihi batas", 400);
    }

    const parsedQty = quantityDecimal.toFixed(precision);
    const idempotencyKey = `withdraw:${user.id}:${asset}:${parsedQty}:${Math.floor(Date.now() / 5000)}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "withdraw_request", async (tx) => {
      // AUDIT-FIX: Atomic transaction — debit + tx create + notification in one tx
      
        // Debit via WalletService with shared tx
        const debitResult = await WalletService.debit({
          userId: user.id,
          asset: asset as "usdt" | "btc" | "eth" | "ht" | "idr" | "test",
          amount: parsedQty,
          refType: "withdraw_request",
          refId: idempotencyKey,
          description: `Penarikan ${asset.toUpperCase()} ${parsedQty} — menunggu persetujuan admin`,
          createdBy: user.id,
          txType: "withdraw",
          txStatus: "pending",
          txExtra: {
            asset,
            bank: user.bank || undefined,
            accountNumber: user.accountNumber || undefined,
            accountName: user.accountName || undefined,
            idempotencyKey,
          },
        }, tx);  // AUDIT-FIX: pass shared transaction client

        await tx.adminActionLog.create({
          data: {
            adminName: "USER",
            action: "OWNER_USER_REQUEST_CONTEXT",
            targetType: "transaction",
            targetTxId: debitResult.transactionId,
            targetUserId: user.id,
            detail: "User withdrawal request context",
            metadata: JSON.stringify({
              role: "User",
              account: user.phone,
              ...getRequestGeoMetadata(request),
            }),
            ipAddress: getRequestIp(request) || "unknown",
          },
        });

        // Notification in same tx (WalletService.notify is best-effort outside tx,
        // so we create notification explicitly inside the transaction)
        await tx.userNotification.create({
          data: {
            userId: user.id,
            title: "Penarikan Diajukan",
            body: `Penarikan ${asset.toUpperCase()} ${parsedQty} telah diajukan. Menunggu persetujuan admin.`,
            type: "info",
            refType: "withdraw",
            refId: debitResult.transactionId,
          },
        });

        return { transactionId: debitResult.transactionId, submitted: true };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: result });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Terjadi kesalahan server";
    console.error("[withdraw/request] error:", e);
    return errorResponse(message);
  }
}