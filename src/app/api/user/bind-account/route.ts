import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return new Response(
        JSON.stringify({ ok: false, error: "Tidak terautentikasi" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          bank: user.bank,
          accountNumber: user.accountNumber,
          accountName: user.accountName,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("[bind-account GET] error:", e);
    return new Response(
      JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return new Response(
        JSON.stringify({ ok: false, error: "Tidak terautentikasi" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    if (user.isFrozen) {
      return new Response(
        JSON.stringify({ ok: false, error: "Akun dibekukan" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    const body = await request.json();
    const { bank, accountNumber, accountName, forceUpdate } = body as {
      bank?: string;
      accountNumber?: string;
      accountName?: string;
      forceUpdate?: boolean;
    };

    if (!bank || !accountNumber || !accountName) {
      return new Response(
        JSON.stringify({ ok: false, error: "Semua field wajib diisi" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // AUDIT-FIX: Remove forceUpdate security hole — users cannot change bank account after binding
    // Bank account changes should go through admin approval
    if (user.accountNumber) {
      return new Response(
        JSON.stringify({ ok: false, error: "Akun bank sudah terikat. Hubungi admin untuk mengubah." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const updated = await db.user.update({
      where: { id: user.id },
      data: {
        bank,
        accountNumber,
        accountName,
        isVerified: true,
      },
    });

    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          bank: updated.bank,
          accountNumber: updated.accountNumber,
          accountName: updated.accountName,
          isVerified: updated.isVerified,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("[bind-account POST] error:", e);
    return new Response(
      JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}