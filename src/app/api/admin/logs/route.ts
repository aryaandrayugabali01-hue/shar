import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || undefined;
    const status = searchParams.get("status") || undefined;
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
    if (type) where.type = type;
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { user: { phone: { contains: q } } },
        { asset: { contains: q } },
        { bank: { contains: q } },
        { accountName: { contains: q } },
      ];
    }

    const [items, total] = await Promise.all([
      db.transaction.findMany({
        where,
        include: {
          user: {
            select: { id: true, phone: true, bank: true, accountNumber: true, accountName: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      db.transaction.count({ where }),
    ]);

    const [stats, groupedStatuses] = await Promise.all([
      db.transaction.aggregate({
        where,
        _sum: { amount: true },
        _count: true,
      }),
      db.transaction.groupBy({
        by: ["status"],
        where,
        _count: { _all: true },
      }),
    ]);
    const byStatus = Object.fromEntries(
      groupedStatuses.map((group) => [group.status, Number(group._count._all)])
    );

    return jsonResponse({
      ok: true,
      data: {
        items: toNum(items),
        total,
        limit,
        offset,
        stats: {
          totalAmount: stats._sum.amount ? Number(stats._sum.amount) : 0,
          totalCount: stats._count,
          byStatus,
        },
      },
    });
  } catch (e) {
    console.error("[admin/logs] error:", e);
    return errorResponse("Server error", 500);
  }
}