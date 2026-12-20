import { db } from "@/lib/db";

export interface LogAdminActionInput {
  adminName?: string;
  action: string;
  targetType?: "user" | "transaction" | "feed" | "settings" | "trade" | null;
  targetUserId?: string | null;
  targetTxId?: string | null;
  amount?: number | null;
  asset?: string | null;
  detail?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export async function logAdminAction(input: LogAdminActionInput): Promise<void> {
  try {
    await db.adminActionLog.create({
      data: {
        adminName:
          input.adminName ||
          process.env.ADMIN_USERNAME ||
          "admin",
        action: input.action,
        targetType: input.targetType ?? null,
        targetUserId: input.targetUserId ?? null,
        targetTxId: input.targetTxId ?? null,
        amount: typeof input.amount === "number" ? input.amount : null,
        asset: input.asset ?? null,
        detail: input.detail ?? null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (e) {
    console.error("[admin-log] failed to write audit log:", e);
  }
}