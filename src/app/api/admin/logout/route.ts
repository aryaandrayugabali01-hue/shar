import { clearAdminCookie, getCurrentAdmin, getCurrentAdminUsername, getRequestIp } from "@/lib/auth";
import { logAdminAction } from "@/lib/admin-log";
import { getRequestGeoMetadata } from "@/lib/request-geo";

export async function POST(request: Request) {
  if (await getCurrentAdmin(request)) {
    const adminName = (await getCurrentAdminUsername(request)) || "Admin (sesi lama)";
    await logAdminAction({
      adminName,
      action: "ADMIN_LOGOUT",
      metadata: {
        role: "Admin",
        account: adminName,
        ...getRequestGeoMetadata(request),
      },
      ipAddress: getRequestIp(request) || "unknown",
    });
  }

  const cookie = clearAdminCookie();
  return new Response(
    JSON.stringify({ ok: true, data: { loggedOut: true } }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": cookie,
      },
    }
  );
}
