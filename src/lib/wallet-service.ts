import { db, toNum } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { logAdminAction } from "@/lib/admin-log";

/** Extract the transaction client type from db.$transaction's callback parameter */
type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export type WalletAsset = "usdt" | "idr" | "btc" | "eth" | "ht" | "test";

export const WALLET_ASSET_FIELDS: WalletAsset[] = ["usdt", "idr", "btc", "eth", "ht", "test"];

export function isWalletAsset(v: string): v is WalletAsset {
  return WALLET_ASSET_FIELDS.includes(v as WalletAsset);
}

export interface CreditDebitInput {
  userId: string;
  asset: WalletAsset;
  amount: number | string;
  refType: string;
  refId?: string;
  description?: string;
  createdBy?: string;
  /** If provided, creates a Transaction record too */
  txType?: string;
  /** Transaction status (default "completed") */
  txStatus?: string;
  /** Transaction extra fields */
  txExtra?: {
    proofUrl?: string;
    bank?: string;
    accountNumber?: string;
    accountName?: string;
    asset?: string;
    detail?: string;
    idempotencyKey?: string;
  };
  /** Admin audit log fields */
  audit?: {
    adminName: string;
    action: string;
    targetType?: string;
    targetTxId?: string;
    ipAddress?: string;
  };
  /** Notification fields */
  notify?: {
    title: string;
    body: string;
    type?: string;
  };
}

interface MutateResult {
  walletId: string;
  asset: string;
  debit: number;
  credit: number;
  balanceAfter: number;
  transactionId?: string;
  ledgerId: string;
}



/**
 * CENTRALIZED WALLET SERVICE
 * All balance changes MUST go through credit() or debit().
 * Each call atomically creates:
 *   1. Wallet balance update (via transaction)
 *   2. WalletLedger entry
 *   3. Transaction record (if txType provided)
 *   4. UserNotification (if notify provided) — best-effort after owned transaction
 *   5. AdminActionLog (if audit provided) — best-effort after owned transaction
 *
 * When a caller passes a transaction client, the caller owns all side effects
 * and must persist them through that same transaction.
 *
 * AUDIT-FIX: Added optional `tx` parameter so callers can pass an existing
 * Prisma transaction client for multi-step atomic operations.
 */
export class WalletService {

  // ──────────────────────────────────────────────────────────────
  //  INTERNAL: shared implementation that works with any Prisma client
  // ──────────────────────────────────────────────────────────────

  private static async _credit(client: TxClient, input: CreditDebitInput): Promise<MutateResult> {
    const requestedAmount = new Decimal(input.amount);
    if (!requestedAmount.isFinite() || !requestedAmount.gt(0)) {
      throw new Error("Credit amount must be a positive finite number");
    }

    // 1. Read + update wallet balance using database Decimal arithmetic.
    const wallet = await client.wallet.findUnique({ where: { userId: input.userId } });
    if (!wallet) throw new Error("Wallet tidak ditemukan");

    const field = input.asset as keyof typeof wallet;
    const oldBalance = new Decimal(wallet[field].toString());

    const updatedWallet = await client.wallet.update({
      where: { userId: input.userId },
      data: { [input.asset]: { increment: requestedAmount } },
    });
    // Read the persisted value so PostgreSQL's asset-specific numeric scale is
    // reflected exactly in the ledger (Wallet columns have different scales).
    const newBalance = new Decimal(updatedWallet[field].toString());
    const actualAmount = newBalance.minus(oldBalance);
    if (!actualAmount.gt(0)) {
      throw new Error("Credit amount is below the supported precision for this asset");
    }

    // 2. Create WalletLedger entry using the amount actually applied.
    // Prefer the parent transaction ID; otherwise link through its unique idempotency key.
    const ledger = await client.walletLedger.create({
      data: {
        walletId: wallet.id,
        asset: input.asset,
        debit: 0,
        credit: actualAmount,
        balanceAfter: newBalance,
        refType: input.refType,
        refId: input.refId ?? input.txExtra?.idempotencyKey,
        description: input.description,
        createdBy: input.createdBy,
      },
    });

    // 3. Create Transaction record (if requested)
    let transactionId: string | undefined;
    if (input.txType) {
      const txRecord = await client.transaction.create({
        data: {
          userId: input.userId,
          type: input.txType,
          amount: actualAmount,
          status: input.txStatus || "completed",
          asset: input.txExtra?.asset || input.asset,
          proofUrl: input.txExtra?.proofUrl,
          bank: input.txExtra?.bank,
          accountNumber: input.txExtra?.accountNumber,
          accountName: input.txExtra?.accountName,
          detail: input.txExtra?.detail,
          idempotencyKey: input.txExtra?.idempotencyKey,
        },
      });
      transactionId = txRecord.id;
    }

    return { walletId: wallet.id, ledgerId: ledger.id, transactionId, asset: input.asset, debit: 0, credit: actualAmount.toNumber(), balanceAfter: newBalance.toNumber() };
  }

