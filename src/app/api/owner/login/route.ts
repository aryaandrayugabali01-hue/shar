import {
  clearOwnerLoginFailures,
  createOwnerCookie,
  isOwner,
  ownerCredentialsMatch,
  ownerLoginAllowed,
  recordOwnerLoginFailure,
} from "@/lib/owner-auth";
import { getRequestIp } from "@/lib/auth";

function response(body: unknown, status = 200, cookie?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "private, no-store, max-age=0",
  });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    const authenticated = await isOwner(request);
    return authenticated
      ? response({ ok: true, data: { authenticated: true } })
      : response({ ok: false, error: "Unauthorized" }, 401);
  } catch (error) {
    console.error("[owner/session] failed:", {
      requestId,
      name: error instanceof Error ? error.name : "UnknownError",
    });
    const result = response({
      ok: false,
      error: "Sesi Owner belum dapat diperiksa.",
      requestId,
    }, 500);
    const headers = new Headers(result.headers);
    headers.set("X-Request-ID", requestId);
    return new Response(result.body, { status: result.status, headers });
  }
}

export async function POST(request: Request): Promise<Response> {
  const ip = getRequestIp(request);
  if (!ownerLoginAllowed(ip)) {
    return response({ ok: false, error: "Terlalu banyak percobaan. Coba lagi 15 menit lagi." }, 429);
  }

  try {
    const ownerUsername = process.env.OWNER_USERNAME;
    const ownerPassword = process.env.OWNER_PASSWORD;
    if (!ownerUsername || !ownerPassword) {
      return response({ ok: false, error: "Akun Owner belum dikonfigurasi di Cloudflare Secrets." }, 503);
    }

    let body: { username?: string; password?: string };
    try {
      body = await request.json() as { username?: string; password?: string };
    } catch {
      return response({ ok: false, error: "Format permintaan login tidak valid." }, 400);
    }
    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!ownerCredentialsMatch(username, password)) {
      recordOwnerLoginFailure(ip);
      return response({ ok: false, error: "Username atau password Owner salah." }, 401);
    }

    clearOwnerLoginFailures(ip);
    return response({ ok: true, data: { authenticated: true } }, 200, await createOwnerCookie());
  } catch (error) {
    console.error("[owner/login] failed:", error);
    return response({ ok: false, error: "Login Owner gagal diproses." }, 500);
  }
}
