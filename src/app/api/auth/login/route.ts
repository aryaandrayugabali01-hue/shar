import { db } from "@/lib/db";
import {
  normalizePhone,
  verifyPassword,
  hashPassword,
  needsPasswordRehash,
  setSessionCookie,
  checkUserLoginRateLimit,
  recordUserLoginFailure,
  clearUserLoginFailures,
  getRequestIp,
} from "@/lib/auth";
import { logAdminAction } from "@/lib/admin-log";
import { getRequestGeoMetadata } from "@/lib/request-geo";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, password } = body as { phone?: string; password?: string };

    if (!phone || !password) {
      return new Response(
        JSON.stringify({ ok: false, error: "Nomor telepon dan password wajib diisi" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // BUG-FIX #10: Add rate limiting for user login
    const ip = getRequestIp(request);
    const rateCheck = checkUserLoginRateLimit(ip);
    if (!rateCheck.ok) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(rateCheck.retryAfterMs / 1000)} detik.`,
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }

    const normalizedPhone = normalizePhone(phone);
    const user = await db.user.findUnique({ where: { phone: normalizedPhone } });

    if (!user) {
      recordUserLoginFailure(ip);
      return new Response(
        JSON.stringify({ ok: false, error: "Akun tidak ditemukan" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      recordUserLoginFailure(ip);
      return new Response(
        JSON.stringify({ ok: false, error: "Password salah" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    if (user.isFrozen) {
      return new Response(
        JSON.stringify({ ok: false, error: "Akun Anda dibekukan. Hubungi admin." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    if (needsPasswordRehash(user.passwordHash)) {
      try {
        const upgradedHash = await hashPassword(password);
        await db.user.update({
          where: { id: user.id },
          data: { passwordHash: upgradedHash },
        });
      } catch (rehashError) {
        console.error("[login] password rehash deferred", {
          name: rehashError instanceof Error ? rehashError.name : "UnknownError",
        });
      }
    }

    clearUserLoginFailures(ip);
    const cookie = await setSessionCookie(user.id);

    await logAdminAction({
      adminName: "USER",
      action: "USER_LOGIN_SUCCESS",
      targetType: "user",
      targetUserId: user.id,
      metadata: {
        role: "User",
        account: user.phone,
        ...getRequestGeoMetadata(request),
      },
      ipAddress: ip,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          id: user.id,
          phone: user.phone,
          isFrozen: user.isFrozen,
          isAdmin: user.isAdmin,
          isVerified: user.isVerified,
          bank: user.bank,
          accountNumber: user.accountNumber,
          accountName: user.accountName,
        },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": cookie,
        },
      }
    );
  } catch (e) {
    console.error("[login] error:", e);
    return new Response(
      JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}