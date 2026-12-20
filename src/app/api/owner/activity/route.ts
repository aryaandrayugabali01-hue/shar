import { db } from "@/lib/db";
import { remember } from "@/lib/cache";
import { isOwner } from "@/lib/owner-auth";

type ActivityType = "deposit" | "withdraw" | "all";

type OwnerActivityPayload = {
  items: Array<{
    id: string;
    type: "deposit" | "withdraw";
    amount: number;
    status: string;
    asset: string | null;
    bank: string | null;
    accountNumber: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    createdAt: string;
    userPhone: string | null;
    proofUrl: string | null;
  }>;
  total: number;
  summary: {
    deposits: { count: number; amount: number };
    withdrawals: {
      count: number;
      byAsset: Array<{ asset: string; amount: number; count: number }>;
    };
  };
  limit: number;
  offset: number;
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

const OWNER_ACTIVITY_SQL = `
WITH completed AS (
  SELECT
    t."id", t."type", t."amount", t."status", t."asset",
    COALESCE(t."bank", u."bank") AS "bank",
    COALESCE(t."accountNumber", u."accountNumber") AS "accountNumber",
    t."reviewedBy", t."reviewedAt", t."createdAt",
    u."phone" AS user_phone,
    t."proofUrl" AS proof_url
  FROM "Transaction" t
  INNER JOIN "User" u ON u."id" = t."userId"
  WHERE t."status" = 'completed'
    AND t."type" IN ('deposit', 'withdraw')
),
filtered AS (
  SELECT *
  FROM completed
  WHERE ($1::text = 'all' OR "type" = $1::text)
    AND ($4::date IS NULL OR COALESCE("reviewedAt", "createdAt") >= $4::date)
    AND ($5::date IS NULL OR COALESCE("reviewedAt", "createdAt") < ($5::date + INTERVAL '1 day'))
    AND (
      $6::text = ''
      OR POSITION(LOWER($6::text) IN LOWER("id")) > 0
      OR POSITION(LOWER($6::text) IN LOWER(COALESCE(user_phone, ''))) > 0
      OR POSITION(LOWER($6::text) IN LOWER(COALESCE("bank", ''))) > 0
      OR POSITION(LOWER($6::text) IN LOWER(COALESCE("accountNumber", ''))) > 0
    )
),
page_rows AS (
  SELECT *
  FROM filtered
  ORDER BY "reviewedAt" DESC NULLS LAST, "createdAt" DESC
  LIMIT $2::int OFFSET $3::int
)
SELECT jsonb_build_object(
  'items', COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', p."id",
        'type', p."type",
        'amount', p."amount"::double precision,
        'status', p."status",
        'asset', p."asset",
        'bank', p."bank",
        'accountNumber', CASE
          WHEN p."accountNumber" IS NULL THEN NULL
          WHEN LENGTH(p."accountNumber") <= 4 THEN '••••'
          ELSE '••••••' || RIGHT(p."accountNumber", 4)
        END,
        'reviewedBy', p."reviewedBy",
        'reviewedAt', CASE
          WHEN p."reviewedAt" IS NULL THEN NULL
          ELSE TO_CHAR(p."reviewedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        END,
        'createdAt', TO_CHAR(p."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'userPhone', CASE
          WHEN LENGTH(p.user_phone) <= 4 THEN '••••'
          ELSE '••••••' || RIGHT(p.user_phone, 4)
        END,
        'proofUrl', CASE WHEN p."type" = 'deposit' THEN p.proof_url ELSE NULL END
      )
      ORDER BY p."reviewedAt" DESC NULLS LAST, p."createdAt" DESC
    )
    FROM page_rows p
  ), '[]'::jsonb),
  'total', (SELECT COUNT(*)::int FROM filtered),
  'summary', jsonb_build_object(
    'deposits', jsonb_build_object(
      'count', (SELECT COUNT(*)::int FROM completed WHERE "type" = 'deposit'),
      'amount', COALESCE(
        (SELECT SUM("amount") FROM completed WHERE "type" = 'deposit'),
        0
      )::double precision
    ),
    'withdrawals', jsonb_build_object(
      'count', (SELECT COUNT(*)::int FROM completed WHERE "type" = 'withdraw'),
      'byAsset', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'asset', asset,
            'amount', total_amount::double precision,
            'count', tx_count::int
          ) ORDER BY asset
        )
        FROM (
          SELECT
            COALESCE("asset", 'unknown') AS asset,
            SUM("amount") AS total_amount,
            COUNT(*) AS tx_count
          FROM completed
          WHERE "type" = 'withdraw'
          GROUP BY COALESCE("asset", 'unknown')
        ) AS withdrawal_groups
      ), '[]'::jsonb)
    )
  ),
  'limit', $2::int,
  'offset', $3::int
) AS data
`;

export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();

  try {
    if (!(await isOwner(request))) {
      return privateResponse({ ok: false, error: "Unauthorized" }, 401);
    }

    const { searchParams } = new URL(request.url);
    const requestedType = searchParams.get("type") || "all";
    const type: ActivityType =
      requestedType === "deposit" || requestedType === "withdraw" ? requestedType : "all";
    const parsedLimit = Number(searchParams.get("limit") || 50);
    const parsedOffset = Number(searchParams.get("offset") || 0);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 100)
      : 50;
    const offset = Number.isFinite(parsedOffset)
      ? Math.min(Math.max(Math.trunc(parsedOffset), 0), 100000)
      : 0;

    const dateFrom = searchParams.get("from")?.trim() || "";
    const dateTo = searchParams.get("to")?.trim() || "";
    const search = (searchParams.get("search") || "").trim().slice(0, 100);
    const isValidDate = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(value + "T00:00:00.000Z");
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if ((dateFrom && !isValidDate(dateFrom)) || (dateTo && !isValidDate(dateTo))) {
      return privateResponse({ ok: false, error: "Format tanggal harus YYYY-MM-DD." }, 400);
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return privateResponse({ ok: false, error: "Tanggal awal tidak boleh melewati tanggal akhir." }, 400);
    }

    const cacheKey = "owner:activity:v3:" + JSON.stringify([type, limit, offset, dateFrom, dateTo, search]);
    const data = await remember(cacheKey, 5000, async () => {
      const rows = await db.$queryRawUnsafe<Array<{ data: OwnerActivityPayload }>>(
        OWNER_ACTIVITY_SQL,
        type,
        limit,
        offset,
        dateFrom || null,
        dateTo || null,
        search
      );
      const result = rows[0]?.data;
      if (!result || typeof result !== "object" || !Array.isArray(result.items)) {
        throw new Error("Owner activity query returned an invalid payload");
      }
      return result;
    });

    return privateResponse({ ok: true, data });
  } catch (error) {
    const errorCode =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : undefined;

    console.error("[owner/activity] query failed:", {
      requestId,
      name: error instanceof Error ? error.name : "UnknownError",
      ...(errorCode ? { code: errorCode } : {}),
    });

    return privateResponse({
      ok: false,
      error: "Aktivitas Owner gagal dimuat. Periksa koneksi database lalu coba lagi.",
      requestId,
    }, 500, requestId);
  }
}
