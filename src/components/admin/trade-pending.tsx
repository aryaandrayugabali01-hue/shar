"use client";

import { useEffect, useState, useCallback } from "react";
import {
  TrendingUp,
  TrendingDown,
  CheckCircle,
  Loader2,
  Clock,
  DollarSign,
  MessageSquare,
  Wallet,
  ArrowDownToLine,
} from "lucide-react";
import { adminApi } from "@/lib/api-client";
import { toast } from "sonner";
import { toFixedSafe } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface TradeItem {
  id: string;
  userId?: string;
  amount: number;
  status: string;
  detail: string | null;
  asset?: string | null;
  createdAt: string;
  user?: { id: string; phone: string; isFrozen?: boolean };
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function fmtUsdt(n: number): string {
  return `${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })} USDT`;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "baru saja";
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  return `${Math.floor(hrs / 24)}h lalu`;
}

function parseTradeDetail(detail: string | null): {
  symbol: string;
  direction: string;
  margin: number;
  entryPrice: number;
} | null {
  if (!detail) return null;
  try {
    const d = JSON.parse(detail);
    return {
      symbol: d.symbol || "?",
      direction: d.direction || "?",
      margin: d.margin || d.stake || 0,
      entryPrice: d.entryPrice || 0,
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Single Trade Card with Settlement Form                             */
/* ------------------------------------------------------------------ */

function TradeCard({
  item,
  onSettled,
}: {
  item: TradeItem;
  onSettled: () => void;
}) {
  const [profitLoss, setProfitLoss] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const info = parseTradeDetail(item.detail);
  const margin = info?.margin || item.amount;

  const profitLossVal = parseFloat(profitLoss) || 0;
  const returnedBalance = Math.max(0, margin + profitLossVal);
  const balanceChange = returnedBalance - margin;
  const isProfit = profitLossVal > 0;
  const isLoss = profitLossVal < 0;
  const lossExceedsMargin = isLoss && profitLossVal < -margin;
  const isValid = profitLoss !== "" && !isNaN(profitLossVal) && Number.isFinite(profitLossVal) && !lossExceedsMargin;

  const handleSettle = async () => {
    if (lossExceedsMargin) {
      toast.error("Loss maksimal sebesar margin. Gunakan -" + fmtUsdt(margin) + " untuk full loss.");
      return;
    }
    if (!isValid) {
      toast.error("Masukkan jumlah Profit / Loss yang valid");
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.settleTrade(item.id, profitLossVal, notes.trim() || undefined);
      toast.success(
        `Trade SETTLED — Saldo masuk ${fmtUsdt(returnedBalance)}`
      );
      onSettled();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal settle trade");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
      {/* Row 1: User info + margin */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-bold text-foreground">
              {item.user?.phone || item.userId?.slice(0, 8) || "—"}
            </span>
            <Badge className="bg-orange-500/15 text-orange-400 border-orange-500/30 text-[10px]">
              Pending
            </Badge>
            {info && (
              <>
                <Badge
                  className={
                    info.direction === "long"
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]"
                      : "bg-red-500/15 text-red-400 border-red-500/30 text-[10px]"
                  }
                >
                  {info.direction.toUpperCase()}
                </Badge>
                <span className="text-[11px] text-muted-foreground font-medium">
                  {info.symbol}
                </span>
              </>
            )}
          </div>

          {/* Margin display */}
          <div className="flex items-center gap-2 mt-1">
            <Wallet className="h-4 w-4 text-amber-400" />
            <span className="text-[11px] text-muted-foreground">Margin:</span>
            <span className="text-lg font-bold text-foreground tabular-nums">
              {fmtUsdt(margin)}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            {info && (
              <span className="flex items-center gap-1">
                <DollarSign className="h-3 w-3" />
                Entry: {info.entryPrice.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {timeAgo(item.createdAt)}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Settlement form */}
      <div className="border-t border-border pt-3 space-y-3">
        {/* Profit / Loss input */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label className="text-[11px] text-muted-foreground font-medium mb-1.5 flex items-center gap-1">
              <TrendingUp className="h-3 w-3" />
              Profit / Loss (USDT)
            </label>
            <input
              type="number"
              step="0.01"
              placeholder="Positif = profit, Negatif = loss"
              className={`
                w-full h-11 rounded-lg border bg-background px-3 text-sm tabular-nums
                focus:outline-none focus:ring-1 transition-colors
                ${
                  isValid
                    ? isProfit
                      ? "border-emerald-500/40 focus:border-emerald-500/60 focus:ring-emerald-500/30 text-emerald-400"
                      : isLoss
                      ? "border-red-500/40 focus:border-red-500/60 focus:ring-red-500/30 text-red-400"
                      : "border-amber-500/40 focus:border-amber-500/60 focus:ring-amber-500/30 text-amber-400"
                    : "border-border focus:border-emerald-500/50 focus:ring-emerald-500/30"
                }
              `}
              min={-margin}
              value={profitLoss}
              onChange={(e) => setProfitLoss(e.target.value)}
            />
            {lossExceedsMargin && (
              <p className="mt-1 text-[11px] font-semibold text-red-400">
                Kerugian tidak boleh melebihi margin {fmtUsdt(margin)}.
              </p>
            )}
          </div>
          <div className="flex-1">
            <label className="text-[11px] text-muted-foreground font-medium mb-1.5 flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              Catatan (opsional)
            </label>
            <input
              type="text"
              placeholder="Catatan admin..."
              className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm
                focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-colors"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Preview: Margin + P/L = Saldo Masuk */}
        {isValid && (
          <div className="rounded-xl bg-secondary/40 border border-border p-3 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Margin</span>
              <span className="font-semibold text-foreground tabular-nums">{fmtUsdt(margin)}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Profit / Loss</span>
              <span className={`font-semibold tabular-nums ${isProfit ? "text-emerald-400" : isLoss ? "text-red-400" : "text-amber-400"}`}>
                {profitLossVal >= 0 ? "+" : ""}{toFixedSafe(profitLossVal, 2)} USDT
              </span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between items-center">
              <span className="text-xs font-bold text-foreground flex items-center gap-1">
                <ArrowDownToLine className="h-3 w-3 text-emerald-400" />
                Saldo dikembalikan
              </span>
              <span className={`text-sm font-black tabular-nums ${returnedBalance > 0 ? "text-emerald-400" : "text-red-400"}`}>
                {fmtUsdt(returnedBalance)}
              </span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between items-center">
              <span className="text-xs font-bold text-foreground">Perubahan saldo</span>
              <span className={`text-sm font-black tabular-nums ${balanceChange > 0 ? "text-emerald-400" : balanceChange < 0 ? "text-red-400" : "text-amber-400"}`}>
                {balanceChange > 0 ? "+" : ""}{fmtUsdt(balanceChange)}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Profit menambah saldo. Loss mengurangi saldo sebesar nilai loss, maksimal sebesar margin.
            </p>
          </div>
        )}

        {/* Confirm button */}
        <div className="flex justify-end">
          <Button
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold h-10 px-6"
            onClick={handleSettle}
            disabled={submitting || !isValid}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <CheckCircle className="h-4 w-4 mr-1.5" />
            )}
            Konfirmasi
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main TradePending Component                                        */
/* ------------------------------------------------------------------ */

export function TradePending({ onRefresh }: { onRefresh: () => void }) {
  const [items, setItems] = useState<TradeItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchItems = useCallback(async () => {
    try {
      const data = await adminApi.getTradePending();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    const interval = setInterval(fetchItems, 10000);
    return () => clearInterval(interval);
  }, [fetchItems]);

  const handleSettled = useCallback(() => {
    fetchItems();
    onRefresh();
  }, [fetchItems, onRefresh]);

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-48 rounded-xl" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center mb-3">
          <CheckCircle className="h-6 w-6 text-emerald-400" />
        </div>
        <p className="text-sm text-emerald-400 font-medium">Tidak ada trade pending</p>
        <p className="text-xs text-muted-foreground mt-1">Semua trade sudah di-settle</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header badge */}
      <div className="flex items-center gap-2">
        <Badge className="bg-orange-500/15 text-orange-400 border-orange-500/30">
          <TrendingUp className="h-3 w-3 mr-1" />
          {items.length} Trade Pending
        </Badge>
      </div>

      {/* Trade cards */}
      <div className="space-y-3">
        {items.map((item) => (
          <TradeCard key={item.id} item={item} onSettled={handleSettled} />
        ))}
      </div>
    </div>
  );
}