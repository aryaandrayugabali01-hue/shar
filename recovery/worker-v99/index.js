
import { t as app } from "./_next/static/worker-entry-sUzsqoUv.js";
import { t as db } from "./_next/static/db-oclyKaxm.js";
import { i as isOwner } from "./_next/static/owner-auth-yoDE_nsz.js";
import { l as getRequestIp } from "./_next/static/auth-eZjJ7tQ7.js";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Vary": "Cookie",
  "X-Content-Type-Options": "nosniff"
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

let pauseCache = { value: false, expiresAt: 0, known: false };

async function readPauseState() {
  const now = Date.now();
  if (pauseCache.expiresAt > now) return pauseCache.value;
  try {
    const setting = await db.adminSettings.findFirst({
      select: { isGlobalFrozen: true },
      orderBy: { id: "asc" }
    });
    pauseCache = { value: Boolean(setting?.isGlobalFrozen), expiresAt: now + 2500, known: true };
    return pauseCache.value;
  } catch (error) {
    console.error("[owner-control] pause state read failed", error instanceof Error ? error.name : "UnknownError");
    pauseCache.expiresAt = now + 1000;
    return pauseCache.known ? pauseCache.value : false;
  }
}

function requestGeo(request) {
  const cf = request.cf || {};
  return {
    city: typeof cf.city === "string" ? cf.city : null,
    region: typeof cf.region === "string" ? cf.region : null,
    country: typeof cf.country === "string" ? cf.country : null,
    timezone: typeof cf.timezone === "string" ? cf.timezone : null
  };
}

async function recordLogin(request, ctx, role, identity, responseData) {
  try {
    const ip = getRequestIp(request) || "unknown";
    const geo = requestGeo(request);
    const row = {
      adminName: role === "admin" ? (identity || "ADMIN") : "USER",
      action: role === "admin" ? "ADMIN_LOGIN_SUCCESS" : "USER_LOGIN_SUCCESS",
      targetType: role,
      targetUserId: role === "user" && typeof responseData?.id === "string" ? responseData.id : null,
      detail: role === "admin" ? "Successful admin login" : "Successful user login",
      metadata: JSON.stringify({
        role,
        account: identity || null,
        city: geo.city,
        region: geo.region,
        country: geo.country,
        timezone: geo.timezone,
        userAgent: (request.headers.get("user-agent") || "").slice(0, 220)
      }),
      ipAddress: ip
    };
    const write = db.adminActionLog.create({ data: row }).catch((error) => {
      console.error("[owner-control] access log write failed", error instanceof Error ? error.name : "UnknownError");
    });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(write);
    else await write;
  } catch (error) {
    console.error("[owner-control] access log preparation failed", error instanceof Error ? error.name : "UnknownError");
  }
}

function ownerOnlyResponse() {
  return json({ ok: false, error: "Unauthorized" }, 401);
}

async function ownerControl(request) {
  let owner = false;
  try { owner = await isOwner(request); } catch {}
  if (!owner) return ownerOnlyResponse();

  if (request.method === "GET") {
    return json({ ok: true, paused: await readPauseState() });
  }
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  let body;
  try { body = await request.json(); } catch {
    return json({ ok: false, error: "Request body tidak valid." }, 400);
  }
  if (typeof body?.paused !== "boolean") {
    return json({ ok: false, error: "Nilai paused harus berupa boolean." }, 400);
  }
  const pauseReason = typeof body.reason === "string" ? body.reason.trim().slice(0, 180) : "";

  try {
    const current = await db.adminSettings.findFirst({
      select: { id: true },
      orderBy: { id: "asc" }
    });
    if (current) {
      await db.adminSettings.update({
        where: { id: current.id },
        data: { isGlobalFrozen: body.paused }
      });
    } else {
      await db.adminSettings.create({ data: { isGlobalFrozen: body.paused } });
    }

    pauseCache = { value: body.paused, expiresAt: Date.now() + 3000 };

    const ip = getRequestIp(request) || "unknown";
    const geo = requestGeo(request);
    try {
      await db.adminActionLog.create({
        data: {
          adminName: "OWNER",
          action: body.paused ? "GLOBAL_APP_PAUSED" : "GLOBAL_APP_RESUMED",
          targetType: "application",
          detail: (body.paused ? "Owner paused the entire application" : "Owner resumed the application") + (pauseReason ? ": " + pauseReason : ""),
          metadata: JSON.stringify({ ...geo, reason: pauseReason || null }),
          ipAddress: ip
        }
      });
    } catch (auditError) {
      console.error("[owner-control] audit log write failed", auditError instanceof Error ? auditError.name : "UnknownError");
    }

    return json({ ok: true, paused: body.paused });
  } catch (error) {
    console.error("[owner-control] state update failed", error instanceof Error ? error.name : "UnknownError");
    return json({ ok: false, error: "Status aplikasi gagal disimpan ke database." }, 500);
  }
}

