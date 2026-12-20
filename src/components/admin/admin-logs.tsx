"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Eye,
  ImageOff,
  ChevronLeft,
  ChevronRight,
  Inbox,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { adminApi, type AdminTxLogItem } from "@/lib/api-client";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function fmtIdr(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

function fmtDate(d: string): string {
  return new Date(d).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ------------------------------------------------------------------ */
/*  Status badge                                                       */
/* ------------------------------------------------------------------ */

function TxStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "completed":
      return <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">Selesai</Badge>;
    case "pending":
      return <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px]">Pending</Badge>;
    case "rejected":
      return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-[10px]">Ditolak</Badge>;
    default:
      return <Badge variant="outline" className="text-[10px]">{status}</Badge>;
  }
}

function TxTypeBadge({ type }: { type: string }) {
  switch (type) {
    case "deposit":
      return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">Deposit</Badge>;
    case "withdraw":
      return <Badge className="bg-red-500/10 text-red-400 border-red-500/20 text-[10px]">Withdraw</Badge>;
    case "trade_pending":
    case "trade_settled":
    case "trade_win":
    case "trade_loss":
      return <Badge className="bg-sky-500/10 text-sky-400 border-sky-500/20 text-[10px]">Trade</Badge>;
    default:
      return <Badge variant="outline" className="text-[10px]">{type}</Badge>;
  }
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 25;

export function AdminLogs({ defaultType }: { defaultType?: string }) {
  const [items, setItems] = useState<AdminTxLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState(defaultType || "deposit");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofImageError, setProofImageError] = useState(false);

  useEffect(() => {
    setProofImageError(false);
  }, [proofUrl]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getTxLogs({
        type: typeFilter || undefined,
        status: statusFilter || undefined,
        q: search || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setStatusCounts(res.stats?.byStatus || {});
    } catch (cause) {
      setItems([]);
      setTotal(0);
      setStatusCounts({});
      setError(cause instanceof Error ? cause.message : "Gagal memuat log transaksi.");
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, statusFilter, search]);

  useEffect(() => {
    setPage(0);
  }, [typeFilter, statusFilter, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-4">
      {/* Summary boxes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryBox label="Transaksi sesuai filter" value={total.toLocaleString("id-ID")} color="blue" />
        <SummaryBox label="Selesai" value={((statusCounts.completed || 0) + (statusCounts.settled || 0)).toLocaleString("id-ID")} color="green" />
        <SummaryBox label="Pending" value={(statusCounts.pending || 0).toLocaleString("id-ID")} color="yellow" />
        <SummaryBox label="Ditolak" value={(statusCounts.rejected || 0).toLocaleString("id-ID")} color="yellow" />
      </div>

      {/* Search + filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari phone, bank..."
            className="pl-9 h-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1 bg-card rounded-lg p-1 border border-border">
          {["deposit", "withdraw", "trade_pending", "trade_settled", "trade_win", "trade_loss", ""].map((t) => {
            const labels: Record<string, string> = {
              deposit: "Deposit",
              withdraw: "Withdraw",
              trade_pending: "Trade P",
              trade_settled: "Trade S",
              trade_win: "Trade W",
              trade_loss: "Trade L",
              "": "Semua",
            };
            return (
              <button
                key={t || "all"}
                onClick={() => setTypeFilter(t)}
                className={cn(
                  "px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors",
                  typeFilter === t
                    ? "bg-emerald-600 text-white"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {labels[t] || t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Status filter row */}
      <div className="flex gap-1 bg-card rounded-lg p-1 border border-border w-fit">
        {["", "pending", "completed", "settled", "rejected"].map((s) => (
          <button
            key={s || "all"}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors",
              statusFilter === s
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s === "" ? "Semua Status" : s === "completed" ? "Selesai" : s === "settled" ? "Settled" : s === "rejected" ? "Ditolak" : "Pending"}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-red-400" />
          <p className="text-sm font-semibold text-red-300">Log transaksi gagal dimuat</p>
          <p className="max-w-md text-xs text-muted-foreground">{error}</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={() => void fetchLogs()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Coba lagi
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Inbox className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">Tidak ada log ditemukan</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-border bg-card p-3"
            >
              {/* Proof thumbnail */}
              <div className="shrink-0">
                {item.proofUrl ? (
                  <button
                    onClick={() => setProofUrl(item.proofUrl)}
                    className="h-12 w-12 rounded-lg bg-background border border-border overflow-hidden flex items-center justify-center hover:border-emerald-500/50 transition-colors"
                  >
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  </button>
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-background border border-border flex items-center justify-center">
                    <ImageOff className="h-4 w-4 text-muted-foreground/40" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  <span className="text-sm font-semibold text-foreground">
                    {item.user?.phone || item.userId.slice(0, 8)}
                  </span>
                  <TxTypeBadge type={item.type} />
                  <TxStatusBadge status={item.status} />
                </div>
                <p className={cn(
                  "text-base font-bold tabular-nums",
                  item.type === "withdraw" ? "text-red-400" : "text-emerald-400"
                )}>
                  {item.asset?.toLowerCase() === "idr" || (!item.asset && item.type === "deposit")
                    ? fmtIdr(item.amount)
                    : `${item.amount.toLocaleString("id-ID", { maximumFractionDigits: 8 })} ${item.asset?.toUpperCase() || "ASET TIDAK DIKETAHUI"}`}
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
                  {(item.bank || item.user?.bank) && <span>🏦 {item.bank || item.user?.bank}</span>}
                  {(item.accountNumber || item.user?.accountNumber) && (
                    <span>Rekening {item.accountNumber || item.user?.accountNumber}</span>
                  )}
                  {(item.accountName || item.user?.accountName) && (
                    <span>Nama rekening {item.accountName || item.user?.accountName}</span>
                  )}
                  <span>{fmtDate(item.createdAt)}</span>
                  {item.reviewedBy && <span>oleh {item.reviewedBy}</span>}
                </div>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-muted-foreground">
                {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} dari {total}
              </span>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs text-foreground px-2 py-1">{page + 1} / {totalPages}</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Proof lightbox */}
      {proofUrl && (
        <Dialog open={!!proofUrl} onOpenChange={(v) => !v && setProofUrl(null)}>
          <DialogContent className="sm:max-w-2xl p-2">
            <DialogHeader>
              <DialogTitle className="text-sm">Bukti Transfer</DialogTitle>
            </DialogHeader>
            {proofUrl && !proofImageError ? (
              <img
                src={proofUrl}
                alt="Bukti transfer"
                onError={() => setProofImageError(true)}
                className="max-h-[75vh] w-full rounded-lg bg-background object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-muted/30 py-12 text-center text-muted-foreground">
                <ImageOff className="h-8 w-8" />
                <span className="text-sm font-semibold">Gambar bukti tidak dapat dimuat</span>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Summary Box                                                        */
/* ------------------------------------------------------------------ */

function SummaryBox({ label, value, color, sub }: { label: string; value: string; color: string; sub?: string }) {
  const colors: Record<string, string> = {
    blue: "border-sky-500/20 bg-sky-500/5",
    green: "border-emerald-500/20 bg-emerald-500/5",
    yellow: "border-amber-500/20 bg-amber-500/5",
  };
  return (
    <div className={cn("rounded-xl border p-3", colors[color] || colors.blue)}>
      <p className="text-[10px] text-muted-foreground font-medium">{label}</p>
      <p className="text-lg font-bold text-foreground tabular-nums">{value}</p>
      {sub && <p className="text-[9px] text-muted-foreground">{sub}</p>}
    </div>
  );
}