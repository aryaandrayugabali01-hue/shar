import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);

    const transactions = await db.transaction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return jsonResponse({ ok: true, data: toNum(transactions) });
  } catch (e) {
    console.error("[transactions] error:", e);
    return errorResponse("Terjadi kesalahan server", 500);
  }
}