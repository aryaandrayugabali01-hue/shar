"use client";

import { useEffect, useState, useMemo } from "react";
import { useApp } from "@/lib/store";
import {
  ArrowLeft,
  Receipt,
  TrendingUp,
  TrendingDown,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Wallet,
} from "lucide-react";
import type { TransactionData } from "@/lib/types";
import { toNumberSafe, toLocaleSafe } from "@/lib/utils";

const TYPE_META: Record<string, { label: string; icon: any; color: string }> = {
  deposit: { label: "Deposit IDR", icon: ArrowDownToLine, color: "text-emerald-400" },
  exchange: { label: "Penukaran", icon: ArrowLeftRight, color: "text-amber-400" },
  trade_pending: { label: "Trade Pending", icon: Clock, color: "text-amber-400" },
  trade_settled: { label: "Trade Settled", icon: CheckCircle2, color: "text-emerald-400" },
  withdraw: { label: "Withdraw", icon: ArrowUpFromLine, color: "text-red-400" },
  admin_balance_set: { label: "Penyesuaian Saldo", icon: Wallet, color: "text-sky-400" },
  register: { label: "Aktivitas", icon: Receipt, color: "text-muted-foreground" },
};

function getStatusBadge(status: string | undefined | null) {
  const s = (status || "").toLowerCase();
  if (s === "pending") {
    return { label: "Menunggu", cls: "bg-amber-500/15 text-amber-400", Icon: Clock };
  }
  if (s === "approved" || s === "completed" || s === "settled") {
    return {
      label: s === "approved" ? "Disetujui" : s === "settled" ? "Settled" : "Selesai",
      cls: "bg-emerald-500/15 text-emerald-400",
      Icon: CheckCircle2,
    };
  }
  if (s === "rejected" || s === "failed") {
    return {
      label: s === "rejected" ? "Ditolak" : "Gagal",
      cls: "bg-red-500/15 text-red-400",
      Icon: XCircle,
    };
  }
  return null;
}

