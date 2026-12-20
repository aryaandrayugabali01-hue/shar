import { jsonResponse, errorResponse } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { WalletService, isWalletAsset } from "@/lib/wallet-service";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);

    const { searchParams } = new URL(request.url);
    const rawAsset = searchParams.get("asset");
    const asset = rawAsset || undefined;
    const rawLimit = searchParams.get("limit");
    const rawOffset = searchParams.get("offset");
    const limit = rawLimit === null ? 50 : Number(rawLimit);
    const offset = rawOffset === null ? 0 : Number(rawOffset);

    if (asset && !isWalletAsset(asset)) {
      return errorResponse("Aset wallet tidak valid", 400);
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
      return errorResponse("limit harus berupa bilangan bulat antara 1 dan 200", 400);
    }
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
      return errorResponse("offset harus berupa bilangan bulat antara 0 dan 100000", 400);
    }

    const result = await WalletService.getLedger(user.id, { asset, limit, offset });
    return jsonResponse({ ok: true, data: result });
  } catch (e) {
    console.error("[wallet/ledger] error:", e);
    return errorResponse("Server error", 500);
  }
}