async function ownerAccess(request) {
  let owner = false;
  try { owner = await isOwner(request); } catch {}
  if (!owner) return ownerOnlyResponse();
  if (request.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);

  try {
    const rows = await db.adminActionLog.findMany({
      where: { action: { in: ["USER_LOGIN_SUCCESS", "ADMIN_LOGIN_SUCCESS"] } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, action: true, adminName: true, metadata: true, ipAddress: true, createdAt: true }
    });
    const logs = rows.map((row) => {
      let meta = {};
      try { meta = row.metadata ? JSON.parse(row.metadata) : {}; } catch {}
      const role = row.action === "ADMIN_LOGIN_SUCCESS" ? "Admin" : "User";
      const location = [meta.city, meta.region, meta.country].filter(Boolean).join(", ");
      return {
        id: row.id,
        role,
        account: typeof meta.account === "string" ? meta.account : row.adminName,
        ipAddress: row.ipAddress || "unknown",
        city: meta.city || null,
        region: meta.region || null,
        country: meta.country || null,
        location: location || "Lokasi tidak tersedia",
        timezone: meta.timezone || null,
        createdAt: row.createdAt
      };
    });
    return json({ ok: true, logs });
  } catch (error) {
    console.error("[owner-control] access list read failed", error instanceof Error ? error.name : "UnknownError");
    return json({ ok: false, error: "Daftar akses gagal dimuat." }, 500);
  }
}


