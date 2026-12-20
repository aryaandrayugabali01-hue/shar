"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Wallet,
  Clock,
  TrendingUp,
  CheckCircle,
  Eye,
  Loader2,
  ImageOff,
  RefreshCw,
} from "lucide-react";
import { adminApi } from "@/lib/api-client";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface DepositItem {
  id: string;
  userId?: string;
  amount: number;
  status: string;
  detail: string | null;
  proofUrl?: string | null;
  asset?: string | null;
  bank?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  createdAt: string;
  user?: { id: string; phone: string; bank?: string | null; accountNumber?: string | null; accountName?: string | null; isVerified?: boolean };
}

interface WithdrawItem {
  id: string;
  userId?: string;
  amount: number;
  status: string;
  detail: string | null;
  asset?: string | null;
  bank?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  createdAt: string;
  user?: { id: string; phone: string; bank?: string | null; accountNumber?: string | null; accountName?: string | null; isVerified?: boolean };
}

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

function fmtIdr(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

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

/* ------------------------------------------------------------------ */
/*  Proof Lightbox                                                     */
/* ------------------------------------------------------------------ */

function ProofLightbox({
  url,
  open,
  onClose,
}: {
  url: string;
  open: boolean;
  onClose: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [url]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl p-2">
        <DialogHeader>
          <DialogTitle className="text-sm">Bukti Transfer</DialogTitle>
        </DialogHeader>
        {url && !imageFailed ? (
          <img
            src={url}
            alt="Bukti transfer"
            onError={() => setImageFailed(true)}
            className="max-h-[75vh] w-full rounded-lg bg-background object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-muted/30 py-12 text-center text-muted-foreground">
            <ImageOff className="h-8 w-8" />
            <span className="text-sm font-semibold">Gambar bukti tidak dapat dimuat</span>
            <span className="max-w-sm text-xs">File mungkin belum tersimpan dengan benar atau URL gambar sudah tidak tersedia.</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/*  Deposit Queue                                                      */
/* ------------------------------------------------------------------ */

function DepositQueue({ onRefresh }: { onRefresh: () => void }) {
  const [items, setItems] = useState<DepositItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const fetchItems = useCallback(async () => {
    setError(null);
    try {
      const data = await adminApi.getPendingDeposits();
      setItems(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat antrian deposit.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    const interval = setInterval(fetchItems, 10000);
    return () => clearInterval(interval);
  }, [fetchItems]);

  const handleApprove = async (txId: string) => {
    setProcessing(txId);
    try {
      await adminApi.approveDeposit(txId);
      toast.success("Deposit disetujui");
      fetchItems();
      onRefresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal approve");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (txId: string) => {
    setProcessing(txId);
    try {
      await adminApi.rejectDeposit(txId, rejectReason || "Ditolak admin");
      toast.success("Deposit ditolak");
      setRejectId(null);
      setRejectReason("");
      fetchItems();
      onRefresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal reject");
    } finally {
      setProcessing(null);
    }
  };

  if (loading) {
    return <QueueSkeleton />;
  }

  if (error) return <QueueError message={error} onRetry={() => void fetchItems()} />;

  if (items.length === 0) {
    return <EmptyState icon={Wallet} text="Tidak ada deposit pending" />;
  }

  return (
    <>
      <div className="max-h-96 overflow-y-auto space-y-2 scroll-thin">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-border bg-card p-3"
          >
            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-semibold text-foreground">
                  {item.user?.phone || item.userId?.slice(0, 8) || "—"}
                </span>
                <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px]">
                  Pending
                </Badge>
              </div>
              <p className="text-lg font-bold text-emerald-400 tabular-nums">{fmtIdr(item.amount)}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
                {item.user?.bank && <span>🏦 {item.user.bank}</span>}
                {item.user?.accountNumber && <span>No. rekening {item.user.accountNumber}</span>}
                <span>{timeAgo(item.createdAt)}</span>
              </div>
            </div>

            {/* Proof + Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {item.proofUrl && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs"
                  onClick={() => setProofUrl(item.proofUrl ?? null)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Bukti
                </Button>
              )}
              {rejectId === item.id ? (
                <div className="flex items-center gap-1.5">
                  <input
                    className="h-8 w-28 rounded-md border border-border bg-background px-2 text-xs"
                    placeholder="Alasan tolak..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 text-xs"
                    onClick={() => handleReject(item.id)}
                    disabled={!!processing}
                  >
                    OK
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => setRejectId(null)}
                  >
                    Batal
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs"
                    onClick={() => handleApprove(item.id)}
                    disabled={!!processing}
                  >
                    {processing === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Approve"
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 text-xs"
                    onClick={() => setRejectId(item.id)}
                    disabled={!!processing}
                  >
                    Tolak
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {proofUrl && (
        <ProofLightbox url={proofUrl} open={!!proofUrl} onClose={() => setProofUrl(null)} />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Withdraw Queue                                                     */
/* ------------------------------------------------------------------ */

function WithdrawQueue({ onRefresh }: { onRefresh: () => void }) {
  const [items, setItems] = useState<WithdrawItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setError(null);
    try {
      const data = await adminApi.getWithdrawPending();
      setItems(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat antrian withdrawal.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    const interval = setInterval(fetchItems, 10000);
    return () => clearInterval(interval);
  }, [fetchItems]);

  const handleApprove = async (txId: string) => {
    setProcessing(txId);
    try {
      await adminApi.approveWithdraw(txId);
      toast.success("Withdraw disetujui");
      fetchItems();
      onRefresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal approve");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (txId: string) => {
    setProcessing(txId);
    try {
      await adminApi.rejectWithdraw(txId, "Ditolak admin");
      toast.success("Withdraw ditolak, dana dikembalikan");
      fetchItems();
      onRefresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal reject");
    } finally {
      setProcessing(null);
    }
  };

  if (loading) return <QueueSkeleton />;
  if (error) return <QueueError message={error} onRetry={() => void fetchItems()} />;
  if (items.length === 0) return <EmptyState icon={Clock} text="Tidak ada withdraw pending" />;

  return (
    <div className="max-h-96 overflow-y-auto space-y-2 scroll-thin">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-border bg-card p-3"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-semibold text-foreground">
                {item.user?.phone || item.userId?.slice(0, 8) || "—"}
              </span>
              <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px]">
                Pending
              </Badge>
            </div>
            <p className="text-lg font-bold text-red-400 tabular-nums">
              {item.asset === "idr" || item.asset === "IDR" ? fmtIdr(item.amount) : `${item.amount} ${item.asset?.toUpperCase() || "USDT"}`}
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
              {item.bank && <span>🏦 {item.bank}</span>}
              {item.accountNumber && <span>No. rekening {item.accountNumber}</span>}
              {item.accountName && <span>{item.accountName}</span>}
              <span>{timeAgo(item.createdAt)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs"
              onClick={() => handleApprove(item.id)}
              disabled={!!processing}
            >
              {processing === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Approve"}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="h-8 text-xs"
              onClick={() => handleReject(item.id)}
              disabled={!!processing}
            >
              Tolak
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Trade Queue — quick settle from approval tab                        */
/* ------------------------------------------------------------------ */

function TradeQueue({ onRefresh }: { onRefresh: () => void }) {
  const [items, setItems] = useState<TradeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);
  const [profitInputs, setProfitInputs] = useState<Record<string, string>>({});

  const fetchItems = useCallback(async () => {
    setError(null);
    try {
      const data = await adminApi.getTradePending();
      setItems(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat antrian trade.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    const interval = setInterval(fetchItems, 10000);
    return () => clearInterval(interval);
  }, [fetchItems]);

  const handleSettle = async (txId: string) => {
    const raw = profitInputs[txId];
    const profitAmount = raw !== undefined ? parseFloat(raw) : 0;
    if (isNaN(profitAmount)) {
      toast.error("Masukkan jumlah profit/loss");
      return;
    }
    setProcessing(txId);
    try {
      const result = await adminApi.settleTrade(txId, profitAmount);
      // CRITICAL FIX: correct field name is `returnedBalance`, not `creditAmount`
      const returned = Number(result?.returnedBalance ?? 0);
      toast.success(
        returned > 0
          ? `Trade SETTLED — credit ${fmtUsdt(returned)}`
          : "Trade SETTLED — loss"
      );
      fetchItems();
      onRefresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal settle");
    } finally {
      setProcessing(null);
    }
  };

  if (loading) return <QueueSkeleton />;
  if (error) return <QueueError message={error} onRetry={() => void fetchItems()} />;
  if (items.length === 0) return <EmptyState icon={TrendingUp} text="Tidak ada trade pending" />;

  return (
    <div className="max-h-96 overflow-y-auto space-y-2 scroll-thin">
      {items.map((item) => {
        const profitVal = parseFloat(profitInputs[item.id] || "0");
        const isProfit = !isNaN(profitVal) && profitVal > 0;
        return (
          <div
            key={item.id}
            className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-border bg-card p-3"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-semibold text-foreground">
                  {item.user?.phone || item.userId?.slice(0, 8) || "—"}
                </span>
                <Badge className="bg-orange-500/15 text-orange-400 border-orange-500/30 text-[10px]">
                  Trade
                </Badge>
              </div>
              <p className="text-lg font-bold text-foreground tabular-nums">{fmtUsdt(item.amount)}</p>
              {item.detail && (
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{item.detail}</p>
              )}
              <span className="text-[11px] text-muted-foreground">{timeAgo(item.createdAt)}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground">P/L:</span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0"
                  className={`h-8 w-28 rounded-md border bg-background px-2 text-xs tabular-nums ${
                    isProfit ? "border-emerald-500/40 text-emerald-400" :
                    profitVal < 0 ? "border-red-500/40 text-red-400" :
                    "border-border"
                  }`}
                  value={profitInputs[item.id] || ""}
                  onChange={(e) =>
                    setProfitInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                />
              </div>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs"
                onClick={() => handleSettle(item.id)}
                disabled={!!processing}
              >
                {processing === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Settle"}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Shared components                                                  */
/* ------------------------------------------------------------------ */

function QueueError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
      <p className="text-sm font-medium text-red-300">Antrian gagal dimuat</p>
      <p className="max-w-md text-xs text-muted-foreground">{message}</p>
      <Button size="sm" variant="outline" className="gap-2" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" />
        Coba lagi
      </Button>
    </div>
  );
}

function EmptyState({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center mb-3">
        <CheckCircle className="h-6 w-6 text-emerald-400" />
      </div>
      <p className="text-sm text-emerald-400 font-medium">{text}</p>
    </div>
  );
}

function QueueSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Approval Queues (exported)                                         */
/* ------------------------------------------------------------------ */

type ApprovalTab = "deposit" | "withdraw" | "trade";

export function ApprovalQueues({ onRefresh }: { onRefresh: () => void }) {
  const [tab, setTab] = useState<ApprovalTab>("deposit");

  const tabs: { key: ApprovalTab; label: string }[] = [
    { key: "deposit", label: "Deposit" },
    { key: "withdraw", label: "Withdraw" },
    { key: "trade", label: "Trade" },
  ];

  return (
    <div className="space-y-4">
      {/* Tab switcher */}
      <div className="flex gap-1 bg-card rounded-lg p-1 border border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors",
              tab === t.key
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Queue content */}
      {tab === "deposit" && <DepositQueue onRefresh={onRefresh} />}
      {tab === "withdraw" && <WithdrawQueue onRefresh={onRefresh} />}
      {tab === "trade" && <TradeQueue onRefresh={onRefresh} />}
    </div>
  );
}