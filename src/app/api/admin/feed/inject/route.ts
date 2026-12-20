import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentAdmin, getCurrentAdminUsername, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { marketEngine } from "@/lib/market-engine";
import type { NewsFeedItem } from "@/lib/types";

export async function POST(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const ip = getRequestIp(request);
    let body: {
      username?: unknown;
      amount?: unknown;
      currency?: unknown;
      message?: unknown;
    };
    try {
      body = await request.json();
    } catch {
      return errorResponse("Format JSON permintaan tidak valid", 400);
    }

    const username = typeof body.username === "string" ? body.username.trim() : "";
    const amount = body.amount;
    const currency = typeof body.currency === "string" ? body.currency.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!username || amount === undefined || !currency || !message) {
      return errorResponse("Semua field wajib diisi", 400);
    }
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999) {
      return errorResponse("Nominal feed harus berupa angka positif yang valid", 400);
    }
    if (username.length > 80 || currency.length > 16 || message.length > 500) {
      return errorResponse("Panjang username, currency, atau message melebihi batas", 400);
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";
    const feed = await db.$transaction(async (tx) => {
      const created = await tx.newsFeed.create({
        data: { username, amount, currency, message },
      });

      await tx.adminActionLog.create({
        data: {
          adminName,
          action: "inject_feed",
          targetType: "feed",
          detail: message,
          amount,
          asset: currency,
          metadata: JSON.stringify({ role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
          ipAddress: ip,
        },
      });

      return created;
    }, { isolationLevel: "Serializable" });

    const feedItem: NewsFeedItem = {
      id: feed.id,
      username: feed.username,
      amount: Number(feed.amount),
      currency: feed.currency,
      message: feed.message,
      createdAt: feed.createdAt.toISOString(),
    };

    marketEngine.broadcastFeed(feedItem);
    return jsonResponse({ ok: true, data: toNum(feed) });
  } catch (error) {
    console.error("[admin/feed/inject] error:", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return errorResponse("Gagal menyimpan feed dan audit log.", 500);
  }
}
