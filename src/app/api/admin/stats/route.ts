import { db } from "@/lib/db";
import { remember } from "@/lib/cache";
import { getCurrentAdmin } from "@/lib/auth";

function privateJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
      Vary: "Cookie",
    },
  });
}

// One bounded PostgreSQL statement replaces the previous chain of many round trips
// and avoids loading every transaction from the last seven days into Worker memory.
const DASHBOARD_STATS_SQL = `
WITH local_clock AS (
  SELECT CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta' AS local_now
),
daily_flow AS (
  SELECT
    ("reviewedAt" AT TIME ZONE 'Asia/Jakarta')::date AS day,
    SUM("amount") FILTER (WHERE "type" = 'deposit')::double precision AS deposits,
    SUM("amount") FILTER (
      WHERE "type" = 'withdraw' AND LOWER(COALESCE("asset", '')) = 'idr'
    )::double precision AS withdrawals
  FROM "Transaction", local_clock
  WHERE "status" = 'completed'
    AND "reviewedAt" >= ((local_now::date - 6)::timestamp AT TIME ZONE 'Asia/Jakarta')
    AND "reviewedAt" < ((local_now::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')
    AND (
      "type" = 'deposit'
      OR ("type" = 'withdraw' AND LOWER(COALESCE("asset", '')) = 'idr')
    )
  GROUP BY 1
)
SELECT jsonb_build_object(
  'users', jsonb_build_object(
    'total', (SELECT COUNT(*)::int FROM "User"),
    'verified', (SELECT COUNT(*)::int FROM "User" WHERE "isVerified" = TRUE),
    'frozen', (SELECT COUNT(*)::int FROM "User" WHERE "isFrozen" = TRUE),
    'unverified', (SELECT COUNT(*)::int FROM "User" WHERE "isVerified" = FALSE)
  ),
  'deposits', jsonb_build_object(
    'count', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'deposit' AND "status" = 'completed'),
    'totalAmount', (SELECT COALESCE(SUM("amount"), 0)::double precision FROM "Transaction" WHERE "type" = 'deposit' AND "status" = 'completed'),
    'pending', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'deposit' AND "status" = 'pending')
  ),
  'withdrawals', jsonb_build_object(
    'count', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'withdraw' AND "status" = 'completed'),
    'pending', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'withdraw' AND "status" = 'pending'),
    'byAsset', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'asset', asset,
          'amount', total_amount::double precision,
          'count', tx_count::int
        ) ORDER BY asset NULLS LAST
      )
      FROM (
        SELECT "asset" AS asset, SUM("amount") AS total_amount, COUNT(*) AS tx_count
        FROM "Transaction"
        WHERE "type" = 'withdraw' AND "status" = 'completed'
        GROUP BY "asset"
      ) AS withdrawal_groups
    ), '[]'::jsonb)
  ),
  'trades', jsonb_build_object(
    'pending', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'trade_pending' AND "status" = 'pending'),
    'settled', (SELECT COUNT(*)::int FROM "Transaction" WHERE "type" = 'trade_settled' AND "status" = 'settled')
  ),
  'monthlyFlow', jsonb_build_object(
    'deposits', (
      SELECT COALESCE(SUM("amount"), 0)::double precision
      FROM "Transaction", local_clock
      WHERE "type" = 'deposit' AND "status" = 'completed'
        AND "reviewedAt" >= (date_trunc('month', local_now) AT TIME ZONE 'Asia/Jakarta')
    ),
    'withdrawals', (
      SELECT COALESCE(SUM("amount"), 0)::double precision
      FROM "Transaction", local_clock
      WHERE "type" = 'withdraw' AND "asset" = 'idr' AND "status" = 'completed'
        AND "reviewedAt" >= (date_trunc('month', local_now) AT TIME ZONE 'Asia/Jakarta')
    )
  ),
  'walletTotals', jsonb_build_object(
    'usdt', (SELECT COALESCE(SUM("usdt"), 0)::double precision FROM "Wallet"),
    'idr', (SELECT COALESCE(SUM("idr"), 0)::double precision FROM "Wallet"),
    'btc', (SELECT COALESCE(SUM("btc"), 0)::double precision FROM "Wallet"),
    'eth', (SELECT COALESCE(SUM("eth"), 0)::double precision FROM "Wallet"),
    'ht', (SELECT COALESCE(SUM("ht"), 0)::double precision FROM "Wallet"),
    'test', (SELECT COALESCE(SUM("test"), 0)::double precision FROM "Wallet")
  ),
  'series', (
    SELECT jsonb_agg(
      jsonb_build_object(
        'date', TO_CHAR(day_series.day, 'YYYY-MM-DD'),
        'deposits', COALESCE(daily_flow.deposits, 0),
        'withdrawals', COALESCE(daily_flow.withdrawals, 0)
      ) ORDER BY day_series.day
    )
    FROM generate_series(
      (local_clock.local_now::date - 6)::timestamp,
      local_clock.local_now::date::timestamp,
      INTERVAL '1 day'
    ) AS day_series(day)
    LEFT JOIN daily_flow ON daily_flow.day = day_series.day::date
  )
) AS data
FROM local_clock
`;

export async function GET(request: Request): Promise<Response> {
  try {
    if (!(await getCurrentAdmin(request))) {
      return privateJsonResponse({ ok: false, error: "Unauthorized" }, 401);
    }

    const data = await remember("admin:stats:v3", 15000, async () => {
      const rows = await db.$queryRawUnsafe<Array<{ data: unknown }>>(DASHBOARD_STATS_SQL);
      const result = rows[0]?.data;
      if (!result || typeof result !== "object") {
        throw new Error("Dashboard statistics query returned an invalid payload");
      }
      return result;
    });

    return privateJsonResponse({ ok: true, data });
  } catch (error) {
    const requestId = crypto.randomUUID();
    const errorCode =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : undefined;

    console.error("[admin/stats] query failed:", {
      requestId,
      name: error instanceof Error ? error.name : "UnknownError",
      ...(errorCode ? { code: errorCode } : {}),
    });

    return privateJsonResponse({ ok: false, error: "Server error", requestId }, 500);
  }
}