  private static async _debit(client: TxClient, input: CreditDebitInput): Promise<MutateResult> {
    const requestedAmount = new Decimal(input.amount);
    if (!requestedAmount.isFinite() || !requestedAmount.gt(0)) {
      throw new Error("Debit amount must be a positive finite number");
    }

    // 1. Read wallet and compare using exact Decimal arithmetic.
    const wallet = await client.wallet.findUnique({ where: { userId: input.userId } });
    if (!wallet) throw new Error("Wallet tidak ditemukan");

    const field = input.asset as keyof typeof wallet;
    const oldBalance = new Decimal(wallet[field].toString());

    if (oldBalance.lt(requestedAmount)) {
      throw new Error(`Saldo ${input.asset.toUpperCase()} tidak mencukupi`);
    }

    const updatedWallet = await client.wallet.update({
      where: { userId: input.userId },
      data: { [input.asset]: { decrement: requestedAmount } },
    });
    const newBalance = new Decimal(updatedWallet[field].toString());
    const actualAmount = oldBalance.minus(newBalance);
    if (newBalance.lt(0) || !actualAmount.gt(0)) {
      throw new Error("Debit amount is below the supported precision for this asset");
    }

    // 2. Create WalletLedger entry using the amount actually deducted.
    const ledger = await client.walletLedger.create({
      data: {
        walletId: wallet.id,
        asset: input.asset,
        debit: actualAmount,
        credit: 0,
        balanceAfter: newBalance,
        refType: input.refType,
        refId: input.refId ?? input.txExtra?.idempotencyKey,
        description: input.description,
        createdBy: input.createdBy,
      },
    });

    // 3. Create Transaction record (if requested)
    let transactionId: string | undefined;
    if (input.txType) {
      const txRecord = await client.transaction.create({
        data: {
          userId: input.userId,
          type: input.txType,
          amount: actualAmount,
          status: input.txStatus || "completed",
          asset: input.txExtra?.asset || input.asset,
          detail: input.txExtra?.detail,
          bank: input.txExtra?.bank,
          accountNumber: input.txExtra?.accountNumber,
          accountName: input.txExtra?.accountName,
          idempotencyKey: input.txExtra?.idempotencyKey,
        },
      });
      transactionId = txRecord.id;
    }

    return { walletId: wallet.id, ledgerId: ledger.id, transactionId, asset: input.asset, debit: actualAmount.toNumber(), credit: 0, balanceAfter: newBalance.toNumber() };
  }

  // ──────────────────────────────────────────────────────────────
  //  NON-ATOMIC side-effects (notifications, audit) — best-effort
  // ──────────────────────────────────────────────────────────────

  private static async _afterMutate(input: CreditDebitInput, result: MutateResult, amountNum: number): Promise<void> {
    // 4. Create UserNotification (outside tx — non-critical)
    if (input.notify) {
      try {
        await db.userNotification.create({
          data: {
            userId: input.userId,
            title: input.notify.title,
            body: input.notify.body,
            type: input.notify.type || "info",
            refType: input.refType,
            refId: input.refId,
          },
        });
      } catch (e) {
        console.error("[WalletService] failed to create notification:", e);
      }
    }

    // 5. Create AdminActionLog (outside tx — non-critical)
    if (input.audit) {
      try {
        await logAdminAction({
          adminName: input.audit.adminName,
          action: input.audit.action,
          targetType: (input.audit.targetType as "user" | "transaction" | "feed" | "settings" | "trade") || undefined,
          targetUserId: input.userId,
          targetTxId: input.audit.targetTxId || result.transactionId,
          amount: amountNum,
          asset: input.asset,
          detail: input.description,
          ipAddress: input.audit.ipAddress,
        });
      } catch (e) {
        console.error("[WalletService] failed to create audit log:", e);
      }
    }
  }

  // ──────────────────────────────────────────────────────────────
  //  PUBLIC API
  // ──────────────────────────────────────────────────────────────

