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
    const { userId, usdt } = body as { userId?: string; usdt?: number };

    if (!userId || usdt === undefined) {
      return errorResponse("userId dan usdt wajib diisi");
    }

    if (typeof usdt !== "number" || !Number.isFinite(usdt) || usdt < 0) {
      return errorResponse("Saldo USDT harus berupa angka positif atau nol yang valid", 400);
    }
    const targetBalance = new Decimal(usdt.toString());
    if (targetBalance.decimalPlaces() > 4 || targetBalance.gt("9999999999999999.9999")) {
      return errorResponse("Saldo USDT melebihi presisi atau batas penyimpanan wallet", 400);
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";

    const idempotencyKey = `admin_set_balance:${userId}:${targetBalance.toString()}:${Math.floor(Date.now() / 5000)}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "admin_set_balance", async (tx) => {
      // AUDIT-FIX: Read wallet + compute delta + credit/debit + create tx ALL in one atomic transaction
      // Previously, wallet was read OUTSIDE the transaction, causing race conditions on delta calculation
      
        const wallet = await tx.wallet.findUnique({ where: { userId } });
        if (!wallet) throw new Error("Wallet tidak ditemukan");

        const oldBalance = new Decimal(wallet.usdt.toString());
        const delta = targetBalance.minus(oldBalance);

        if (delta.isZero()) {
          return { oldBalance: oldBalance.toNumber(), newBalance: targetBalance.toNumber(), delta: 0 };
        }

        // Use WalletService with shared tx for atomic balance change
        if (delta.gt(0)) {
          await WalletService.credit({
            userId,
            asset: "usdt",
            amount: delta.toString(),
            refType: "admin_set_balance",
            refId: idempotencyKey,
            description: `Admin set USDT balance: ${oldBalance.toString()} → ${targetBalance.toString()} (delta +${delta.toString()})`,
            createdBy: adminName,
          }, tx);  // AUDIT-FIX: pass shared transaction client
        } else {
          await WalletService.debit({
            userId,
            asset: "usdt",
            amount: delta.abs().toString(),
            refType: "admin_set_balance",
            refId: idempotencyKey,
            description: `Admin set USDT balance: ${oldBalance.toString()} → ${targetBalance.toString()} (delta ${delta.toString()})`,
            createdBy: adminName,
          }, tx);  // AUDIT-FIX: pass shared transaction client
        }

        // AUDIT-FIX: Create Transaction record with DELTA inside same transaction
        await tx.transaction.create({
          data: {
            userId,
            type: "admin_balance_set",
            amount: delta.abs().toString(),
            status: "completed",
            asset: "usdt",
            detail: JSON.stringify({ oldBalance: oldBalance.toString(), newBalance: targetBalance.toString(), delta: delta.toString(), direction: delta.gt(0) ? "credit" : "debit" }),
            idempotencyKey,
          },
        });

        await tx.userNotification.create({
          data: {
            userId,
            title: "Saldo Diperbarui Admin",
            body: `Saldo USDT Anda telah diperbarui oleh admin dari ${oldBalance.toString()} menjadi ${targetBalance.toString()}.`,
            type: "info",
            refType: "admin_balance_set",
            refId: userId,
          },
        });

        await tx.adminActionLog.create({
          data: {
            adminName,
            action: "set_user_balance",
            targetType: "user",
            targetUserId: userId,
            amount: delta.abs().toString(),
            asset: "usdt",
            metadata: JSON.stringify({ oldBalance: oldBalance.toString(), newBalance: targetBalance.toString(), delta: delta.toString(), role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
            ipAddress: ip,
          },
        });

        return { oldBalance: oldBalance.toNumber(), newBalance: targetBalance.toNumber(), delta: delta.toNumber() };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: { usdt: result.newBalance } });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error";
    console.error("[admin/user/balance] error:", e);
    return errorResponse(message);
  }
}