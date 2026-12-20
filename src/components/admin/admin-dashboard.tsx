"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  Users,
  ShieldCheck,
  ShieldAlert,
  ArrowDownToLine,
  ArrowUpFromLine,
  Wallet,
  TrendingUp,
  Clock,
  DollarSign,
  BarChart3,
  CheckCircle,
  RefreshCw,
} from "lucide-react";
import { adminApi, type AdminStats } from "@/lib/api-client";
import { Skeleton } from "@/components/ui/skeleton";
import { WALLET_ASSETS } from "@/lib/types";
import { cn, toNumberSafe, toFixedSafe, toLocaleSafe } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Formatting helpers                                                 */
/* ------------------------------------------------------------------ */

function fmtNum(n: number): string {
  const v = toNumberSafe(n);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toLocaleString("id-ID");
}

function fmtIdr(n: number): string {
  const v = toNumberSafe(n);
  if (v >= 1_000_000_000) return `Rp${(v / 1_000_000_000).toFixed(1)}M`;
  if (v >= 1_000_000) return `Rp${(v / 1_000_000).toFixed(1)}jt`;
  if (v >= 1_000) return `Rp${(v / 1_000).toFixed(1)}rb`;
  return `Rp${v.toLocaleString("id-ID")}`;
}

function fmtAssetAmount(amount: number, asset: string | null): string {
  const normalizedAsset = asset?.toLowerCase() || null;
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: normalizedAsset === "idr" ? 0 : 8,
  }).format(toNumberSafe(amount));
  return `${formatted} ${normalizedAsset ? normalizedAsset.toUpperCase() : "ASET TIDAK DIKETAHUI"}`;
}

/* ------------------------------------------------------------------ */
/*  KPI Widget                                                         */
/* ------------------------------------------------------------------ */

interface KpiWidget {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  color: "blue" | "green" | "red" | "yellow";
}

const COLOR_MAP = {
  blue: { bg: "bg-sky-500/10", icon: "text-sky-400", border: "border-sky-500/20" },
  green: { bg: "bg-emerald-500/10", icon: "text-emerald-400", border: "border-emerald-500/20" },
  red: { bg: "bg-red-500/10", icon: "text-red-400", border: "border-red-500/20" },
  yellow: { bg: "bg-amber-500/10", icon: "text-amber-400", border: "border-amber-500/20" },
};

