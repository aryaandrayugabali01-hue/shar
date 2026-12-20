import { db } from "@/lib/db";
import { invalidateCache } from "@/lib/cache";
import {
  hashPassword,
  normalizePhone,
  setSessionCookie,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, password, inviteCode } = body as {
      phone?: string;
      password?: string;
      inviteCode?: string;
    };

    if (!phone || !password) {
      return new Response(
        JSON.stringify({ ok: false, error: "Nomor telepon dan password wajib diisi" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone || normalizedPhone.length < 10) {
      return new Response(
        JSON.stringify({ ok: false, error: "Format nomor telepon tidak valid" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (password.length < 6) {
      return new Response(
        JSON.stringify({ ok: false, error: "Password minimal 6 karakter" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Check phone uniqueness
    const existing = await db.user.findUnique({ where: { phone: normalizedPhone } });
    if (existing) {
      return new Response(
        JSON.stringify({ ok: false, error: "Nomor telepon sudah terdaftar" }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      );
    }

    const passwordHash = await hashPassword(password);

    // Create User + Wallet in a transaction
    const user = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          phone: normalizedPhone,
          passwordHash,
          inviteCodeUsed: inviteCode || "",
        },
      });
      await tx.wallet.create({
        data: { userId: newUser.id },
      });
      return newUser;
    });

    invalidateCache("admin:stats:");
    const cookie = await setSessionCookie(user.id);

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
        status: 201,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": cookie,
        },
      }
    );
  } catch (e) {
    console.error("[register] error:", e);
    return new Response(
      JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}