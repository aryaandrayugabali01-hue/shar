import{t as e}from"./db-oclyKaxm.js";import{n as t}from"./cache-JjMeQKvl.js";import{s as n}from"./auth-eZjJ7tQ7.js";function r(e,t=200){return new Response(JSON.stringify(e),{status:t,headers:{"Content-Type":`application/json`,"Cache-Control":`private, no-store, max-age=0`,Pragma:`no-cache`,Vary:`Cookie`}})}var i=`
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
`;async function a(a){try{return await n(a)?r({ok:!0,data:await t(`admin:stats:v3`,15e3,async()=>{let t=(await e.$queryRawUnsafe(i))[0]?.data;if(!t||typeof t!=`object`)throw Error(`Dashboard statistics query returned an invalid payload`);return t})}):r({ok:!1,error:`Unauthorized`},401)}catch(e){let t=crypto.randomUUID(),n=e&&typeof e==`object`&&`code`in e?String(e.code??``):void 0;return console.error(`[admin/stats] query failed:`,{requestId:t,name:e instanceof Error?e.name:`UnknownError`,...n?{code:n}:{}}),r({ok:!1,error:`Server error`,requestId:t},500)}}export{a as GET};
//# sourceMappingURL=route-C2gY_D8m.js.map