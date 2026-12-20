import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const deposits = await db.transaction.findMany({
      where: { type: "deposit", status: "pending" },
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

    return jsonResponse({ ok: true, data: toNum(deposits) });
  } catch (e) {
    console.error("[admin/pending-deposits] error:", e);
    return errorResponse("Server error", 500);
  }
}