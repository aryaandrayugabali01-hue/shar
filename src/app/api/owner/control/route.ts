import { db } from "@/lib/db";
import { getRequestIp } from "@/lib/auth";
import { isOwner } from "@/lib/owner-auth";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

let pauseCache: { value: boolean; expiresAt: number; known: boolean } = {
  value: false,
  expiresAt: 0,
  known: false,
};

async function readPauseState(): Promise<boolean> {
  const now = Date.now();
  if (pauseCache.expiresAt > now) return pauseCache.value;

  try {
    const setting = await db.adminSettings.findFirst({
      select: { isGlobalFrozen: true },
      orderBy: { id: "asc" },
    });
    pauseCache = {
      value: Boolean(setting?.isGlobalFrozen),
      expiresAt: now + 2500,
      known: true,
    };
    return pauseCache.value;
  } catch (error) {
    console.error("[owner-control] pause state read failed", error instanceof Error ? error.name : "UnknownError");
    pauseCache.expiresAt = now + 1000;
    return pauseCache.known ? pauseCache.value : false;
  }
}

function requestGeo(request: Request) {
  const cloudflareRequest = request as Request & {
    cf?: { city?: unknown; region?: unknown; country?: unknown; timezone?: unknown };
  };
  const cf = cloudflareRequest.cf || {};
  return {
    city: typeof cf.city === "string" ? cf.city : null,
    region: typeof cf.region === "string" ? cf.region : null,
    country: typeof cf.country === "string" ? cf.country : null,
    timezone: typeof cf.timezone === "string" ? cf.timezone : null,
  };
}

export async function GET(request: Request): Promise<Response> {
  try {
    if (!(await isOwner(request))) return json({ ok: false, error: "Unauthorized" }, 401);
    return json({ ok: true, paused: await readPauseState() });
  } catch (error) {
    console.error("[owner-control] status read failed", error instanceof Error ? error.name : "UnknownError");
    return json({ ok: false, error: "Status kontrol sistem belum dapat dibaca." }, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!(await isOwner(request))) return json({ ok: false, error: "Unauthorized" }, 401);

    let body: { paused?: unknown; reason?: unknown };
    try {
      body = await request.json() as { paused?: unknown; reason?: unknown };
    } catch {
      return json({ ok: false, error: "Request body tidak valid." }, 400);
    }

    if (typeof body.paused !== "boolean") {
      return json({ ok: false, error: "Nilai paused harus berupa boolean." }, 400);
    }

    const pauseReason = typeof body.reason === "string" ? body.reason.trim().slice(0, 180) : "";

    const current = await db.adminSettings.findFirst({
      select: { id: true },
      orderBy: { id: "asc" },
    });

    if (current) {
      await db.adminSettings.update({
        where: { id: current.id },
        data: { isGlobalFrozen: body.paused },
      });
    } else {
      await db.adminSettings.create({ data: { isGlobalFrozen: body.paused } });
    }

    pauseCache = { value: body.paused, expiresAt: Date.now() + 3000, known: true };

    try {
      await db.adminActionLog.create({
        data: {
          adminName: "OWNER",
          action: body.paused ? "GLOBAL_APP_PAUSED" : "GLOBAL_APP_RESUMED",
          targetType: "application",
          detail:
            (body.paused ? "Owner paused the entire application" : "Owner resumed the entire application") +
            (pauseReason ? ": " + pauseReason : ""),
          metadata: JSON.stringify({ ...requestGeo(request), reason: pauseReason || null }),
          ipAddress: getRequestIp(request) || "unknown",
        },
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
