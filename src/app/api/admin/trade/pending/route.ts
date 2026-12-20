import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const trades = await db.transaction.findMany({
      where: { type: "trade_pending", status: "pending" },
      include: {
        user: {
          select: { id: true, phone: true, isFrozen: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return jsonResponse({ ok: true, data: toNum(trades) });
  } catch (e) {
    console.error("[admin/trade/pending] error:", e);
    return errorResponse("Server error", 500);
  }
}