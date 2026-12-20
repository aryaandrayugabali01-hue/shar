import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { EXCHANGE_RATES } from "@/lib/types";

/**
 * CRITICAL FIX — Total Asset Anomaly ("Rp 0200000000000")
 *
 * Root cause: if any wallet balance field arrives as a string (e.g. "0"),
 * then `0 + "2000000000000"` performs STRING CONCATENATION rather than
 * numeric addition, producing values like "0200000000000" which then get
 * formatted as `Rp 0200000000000` on the client.
 *
 * Fix: explicitly coerce every field to Number() before arithmetic.
 * toNum() handles Prisma Decimal, but we add a defensive Number() layer
 * to also handle plain strings from older cached/legacy records.
 */
function n(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  // Prisma Decimal or other
  if (typeof v === "object" && v !== null && "toNumber" in v) {
    try {
      const num = (v as { toNumber: () => number }).toNumber();
      return Number.isFinite(num) ? num : 0;
    } catch {
      return 0;
    }
  }
  const num = Number(v);
  return Number.isFinite(num) ? num : 0;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);

    const wallet = await db.wallet.findUnique({ where: { userId: user.id } });
    if (!wallet) return errorResponse("Wallet tidak ditemukan", 404);

    // Defensive: toNum converts Decimal, then n() handles any remaining string
    const w = toNum(wallet) as Record<string, unknown>;
    const usdt = n(w.usdt);
    const idr = n(w.idr);
    const btc = n(w.btc);
    const eth = n(w.eth);
    const ht = n(w.ht);
    const test = n(w.test);

    // All operands are now guaranteed numbers — string concatenation is impossible
    const totalIdr =
      usdt * EXCHANGE_RATES.usdt +
      idr +
      btc * EXCHANGE_RATES.btc +
      eth * EXCHANGE_RATES.eth +
      ht * EXCHANGE_RATES.ht +
      test * EXCHANGE_RATES.test;

    return jsonResponse({
      ok: true,
      data: {
        usdt,
        idr,
        btc,
        eth,
        ht,
        test,
        totalIdr,
      },
    });
  } catch (e) {
    console.error("[wallet] error:", e);
    return errorResponse("Terjadi kesalahan server", 500);
  }
}