function KpiCard({ w }: { w: KpiWidget }) {
  const c = COLOR_MAP[w.color];
  return (
    <div className={cn("rounded-xl border p-4 transition-colors", c.bg, c.border)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-muted-foreground font-medium mb-1 truncate">{w.label}</p>
          <p className="text-xl font-bold text-foreground tabular-nums leading-tight">{w.value}</p>
          {w.sub && (
            <p className="text-[10px] text-muted-foreground mt-1 truncate">{w.sub}</p>
          )}
        </div>
        <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center shrink-0", c.bg)}>
          <w.icon className={cn("h-4 w-4", c.icon)} />
        </div>
      </div>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Skeleton className="h-3 w-20 mb-2" />
      <Skeleton className="h-6 w-24 mb-1" />
      <Skeleton className="h-2.5 w-16" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Pending Approval Card                                              */
/* ------------------------------------------------------------------ */

function PendingCard({
  icon: Icon,
  title,
  count,
  color,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  count: number;
  color: "amber" | "orange";
  onClick?: () => void;
}) {
  const isZero = count === 0;
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 rounded-xl border px-4 py-3 transition-all text-left",
        isZero
          ? "border-emerald-500/20 bg-emerald-500/5"
          : "border-border bg-card hover:bg-accent/50 cursor-pointer"
      )}
      disabled={isZero}
    >
      {isZero ? (
        <CheckCircle className="h-5 w-5 text-emerald-400 shrink-0" />
      ) : (
        <div
          className={cn(
            "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
            color === "amber" ? "bg-amber-500/15" : "bg-orange-500/15"
          )}
        >
          <Icon className={cn("h-4 w-4", color === "amber" ? "text-amber-400" : "text-orange-400")} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-semibold", isZero ? "text-emerald-400" : "text-foreground")}>
          {isZero ? "Tidak ada antrian" : title}
        </p>
        {!isZero && (
          <p className="text-[11px] text-muted-foreground">{count} menunggu persetujuan</p>
        )}
      </div>
      {!isZero && (
        <span
          className={cn(
            "text-xs font-bold tabular-nums px-2 py-0.5 rounded-full",
            color === "amber" ? "bg-amber-500 text-black" : "bg-orange-500 text-black"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  7-Day Volume Chart (div-based)                                     */
/* ------------------------------------------------------------------ */

function VolumeChart({ series }: { series: AdminStats["series"] }) {
  if (!series.length) return null;

  const maxVal = Math.max(...series.map((s) => Math.max(s.deposits, s.withdrawals)), 1);

  const dayLabels = series.map((s) => {
    const d = new Date(s.date + "T00:00:00");
    return d.toLocaleDateString("id-ID", { weekday: "short" });
  });

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-semibold text-foreground mb-4">Volume IDR 7 Hari Terakhir</p>
      <div className="flex items-end gap-2 h-40">
        {series.map((s, i) => {
          const depH = Math.max((s.deposits / maxVal) * 100, 2);
          const wdH = Math.max((s.withdrawals / maxVal) * 100, 2);
          return (
            <div key={s.date} className="flex-1 flex flex-col items-center gap-1 min-w-0">
              <div className="w-full flex items-end justify-center gap-0.5 h-32">
                <div
                  className="w-[40%] bg-emerald-500/70 rounded-t-sm transition-all hover:bg-emerald-500 relative group cursor-default"
                  style={{ height: `${depH}%` }}
                  title={`Deposit: ${fmtIdr(s.deposits)}`}
                >
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 hidden group-hover:block text-[9px] text-emerald-300 whitespace-nowrap bg-background/90 px-1.5 py-0.5 rounded border border-border z-10">
                    {fmtIdr(s.deposits)}
                  </div>
                </div>
                <div
                  className="w-[40%] bg-amber-500/70 rounded-t-sm transition-all hover:bg-amber-500 relative group cursor-default"
                  style={{ height: `${wdH}%` }}
                  title={`Withdraw: ${fmtIdr(s.withdrawals)}`}
                >
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 hidden group-hover:block text-[9px] text-amber-300 whitespace-nowrap bg-background/90 px-1.5 py-0.5 rounded border border-border z-10">
                    {fmtIdr(s.withdrawals)}
                  </div>
                </div>
              </div>
              <span className="text-[10px] text-muted-foreground">{dayLabels[i]}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-4 mt-3 justify-center">
        <div className="flex items-center gap-1.5">
          <div className="h-2.5 w-2.5 rounded-sm bg-emerald-500/70" />
          <span className="text-[10px] text-muted-foreground">Deposit</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-2.5 w-2.5 rounded-sm bg-amber-500/70" />
          <span className="text-[10px] text-muted-foreground">Withdraw IDR</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Wallet Totals Breakdown                                            */
/* ------------------------------------------------------------------ */

function WalletBreakdown({ totals }: { totals: AdminStats["walletTotals"] }) {
  const entries = WALLET_ASSETS.map((a) => ({
    ...a,
    // CRITICAL FIX: ensure each wallet total is a real number, not a string/Decimal
    value: toNumberSafe(totals[a.key as keyof typeof totals]),
  }));

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-semibold text-foreground mb-3">Total Saldo Semua User</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {entries.map((e) => (
          <div key={e.key} className="rounded-lg border border-border bg-background/50 p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-sm font-bold text-muted-foreground">{e.icon}</span>
              <span className="text-[11px] text-muted-foreground font-medium">{e.label}</span>
            </div>
            <p className="text-sm font-bold text-foreground tabular-nums truncate">
              {e.key === "idr"
                ? toLocaleSafe(e.value, "id-ID", { maximumFractionDigits: 0 })
                : toFixedSafe(e.value, e.balanceDecimals)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Dashboard Component                                                */
/* ------------------------------------------------------------------ */

interface AdminDashboardProps {
  onNavigateToApprovals?: () => void;
  onNavigateToTrades?: () => void;
}

export function AdminDashboard({ onNavigateToApprovals, onNavigateToTrades }: AdminDashboardProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const requestInFlight = useRef(false);
  const hasStats = useRef(false);

  const fetchStats = useCallback(async () => {
    // Prevent overlapping refreshes when a previous Worker request is still pending.
    if (requestInFlight.current) return;
    requestInFlight.current = true;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    setLoadError("");
    setRefreshing(true);
    if (!hasStats.current) setLoading(true);

    try {
      const data = await adminApi.getStats(controller.signal);
      if (
        !data ||
        typeof data !== "object" ||
        !data.users ||
        !data.deposits ||
        !data.withdrawals ||
        !data.trades ||
        !data.monthlyFlow ||
        !data.walletTotals ||
        !Array.isArray(data.withdrawals.byAsset) ||
        !Array.isArray(data.series)
      ) {
        throw new Error("Format data statistik dari server tidak sesuai.");
      }
      hasStats.current = true;
      setStats(data);
      setLastUpdated(new Date());
    } catch (error) {
      setLoadError(
        controller.signal.aborted
          ? "Server statistik belum merespons dalam 20 detik. Koneksi database mungkin sedang aktif kembali. Coba lagi."
          : error instanceof Error
            ? error.message
            : "Gagal memuat statistik dashboard."
      );
    } finally {
      window.clearTimeout(timeoutId);
      requestInFlight.current = false;
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, [fetchStats]);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
        <p className="text-sm font-semibold text-foreground">Dashboard belum berhasil dimuat</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {loadError || "Statistik belum tersedia. Coba muat ulang."}
        </p>
        <button
          onClick={() => void fetchStats()}
          className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  const todaySeries = stats.series[stats.series.length - 1];
  // CRITICAL FIX: ensure all numeric stats are real numbers (server returns them as numbers,
  // but defensive: prevents string-concat in `totalAmount - totalAmount` style operations)
  const settledTrades = toNumberSafe(stats.trades.settled);
  const todayDeposits = toNumberSafe(todaySeries?.deposits);
  const todayWithdrawals = toNumberSafe(todaySeries?.withdrawals);
  const monthlyDeposits = toNumberSafe(stats.monthlyFlow.deposits);
  const monthlyWithdrawals = toNumberSafe(stats.monthlyFlow.withdrawals);

  /* KPI widgets */
  const kpis: KpiWidget[] = [
    {
      label: "Total User",
      value: fmtNum(stats.users.total),
      sub: `${stats.users.verified} verified • ${stats.users.unverified} belum`,
      icon: Users,
      color: "blue",
    },
    {
      label: "Verified",
      value: fmtNum(stats.users.verified),
      sub: `${((stats.users.verified / Math.max(stats.users.total, 1)) * 100).toFixed(0)}% dari total`,
      icon: ShieldCheck,
      color: "green",
    },
    {
      label: "Unverified",
      value: fmtNum(stats.users.unverified),
      sub: stats.users.frozen > 0 ? `${stats.users.frozen} dibekukan` : undefined,
      icon: ShieldAlert,
      color: "yellow",
    },
    {
      label: "Deposit Hari Ini",
      value: fmtIdr(todayDeposits),
      sub: `${stats.deposits.pending} pending`,
      icon: ArrowDownToLine,
      color: "green",
    },
    {
      label: "Withdraw IDR Hari Ini",
      value: fmtIdr(todayWithdrawals),
      sub: `${stats.withdrawals.pending} pending`,
      icon: ArrowUpFromLine,
      color: "red",
    },
    {
      label: "Total Asset (USDT)",
      value: fmtNum(stats.walletTotals.usdt),
      sub: `IDR ${fmtIdr(stats.walletTotals.idr)}`,
      icon: Wallet,
      color: "green",
    },
    {
      label: "Trade Selesai",
      value: fmtNum(settledTrades),
      sub: `${stats.trades.pending} pending`,
      icon: TrendingUp,
      color: "blue",
    },
    {
      label: "Trade Pending",
      value: fmtNum(stats.trades.pending),
      sub: "Menunggu resolve",
      icon: Clock,
      color: "yellow",
    },
    {
      label: "Net Flow IDR Hari Ini",
      value: fmtIdr(todayDeposits - todayWithdrawals),
      sub: "Deposit IDR completed dikurangi withdrawal IDR completed",
      icon: DollarSign,
      color: "green",
    },
    {
      label: "Net Flow IDR Bulan Ini",
      value: fmtIdr(monthlyDeposits - monthlyWithdrawals),
      sub: "Deposit dan withdrawal IDR completed bulan berjalan (WIB)",
      icon: BarChart3,
      color: "green",
    },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Ringkasan Dashboard</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Statistik transaksi, pengguna, dan saldo berdasarkan database aktual.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {lastUpdated
              ? "Diperbarui " + lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB"
              : "Belum diperbarui"}
          </span>
          <button
            type="button"
            onClick={() => void fetchStats()}
            disabled={refreshing}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            {refreshing ? "Memuat..." : "Refresh"}
          </button>
        </div>
      </section>
      <section aria-label="Total transaksi disetujui" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-muted-foreground">Total Deposit Disetujui</p>
            <ArrowDownToLine className="h-4 w-4 shrink-0 text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-foreground">{fmtIdr(stats.deposits.totalAmount)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {fmtNum(stats.deposits.count)} transaksi selesai
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-muted-foreground">Total Withdrawal Disetujui</p>
            <ArrowUpFromLine className="h-4 w-4 shrink-0 text-amber-400" />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {stats.withdrawals.byAsset.length > 0 ? stats.withdrawals.byAsset.map((item) => (
              <span
                key={item.asset || "unknown"}
                className="rounded-lg border border-border bg-background/60 px-2 py-1 text-xs font-semibold tabular-nums text-foreground"
              >
                {fmtAssetAmount(item.amount, item.asset)}
                <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                  · {fmtNum(item.count)} trx
                </span>
              </span>
            )) : (
              <span className="text-sm text-muted-foreground">Belum ada withdrawal yang disetujui</span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {fmtNum(stats.withdrawals.count)} transaksi selesai · total seluruh aset, ditampilkan terpisah
          </p>
        </div>
      </section>
      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-xs text-amber-200">{loadError} Data terakhir tetap ditampilkan.</p>
          <button
            onClick={() => void fetchStats()}
            className="shrink-0 rounded-lg border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/10"
          >
            Muat ulang statistik
          </button>
        </div>
      )}
      {/* Section A: KPI Grid */}
      <section aria-label="Statistik">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {kpis.map((kpi, i) => (
            <KpiCard key={i} w={kpi} />
          ))}
        </div>
      </section>

      {/* Section B: Pending Approval */}
      <section aria-label="Pending approval">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <PendingCard
            icon={Wallet}
            title="Deposit Pending"
            count={stats.deposits.pending}
            color="amber"
            onClick={onNavigateToApprovals}
          />
          <PendingCard
            icon={Clock}
            title="Withdraw Pending"
            count={stats.withdrawals.pending}
            color="amber"
            onClick={onNavigateToApprovals}
          />
          <PendingCard
            icon={TrendingUp}
            title="Trade Pending"
            count={stats.trades.pending}
            color="orange"
            onClick={onNavigateToTrades}
          />
        </div>
      </section>

      {/* Section C: 7-Day Volume Chart */}
      <section aria-label="Volume chart">
        <VolumeChart series={stats.series} />
      </section>

      {/* Section D: Wallet Totals */}
      <section aria-label="Wallet totals">
        <WalletBreakdown totals={stats.walletTotals} />
      </section>
    </div>
  );
}