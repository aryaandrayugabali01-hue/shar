import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const feeds = await db.newsFeed.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return jsonResponse({ ok: true, data: toNum(feeds) });
  } catch (e) {
    console.error("[admin/feed GET] error:", e);
    return errorResponse("Server error", 500);
  }
}