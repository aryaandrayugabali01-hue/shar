"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  ArrowDownToLine,
  ArrowUpFromLine,
  TrendingUp,
  TrendingDown,
  XCircle,
  UserX,
  UserCheck,
  Settings2,
  Radio,
  Wallet,
  History,
  RefreshCw,
} from "lucide-react";
import { adminApi, type AdminAuditItem } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Action icon/color mapping                                          */
/* ------------------------------------------------------------------ */

const ACTION_CONFIG: Record<string, { icon: React.ComponentType<{ className?: string }>; color: string; label: string }> = {
  approve_deposit: { icon: ArrowDownToLine, color: "emerald", label: "Approve Deposit" },
  reject_deposit: { icon: XCircle, color: "red", label: "Reject Deposit" },
  approve_withdraw: { icon: ArrowUpFromLine, color: "red", label: "Approve Withdraw" },
  reject_withdraw: { icon: XCircle, color: "amber", label: "Reject Withdraw" },
  resolve_trade_win: { icon: TrendingUp, color: "emerald", label: "Trade Win" },
  resolve_trade_loss: { icon: TrendingDown, color: "red", label: "Trade Loss" },
  settle_trade_win: { icon: TrendingUp, color: "emerald", label: "Settle Win" },
  settle_trade_loss: { icon: TrendingDown, color: "red", label: "Settle Loss" },
  freeze_user: { icon: UserX, color: "red", label: "Freeze User" },
  unfreeze_user: { icon: UserCheck, color: "sky", label: "Unfreeze User" },
  set_user_balance: { icon: Wallet, color: "amber", label: "Set Balance" },
  inject_feed: { icon: Radio, color: "sky", label: "Inject Feed" },
  update_settings: { icon: Settings2, color: "amber", label: "Update Settings" },
};

const ACTION_COLORS: Record<string, string> = {
  emerald: "bg-emerald-500/10 text-emerald-400",
  red: "bg-red-500/10 text-red-400",
  amber: "bg-amber-500/10 text-amber-400",
  sky: "bg-sky-500/10 text-sky-400",
};

function ActionBadge({ action }: { action: string }) {
  const cfg = ACTION_CONFIG[action];
  if (!cfg) return <Badge variant="outline" className="text-[10px]">{action}</Badge>;
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium", ACTION_COLORS[cfg.color])}>
      <cfg.icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function fmtDate(d: string): string {
  return new Date(d).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function tryParseJson(s: string | null): Record<string, unknown> | null {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 50;

export function AuditTrail() {
  const [items, setItems] = useState<AdminAuditItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const fetchAudit = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getAudit({
        action: actionFilter || undefined,
        q: search || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (cause) {
      setItems([]);
      setTotal(0);
      setError(cause instanceof Error ? cause.message : "Gagal memuat audit log.");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, search]);

  useEffect(() => {
    setPage(0);
  }, [actionFilter, search]);

  useEffect(() => {
    fetchAudit();
  }, [fetchAudit]);

  const actionOptions = Object.entries(ACTION_CONFIG).map(([key, val]) => ({ key, label: val.label }));

  return (
    <div className="space-y-4">
      {/* Warning banner */}
      <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
        <div>
          <p className="text-sm font-semibold text-amber-400">Owner-Only Audit Trail</p>
          <p className="text-[11px] text-muted-foreground">Catatan semua aksi admin — hanya bisa diakses oleh owner</p>
        </div>
      </div>

      {/* Search + filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari admin, detail..."
            className="pl-9 h-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="relative">
          <select
            className="h-9 rounded-md border border-border bg-card px-3 text-xs pr-7 text-foreground appearance-none cursor-pointer"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          >
            <option value="">Semua Aksi</option>
            {actionOptions.map((a) => (
              <option key={a.key} value={a.key}>{a.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-red-400" />
          <p className="text-sm font-semibold text-red-300">Audit log gagal dimuat</p>
          <p className="max-w-md text-xs text-muted-foreground">{error}</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={() => void fetchAudit()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Coba lagi
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <History className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">Tidak ada audit log ditemukan</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const metadata = tryParseJson(item.metadata);
            const isExpanded = expandedId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card p-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  {/* Icon + action */}
                  <div className="shrink-0">
                    <ActionBadge action={item.action} />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="text-sm font-semibold text-foreground">{item.adminName}</span>
                      <span className="text-[10px] text-muted-foreground">•</span>
                      <span className="text-[10px] text-muted-foreground">{fmtDate(item.createdAt)}</span>
                    </div>
                    {item.detail && (
                      <p className="text-xs text-muted-foreground truncate">{item.detail}</p>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
                      {item.ipAddress && <span>🌐 {item.ipAddress}</span>}
                      {item.targetUserId && <span>UID: {item.targetUserId.slice(0, 8)}…</span>}
                      {item.amount !== null && (
                        <span className="font-medium text-foreground tabular-nums">
                          {item.amount.toLocaleString("id-ID")} {item.asset?.toUpperCase() || ""}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Expand toggle (if metadata) */}
                  {metadata && Object.keys(metadata).length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[10px] shrink-0"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    >
                      {isExpanded ? "Tutup" : "Detail"}
                    </Button>
                  )}
                </div>

                {/* Expanded metadata */}
                {isExpanded && metadata && (
                  <div className="mt-2 rounded-lg bg-background/50 border border-border p-2">
                    <p className="text-[10px] text-muted-foreground mb-1 font-medium">Metadata:</p>
                    <pre className="text-[11px] text-foreground/80 font-mono overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}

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
    </div>
  );
}