import { db, jsonResponse, errorResponse } from "@/lib/db";
import { getCurrentUser, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { WalletService } from "@/lib/wallet-service";
import { checkTxRateLimit } from "@/lib/rate-limit";
import { invalidateCache } from "@/lib/cache";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);
    if (user.isFrozen) return errorResponse("Akun dibekukan", 403);

    // CRITICAL SECURITY FIX: rate-limit deposit attempts per user.
    // Prevents rapid-fire requests that could spam pending transactions
    // or attempt to exploit race conditions in idempotency windows.
    const rl = checkTxRateLimit(user.id, "deposit");
    if (!rl.ok) return errorResponse(rl.message || "Rate limit exceeded", 429);

    const body = await request.json();
    const { amount, method, proofUrl, bank, accountNumber, accountName } = body as {
      amount?: number;
      method?: string;
      proofUrl?: string;
      bank?: string;
      accountNumber?: string;
      accountName?: string;
    };

    // Validations
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0 || amount > 999_999_999_999) {
      return errorResponse("Jumlah deposit IDR harus berupa bilangan bulat positif yang valid dan tidak melebihi batas transaksi", 400);
    }

    if (!method) {
      return errorResponse("Metode pembayaran wajib diisi");
    }

    if (!proofUrl) {
      return errorResponse("Bukti pembayaran wajib diunggah");
    }

    // BUG-FIX #11: Server-side proofUrl size validation (max 1.5MB base64 ~1.1MB raw)
    if (proofUrl.length > 2_000_000) {
      return errorResponse("Ukuran bukti pembayaran terlalu besar (maks 1.2MB)");
    }

    // First-deposit bank account binding validation
    if (!user.accountNumber) {
      if (!bank || !accountNumber?.trim() || !accountName?.trim()) {
        return errorResponse("Data rekening (Bank, No. Rekening, Nama) wajib diisi untuk deposit pertama");
      }
    }

    // BUG-FIX #8/#9: Deterministic idempotency key for double-click protection
    // Using amount + method + time-bucket instead of fully random
    const idempotencyKey = `deposit:${user.id}:${amount}:${method}:${Math.floor(Date.now() / 5000)}`;

    // Use idempotency protection
    const result = await WalletService.withIdempotency(idempotencyKey, "deposit_request", async (tx) => {
      
        // Bind bank account if user doesn't have one yet
        if (!user.accountNumber && accountNumber && accountName && bank) {
          await tx.user.update({
            where: { id: user.id },
            data: {
              bank,
              accountNumber: accountNumber.trim(),
              accountName: accountName.trim(),
              isVerified: true,
            },
          });
        }

        // Create pending transaction (NO balance change at deposit creation)
        const txRecord = await tx.transaction.create({
          data: {
            userId: user.id,
            type: "deposit",
            amount,
            status: "pending",
            detail: JSON.stringify({ method }),
            proofUrl,
            bank: user.accountNumber ? undefined : bank,
            accountNumber: user.accountNumber ? undefined : accountNumber?.trim(),
            accountName: user.accountNumber ? undefined : accountName?.trim(),
            idempotencyKey,
          },
        });

        await tx.adminActionLog.create({
          data: {
            adminName: "USER",
            action: "OWNER_USER_REQUEST_CONTEXT",
            targetType: "transaction",
            targetTxId: txRecord.id,
            targetUserId: user.id,
            detail: "User deposit request context",
            metadata: JSON.stringify({
              role: "User",
              account: user.phone,
              ...getRequestGeoMetadata(request),
            }),
            ipAddress: getRequestIp(request) || "unknown",
          },
        });

        return { transactionId: txRecord.id, submitted: true };
    });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: result });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Terjadi kesalahan server";
    console.error("[deposit] error:", e);
    return errorResponse(message);
  }
}