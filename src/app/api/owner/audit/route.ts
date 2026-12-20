import { db } from "@/lib/db";
import { isOwner } from "@/lib/owner-auth";

type AuditItem = {
  id: string;
  adminName: string;
  action: string;
  targetType: string | null;
  targetTxId: string | null;
  targetUserId: string | null;
  amount: number | null;
  asset: string | null;
  detail: string | null;
  ipAddress: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  location: string;
  createdAt: string;
};

function privateResponse(body: unknown, status = 200, requestId?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store, max-age=0",
    Pragma: "no-cache",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
  });
  if (requestId) headers.set("X-Request-ID", requestId);
  return new Response(JSON.stringify(body), { status, headers });
}

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function metadataString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();

  try {
    if (!(await isOwner(request))) {
      return privateResponse({ ok: false, error: "Unauthorized" }, 401);
    }

    const { searchParams } = new URL(request.url);
    const rawLimit = searchParams.get("limit");
    const rawOffset = searchParams.get("offset");
    const limit = rawLimit === null ? 30 : Number(rawLimit);
    const offset = rawOffset === null ? 0 : Number(rawOffset);
    const action = searchParams.get("action")?.trim() || "";
    const q = searchParams.get("q")?.trim() || "";

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return privateResponse({ ok: false, error: "limit harus berupa bilangan bulat antara 1 dan 100." }, 400);
    }
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
      return privateResponse({ ok: false, error: "offset harus berupa bilangan bulat antara 0 dan 100000." }, 400);
    }
    if (action.length > 80 || q.length > 100) {
      return privateResponse({ ok: false, error: "Filter audit terlalu panjang." }, 400);
    }

    const where: Record<string, unknown> = {
      action: { notIn: ["OWNER_USER_REQUEST_CONTEXT", "OWNER_ADMIN_REVIEW_CONTEXT"] },
    };
    if (action) where.action = action;
    if (q) {
      where.OR = [
        { adminName: { contains: q } },
        { action: { contains: q } },
        { detail: { contains: q } },
        { ipAddress: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      db.adminActionLog.findMany({
        where,
        select: {
          id: true,
          adminName: true,
          action: true,
          targetType: true,
          targetTxId: true,
          targetUserId: true,
          amount: true,
          asset: true,
          detail: true,
          ipAddress: true,
          metadata: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      db.adminActionLog.count({ where }),
    ]);

    const items: AuditItem[] = rows.map((row) => {
      const metadata = parseMetadata(row.metadata);
      const city = metadataString(metadata.city);
      const region = metadataString(metadata.region);
      const country = metadataString(metadata.country);
      return {
        id: row.id,
        adminName: row.adminName,
        action: row.action,
        targetType: row.targetType,
        targetTxId: row.targetTxId,
        targetUserId: row.targetUserId,
        amount: row.amount === null ? null : Number(row.amount),
        asset: row.asset,
        detail: row.detail,
        ipAddress: row.ipAddress,
        city,
        region,
        country,
        location: [city, region, country].filter(Boolean).join(", ") || "Lokasi tidak tersedia",
        createdAt: row.createdAt.toISOString(),
      };
    });

    return privateResponse({ ok: true, data: { items, total, limit, offset } });
  } catch (error) {
    console.error("[owner/audit] query failed:", {
      requestId,
      name: error instanceof Error ? error.name : "UnknownError",
      code: error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : undefined,
    });
    return privateResponse({
      ok: false,
      error: "Audit aktivitas belum dapat dimuat.",
      requestId,
    }, 500, requestId);
  }
}