  /**
   * Credit (add) balance to a user's wallet.
   * @param input  Credit parameters
   * @param tx     Optional existing Prisma transaction client for composing multi-step operations
   */
  static async credit(input: CreditDebitInput, tx?: TxClient): Promise<MutateResult> {
    const amountNum = typeof input.amount === 'number' ? input.amount : Number(input.amount);

    let result: MutateResult;

    if (tx) {
      // The caller owns the transaction and must persist side effects through
      // that same transaction. Never write notifications/audit via global db
      // before the caller's transaction commits.
      result = await this._credit(tx, input);
    } else {
      result = await db.$transaction(
        (innerTx) => this._credit(innerTx, input),
        { isolationLevel: 'Serializable' }
      );
      await this._afterMutate(input, result, amountNum);
    }

    return result;
  }

  /**
   * Debit (subtract) balance from a user's wallet.
   * @param input  Debit parameters
   * @param tx     Optional existing Prisma transaction client for composing multi-step operations
   */
  static async debit(input: CreditDebitInput, tx?: TxClient): Promise<MutateResult> {
    let result: MutateResult;

    if (tx) {
      result = await this._debit(tx, input);
    } else {
      result = await db.$transaction(
        (innerTx) => this._debit(innerTx, input),
        { isolationLevel: 'Serializable' }
      );
      await this._afterMutate(input, result, result.debit);
    }

    return result;
  }

  /**
   * AUDIT-FIX: Atomic idempotency — uses Serializable transaction to
   * check-and-reserve the key, preventing TOCTOU race conditions.
   *
   * Flow:
   *   1. Serializable tx: check key → reserve with null result
   *   2. Execute the operation (outside the reservation tx)
   *   3. Update key with result
   */
  /**
   * Executes the idempotent operation and stores its result in the SAME
   * Serializable PostgreSQL transaction as every business-side effect.
   * This removes the crash window that could otherwise leave a permanently
   * reserved key after a wallet mutation had already committed.
   */
  static async withIdempotency<T>(
    idempotencyKey: string,
    action: string,
    fn: (tx: TxClient) => Promise<T>
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await db.$transaction(async (tx) => {
          const existing = await tx.idempotencyKey.findUnique({
            where: { key: idempotencyKey },
          });

          if (existing) {
            if (existing.result) {
              return JSON.parse(existing.result) as T;
            }
            throw new Error("Permintaan sedang diproses (idempotent)");
          }

          await tx.idempotencyKey.create({
            data: { key: idempotencyKey, action, result: null },
          });

          const result = await fn(tx);

          await tx.idempotencyKey.update({
            where: { key: idempotencyKey },
            data: { result: JSON.stringify(toNum(result)), usedAt: new Date() },
          });

          return result;
        }, { isolationLevel: "Serializable" });
      } catch (error) {
        const code = typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";

        // A concurrent request may win the unique-key race or cause a
        // Serializable retry. Return its committed result when available.
        if (code === "P2002" || code === "P2034") {
          const existing = await db.idempotencyKey.findUnique({
            where: { key: idempotencyKey },
          }).catch(() => null);

          if (existing?.result) {
            return JSON.parse(existing.result) as T;
          }
          if (existing && !existing.result) {
            throw new Error("Permintaan sedang diproses (idempotent)");
          }
          if (code === "P2034" && attempt < 2) continue;
        }

        throw error;
      }
    }

    throw new Error("Transaksi gagal setelah beberapa percobaan. Silakan ulangi.");
  }

  /**
   * Get wallet with safe number conversion
   */
  static async getWallet(userId: string) {
    const wallet = await db.wallet.findUnique({ where: { userId } });
    if (!wallet) return null;
    return toNum(wallet) as {
      id: string;
      userId: string;
      usdt: number;
      idr: number;
      btc: number;
      eth: number;
      ht: number;
      test: number;
      createdAt: Date;
      updatedAt: Date;
    };
  }

  /**
   * Get wallet ledger history
   */
  static async getLedger(userId: string, options?: { limit?: number; offset?: number; asset?: string }) {
    const wallet = await db.wallet.findUnique({ where: { userId } });
    if (!wallet) return { items: [], total: 0 };

    const where: Record<string, unknown> = { walletId: wallet.id };
    if (options?.asset) where.asset = options.asset;

    const [items, total] = await Promise.all([
      db.walletLedger.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: options?.limit || 50,
        skip: options?.offset || 0,
      }),
      db.walletLedger.count({ where }),
    ]);

    return { items: toNum(items), total };
  }
}
