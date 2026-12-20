import { db, jsonResponse, errorResponse, toNum } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);

    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get("unread") === "true";
    const rawLimit = searchParams.get("limit");
    const limit = rawLimit === null ? 30 : Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return errorResponse("limit harus berupa bilangan bulat antara 1 dan 100", 400);
    }

    const where: Record<string, unknown> = { userId: user.id };
    if (unreadOnly) where.read = false;

    const [notifications, unreadCount] = await Promise.all([
      db.userNotification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      db.userNotification.count({ where: { userId: user.id, read: false } }),
    ]);

    return jsonResponse({ ok: true, data: { items: toNum(notifications), unreadCount } });
  } catch (e) {
    console.error("[notifications] error:", e);
    return errorResponse("Server error", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return errorResponse("Tidak terautentikasi", 401);

    const body = await request.json();
    const { notificationId, markAllRead } = body as {
      notificationId?: string;
      markAllRead?: boolean;
    };

    if (markAllRead) {
      await db.userNotification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });
      return jsonResponse({ ok: true, data: { marked: "all" } });
    }

    if (notificationId) {
      await db.userNotification.update({
        where: { id: notificationId, userId: user.id },
        data: { read: true },
      });
      return jsonResponse({ ok: true, data: { marked: notificationId } });
    }

    return errorResponse("notificationId atau markAllRead wajib diisi");
  } catch (e) {
    console.error("[notifications] error:", e);
    return errorResponse("Server error", 500);
  }
}