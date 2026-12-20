"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Snowflake,
  ChevronDown,
  ChevronUp,
  User as UserIcon,
  RefreshCw,
} from "lucide-react";
import { adminApi, type AdminAccountItem } from "@/lib/api-client";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableCell,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WALLET_ASSETS } from "@/lib/types";
import { cn, toFixedSafe, toLocaleSafe, toNumberSafe } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type FilterKey = "all" | "verified" | "unverified" | "frozen" | "hasBalance" | "hasTrade";
type SortKey = "newest" | "balanceDesc" | "profitDesc";

/* ------------------------------------------------------------------ */
/*  Status badge                                                       */
/* ------------------------------------------------------------------ */

function StatusBadge({ isVerified, isFrozen }: { isVerified: boolean; isFrozen: boolean }) {
  if (isFrozen) {
    return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-[10px]">Suspend</Badge>;
  }
  if (isVerified) {
    return <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">Verified</Badge>;
  }
  return <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px]">Unverified</Badge>;
}

/* ------------------------------------------------------------------ */
/*  User Detail Panel (right side / sheet)                             */
/* ------------------------------------------------------------------ */

interface UserDetailPanelProps {
  user: AdminAccountItem | null;
  open: boolean;
  onClose: () => void;
  onFreeze: (userId: string, freeze: boolean) => void;
  onSetBalance: (userId: string, usdt: number) => void;
}

