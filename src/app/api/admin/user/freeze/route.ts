import { db, jsonResponse, errorResponse } from "@/lib/db";
import { getCurrentAdmin, getCurrentAdminUsername, getRequestIp } from "@/lib/auth";
import { getRequestGeoMetadata } from "@/lib/request-geo";
import { invalidateCache } from "@/lib/cache";

export async function POST(request: Request) {
  try {
    if (!(await getCurrentAdmin(request))) {
      return errorResponse("Unauthorized", 401);
    }

    const ip = getRequestIp(request);
    let body: { userId?: unknown; freeze?: unknown };
    try {
      body = await request.json();
    } catch {
      return errorResponse("Format JSON permintaan tidak valid", 400);
    }

    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const freeze = body.freeze;
    if (!userId || userId.length > 128 || typeof freeze !== "boolean") {
      return errorResponse("userId dan freeze boolean wajib diisi dengan format valid", 400);
    }

    const adminName = (await getCurrentAdminUsername(request)) || process.env.ADMIN_USERNAME || "admin";
    const user = await db.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { isFrozen: freeze },
      });

      await tx.adminActionLog.create({
        data: {
          adminName,
          action: freeze ? "freeze_user" : "unfreeze_user",
          targetType: "user",
          targetUserId: updated.id,
          detail: `User ${updated.phone} ${freeze ? "dibekukan" : "dibuka"}`,
          metadata: JSON.stringify({ role: "Admin", account: adminName, ...getRequestGeoMetadata(request) }),
          ipAddress: ip,
        },
      });

      return updated;
    }, { isolationLevel: "Serializable" });

    invalidateCache("admin:stats:");
    return jsonResponse({ ok: true, data: { isFrozen: user.isFrozen } });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
    if (code === "P2025") {
      return errorResponse("User tidak ditemukan", 404);
    }

    console.error("[admin/user/freeze] error:", {
      name: error instanceof Error ? error.name : "UnknownError",
      ...(code ? { code } : {}),
    });
    return errorResponse("Gagal memperbarui status user. Tidak ada perubahan yang disimpan.", 500);
  }
}
