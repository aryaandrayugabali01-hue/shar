import { db, jsonResponse, errorResponse } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { getCurrentUser } from "@/lib/auth";
import { WalletService } from "@/lib/wallet-service";
import { checkTxRateLimit } from "@/lib/rate-limit";
import { invalidateCache } from "@/lib/cache";
import { getLiveTradeMarketData } from "@/lib/market-data";

const TANGAN_SIZE: Record<string, string> = {
  PAXG: "0.20",
  BTC: "0.001",
  ETH: "0.01",
  GOLD: "0.01",
};

const FIXED_MULTIPLIERS = ["0.01", "0.04", "0.16", "1.2", "2.4"];

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);
    if (user.isFrozen) return errorResponse("Akun dibekukan", 403);

    const rl = checkTxRateLimit(user.id, "trade");
    if (!rl.ok) return errorResponse(rl.message || "Rate limit exceeded", 429);

    let body: {
      symbol?: unknown;
      direction?: unknown;
      quantity?: unknown;
      multiplier?: unknown;
      // Retained for request compatibility; server never trusts these values.
      stake?: unknown;
      entryPrice?: unknown;
    };
    try {
      body = await request.json();
    } catch {
      return errorResponse("Format JSON permintaan tidak valid", 400);
    }

    const symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
    const direction = body.direction;
    const quantity = body.quantity;
    const multiplier = body.multiplier;

    if (!symbol || direction === undefined || quantity === undefined || multiplier === undefined) {
      return errorResponse("Symbol, direction, quantity, dan multiplier wajib diisi", 400);
    }
    if (!TANGAN_SIZE[symbol]) {
      return errorResponse("Simbol trading tidak didukung oleh sumber harga live", 404);
    }
    if (direction !== "long" && direction !== "short") {
      return errorResponse("Direction harus long atau short", 400);
    }
    if (
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 1_000_000
    ) {
      return errorResponse("Jumlah tangan harus berupa angka positif yang valid", 400);
    }
    const quantityDecimal = new Decimal(quantity.toString());
    if (quantityDecimal.decimalPlaces() > 8) {
      return errorResponse("Jumlah tangan maksimal 8 angka desimal", 400);
    }
    if (typeof multiplier !== "number" || !Number.isFinite(multiplier)) {
      return errorResponse("Pengganda harus berupa angka yang valid", 400);
    }
    const multiplierDecimal = new Decimal(multiplier.toString());
    const isFixedMultiplier = FIXED_MULTIPLIERS.some((value) => multiplierDecimal.eq(value));
    const isManualMultiplier = multiplierDecimal.gte("0.01") && multiplierDecimal.lte("1000000");
    if (!isFixedMultiplier && !isManualMultiplier) {
      return errorResponse("Pengganda harus minimal 0,01X dan maksimal 1.000.000X.", 400);
    }

    // The server obtains the authoritative market price and calculates margin.
    // Client-provided stake/entryPrice values are never used for wallet debit.
    const marketData = await getLiveTradeMarketData(symbol, "1m");
    if (marketData.stale) {
      return errorResponse("Harga pasar terlalu lama. Trade ditolak sampai harga live tersedia.", 503);
    }

    const tanganSizeDecimal = new Decimal(TANGAN_SIZE[symbol]);
    const entryPriceDecimal = new Decimal(marketData.price.toString());
    const stakeDecimal = quantityDecimal
      .times(tanganSizeDecimal)
      .times(entryPriceDecimal)
      .dividedBy(multiplierDecimal)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    if (!stakeDecimal.gt(0) || stakeDecimal.gt("999999999999")) {
      return errorResponse("Margin hasil perhitungan berada di luar batas wallet", 400);
    }

    const idempotencyKey = `trade:${user.id}:${symbol}:${direction}:${quantityDecimal.toString()}:${multiplierDecimal.toString()}:${Math.floor(Date.now() / 5000)}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "trade_open", async (tx) => {
      const walletBeforeTrade = await tx.wallet.findUnique({
        where: { userId: user.id },
        select: { usdt: true },
      });
      if (!walletBeforeTrade) throw new Error("Wallet tidak ditemukan");
      const availableUsdt = new Decimal(walletBeforeTrade.usdt.toString());
      if (availableUsdt.lt("5")) {
        throw new Error("Saldo minimum untuk mulai trading adalah 5 USDT");
      }

      const debitResult = await WalletService.debit({
        userId: user.id,
        asset: "usdt",
        amount: stakeDecimal.toString(),
        refType: "trade_margin_deduct",
        refId: idempotencyKey,
        description: `Trade ${direction.toUpperCase()} ${symbol} — margin USDT ${stakeDecimal.toString()} dipotong`,
        createdBy: user.id,
      }, tx);

      const txRecord = await tx.transaction.create({
        data: {
          userId: user.id,
          type: "trade_pending",
          amount: stakeDecimal.toString(),
          status: "pending",
          asset: symbol,
          detail: JSON.stringify({
            symbol,
            direction,
            quantity,
            multiplier,
            margin: stakeDecimal.toString(),
            entryPrice: marketData.price,
            marketSource: marketData.source,
            marketUpdatedAt: marketData.updatedAt,
          }),
          idempotencyKey,
        },
      });

      await tx.userNotification.create({
        data: {
          userId: user.id,
          title: "Trade Dibuka",
          body: `Trade ${direction.toUpperCase()} ${symbol} — ${quantity} tangan pada harga ${marketData.price}. Margin USDT ${stakeDecimal.toString()} dipotong. Menunggu settlement admin.`,
          type: "info",
          refType: "trade",
          refId: txRecord.id,
        },
      });

      return {
        transactionId: txRecord.id,
        submitted: true,
        stake: stakeDecimal.toNumber(),
        entryPrice: marketData.price,
        marketSource: marketData.source,
        newBalance: debitResult.balanceAfter,
      };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";

    if (message.includes("Saldo") || message.includes("Margin hasil")) {
      return errorResponse(message, 400);
    }
    if (message.toLowerCase().includes("idempotent") || message.toLowerCase().includes("sudah diproses")) {
      return errorResponse(message, 409);
    }
    if (message.includes("market data") || message.includes("Data pasar") || message.includes("Harga pasar")) {
      return errorResponse("Harga pasar live tidak tersedia. Trade belum diproses.", 503);
    }
    if (code === "P2025") return errorResponse("Wallet tidak ditemukan", 404);

    console.error("[trade/open] error:", {
      name: error instanceof Error ? error.name : "UnknownError",
      ...(code ? { code } : {}),
    });
    return errorResponse("Terjadi kesalahan server saat membuka trade.", 500);
  }
}
