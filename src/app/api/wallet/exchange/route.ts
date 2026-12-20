import { db, jsonResponse, errorResponse } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { getCurrentUser } from "@/lib/auth";
import { WalletService, isWalletAsset, type WalletAsset } from "@/lib/wallet-service";
import { EXCHANGE_RATES, type ExchangeableAsset } from "@/lib/types";
import { checkTxRateLimit } from "@/lib/rate-limit";
import { invalidateCache } from "@/lib/cache";
import { getLiveUsdtIdrRate } from "@/lib/exchange-rate";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);
    if (user.isFrozen) return errorResponse("Akun dibekukan", 403);

    // CRITICAL SECURITY FIX: rate-limit exchange attempts per user (20/min).
    // Prevents abuse via repeated small exchanges to bypass idempotency.
    const rl = checkTxRateLimit(user.id, "exchange");
    if (!rl.ok) return errorResponse(rl.message || "Rate limit exceeded", 429);

    const body = await request.json();
    const { from, to, amount } = body as {
      from?: string;
      to?: string;
      amount?: number;
    };

    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999) {
      return errorResponse("Jumlah harus berupa angka positif yang valid dan tidak melebihi batas transaksi", 400);
    }

    if (!from || !to || from === to) {
      return errorResponse("Aset asal dan tujuan harus berbeda");
    }

    // Both non-IDR: not supported
    if (from !== "idr" && to !== "idr") {
      return errorResponse("Penukaran hanya tersedia antara IDR dan aset lainnya");
    }

    const amountDecimal = new Decimal(amount.toString());
    const sourcePrecision = from === "idr" ? 0 : from === "btc" || from === "eth" ? 8 : 4;
    if (amountDecimal.decimalPlaces() > sourcePrecision) {
      return errorResponse(`Jumlah ${from.toUpperCase()} maksimal memiliki ${sourcePrecision} angka desimal`, 400);
    }

    // Determine which is the crypto asset and the rate
    const cryptoAsset: string = from === "idr" ? to : from;
    if (!(cryptoAsset in EXCHANGE_RATES)) {
      return errorResponse("Aset tidak valid");
    }
    if (!isWalletAsset(cryptoAsset)) return errorResponse("Aset tidak valid");

    const rate = cryptoAsset === "usdt" ? (await getLiveUsdtIdrRate()).rate : EXCHANGE_RATES[cryptoAsset as ExchangeableAsset];
    const isIdrToCrypto = from === "idr";
    const rateDecimal = new Decimal(rate.toString());
    const targetPrecision = to === "idr" ? 0 : to === "btc" || to === "eth" ? 8 : 4;

    // Use Decimal arithmetic and match the destination wallet's database scale.
    const receivedAmountDecimal = isIdrToCrypto
      ? amountDecimal.dividedBy(rateDecimal).toDecimalPlaces(targetPrecision, Decimal.ROUND_HALF_UP)
      : amountDecimal.times(rateDecimal).toDecimalPlaces(targetPrecision, Decimal.ROUND_HALF_UP);
    if (!receivedAmountDecimal.gt(0)) {
      return errorResponse("Jumlah terlalu kecil untuk dikonversi ke aset tujuan", 400);
    }
    const receivedAmount = receivedAmountDecimal.toFixed(targetPrecision);

    // Deterministic idempotency key for double-click protection
    const idempotencyKey = `exchange:${user.id}:${from}:${to}:${amountDecimal.toString()}:${Math.floor(Date.now() / 5000)}`;

    const result = await WalletService.withIdempotency(idempotencyKey, "exchange", async (tx) => {
      
        // Step 1: Debit source asset
        const debitResult = await WalletService.debit({
          userId: user.id,
          asset: from as WalletAsset,
          amount: amountDecimal.toString(),
          refType: "exchange_debit",
          refId: idempotencyKey,
          description: isIdrToCrypto
            ? `Exchange IDR ${amount.toLocaleString("id-ID")} → ${cryptoAsset.toUpperCase()}`
            : `Exchange ${cryptoAsset.toUpperCase()} ${amount} → IDR`,
          createdBy: user.id,
        }, tx);

        // Step 2: Credit target asset
        const creditResult = await WalletService.credit({
          userId: user.id,
          asset: to as WalletAsset,
          amount: receivedAmount,
          refType: "exchange_credit",
          refId: idempotencyKey,
          description: isIdrToCrypto
            ? `Exchange IDR ${amount.toLocaleString("id-ID")} → ${cryptoAsset.toUpperCase()} (rate: ${rate.toLocaleString("id-ID")})`
            : `Exchange ${cryptoAsset.toUpperCase()} ${amount} → IDR ${receivedAmountDecimal.toNumber().toLocaleString("id-ID")} (rate: ${rate.toLocaleString("id-ID")})`,
          createdBy: user.id,
        }, tx);

        // Step 3: Create Transaction record (in same tx)
        await tx.transaction.create({
          data: {
            userId: user.id,
            type: "exchange",
            amount: debitResult.debit,
            status: "completed",
            asset: cryptoAsset,
            detail: JSON.stringify({
              from,
              to,
              rate,
              sentAmount: debitResult.debit,
              receivedAmount: creditResult.credit,
              isIdrToCrypto,
            }),
            idempotencyKey,
          },
        });

        // Step 4: Notification (in same tx)
        await tx.userNotification.create({
          data: {
            userId: user.id,
            title: "Konversi Berhasil",
            body: isIdrToCrypto
              ? `Berhasil menukar IDR ${amount.toLocaleString("id-ID")} menjadi ${creditResult.credit.toLocaleString("id-ID", { maximumFractionDigits: to === "btc" || to === "eth" ? 8 : 4 })} ${cryptoAsset.toUpperCase()}`
              : `Berhasil menukar ${debitResult.debit.toLocaleString("id-ID", { maximumFractionDigits: from === "btc" || from === "eth" ? 8 : 4 })} ${cryptoAsset.toUpperCase()} menjadi Rp ${creditResult.credit.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`,
            type: "success",
            refType: "exchange",
          },
        });

        return { sentAmount: debitResult.debit, receivedAmount: creditResult.credit, newBalance: creditResult.balanceAfter };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: result });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Terjadi kesalahan server";
    console.error("[exchange] error:", e);
    return errorResponse(message);
  }
}