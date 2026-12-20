export async function GET(request: Request) {
  try {
    const authenticated = await getCurrentAdmin(request);
    return new Response(
      JSON.stringify({ ok: true, data: { authenticated } }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store, max-age=0",
          "Pragma": "no-cache",
          "Vary": "Cookie",
        },
      }
    );
  } catch (error) {
    console.error("[admin/session] failed:", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return new Response(
      JSON.stringify({ ok: false, error: "Sesi Admin belum dapat diperiksa." }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store, max-age=0",
          "Pragma": "no-cache",
          "Vary": "Cookie",
        },
      }
    );
  }
}

import {
  getCurrentAdmin,
  setAdminCookie,
  checkAdminLoginRateLimit,
  recordAdminLoginFailure,
  clearAdminLoginFailures,
  getRequestIp,
} from "@/lib/auth";
import { logAdminAction } from "@/lib/admin-log";
import { getRequestGeoMetadata } from "@/lib/request-geo";

export async function POST(request: Request) {
  try {
    // Already logged in?
    if (await getCurrentAdmin(request)) {
      return new Response(
        JSON.stringify({ ok: true, data: { alreadyLoggedIn: true } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const ip = getRequestIp(request);
    const rateCheck = checkAdminLoginRateLimit(ip);
    if (!rateCheck.ok) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(rateCheck.retryAfterMs / 1000)} detik.`,
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }

    const body = await request.json();
    const { username, password } = body as { username?: string; password?: string };

    const admins = [
      {
        username: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD,
      },
      {
        username: process.env.ADMIN_USERNAME2,
        password: process.env.ADMIN_PASSWORD2,
      },
    ].filter(
      (admin): admin is { username: string; password: string } =>
        Boolean(admin.username && admin.password)
    );

const matchedAdmin = admins.find(
  (a) => a.username === username && a.password === password
);

if (!matchedAdmin) {
      recordAdminLoginFailure(ip);
      return new Response(
        JSON.stringify({ ok: false, error: "Username atau password salah" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    clearAdminLoginFailures(ip);
    const cookie = await setAdminCookie(matchedAdmin.username);

await logAdminAction({
  adminName: matchedAdmin.username,
  action: "ADMIN_LOGIN_SUCCESS",
  metadata: {
    role: "Admin",
    account: matchedAdmin.username,
    ...getRequestGeoMetadata(request),
  },
  ipAddress: ip,
});

    return new Response(
      JSON.stringify({ ok: true, data: { loggedIn: true } }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": cookie,
        },
      }
    );
  } catch (e) {
    console.error("[admin/login] error:", e);
    return new Response(
      JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}