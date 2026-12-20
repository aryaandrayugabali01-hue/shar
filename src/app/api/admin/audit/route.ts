import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action") || undefined;
    const targetType = searchParams.get("targetType") || undefined;
    const q = searchParams.get("q") || undefined;
    const rawLimit = searchParams.get("limit");
    const rawOffset = searchParams.get("offset");
    const limit = rawLimit === null ? 50 : Number(rawLimit);
    const offset = rawOffset === null ? 0 : Number(rawOffset);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
      return errorResponse("limit harus berupa bilangan bulat antara 1 dan 200", 400);
    }
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
      return errorResponse("offset harus berupa bilangan bulat antara 0 dan 100000", 400);
    }
    if ((q?.length || 0) > 120) {
      return errorResponse("Kata pencarian maksimal 120 karakter", 400);
    }

    const where: Record<string, unknown> = {};
    if (action) where.action = action;
    if (targetType) where.targetType = targetType;
    if (q) {
      where.OR = [
        { detail: { contains: q } },
        { metadata: { contains: q } },
        { adminName: { contains: q } },
      ];
    }

    const [items, total] = await Promise.all([
      db.adminActionLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      db.adminActionLog.count({ where }),
    ]);

    return jsonResponse({ ok: true, data: { items: toNum(items), total, limit, offset } });
  } catch (e) {
    console.error("[admin/audit] error:", e);
    return errorResponse("Server error", 500);
  }
}