function parseDetail(detail: string | null): Record<string, any> | null {
  if (!detail) return null;
  try {
    const parsed = JSON.parse(detail);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Trade values are stored in USDT; symbol is the traded market, not the wallet asset. */
function parseTradeDetail(detail: string | null): {
  margin: number;
  symbol: string;
  direction: string;
  quantity: number;
  multiplier: number;
} | null {
  const d = parseDetail(detail);
  if (!d) return null;
  return {
    margin: toNumberSafe(d.margin ?? d.stake),
    symbol: typeof d.symbol === "string" ? d.symbol : "",
    direction: typeof d.direction === "string" ? d.direction : "",
    quantity: toNumberSafe(d.quantity),
    multiplier: toNumberSafe(d.multiplier),
  };
}

function parseSettlement(detail: string | null): {
  margin: number;
  profitLoss: number;
  returnedBalance: number;
} | null {
  const d = parseDetail(detail);
  if (!d?.settlement) return null;
  return {
    margin: toNumberSafe(d.margin ?? d.settlement.margin),
    profitLoss: toNumberSafe(d.settlement.profitLoss),
    returnedBalance: toNumberSafe(d.settlement.returnedBalance),
  };
}

function parseExchangeDetail(detail: string | null): {
  from: string;
  to: string;
  sentAmount: number;
  receivedAmount: number;
  rate: number;
} | null {
  const d = parseDetail(detail);
  if (!d || typeof d.from !== "string" || typeof d.to !== "string") return null;
  return {
    from: d.from.toUpperCase(),
    to: d.to.toUpperCase(),
    sentAmount: toNumberSafe(d.sentAmount),
    receivedAmount: toNumberSafe(d.receivedAmount),
    rate: toNumberSafe(d.rate),
  };
}

function parseBalanceAdjustment(detail: string | null): {
  oldBalance: number;
  newBalance: number;
  delta: number;
  direction: "credit" | "debit";
} | null {
  const d = parseDetail(detail);
  if (!d || d.oldBalance === undefined || d.newBalance === undefined || d.delta === undefined) return null;
  return {
    oldBalance: toNumberSafe(d.oldBalance),
    newBalance: toNumberSafe(d.newBalance),
    delta: toNumberSafe(d.delta),
    direction: d.direction === "credit" ? "credit" : "debit",
  };
}

function formatAmount(value: number, digits = 4): string {
  return toLocaleSafe(value, "id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

type FilterTab = "all" | "deposit" | "withdraw" | "trade" | "exchange" | "adjustment";

export function TransactionsView() {
  const setView = useApp((s) => s.setView);
  const transactions = useApp((s) => s.transactions);
  const refreshTransactions = useApp((s) => s.refreshTransactions);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let disposed = false;
    let refreshing = false;

    const loadTransactions = async () => {
      if (disposed || refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        await refreshTransactions();
      } finally {
        refreshing = false;
        if (!disposed) setLoading(false);
      }
    };

    void loadTransactions();
    const interval = window.setInterval(() => void loadTransactions(), 15000);
    const handleFocus = () => void loadTransactions();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void loadTransactions();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshTransactions]);

  const list: TransactionData[] = useMemo(
    () =>
      Array.isArray(transactions)
        ? transactions
        : Array.isArray((transactions as any)?.transactions)
        ? (transactions as any).transactions
        : [],
    [transactions]
  );

  const filtered = useMemo(() => {
    let arr = list;
    if (filter !== "all") {
      arr = arr.filter((t) => {
        if (filter === "trade") return t.type.startsWith("trade");
        if (filter === "adjustment") return t.type === "admin_balance_set";
        return t.type === filter;
      });
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      arr = arr.filter(
        (t) =>
          (t.detail || "").toLowerCase().includes(q) ||
          (t.asset || "").toLowerCase().includes(q) ||
          (t.status || "").toLowerCase().includes(q) ||
          String(t.amount || "").includes(q)
      );
    }
    return arr;
  }, [list, filter, search]);

  const counts = useMemo(() => {
    const c: Record<FilterTab, number> = {
      all: list.length,
      deposit: 0,
      withdraw: 0,
      trade: 0,
      exchange: 0,
      adjustment: 0,
    };
    for (const t of list) {
      if (t.type === "deposit") c.deposit++;
      else if (t.type === "withdraw") c.withdraw++;
      else if (t.type.startsWith("trade")) c.trade++;
      else if (t.type === "exchange") c.exchange++;
      else if (t.type === "admin_balance_set") c.adjustment++;
    }
    return c;
  }, [list]);

  const FILTERS: { key: FilterTab; label: string }[] = [
    { key: "all", label: "Semua" },
    { key: "deposit", label: "Deposit" },
    { key: "withdraw", label: "Withdraw" },
    { key: "trade", label: "Trade" },
    { key: "exchange", label: "Exchange" },
    { key: "adjustment", label: "Penyesuaian" },
  ];

  return (
    <div className="transactions-view flex flex-col min-h-screen">
      <header className="transactions-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
        <div className="flex items-center gap-3 px-4 h-14">
          <button onClick={() => setView("profile")} aria-label="Kembali">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold">Riwayat Transaksi</h1>
        </div>
      </header>

      <div className="transactions-content px-4 py-4">
        {/* Search */}
        <div className="transactions-search relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari transaksi (jumlah, aset, status)..."
            className="w-full h-10 pl-10 pr-3 rounded-xl bg-card border border-border text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
          />
        </div>

        {/* Filter tabs */}
        <div className="transactions-filters flex items-center gap-2 mb-3 overflow-x-auto pb-1 -mx-1 px-1">
          <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors ${
                filter === f.key
                  ? "bg-emerald-500 text-emerald-950"
                  : "bg-secondary/70 text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}{" "}
              <span className={filter === f.key ? "text-emerald-950/70" : "text-muted-foreground/70"}>
                ({counts[f.key]})
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Memuat...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Receipt className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
            <p className="text-sm text-muted-foreground">
              {list.length === 0 ? "Belum ada transaksi" : "Tidak ada transaksi yang cocok"}
            </p>
          </div>
        ) : (
          <div className="transactions-list space-y-2">
            {filtered.map((tx) => {
              const meta = TYPE_META[tx.type] || TYPE_META.register;
              const Icon = meta.icon;
              const badge = getStatusBadge(tx.status);
              const BadgeIcon = badge?.Icon;

              const isTrade = tx.type === "trade_pending" || tx.type === "trade_settled";
              const isPendingTrade = tx.type === "trade_pending";
              const tradeDetail = isTrade ? parseTradeDetail(tx.detail) : null;
              const settlement = tx.type === "trade_settled" ? parseSettlement(tx.detail) : null;
              const tradeMargin = isTrade
                ? (settlement?.margin ?? tradeDetail?.margin ?? toNumberSafe(tx.amount))
                : 0;
              const tradePL = settlement?.profitLoss ?? null;
              const tradeReturned = settlement?.returnedBalance ?? null;
              const tradeBalanceChange = tradeReturned !== null
                ? Number((tradeReturned - tradeMargin).toFixed(4))
                : null;
              const exchangeDetail = tx.type === "exchange" ? parseExchangeDetail(tx.detail) : null;
              const balanceAdjustment = tx.type === "admin_balance_set" ? parseBalanceAdjustment(tx.detail) : null;
              const isRejectedWithdraw = tx.type === "withdraw" && tx.status === "rejected";
              const isCreditedDeposit = tx.type === "deposit" && (tx.status === "completed" || tx.status === "approved");

              const amountSuffix =
                tx.type === "deposit" || tx.type === "withdraw"
                  ? "IDR"
                  : isTrade || tx.type === "admin_balance_set"
                  ? "USDT"
                  : tx.asset || "";

              return (
                <div
                  key={tx.id}
                  className="transaction-card rounded-xl bg-card border border-border p-3 space-y-1.5"
                >
                  {/* Row 1: icon + label + badge */}
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className={`h-4 w-4 ${meta.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold">{meta.label}</p>
                        {badge && BadgeIcon && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${badge.cls}`}
                          >
                            <BadgeIcon className="h-2.5 w-2.5" />
                            {badge.label}
                          </span>
                        )}
                      </div>

                      {/* Trade amounts are displayed in wallet currency (USDT), not traded asset (PAXG/BTC/ETH). */}
                      {isTrade && (
                        <div className="mt-1.5 rounded-lg bg-secondary/50 border border-border p-2 space-y-1.5">
                          {tradeDetail?.symbol && (
                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="font-bold text-foreground">{tradeDetail.symbol}/USDT</span>
                              {tradeDetail.direction && (
                                <span className={`rounded-full px-1.5 py-0.5 font-bold ${
                                  tradeDetail.direction === "long"
                                    ? "bg-emerald-500/10 text-emerald-400"
                                    : "bg-red-500/10 text-red-400"
                                }`}>
                                  {tradeDetail.direction === "long" ? "LONG" : "SHORT"}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-muted-foreground">Margin dipotong</span>
                            <span className="font-bold text-red-400 tabular-nums">
                              -{formatAmount(tradeMargin)} USDT
                            </span>
                          </div>

                          {tradePL !== null && (
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="text-muted-foreground">Profit / Loss</span>
                              <span className={`font-bold tabular-nums ${
                                tradePL > 0 ? "text-emerald-400" : tradePL < 0 ? "text-red-400" : "text-amber-400"
                              }`}>
                                {tradePL > 0 ? "+" : ""}{formatAmount(tradePL)} USDT
                              </span>
                            </div>
                          )}

                          {tradeReturned !== null && (
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="text-muted-foreground">Saldo dikembalikan</span>
                              <span className={`font-bold tabular-nums ${tradeReturned > 0 ? "text-emerald-400" : "text-red-400"}`}>
                                {formatAmount(tradeReturned)} USDT
                              </span>
                            </div>
                          )}

                          {tradeBalanceChange !== null && (
                            <div className="flex justify-between items-center border-t border-border pt-1.5 text-[11px]">
                              <span className="font-bold text-foreground">Perubahan saldo</span>
                              <span className={`font-black tabular-nums ${
                                tradeBalanceChange > 0 ? "text-emerald-400" : tradeBalanceChange < 0 ? "text-red-400" : "text-amber-400"
                              }`}>
                                {tradeBalanceChange > 0 ? "+" : ""}{formatAmount(tradeBalanceChange)} USDT
                              </span>
                            </div>
                          )}

                          {isPendingTrade && (
                            <p className="text-[10px] text-amber-400">
                              Margin sudah dipotong dari saldo. Menunggu hasil trade.
                            </p>
                          )}
                        </div>
                      )}

                      {exchangeDetail && (
                        <div className="mt-1.5 rounded-lg bg-secondary/50 border border-border p-2 space-y-1.5">
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-muted-foreground">Dikirim ({exchangeDetail.from})</span>
                            <span className="font-bold text-red-400 tabular-nums">
                              -{formatAmount(exchangeDetail.sentAmount, exchangeDetail.from === "IDR" ? 0 : 4)} {exchangeDetail.from}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-muted-foreground">Diterima ({exchangeDetail.to})</span>
                            <span className="font-bold text-emerald-400 tabular-nums">
                              +{formatAmount(exchangeDetail.receivedAmount, exchangeDetail.to === "IDR" ? 0 : 4)} {exchangeDetail.to}
                            </span>
                          </div>
                          {exchangeDetail.rate > 0 && (
                            <p className="text-[10px] text-muted-foreground border-t border-border pt-1">
                              Kurs: {formatAmount(exchangeDetail.rate, 2)} IDR
                            </p>
                          )}
                        </div>
                      )}

                      {balanceAdjustment && (
                        <div className="mt-1.5 rounded-lg bg-secondary/50 border border-border p-2 space-y-1.5">
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-muted-foreground">Saldo sebelumnya</span>
                            <span className="font-semibold tabular-nums">{formatAmount(balanceAdjustment.oldBalance)} USDT</span>
                          </div>
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-muted-foreground">Penyesuaian</span>
                            <span className={`font-bold tabular-nums ${balanceAdjustment.direction === "credit" ? "text-emerald-400" : "text-red-400"}`}>
                              {balanceAdjustment.direction === "credit" ? "+" : "-"}{formatAmount(Math.abs(balanceAdjustment.delta))} USDT
                            </span>
                          </div>
                          <div className="flex justify-between items-center border-t border-border pt-1.5 text-[11px]">
                            <span className="font-bold text-foreground">Saldo setelah</span>
                            <span className="font-black text-foreground tabular-nums">{formatAmount(balanceAdjustment.newBalance)} USDT</span>
                          </div>
                        </div>
                      )}

                      {/* Non-trade: reject reason */}
                      {tx.rejectReason && (
                        <p className="text-[11px] text-red-400 mt-0.5 truncate">
                          Alasan: {tx.rejectReason}
                        </p>
                      )}

                                          </div>

                    {/* Amount (non-trade, or pending trade) */}
                    {!isTrade && !exchangeDetail && !balanceAdjustment && (
                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            tx.type === "deposit"
                              ? (isCreditedDeposit ? "text-emerald-400" : tx.status === "rejected" ? "text-red-400" : "text-amber-400")
                              : tx.type === "withdraw"
                              ? (isRejectedWithdraw ? "text-emerald-400" : "text-red-400")
                              : "text-foreground"
                          }`}
                        >
                          {tx.type === "deposit" ? (isCreditedDeposit ? "+" : "") : tx.type === "withdraw" ? (isRejectedWithdraw ? "+" : "-") : ""}
                          {Number(tx.amount || 0).toLocaleString("id-ID", {
                            maximumFractionDigits: 8,
                          })}
                        </p>
                        {amountSuffix && (
                          <p className="text-[10px] text-muted-foreground mt-0.5">{amountSuffix}</p>
                        )}
                        {tx.type === "withdraw" && isRejectedWithdraw && (
                          <p className="text-[10px] text-emerald-400 mt-0.5">Saldo dikembalikan</p>
                        )}
                        {tx.type === "deposit" && tx.status === "pending" && (
                          <p className="text-[10px] text-amber-400 mt-0.5">Menunggu kredit saldo</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Timestamp */}
                  <p className="text-[10px] text-muted-foreground pl-12">
                    {new Date(tx.createdAt).toLocaleString("id-ID", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}