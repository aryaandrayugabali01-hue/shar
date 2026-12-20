import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const withdrawals = await db.transaction.findMany({
      where: { type: "withdraw", status: "pending" },
      include: {
        user: {
          select: {
            id: true,
            phone: true,
            bank: true,
            accountNumber: true,
            accountName: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return jsonResponse({ ok: true, data: toNum(withdrawals) });
  } catch (e) {
    console.error("[admin/withdraw/pending] error:", e);
    return errorResponse("Server error", 500);
  }
}