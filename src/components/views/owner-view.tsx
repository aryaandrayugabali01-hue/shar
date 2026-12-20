"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  LogOut,
  LockKeyhole,
  ShieldCheck,
  Clock3,
} from "lucide-react";

type ActivityType = "all" | "deposit" | "withdraw";

async function fetchOwner(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    return await fetch(url, { ...init, headers, signal: controller.signal });
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new Error("Server Owner tidak merespons dalam batas waktu. Periksa koneksi lalu coba lagi.");
    }
    throw cause;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function readOwnerJson<T>(response: Response, context: string): Promise<T> {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const raw = await response.text();

  if (!contentType.includes("application/json") && !contentType.includes("+json")) {
    const status = response.status;
    if (status >= 500) {
      throw new Error(`${context}: server mengembalikan HTTP ${status}. ID pemeriksaan: ${response.headers.get("x-request-id") || "tidak tersedia"}.`);
    }
    if (status === 404) {
      throw new Error(`${context}: endpoint tidak ditemukan (HTTP 404).`);
    }
    throw new Error(`${context}: server mengirim respons non-JSON (HTTP ${status}).`);
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`${context}: format JSON dari server tidak valid (HTTP ${response.status}).`);
  }
}

type OwnerActivityItem = {
  id: string;
  type: "deposit" | "withdraw";
  amount: number;
  status: string;
  asset: string | null;
  bank: string | null;
  accountNumber: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  userPhone: string | null;
};

type OwnerActivityData = {
  items: OwnerActivityItem[];
  total: number;
  limit: number;
  offset: number;
  summary: {
    deposits: { count: number; amount: number };
    withdrawals: {
      count: number;
      byAsset: Array<{ asset: string; amount: number; count: number }>;
    };
  };
};

function formatAmount(item: OwnerActivityItem): string {
  const currency = (item.asset || (item.type === "deposit" ? "IDR" : "ASET TIDAK DIKETAHUI")).toUpperCase();
  const amount = Number(item.amount || 0);
  if (currency === "IDR") {
    return "Rp" + amount.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  }
  return amount.toLocaleString("id-ID", { maximumFractionDigits: 8 }) + " " + currency;
}

function formatAssetTotal(amount: number, asset: string): string {
  const normalized = asset.toLowerCase();
  const formatted = Number(amount || 0).toLocaleString("id-ID", {
    maximumFractionDigits: normalized === "idr" ? 0 : 8,
  });
  return normalized === "idr" ? "Rp" + formatted : formatted + " " + asset.toUpperCase();
}

function formatDate(value: string | null): string {
  if (!value) return "Belum tercatat";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Belum tercatat";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function SummaryCard({
  title,
  count,
  description,
  kind,
}: {
  title: string;
  count: number;
  description: string;
  kind: "deposit" | "withdraw";
}) {
  const Icon = kind === "deposit" ? ArrowDownToLine : ArrowUpFromLine;
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <p className="text-xs font-medium">{title}</p>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums text-foreground">
        {count.toLocaleString("id-ID")}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </section>
  );
}

