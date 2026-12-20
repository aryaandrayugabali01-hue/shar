import{t as e}from"./db-oclyKaxm.js";import{n as t}from"./cache-JjMeQKvl.js";import{i as n}from"./owner-auth-yoDE_nsz.js";function r(e,t=200,n){let r=new Headers({"Content-Type":`application/json; charset=utf-8`,"Cache-Control":`private, no-store, max-age=0`,Pragma:`no-cache`,Vary:`Cookie`,"X-Content-Type-Options":`nosniff`});return n&&r.set(`X-Request-ID`,n),new Response(JSON.stringify(e),{status:t,headers:r})}var i=`
WITH completed AS (
  SELECT
    t."id", t."type", t."amount", t."status", t."asset",
    COALESCE(t."bank", u."bank") AS "bank",
    COALESCE(t."accountNumber", u."accountNumber") AS "accountNumber",
    t."reviewedBy", t."reviewedAt", t."createdAt",
    u."phone" AS user_phone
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
        END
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
`;async function a(a){let o=crypto.randomUUID();try{if(!await n(a))return r({ok:!1,error:`Unauthorized`},401);let{searchParams:o}=new URL(a.url),s=o.get(`type`)||`all`,c=s===`deposit`||s===`withdraw`?s:`all`,l=Number(o.get(`limit`)||50),u=Number(o.get(`offset`)||0),d=Number.isFinite(l)?Math.min(Math.max(Math.trunc(l),1),100):50,f=Number.isFinite(u)?Math.min(Math.max(Math.trunc(u),0),1e5):0,p=o.get(`from`)?.trim()||``,m=o.get(`to`)?.trim()||``,h=(o.get(`search`)||``).trim().slice(0,100),g=e=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return!1;let t=new Date(e+`T00:00:00.000Z`);return!Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===e};if(p&&!g(p)||m&&!g(m))return r({ok:!1,error:`Format tanggal harus YYYY-MM-DD.`},400);if(p&&m&&p>m)return r({ok:!1,error:`Tanggal awal tidak boleh melewati tanggal akhir.`},400);let _=`owner:activity:v3:`+JSON.stringify([c,d,f,p,m,h]);return r({ok:!0,data:await t(_,5e3,async()=>{let t=(await e.$queryRawUnsafe(i,c,d,f,p||null,m||null,h))[0]?.data;if(!t||typeof t!=`object`||!Array.isArray(t.items))throw Error(`Owner activity query returned an invalid payload`);return t})})}catch(e){let t=e&&typeof e==`object`&&`code`in e?String(e.code??``):void 0;return console.error(`[owner/activity] query failed:`,{requestId:o,name:e instanceof Error?e.name:`UnknownError`,...t?{code:t}:{}}),r({ok:!1,error:`Aktivitas Owner gagal dimuat. Periksa koneksi database lalu coba lagi.`,requestId:o},500,o)}}export{a as GET};
//# sourceMappingURL=route-CAnEcqN_.js.map