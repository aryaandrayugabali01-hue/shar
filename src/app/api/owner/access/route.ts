import { db } from "@/lib/db";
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

export async function GET(request: Request): Promise<Response> {
  try {
    if (!(await isOwner(request))) return json({ ok: false, error: "Unauthorized" }, 401);

    const rows = await db.adminActionLog.findMany({
      where: { action: { in: ["USER_LOGIN_SUCCESS", "ADMIN_LOGIN_SUCCESS", "admin_login"] } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        action: true,
        adminName: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
      },
    });

    const logs = rows.map((row) => {
      const metadata = parseMetadata(row.metadata);
      const city = typeof metadata.city === "string" ? metadata.city : null;
      const region = typeof metadata.region === "string" ? metadata.region : null;
      const country = typeof metadata.country === "string" ? metadata.country : null;
      const location = [city, region, country].filter(Boolean).join(", ");

      return {
        id: row.id,
        role: row.action === "ADMIN_LOGIN_SUCCESS" || row.action === "admin_login" ? "Admin" : "User",
        account: typeof metadata.account === "string" ? metadata.account : row.adminName,
        ipAddress: row.ipAddress || "unknown",
        city,
        region,
        country,
        location: location || "Lokasi tidak tersedia",
        timezone: typeof metadata.timezone === "string" ? metadata.timezone : null,
        createdAt: row.createdAt.toISOString(),
      };
    });

    return json({ ok: true, logs });
  } catch (error) {
    console.error("[owner/access] list read failed", error instanceof Error ? error.name : "UnknownError");
    return json({ ok: false, error: "Daftar akses login gagal dimuat." }, 500);
  }
}