export function OwnerView() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [filter, setFilter] = useState<ActivityType>("all");
  const [offset, setOffset] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [dateFromInput, setDateFromInput] = useState("");
  const [dateToInput, setDateToInput] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activity, setActivity] = useState<OwnerActivityData | null>(null);
  const [error, setError] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        type: filter,
        limit: "50",
        offset: String(offset),
      });
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      if (search) params.set("search", search);
      const response = await fetchOwner(
        "/api/owner/activity?" + params.toString(),
        { credentials: "include", cache: "no-store" },
        20000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setActivity(null);
        return;
      }
      const body = await readOwnerJson<{
        ok?: boolean;
        data?: OwnerActivityData;
        error?: string;
        requestId?: string;
      }>(response, "Memuat aktivitas Owner");
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error || "Aktivitas belum dapat dimuat.");
      }
      setActivity(body.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat aktivitas Owner.");
    } finally {
      setLoading(false);
    }
  }, [filter, offset, dateFrom, dateTo, search]);

  useEffect(() => {
    let active = true;
    fetchOwner("/api/owner/login", {
      credentials: "include",
      cache: "no-store",
    }, 10000)
      .then(async (response) => {
        if (!active) return;
        if (response.ok) {
          setAuthenticated(true);
        } else if (response.status !== 401) {
          const body = await readOwnerJson<{ error?: string }>(response, "Memeriksa sesi Owner");
          setError(body.error || "Sesi Owner belum dapat diperiksa.");
        }
      })
      .catch(() => {
        if (active) setError("Koneksi ke server belum tersedia.");
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authenticated) void loadActivity();
  }, [authenticated, loadActivity]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoggingIn(true);
    setError("");
    try {
      const response = await fetchOwner("/api/owner/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      }, 15000);
      const body = await readOwnerJson<{ ok?: boolean; error?: string }>(response, "Login Owner");
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Login Owner gagal.");
      }
      setPassword("");
      setAuthenticated(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Login Owner gagal.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetchOwner("/api/owner/logout", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    }).catch(() => undefined);
    setAuthenticated(false);
    setActivity(null);
    setPassword("");
    setUsername("");
    setError("");
  };

  const summary = activity?.summary;
  const withdrawalNominals = (summary?.withdrawals.byAsset || [])
    .map((item) => formatAssetTotal(item.amount, item.asset))
    .join(" · ");
  const withdrawalDescription = withdrawalNominals
    ? "Total nominal: " + withdrawalNominals
    : "Belum ada withdrawal yang disetujui";

  if (checkingSession) {
    return (
      <main className="min-h-screen bg-background text-foreground grid place-items-center p-6">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Memeriksa sesi Owner...
        </div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-xl">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-500/10">
            <LockKeyhole className="h-7 w-7 text-emerald-400" />
          </div>
          <h1 className="text-center text-xl font-bold">Owner Activity</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            Area khusus pemilik untuk memantau transaksi yang telah disetujui admin.
          </p>
          <form onSubmit={handleLogin} className="mt-6 space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Username Owner</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                required
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-emerald-500"
                placeholder="Masukkan username Owner"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Password</span>
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                required
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-emerald-500"
                placeholder="Masukkan password Owner"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loggingIn}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loggingIn ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
              Masuk sebagai Owner
            </button>
          </form>
          <a href="/?admin" className="mt-5 block text-center text-xs text-muted-foreground hover:text-foreground">
            Kembali ke Admin
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground pb-10">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold">Owner Activity</h1>
              <p className="text-[11px] text-muted-foreground">Monitoring persetujuan deposit & withdrawal</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => void loadActivity()}
              disabled={loading}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-50"
              aria-label="Muat ulang aktivitas"
            >
              <RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />
            </button>
            <button
              onClick={() => void handleLogout()}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SummaryCard
            title="Deposit disetujui"
            count={summary?.deposits.count || 0}
            description={"Total nominal: Rp" + Number(summary?.deposits.amount || 0).toLocaleString("id-ID", { maximumFractionDigits: 0 })}
            kind="deposit"
          />
          <SummaryCard
            title="Withdrawal disetujui"
            count={summary?.withdrawals.count || 0}
            description={withdrawalDescription}
            kind="withdraw"
          />
        </div>

        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Aktivitas yang telah disetujui</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Hanya transaksi berstatus completed. Data rekening ditampilkan secara tersamarkan.
              </p>
            </div>
            <div className="flex rounded-lg border border-border bg-background p-1">
              {([
                ["all", "Semua"],
                ["deposit", "Deposit"],
                ["withdraw", "Withdrawal"],
              ] as [ActivityType, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => {
                    setOffset(0);
                    setFilter(value);
                  }}
                  className={
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors " +
                    (filter === value ? "bg-emerald-600 text-white" : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_170px_170px_auto_auto]">
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Cari transaksi</span>
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    setOffset(0);
                    setSearch(searchInput.trim());
                    setDateFrom(dateFromInput);
                    setDateTo(dateToInput);
                  }
                }}
                maxLength={100}
                placeholder="ID, nomor HP, bank, rekening"
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Dari tanggal</span>
              <input
                type="date"
                value={dateFromInput}
                onChange={(event) => setDateFromInput(event.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Sampai tanggal</span>
              <input
                type="date"
                value={dateToInput}
                onChange={(event) => setDateToInput(event.target.value)}
                min={dateFromInput || undefined}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs outline-none focus:border-emerald-500"
              />
            </label>
            <button
              onClick={() => {
                setOffset(0);
                setSearch(searchInput.trim());
                setDateFrom(dateFromInput);
                setDateTo(dateToInput);
              }}
              disabled={loading}
              className="mt-auto h-10 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white disabled:opacity-50"
            >
              Terapkan
            </button>
            <button
              onClick={() => {
                setOffset(0);
                setSearchInput("");
                setDateFromInput("");
                setDateToInput("");
                setSearch("");
                setDateFrom("");
                setDateTo("");
              }}
              disabled={loading}
              className="mt-auto h-10 rounded-lg border border-border px-4 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              Reset
            </button>
          </div>

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Memuat aktivitas...
            </div>
          ) : activity && activity.items.length > 0 ? (
            <>
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="px-3 py-3 font-medium">Jenis</th>
                      <th className="px-3 py-3 font-medium">Nominal</th>
                      <th className="px-3 py-3 font-medium">Pengguna</th>
                      <th className="px-3 py-3 font-medium">Disetujui oleh</th>
                      <th className="px-3 py-3 font-medium">Waktu persetujuan</th>
                      <th className="px-3 py-3 font-medium">Rekening</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activity.items.map((item) => (
                      <tr key={item.id} className="hover:bg-background/50">
                        <td className="px-3 py-3">
                          <span className={"inline-flex rounded-full px-2 py-1 font-semibold " +
                            (item.type === "deposit" ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-300")}>
                            {item.type === "deposit" ? "Deposit" : "Withdrawal"}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums">{formatAmount(item)}</td>
                        <td className="px-3 py-3">{item.userPhone || "—"}</td>
                        <td className="px-3 py-3">{item.reviewedBy || "Admin"}</td>
                        <td className="px-3 py-3">{formatDate(item.reviewedAt)}</td>
                        <td className="px-3 py-3">{item.bank || "—"} {item.accountNumber || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 space-y-3 md:hidden">
                {activity.items.map((item) => (
                  <article key={item.id} className="rounded-xl border border-border bg-background p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={"rounded-full px-2 py-1 text-[10px] font-semibold " +
                        (item.type === "deposit" ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-300")}>
                        {item.type === "deposit" ? "Deposit disetujui" : "Withdrawal disetujui"}
                      </span>
                      <span className="text-sm font-bold tabular-nums">{formatAmount(item)}</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-muted-foreground">Pengguna</p>
                        <p className="mt-1 font-medium">{item.userPhone || "—"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Disetujui oleh</p>
                        <p className="mt-1 font-medium">{item.reviewedBy || "Admin"}</p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-muted-foreground">Waktu persetujuan</p>
                        <p className="mt-1 flex items-center gap-1.5 font-medium">
                          <Clock3 className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatDate(item.reviewedAt)}
                        </p>
                      </div>
                      {(item.bank || item.accountNumber) && (
                        <div className="col-span-2">
                          <p className="text-muted-foreground">Rekening</p>
                          <p className="mt-1 font-medium">{item.bank || "—"} {item.accountNumber || ""}</p>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-muted-foreground">
                  Menampilkan {offset + 1}–{Math.min(offset + activity.items.length, activity.total)} dari {activity.total} transaksi
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setOffset((value) => Math.max(0, value - 50))}
                    disabled={offset === 0 || loading}
                    className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <button
                    onClick={() => setOffset((value) => value + 50)}
                    disabled={offset + activity.items.length >= activity.total || loading}
                    className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            </>
          ) : error ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-red-300">Aktivitas belum dapat dimuat</p>
              <p className="mt-1 text-xs text-muted-foreground">{error}</p>
              <button
                onClick={() => void loadActivity()}
                className="mt-4 rounded-lg border border-border px-4 py-2 text-xs font-medium hover:bg-background"
              >
                Coba lagi
              </button>
            </div>
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium">Belum ada transaksi yang disetujui</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Aktivitas deposit dan withdrawal akan muncul setelah admin menyetujui transaksi.
              </p>
            </div>
          )}
        </section>
        <a href="/?admin" className="block text-center text-xs text-muted-foreground hover:text-foreground">
          Kembali ke Admin Panel
        </a>
      </div>
    </main>
  );
}