async function ownerMonitor(request) {
  let owner=false; try { owner=await isOwner(request); } catch {}
  if(!owner)return ownerOnlyResponse();
  const url=new URL(request.url),type=["deposit","withdraw"].includes(url.searchParams.get("type"))?url.searchParams.get("type"):"all";
  const limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||50)||50));
  const offset=Math.min(100000,Math.max(0,Number(url.searchParams.get("offset")||0)||0));
  const where={status:"completed",type:type==="all"?{in:["deposit","withdraw"]}:type};
  try{
    const [rows,total]=await Promise.all([
      db.transaction.findMany({where,orderBy:[{reviewedAt:"desc"},{createdAt:"desc"}],take:limit,skip:offset,select:{id:true,userId:true,type:true,amount:true,status:true,asset:true,reviewedBy:true,reviewedAt:true,createdAt:true,proofUrl:true}}),
      db.transaction.count({where})
    ]);
    const ids=rows.map(x=>x.id), userIds=[...new Set(rows.map(x=>x.userId).filter(Boolean))];
    const [users,events]=ids.length?await Promise.all([
      db.user.findMany({where:{id:{in:userIds}},select:{id:true,phone:true}}),
      db.adminActionLog.findMany({where:{targetTxId:{in:ids},action:{in:["OWNER_USER_REQUEST_CONTEXT","OWNER_ADMIN_REVIEW_CONTEXT","approve_deposit","approve_withdraw"]}},orderBy:{createdAt:"desc"},take:Math.min(400,ids.length*5),select:{action:true,targetTxId:true,adminName:true,ipAddress:true,metadata:true}})
    ]):[[],[]];
    const userMap=new Map(users.map(x=>[x.id,x]));
    const parse=v=>{try{return v?JSON.parse(v):{}}catch{return {}}};
    const items=rows.map(row=>{
      const ev=events.filter(x=>x.targetTxId===row.id),req=ev.find(x=>x.action==="OWNER_USER_REQUEST_CONTEXT"),ctx=ev.find(x=>x.action==="OWNER_ADMIN_REVIEW_CONTEXT"),legacy=ev.find(x=>x.action===(row.type==="deposit"?"approve_deposit":"approve_withdraw")),rm=parse(req?.metadata),am=parse(ctx?.metadata),phone=userMap.get(row.userId)?.phone||"";
      return {id:row.id,userId:row.userId,userPhone:phone?(phone.length>4?"••••••"+phone.slice(-4):"••••"):null,type:row.type,amount:String(row.amount??"0"),asset:row.asset||"idr",status:row.status,reviewedBy:row.reviewedBy||ctx?.adminName||legacy?.adminName||null,reviewedAt:row.reviewedAt||null,createdAt:row.createdAt,proofAvailable:Boolean(row.proofUrl),userIp:req?.ipAddress||null,userCity:rm.city||null,userRegion:rm.region||null,userCountry:rm.country||null,reviewerIp:ctx?.ipAddress||legacy?.ipAddress||null,reviewerCity:am.city||null,reviewerRegion:am.region||null,reviewerCountry:am.country||null};
    });
    return json({ok:true,data:{items,total,limit,offset}});
  }catch(error){console.error("[owner/monitor] failed",error instanceof Error?error.name:"UnknownError");return json({ok:false,error:"Monitoring transaksi Owner gagal dimuat."},500)}
}
async function ownerAudit(request) {
  let owner=false;try{owner=await isOwner(request)}catch{}
  if(!owner)return ownerOnlyResponse();
  const url=new URL(request.url),limit=Math.min(150,Math.max(1,Number(url.searchParams.get("limit")||100)||100)),offset=Math.min(100000,Math.max(0,Number(url.searchParams.get("offset")||0)||0));
  try{
    const [items,total]=await Promise.all([
      db.adminActionLog.findMany({orderBy:{createdAt:"desc"},take:limit,skip:offset,select:{id:true,adminName:true,action:true,targetType:true,targetUserId:true,targetTxId:true,detail:true,metadata:true,ipAddress:true,createdAt:true}}),
      db.adminActionLog.count()
    ]);
    return json({ok:true,data:{items:items.map(x=>{let metadata={};try{metadata=x.metadata?JSON.parse(x.metadata):{}}catch{}return {...x,metadata}}),total,limit,offset}});
  }catch(error){console.error("[owner/audit] failed",error instanceof Error?error.name:"UnknownError");return json({ok:false,error:"Audit Owner gagal dimuat."},500)}
}
async function ownerProof(request) {
  let owner=false;try{owner=await isOwner(request)}catch{}
  if(!owner)return ownerOnlyResponse();
  const id=String(new URL(request.url).searchParams.get("id")||"").trim();
  if(!id||id.length>128)return json({ok:false,error:"ID transaksi tidak valid."},400);
  try{
    const row=await db.transaction.findUnique({where:{id},select:{id:true,type:true,status:true,proofUrl:true}});
    if(!row||!["deposit","withdraw"].includes(row.type)||row.status!=="completed")return json({ok:false,error:"Bukti transaksi tidak ditemukan."},404);
    if(!row.proofUrl)return json({ok:false,error:"Bukti transaksi belum tersedia."},404);
    return json({ok:true,data:{id:row.id,type:row.type,proofUrl:row.proofUrl}});
  }catch(error){console.error("[owner/proof] failed",error instanceof Error?error.name:"UnknownError");return json({ok:false,erro --- TRUNCATED --- 33,061 chars