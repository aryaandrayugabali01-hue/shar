"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Building2,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
} from "lucide-react";
import { adminApi, type AdminAccountItem } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WALLET_ASSETS } from "@/lib/types";
import { cn, toFixedSafe, toLocaleSafe, toNumberSafe } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AccountsList() {
  const [accounts, setAccounts] = useState<AdminAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const fetchAccounts = useCallback(async () => {
    setError("");
    try {
      const data = await adminApi.getAccounts();
      setAccounts(Array.isArray(data) ? data : []);
    } catch (cause) {
      setAccounts([]);
      setError(cause instanceof Error ? cause.message : "Gagal memuat rekening.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const filtered = accounts.filter((a) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      a.phone.toLowerCase().includes(q) ||
      a.bank?.toLowerCase().includes(q) ||
      a.accountNumber?.toLowerCase().includes(q) ||
      a.accountName?.toLowerCase().includes(q)
    );
  });

  const totalBound = filtered.length;
  const verifiedCount = filtered.filter((a) => a.isVerified).length;
  const unverifiedCount = totalBound - verifiedCount;

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
          <p className="text-[10px] text-muted-foreground font-medium">Total Terikat</p>
          <p className="text-xl font-bold text-foreground tabular-nums">{totalBound}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
          <p className="text-[10px] text-muted-foreground font-medium">Terverifikasi</p>
          <p className="text-xl font-bold text-emerald-400 tabular-nums">{verifiedCount}</p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-[10px] text-muted-foreground font-medium">Belum Verify</p>
          <p className="text-xl font-bold text-amber-400 tabular-nums">{unverifiedCount}</p>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Cari phone, bank, no rekening..."
          className="pl-9 h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-red-300">Data rekening gagal dimuat</p>
          <p className="max-w-md text-xs text-muted-foreground">{error}</p>
          <button type="button" onClick={() => void fetchAccounts()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-accent">
            <RefreshCw className="h-3.5 w-3.5" />
            Coba lagi
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Building2 className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">Tidak ada rekening ditemukan</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((acc) => (
            <div
              key={acc.id}
              className="rounded-xl border border-border bg-card p-4 space-y-3"
            >
              {/* Phone + status */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">{acc.phone}</span>
                {acc.isVerified ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
              </div>

              {/* Bank info */}
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bank</span>
                  <span className="text-foreground font-medium">{acc.bank || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">No. Rekening</span>
                  <span className="text-foreground font-mono">{acc.accountNumber || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Atas Nama</span>
                  <span className="text-foreground font-medium truncate ml-2 max-w-[140px]">{acc.accountName || "—"}</span>
                </div>
              </div>

              {/* Wallet balances */}
              {acc.wallet && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border">
                  {WALLET_ASSETS.map((a) => {
                    // CRITICAL FIX: use toNumberSafe — `|| 0` doesn't convert string/Decimal
                    const val = toNumberSafe(acc.wallet?.[a.key as keyof typeof acc.wallet]);
                    if (val === 0) return null;
                    const balanceText = a.key === "idr"
                      ? toLocaleSafe(val, "id-ID", { maximumFractionDigits: 0 })
                      : toFixedSafe(val, a.balanceDecimals);
                    return (
                      <span
                        key={a.key}
                        className="text-[10px] tabular-nums text-muted-foreground bg-background/50 px-1.5 py-0.5 rounded"
                      >
                        {a.icon} {balanceText}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-muted-foreground text-center">
        Menampilkan {filtered.length} rekening
      </p>
    </div>
  );
}