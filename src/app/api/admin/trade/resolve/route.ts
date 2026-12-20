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
    const { transactionId, profitLoss, notes } = body as {
      transactionId?: string;
      profitLoss?: number;
      notes?: string;
    };

    if (!transactionId || profitLoss === undefined || profitLoss === null) {
      return errorResponse("transactionId dan profitLoss wajib diisi");
    }

    if (typeof profitLoss !== "number" || !Number.isFinite(profitLoss)) {
      return errorResponse("profitLoss harus berupa angka", 400);
    }
    const profitLossDecimal = new Decimal(profitLoss.toString());
    if (profitLossDecimal.decimalPlaces() > 4 || profitLossDecimal.abs().gt("1000000000000000")) {
      return errorResponse("Profit/Loss USDT melebihi presisi atau batas yang diizinkan", 400);
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";
    const now = new Date();

    // Idempotency protection
    const idempotencyKey = `settle_trade:${transactionId}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "settle_trade", async (tx) => {
      // AUDIT-FIX: Single atomic transaction — credit returned balance + update trade status
      
        const txRecord = await tx.transaction.findUnique({
          where: { id: transactionId },
        });
        if (!txRecord) throw new Error("Transaksi tidak ditemukan");
        if (txRecord.type !== "trade_pending") throw new Error("Bukan transaksi trade");
        if (txRecord.status !== "pending") throw new Error("Transaksi sudah diproses");

        const marginDecimal = new Decimal(txRecord.amount.toString());
        if (profitLossDecimal.lt(new Decimal(0).minus(marginDecimal))) {
          throw new Error("Loss tidak boleh melebihi margin " + marginDecimal.toString() + " USDT");
        }
        const returnedBalanceDecimal = Decimal.max(new Decimal(0), marginDecimal.plus(profitLossDecimal));
        const balanceChangeDecimal = returnedBalanceDecimal.minus(marginDecimal);
        const margin = marginDecimal.toNumber();
        const returnedBalance = returnedBalanceDecimal.toNumber();
        const isProfit = profitLossDecimal.gt(0);

        // Step 1: Credit only when a positive amount is returned.
        // A full loss correctly records settlement without a zero-value ledger row.
        if (returnedBalanceDecimal.gt(0)) {
          await WalletService.credit({
            userId: txRecord.userId,
            asset: "usdt",
            amount: returnedBalanceDecimal.toString(),
            refType: "trade_settle",
            refId: transactionId,
            description: `Trade settle: margin ${marginDecimal.toString()} + P/L ${profitLossDecimal.gte(0) ? "+" : ""}${profitLossDecimal.toString()} = saldo masuk ${returnedBalanceDecimal.toString()} USDT`,
            createdBy: adminName,
          }, tx);
        }

        // Step 2: Parse existing detail and append settlement (in same tx)
        let existingDetail: Record<string, unknown> = {};
        try {
          existingDetail = txRecord.detail ? JSON.parse(txRecord.detail) : {};
        } catch { /* ignore */ }

        const updated = await tx.transaction.update({
          where: { id: transactionId },
          data: {
            type: "trade_settled",
            status: "settled",
            reviewedBy: adminName,
            reviewedAt: now,
            detail: JSON.stringify({
              ...existingDetail,
              settlement: {
                margin: marginDecimal.toString(),
                profitLoss: profitLossDecimal.toString(),
                returnedBalance: returnedBalanceDecimal.toString(),
                isProfit,
                notes: notes || null,
                settledAt: now.toISOString(),
              },
            }),
          },
        });

        await tx.userNotification.create({
          data: {
            userId: txRecord.userId,
            title: isProfit ? "Trade Profit" : profitLoss === 0 ? "Trade Breakeven" : "Trade Loss",
            body: isProfit
              ? `Trade profit! Margin ${margin} USDT, profit +${profitLoss} USDT. Saldo dikembalikan ${returnedBalance} USDT; perubahan saldo +${balanceChangeDecimal.toString()} USDT.`
              : profitLoss === 0
              ? `Trade breakeven. Margin ${margin} USDT dikembalikan. Perubahan saldo 0 USDT.`
              : `Trade loss ${profitLoss} USDT. Saldo dikembalikan ${returnedBalance} USDT; saldo berkurang ${balanceChangeDecimal.abs().toString()} USDT.`,
            type: isProfit ? "success" : profitLoss === 0 ? "info" : "warning",
            refType: "trade",
            refId: transactionId,
          },
        });

        await tx.adminActionLog.create({
          data: {
            adminName,
            action: "settle_trade",
            targetType: "trade",
            targetTxId: transactionId,
            targetUserId: txRecord.userId,
            amount: returnedBalanceDecimal.toString(),
            asset: "usdt",
            detail: `Trade settled: margin ${marginDecimal.toString()}, P/L ${profitLossDecimal.toString()}, saldo masuk ${returnedBalanceDecimal.toString()}${notes ? `, note: ${notes}` : ""}`,
            metadata: JSON.stringify({
              margin: marginDecimal.toString(),
              profitLoss: profitLossDecimal.toString(),
              returnedBalance: returnedBalanceDecimal.toString(),
              balanceChange: balanceChangeDecimal.toString(),
              isProfit,
              notes: notes || null,
              role: "Admin",
              account: adminName,
              ...getRequestGeoMetadata(request),
            }),
            ipAddress: ip,
          },
        });

        return { tx: updated, margin, profitLoss, returnedBalance, balanceChange: balanceChangeDecimal.toNumber(), isProfit };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({
      ok: true,
      data: {
        status: result.tx.status,
        type: result.tx.type,
        margin: result.margin,
        profitLoss: result.profitLoss,
        returnedBalance: result.returnedBalance,
        balanceChange: result.balanceChange,
      },
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Server error";
    console.error("[admin/trade/resolve] error:", e);
    return errorResponse(message);
  }
}