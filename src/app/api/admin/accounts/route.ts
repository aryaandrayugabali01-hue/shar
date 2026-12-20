import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const users = await db.user.findMany({
      where: { accountNumber: { not: null } },
      include: {
        wallet: true,
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const data = users.map((u) => toNum({
      id: u.id,
      phone: u.phone,
      isFrozen: u.isFrozen,
      isVerified: u.isVerified,
      bank: u.bank,
      accountNumber: u.accountNumber,
      accountName: u.accountName,
      createdAt: u.createdAt,
      wallet: u.wallet
        ? { usdt: u.wallet.usdt, idr: u.wallet.idr, btc: u.wallet.btc, eth: u.wallet.eth, ht: u.wallet.ht, test: u.wallet.test }
        : null,
      transactionCount: u._count.transactions,
    }));

    return jsonResponse({ ok: true, data });
  } catch (e) {
    console.error("[admin/accounts] error:", e);
    return errorResponse("Server error", 500);
  }
}