function UserDetailPanel({ user, open, onClose, onFreeze, onSetBalance }: UserDetailPanelProps) {
  const [balanceVal, setBalanceVal] = useState("");
  const [editing, setEditing] = useState(false);
  const [freezeLoading, setFreezeLoading] = useState(false);
  const [balanceLoading, setBalanceLoading] = useState(false);

  useEffect(() => {
    if (user?.wallet) {
      // CRITICAL FIX: user.wallet.usdt may be string/Decimal — use toNumberSafe then toString
      setBalanceVal(String(toNumberSafe(user.wallet.usdt)));
    } else {
      setBalanceVal("0");
    }
    setEditing(false);
  }, [user]);

  if (!user) return null;

  const handleFreeze = async () => {
    setFreezeLoading(true);
    try {
      await onFreeze(user.id, !user.isFrozen);
      toast.success(user.isFrozen ? "User dibuka" : "User dibekukan");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal");
    } finally {
      setFreezeLoading(false);
    }
  };

  const handleSaveBalance = async () => {
    const val = parseFloat(balanceVal);
    if (isNaN(val)) return;
    setBalanceLoading(true);
    try {
      await onSetBalance(user.id, val);
      toast.success(`USDT diubah ke ${val}`);
      setEditing(false);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal");
    } finally {
      setBalanceLoading(false);
    }
  };

  const initial = user.phone ? user.phone.charAt(0) : "?";

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto p-0">
        <SheetHeader className="p-4 pb-0">
          <SheetTitle className="text-sm">Detail User</SheetTitle>
        </SheetHeader>
        <div className="p-4 space-y-4">
          {/* Avatar + basic info */}
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-full bg-emerald-500/15 flex items-center justify-center border-2 border-emerald-500/30 shrink-0">
              <span className="text-xl font-bold text-emerald-400">{initial}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-foreground truncate">{user.phone}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <StatusBadge isVerified={user.isVerified} isFrozen={user.isFrozen} />
                <span className="text-[10px] text-muted-foreground">{user.id.slice(0, 8)}…</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Bergabung {new Date(user.createdAt).toLocaleDateString("id-ID")}
              </p>
            </div>
          </div>

          {/* Wallet balances */}
          <div className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs font-semibold text-foreground mb-2">Saldo Wallet</p>
            <div className="grid grid-cols-2 gap-2">
              {WALLET_ASSETS.map((a) => {
                // CRITICAL FIX: use toNumberSafe — `|| 0` doesn't convert string/Decimal
                const val = toNumberSafe(user.wallet?.[a.key as keyof typeof user.wallet]);
                const balanceText = a.key === "idr"
                  ? toLocaleSafe(val, "id-ID", { maximumFractionDigits: 0 })
                  : toFixedSafe(val, a.balanceDecimals);
                return (
                  <div key={a.key} className="rounded-lg bg-background/50 border border-border p-2">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-muted-foreground">{a.icon}</span>
                      <span className="text-[10px] text-muted-foreground">{a.label}</span>
                    </div>
                    <p className="text-sm font-bold text-foreground tabular-nums">
                      {balanceText}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bank info */}
          {user.bank && (
            <div className="rounded-xl border border-border bg-card p-3">
              <p className="text-xs font-semibold text-foreground mb-2">Info Rekening</p>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bank</span>
                  <span className="text-foreground font-medium">{user.bank}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">No. Rekening</span>
                  <span className="text-foreground font-mono font-medium">{user.accountNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Atas Nama</span>
                  <span className="text-foreground font-medium">{user.accountName}</span>
                </div>
              </div>
            </div>
          )}

          {/* Transaction count */}
          <div className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs font-semibold text-foreground mb-1">Total Transaksi</p>
            <p className="text-lg font-bold text-foreground tabular-nums">{user.transactionCount}</p>
          </div>

          {/* Quick actions */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Aksi Cepat</p>

            {/* Set USDT Balance */}
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground w-16 shrink-0">USDT</label>
              {editing ? (
                <div className="flex items-center gap-1.5 flex-1">
                  <Input
                    type="number"
                    step="0.01"
                    className="h-8 text-xs flex-1"
                    value={balanceVal}
                    onChange={(e) => setBalanceVal(e.target.value)}
                  />
                  <Button size="sm" className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSaveBalance} disabled={balanceLoading}>
                    Simpan
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setEditing(false)}>
                    Batal
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 flex-1">
                  <Input
                    type="text"
                    className="h-8 text-xs flex-1"
                    value={toLocaleSafe(user.wallet?.usdt, "id-ID", { maximumFractionDigits: 2 })}
                    readOnly
                  />
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                </div>
              )}
            </div>

            {/* Freeze / Unfreeze */}
            <Button
              variant={user.isFrozen ? "default" : "destructive"}
              size="sm"
              className={cn(
                "w-full text-xs",
                !user.isFrozen && "bg-red-600 hover:bg-red-700"
              )}
              onClick={handleFreeze}
              disabled={freezeLoading}
            >
              <Snowflake className="h-3.5 w-3.5 mr-1.5" />
              {user.isFrozen ? "Buka Akun (Unfreeze)" : "Bekukan Akun (Freeze)"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/*  Main AdminUsers component                                          */
/* ------------------------------------------------------------------ */

export function AdminUsers() {
  const [users, setUsers] = useState<AdminAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [selectedUser, setSelectedUser] = useState<AdminAccountItem | null>(null);

  const fetchUsers = useCallback(async () => {
    setError("");
    try {
      const data = await adminApi.getUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (cause) {
      setUsers([]);
      setError(cause instanceof Error ? cause.message : "Gagal memuat daftar user.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  /* Filter & sort */
  const filtered = users
    .filter((u) => {
      const q = search.toLowerCase().trim();
      if (q && !u.id.toLowerCase().includes(q) && !u.phone.toLowerCase().includes(q)) return false;

      switch (filter) {
        case "verified": return u.isVerified && !u.isFrozen;
        case "unverified": return !u.isVerified;
        case "frozen": return u.isFrozen;
        case "hasBalance": return (u.wallet?.usdt || 0) > 0 || (u.wallet?.idr || 0) > 0;
        case "hasTrade": return u.transactionCount > 0;
        default: return true;
      }
    })
    .sort((a, b) => {
      switch (sort) {
        case "balanceDesc": return ((b.wallet?.usdt || 0) + (b.wallet?.idr || 0) / 15000) - ((a.wallet?.usdt || 0) + (a.wallet?.idr || 0) / 15000);
        case "profitDesc": return b.transactionCount - a.transactionCount;
        default: return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

  const handleFreeze = async (userId: string, freeze: boolean) => {
    await adminApi.freezeUser(userId, freeze);
    await fetchUsers();
    if (selectedUser?.id === userId) {
      setSelectedUser((prev) => prev ? { ...prev, isFrozen: freeze } : null);
    }
  };

  const handleSetBalance = async (userId: string, usdt: number) => {
    await adminApi.setUserBalance(userId, usdt);
    await fetchUsers();
    if (selectedUser?.id === userId) {
      setSelectedUser((prev) =>
        prev ? { ...prev, wallet: { ...prev.wallet, usdt } as NonNullable<typeof prev.wallet> } : null
      );
    }
  };

  const filterBtns: { key: FilterKey; label: string }[] = [
    { key: "all", label: "Semua" },
    { key: "verified", label: "Verified" },
    { key: "unverified", label: "Unverified" },
    { key: "frozen", label: "Suspend" },
    { key: "hasBalance", label: "Saldo > 0" },
  ];

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Cari UID, nomor HP..."
          className="pl-9 h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 bg-card rounded-lg p-1 border border-border">
          {filterBtns.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                filter === f.key
                  ? "bg-emerald-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Sort */}
        <div className="relative ml-auto">
          <select
            className="h-8 rounded-md border border-border bg-card px-2 text-xs pr-6 text-foreground appearance-none cursor-pointer"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="newest">Terbaru</option>
            <option value="balanceDesc">Saldo Terbesar</option>
            <option value="profitDesc">Transaksi Terbanyak</option>
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-red-300">Daftar user gagal dimuat</p>
          <p className="max-w-md text-xs text-muted-foreground">{error}</p>
          <button type="button" onClick={() => void fetchUsers()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-accent">
            <RefreshCw className="h-3.5 w-3.5" />
            Coba lagi
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <UserIcon className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">Tidak ada user ditemukan</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block rounded-xl border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-card/50 hover:bg-card/50">
                  <TableHead className="text-[11px]">UID</TableHead>
                  <TableHead className="text-[11px]">Phone</TableHead>
                  <TableHead className="text-[11px]">Status</TableHead>
                  <TableHead className="text-[11px]">Saldo</TableHead>
                  <TableHead className="text-[11px]">Bank</TableHead>
                  <TableHead className="text-[11px] text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow
                    key={u.id}
                    className={cn(
                      "cursor-pointer",
                      selectedUser?.id === u.id && "bg-emerald-500/5"
                    )}
                    onClick={() => setSelectedUser(u)}
                  >
                    <TableCell className="font-mono text-[11px] text-muted-foreground max-w-[80px] truncate">
                      {u.id.slice(0, 8)}…
                    </TableCell>
                    <TableCell className="text-sm font-medium">{u.phone}</TableCell>
                    <TableCell>
                      <StatusBadge isVerified={u.isVerified} isFrozen={u.isFrozen} />
                    </TableCell>
                    <TableCell>
                      <div className="text-xs tabular-nums">
                        <span className="text-emerald-400">{toFixedSafe(u.wallet?.usdt, 2)} USDT</span>
                        <span className="text-muted-foreground mx-1">•</span>
                        <span className="text-muted-foreground">{toLocaleSafe(u.wallet?.idr, "id-ID")} IDR</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {u.bank || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant={u.isFrozen ? "default" : "destructive"}
                          className={cn("h-7 text-[10px] px-2", !u.isFrozen && "bg-red-600 hover:bg-red-700")}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFreeze(u.id, !u.isFrozen);
                          }}
                        >
                          {u.isFrozen ? "Unfreeze" : "Freeze"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-2">
            {filtered.map((u) => (
              <button
                key={u.id}
                className="w-full text-left rounded-xl border border-border bg-card p-3 transition-colors hover:bg-accent/30"
                onClick={() => setSelectedUser(u)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-semibold text-foreground">{u.phone}</span>
                  <StatusBadge isVerified={u.isVerified} isFrozen={u.isFrozen} />
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">{toFixedSafe(u.wallet?.usdt, 2)} USDT</span>
                  <span>•</span>
                  <span>{toLocaleSafe(u.wallet?.idr, "id-ID")} IDR</span>
                  <span>•</span>
                  <span>{u.bank || "—"}</span>
                </div>
              </button>
            ))}
          </div>

          <p className="text-[10px] text-muted-foreground text-center">
            Menampilkan {filtered.length} dari {users.length} user
          </p>
        </>
      )}

      {/* Detail panel (sheet for all screens) */}
      <UserDetailPanel
        user={selectedUser}
        open={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        onFreeze={handleFreeze}
        onSetBalance={handleSetBalance}
      />
    </div>
  );
}