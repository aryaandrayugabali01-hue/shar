"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Home,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ReceiptText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type ActivityType = "all" | "deposit" | "withdraw";
type OwnerTab = "home" | "transactions" | "admins" | "system";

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
  proofAvailable: boolean;
  userIp: string | null;
  userCity: string | null;
  userRegion: string | null;
  userCountry: string | null;
  reviewerIp: string | null;
  reviewerCity: string | null;
  reviewerRegion: string | null;
  reviewerCountry: string | null;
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

type OwnerAuditItem = {
  id: string;
  adminName: string;
  action: string;
  targetType: string | null;
  targetTxId: string | null;
  targetUserId: string | null;
  amount: number | null;
  asset: string | null;
  detail: string | null;
  ipAddress: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  location: string;
  createdAt: string;
};

type OwnerAdminSlot = {
  id: string;
  label: string;
  configured: boolean;
  configurationState: "ready" | "incomplete" | "missing";
};

type OwnerAccessLog = {
  id: string;
  role: "Admin" | "User";
  account: string | null;
  ipAddress: string;
  city: string | null;
  region: string | null;
  country: string | null;
  location: string;
  timezone: string | null;
  createdAt: string;
};

type OwnerProof = { url: string; title: string };

const OWNER_NAV = [
  { key: "home", label: "Home", icon: Home },
  { key: "transactions", label: "Transaksi", icon: ReceiptText },
  { key: "admins", label: "Kelola Admin", icon: Users },
  { key: "system", label: "Kontrol Sistem", icon: Settings },
] as const;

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
    if (status === 404) throw new Error(`${context}: endpoint tidak ditemukan (HTTP 404).`);
    throw new Error(`${context}: server mengirim respons non-JSON (HTTP ${status}).`);
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`${context}: format JSON dari server tidak valid (HTTP ${response.status}).`);
  }
}

function formatAmount(item: OwnerActivityItem): string {
  const currency = (item.asset || (item.type === "deposit" ? "IDR" : "ASET TIDAK DIKETAHUI")).toUpperCase();
  const amount = Number(item.amount || 0);
  if (currency === "IDR") return "Rp" + amount.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  return amount.toLocaleString("id-ID", { maximumFractionDigits: 8 }) + " " + currency;
}

function formatAssetTotal(amount: number, asset: string): string {
  const formatted = Number(amount || 0).toLocaleString("id-ID", {
    maximumFractionDigits: asset.toLowerCase() === "idr" ? 0 : 8,
  });
  return asset.toLowerCase() === "idr" ? "Rp" + formatted : formatted + " " + asset.toUpperCase();
}

function formatDate(value: string | null | undefined): string {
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

function formatLocation(city: string | null, region: string | null, country: string | null): string {
  const parts = [city, region, country].filter((value): value is string => Boolean(value));
  return parts.length ? parts.join(", ") : "Belum tercatat";
}

function safeProofUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <p className="text-xs font-medium">{title}</p>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </section>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
      <ClipboardList className="mx-auto h-6 w-6 text-muted-foreground" />
      <p className="mt-3 text-sm font-medium">{message}</p>
    </div>
  );
}

export function OwnerView() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [activeTab, setActiveTab] = useState<OwnerTab>("home");

  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<ActivityType>("all");
  const [offset, setOffset] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [dateFromInput, setDateFromInput] = useState("");
  const [dateToInput, setDateToInput] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activity, setActivity] = useState<OwnerActivityData | null>(null);
  const [activityError, setActivityError] = useState("");

  const [auditItems, setAuditItems] = useState<OwnerAuditItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");

  const [adminSlots, setAdminSlots] = useState<OwnerAdminSlot[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [adminsError, setAdminsError] = useState("");

  const [accessItems, setAccessItems] = useState<OwnerAccessLog[]>([]);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState("");

  const [controlPaused, setControlPaused] = useState<boolean | null>(null);
  const [controlLoading, setControlLoading] = useState(false);
  const [controlSaving, setControlSaving] = useState(false);
  const [controlReason, setControlReason] = useState("");
  const [controlError, setControlError] = useState("");
  const [controlMessage, setControlMessage] = useState("");
  const [proof, setProof] = useState<OwnerProof | null>(null);
  const [proofLoadingId, setProofLoadingId] = useState<string | null>(null);
  const [proofError, setProofError] = useState("");
  const [logoutError, setLogoutError] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setActivityError("");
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
      }>(response, "Memuat aktivitas Owner");
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error || "Aktivitas belum dapat dimuat.");
      }
      setActivity(body.data);
    } catch (cause) {
      setActivityError(cause instanceof Error ? cause.message : "Gagal memuat aktivitas Owner.");
    } finally {
      setLoading(false);
    }
  }, [filter, offset, dateFrom, dateTo, search]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError("");
    try {
      const response = await fetchOwner(
        "/api/owner/audit?limit=100&offset=0",
        { credentials: "include", cache: "no-store" },
        15000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setAuditItems([]);
        return;
      }
      const body = await readOwnerJson<{
        ok?: boolean;
        data?: { items: OwnerAuditItem[]; total: number };
        error?: string;
      }>(response, "Memuat audit Owner");
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error || "Audit belum dapat dimuat.");
      }
      setAuditItems(body.data.items);
    } catch (cause) {
      setAuditError(cause instanceof Error ? cause.message : "Gagal memuat audit.");
    } finally {
      setAuditLoading(false);
    }
  }, []);

  const loadAdmins = useCallback(async () => {
    setAdminsLoading(true);
    setAdminsError("");
    try {
      const response = await fetchOwner(
        "/api/owner/admins",
        { credentials: "include", cache: "no-store" },
        12000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setAdminSlots([]);
        return;
      }
      const body = await readOwnerJson<{
        ok?: boolean;
        data?: { slots: OwnerAdminSlot[] };
        error?: string;
      }>(response, "Memeriksa konfigurasi Admin");
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error || "Konfigurasi Admin belum dapat diperiksa.");
      }
      setAdminSlots(body.data.slots);
    } catch (cause) {
      setAdminsError(cause instanceof Error ? cause.message : "Gagal memeriksa konfigurasi Admin.");
    } finally {
      setAdminsLoading(false);
    }
  }, []);

  const loadAccess = useCallback(async () => {
    setAccessLoading(true);
    setAccessError("");
    try {
      const response = await fetchOwner(
        "/api/owner/access",
        { credentials: "include", cache: "no-store" },
        15000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setAccessItems([]);
        return;
      }
      const body = await readOwnerJson<{ ok?: boolean; logs?: OwnerAccessLog[]; error?: string }>(
        response,
        "Memuat riwayat akses"
      );
      if (!response.ok || !body.ok || !Array.isArray(body.logs)) {
        throw new Error(body.error || "Riwayat akses belum dapat dimuat.");
      }
      setAccessItems(body.logs);
    } catch (cause) {
      setAccessError(cause instanceof Error ? cause.message : "Gagal memuat riwayat akses.");
    } finally {
      setAccessLoading(false);
    }
  }, []);

  const loadControl = useCallback(async () => {
    setControlLoading(true);
    setControlError("");
    try {
      const response = await fetchOwner(
        "/api/owner/control",
        { credentials: "include", cache: "no-store" },
        12000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setControlPaused(null);
        return;
      }
      const body = await readOwnerJson<{ ok?: boolean; paused?: boolean; error?: string }>(
        response,
        "Memeriksa status kontrol sistem"
      );
      if (!response.ok || !body.ok || typeof body.paused !== "boolean") {
        throw new Error(body.error || "Status kontrol sistem belum dapat dibaca.");
      }
      setControlPaused(body.paused);
    } catch (cause) {
      setControlError(cause instanceof Error ? cause.message : "Gagal memeriksa status kontrol sistem.");
    } finally {
      setControlLoading(false);
    }
  }, []);

  const handleSystemControl = async (nextPaused: boolean) => {
    const action = nextPaused ? "Pause" : "Resume";
    const confirmation = nextPaused
      ? "Jeda aplikasi melalui kontrol Owner?"
      : "Aktifkan kembali aplikasi melalui kontrol Owner?";
    if (!window.confirm(confirmation)) return;

    setControlSaving(true);
    setControlError("");
    setControlMessage("");
    try {
      const response = await fetchOwner("/api/owner/control", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused: nextPaused, reason: controlReason }),
      }, 15000);
      if (response.status === 401) {
        setAuthenticated(false);
        setControlPaused(null);
        return;
      }
      const body = await readOwnerJson<{ ok?: boolean; paused?: boolean; error?: string }>(
        response,
        action + " aplikasi"
      );
      if (!response.ok || !body.ok || typeof body.paused !== "boolean") {
        throw new Error(body.error || action + " aplikasi gagal.");
      }
      setControlPaused(body.paused);
      setControlReason("");
      setControlMessage(body.paused ? "Status Pause tersimpan." : "Status Resume tersimpan.");
      void loadAudit();
    } catch (cause) {
      setControlError(cause instanceof Error ? cause.message : action + " aplikasi gagal.");
    } finally {
      setControlSaving(false);
    }
  };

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
          setLogoutError(body.error || "Sesi Owner belum dapat diperiksa.");
        }
      })
      .catch(() => {
        if (active) setLogoutError("Koneksi ke server belum tersedia.");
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

  useEffect(() => {
    if (authenticated && activeTab === "home") {
      void loadAudit();
      void loadControl();
    }
    if (authenticated && activeTab === "admins") {
      void loadAdmins();
      void loadAccess();
    }
    if (authenticated && activeTab === "system") void loadControl();
  }, [authenticated, activeTab, loadAudit, loadAdmins, loadAccess, loadControl]);

  useEffect(() => {
    if (!proof) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProof(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [proof]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoggingIn(true);
    setLogoutError("");
    try {
      const response = await fetchOwner("/api/owner/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      }, 15000);
      const body = await readOwnerJson<{ ok?: boolean; error?: string }>(response, "Login Owner");
      if (!response.ok || !body.ok) throw new Error(body.error || "Login Owner gagal.");
      setPassword("");
      setAuthenticated(true);
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Login Owner gagal.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      const response = await fetchOwner("/api/owner/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Sesi Owner belum berhasil ditutup.");
      setAuthenticated(false);
      setActivity(null);
      setAuditItems([]);
      setAdminSlots([]);
      setAccessItems([]);
      setControlPaused(null);
      setControlReason("");
      setPassword("");
      setUsername("");
      setProof(null);
      setProofLoadingId(null);
      setProofError("");
      setLogoutError("");
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Logout Owner gagal.");
    }
  };

  const applyFilters = () => {
    setOffset(0);
    setSearch(searchInput.trim());
    setDateFrom(dateFromInput);
    setDateTo(dateToInput);
  };

  const resetFilters = () => {
    setOffset(0);
    setSearchInput("");
    setDateFromInput("");
    setDateToInput("");
    setSearch("");
    setDateFrom("");
    setDateTo("");
  };

  const openProof = async (item: OwnerActivityItem) => {
    if (!item.proofAvailable) return;
    setProofLoadingId(item.id);
    setProofError("");
    try {
      const response = await fetchOwner(
        "/api/owner/proof?id=" + encodeURIComponent(item.id),
        { credentials: "include", cache: "no-store" },
        15000
      );
      if (response.status === 401) {
        setAuthenticated(false);
        setProof(null);
        return;
      }
      const body = await readOwnerJson<{
        ok?: boolean;
        data?: { id: string; type: "deposit" | "withdraw"; proofUrl: string };
        error?: string;
      }>(response, "Memuat bukti transaksi");
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error || "Bukti transaksi belum dapat dimuat.");
      }
      const url = safeProofUrl(body.data.proofUrl);
      if (!url) throw new Error("URL bukti tidak memenuhi aturan host HTTPS yang diizinkan.");
      const typeLabel = body.data.type === "deposit" ? "deposit" : "withdrawal";
      setProof({ url, title: "Bukti " + typeLabel + " " + body.data.id });
    } catch (cause) {
      setProofError(cause instanceof Error ? cause.message : "Bukti transaksi gagal dimuat.");
    } finally {
      setProofLoadingId(null);
    }
  };

  const summary = activity?.summary;
  const withdrawalNominals = (summary?.withdrawals.byAsset || [])
    .map((item) => formatAssetTotal(item.amount, item.asset))
    .join(" · ");
  const withdrawalDescription = withdrawalNominals
    ? "Total nominal: " + withdrawalNominals
    : "Belum ada withdrawal yang disetujui";
  const totalApproved = (summary?.deposits.count || 0) + (summary?.withdrawals.count || 0);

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
          <h1 className="text-center text-xl font-bold">Owner Console</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            Area khusus pemilik untuk memantau aktivitas dan konfigurasi ShariaEarn++.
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
            {logoutError && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {logoutError}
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
    <main className="min-h-screen bg-background text-foreground pb-24 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-400">ShariaEarn++</p>
              <h1 className="truncate text-base font-bold">Owner Console</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => {
                if (activeTab === "home") { void loadActivity(); void loadAudit(); void loadControl(); }
                else if (activeTab === "transactions") void loadActivity();
                else if (activeTab === "admins") { void loadAdmins(); void loadAccess(); }
                else if (activeTab === "system") void loadControl();
              }}
              disabled={loading || auditLoading || adminsLoading || accessLoading || controlLoading || controlSaving}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-50"
              aria-label="Muat ulang halaman"
            >
              <RefreshCw className={"h-4 w-4 " + (loading || auditLoading || adminsLoading || accessLoading || controlLoading || controlSaving ? "animate-spin" : "")} />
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
        <nav className="mx-auto hidden max-w-6xl gap-1 px-4 pb-3 md:flex" aria-label="Navigasi Owner">
          {OWNER_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={active ? "page" : undefined}
                className={"flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors " +
                  (active ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border border-transparent text-muted-foreground hover:bg-card hover:text-foreground")}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {logoutError && (
          <div role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {logoutError}
          </div>
        )}

        {activeTab === "home" && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Ringkasan aktivitas</h2>
                <p className="mt-1 text-xs text-muted-foreground">Ikhtisar transaksi yang sudah disetujui dan jejak tindakan Admin.</p>
              </div>
              <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-[10px] font-semibold text-emerald-400">
                Sesi Owner aktif
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                title="Deposit disetujui"
                value={(summary?.deposits.count || 0).toLocaleString("id-ID")}
                description={"Total nominal: Rp" + Number(summary?.deposits.amount || 0).toLocaleString("id-ID", { maximumFractionDigits: 0 })}
                icon={ArrowDownToLine}
              />
              <SummaryCard
                title="Withdrawal disetujui"
                value={(summary?.withdrawals.count || 0).toLocaleString("id-ID")}
                description={withdrawalDescription}
                icon={ArrowUpFromLine}
              />
              <SummaryCard
                title="Total transaksi disetujui"
                value={totalApproved.toLocaleString("id-ID")}
                description="Deposit dan withdrawal selesai"
                icon={Activity}
              />
              <SummaryCard
                title="Status aplikasi"
                value={controlPaused === null ? "Belum diketahui" : controlPaused ? "Dijeda" : "Aktif"}
                description={controlPaused === null ? "Status kontrol belum dapat dibaca" : "Berdasarkan AdminSettings.isGlobalFrozen"}
                icon={controlPaused ? ShieldAlert : Settings}
              />
            </div>

            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Audit Admin terbaru</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Aktivitas yang sudah tercatat pada AdminActionLog.</p>
                </div>
                <span className="text-[10px] text-muted-foreground">100 aktivitas Admin terbaru</span>
              </div>
              {auditError && <p role="alert" className="mt-3 text-xs text-red-300">{auditError}</p>}
              {auditLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Memuat audit...
                </div>
              ) : auditItems.length ? (
                <div className="mt-3 divide-y divide-border">
                  {auditItems.map((item) => (
                    <article key={item.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0">
                        <p className="break-words text-xs font-semibold">{item.action.replaceAll("_", " ")}</p>
                        <p className="mt-1 break-words text-xs text-muted-foreground">{item.detail || item.targetType || "Tindakan Admin"}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {item.adminName} {item.ipAddress ? "· IP " + item.ipAddress : ""}
                        </p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          Lokasi: {item.location || "Belum tercatat"}
                        </p>
                      </div>
                      <time className="text-[10px] text-muted-foreground sm:text-right">{formatDate(item.createdAt)}</time>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {auditError ? "Audit belum dapat ditampilkan." : "Belum ada catatan audit Admin."}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Transaksi terbaru</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Pantau deposit dan withdrawal pending maupun completed.</p>
                </div>
                <button onClick={() => setActiveTab("transactions")} className="text-xs font-semibold text-emerald-400">
                  Lihat semua
                </button>
              </div>
              {activity?.items.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold">{item.type === "deposit" ? "Deposit" : "Withdrawal"}</p>
                      <span className={"rounded-full px-2 py-0.5 text-[9px] font-semibold " + (item.status === "pending" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-400")}>
                        {item.status === "pending" ? "Pending" : "Completed"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[10px] text-muted-foreground">{item.userPhone || "Pengguna"} · {formatDate(item.reviewedAt || item.createdAt)}</p>
                  </div>
                  <p className="shrink-0 text-xs font-bold tabular-nums">{formatAmount(item)}</p>
                </div>
              ))}
              {(!activity || activity.items.length === 0) && (
                <p className="py-7 text-center text-xs text-muted-foreground">
                  {loading ? "Memuat transaksi..." : "Belum ada transaksi."}
                </p>
              )}
              {activityError && <p role="alert" className="mt-2 text-xs text-red-300">{activityError}</p>}
            </section>
          </>
        )}

        {activeTab === "transactions" && (
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Monitoring transaksi</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Transaksi pending dan completed dengan jejak User serta Admin.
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
                    type="button"
                    onClick={() => { setOffset(0); setFilter(value); }}
                    aria-pressed={filter === value}
                    className={"rounded-md px-3 py-1.5 text-xs font-medium transition-colors " +
                      (filter === value ? "bg-emerald-600 text-white" : "text-muted-foreground hover:text-foreground")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_170px_170px_auto_auto]">
              <label className="block">
                <span className="mb-1.5 block text-xs text-muted-foreground">Cari transaksi</span>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }}
                    maxLength={100}
                    placeholder="ID, nomor HP, bank, rekening"
                    className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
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
              <button onClick={applyFilters} disabled={loading} className="mt-auto h-10 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white disabled:opacity-50">
                Terapkan
              </button>
              <button onClick={resetFilters} disabled={loading} className="mt-auto h-10 rounded-lg border border-border px-4 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50">
                Reset
              </button>
            </div>

            {activityError && (
              <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{activityError}</div>
            )}
            {proofError && (
              <div role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{proofError}</div>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <RefreshCw className="h-4 w-4 animate-spin" /> Memuat transaksi...
              </div>
            ) : activity && activity.items.length > 0 ? (
              <>
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[1450px] text-left text-xs">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className="px-3 py-3 font-medium">Jenis</th>
                        <th className="px-3 py-3 font-medium">Status</th>
                        <th className="px-3 py-3 font-medium">Nominal</th>
                        <th className="px-3 py-3 font-medium">Pengguna</th>
                        <th className="px-3 py-3 font-medium">IP User</th>
                        <th className="px-3 py-3 font-medium">Lokasi User</th>
                        <th className="px-3 py-3 font-medium">IP Admin</th>
                        <th className="px-3 py-3 font-medium">Lokasi Admin</th>
                        <th className="px-3 py-3 font-medium">Diproses oleh</th>
                        <th className="px-3 py-3 font-medium">Waktu transaksi / review</th>
                        <th className="px-3 py-3 font-medium">Rekening</th>
                        <th className="px-3 py-3 font-medium">Bukti</th>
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
                          <td className="px-3 py-3">
                            <span className={"inline-flex rounded-full px-2 py-1 font-semibold " + (item.status === "pending" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-400")}>
                              {item.status === "pending" ? "Pending" : "Completed"}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-semibold tabular-nums">{formatAmount(item)}</td>
                          <td className="px-3 py-3">{item.userPhone || "—"}</td>
                          <td className="px-3 py-3">{item.userIp || "Belum tercatat"}</td>
                          <td className="px-3 py-3">{formatLocation(item.userCity, item.userRegion, item.userCountry)}</td>
                          <td className="px-3 py-3">{item.status === "pending" ? "Menunggu Admin" : item.reviewerIp || "Belum tercatat"}</td>
                          <td className="px-3 py-3">{item.status === "pending" ? "Menunggu Admin" : formatLocation(item.reviewerCity, item.reviewerRegion, item.reviewerCountry)}</td>
                          <td className="px-3 py-3">{item.reviewedBy || "Belum diproses"}</td>
                          <td className="px-3 py-3">{formatDate(item.reviewedAt || item.createdAt)}</td>
                          <td className="px-3 py-3">{item.bank || "—"} {item.accountNumber || ""}</td>
                          <td className="px-3 py-3">
                            {item.proofAvailable ? (
                              <button type="button" onClick={() => void openProof(item)} disabled={proofLoadingId === item.id} className="font-semibold text-emerald-400 hover:text-emerald-300 disabled:opacity-50">{proofLoadingId === item.id ? "Memuat..." : "Lihat bukti"}</button>
                            ) : (
                              <span className="text-muted-foreground">Tidak tersedia</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 space-y-2 md:hidden">
                  {activity.items.map((item) => (
                    <details key={item.id} className="group rounded-xl border border-border bg-background">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0">
                          <span className={"inline-flex rounded-full px-2 py-1 text-[10px] font-semibold " +
                            (item.type === "deposit" ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-300")}>
                            {item.type === "deposit" ? "Deposit" : "Withdrawal"} {item.status === "pending" ? "pending" : "completed"}
                          </span>
                          <p className="mt-1 truncate text-[10px] text-muted-foreground">{item.userPhone || "Pengguna"} · {formatDate(item.reviewedAt || item.createdAt)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-xs font-bold tabular-nums">{formatAmount(item)}</span>
                          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                        </div>
                      </summary>
                      <div className="grid grid-cols-2 gap-3 border-t border-border px-3 py-3 text-xs">
                        <div><p className="text-muted-foreground">IP User</p><p className="mt-1 font-medium break-all">{item.userIp || "Belum tercatat"}</p></div>
                        <div><p className="text-muted-foreground">Lokasi User</p><p className="mt-1 font-medium">{formatLocation(item.userCity, item.userRegion, item.userCountry)}</p></div>
                        <div><p className="text-muted-foreground">IP Admin</p><p className="mt-1 font-medium break-all">{item.status === "pending" ? "Menunggu Admin" : item.reviewerIp || "Belum tercatat"}</p></div>
                        <div><p className="text-muted-foreground">Lokasi Admin</p><p className="mt-1 font-medium">{item.status === "pending" ? "Menunggu Admin" : formatLocation(item.reviewerCity, item.reviewerRegion, item.reviewerCountry)}</p></div>
                        <div><p className="text-muted-foreground">Diproses oleh</p><p className="mt-1 font-medium">{item.reviewedBy || "Belum diproses"}</p></div>
                        <div><p className="text-muted-foreground">Tanggal dibuat</p><p className="mt-1 font-medium">{formatDate(item.createdAt)}</p></div>
                        <div className="col-span-2"><p className="text-muted-foreground">Rekening</p><p className="mt-1 font-medium">{item.bank || "—"} {item.accountNumber || ""}</p></div>
                        <div className="col-span-2">
                          {item.proofAvailable ? (
                            <button type="button" onClick={() => void openProof(item)} disabled={proofLoadingId === item.id} className="font-semibold text-emerald-400 disabled:opacity-50">{proofLoadingId === item.id ? "Memuat bukti..." : "Lihat bukti transaksi"}</button>
                          ) : (
                            <span className="text-muted-foreground">Bukti tidak tersedia pada data transaksi ini.</span>
                          )}
                        </div>
                      </div>
                    </details>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-muted-foreground">
                    Menampilkan {offset + 1}–{Math.min(offset + activity.items.length, activity.total)} dari {activity.total} transaksi
                  </p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setOffset((value) => Math.max(0, value - 50))} disabled={offset === 0 || loading} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40">Sebelumnya</button>
                    <button onClick={() => setOffset((value) => value + 50)} disabled={offset + activity.items.length >= activity.total || loading} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40">Berikutnya</button>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState message="Belum ada transaksi completed yang sesuai filter." />
            )}
          </section>
        )}

        {activeTab === "admins" && (
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">Kelola Admin</h2>
              <p className="mt-1 text-xs text-muted-foreground">Konfigurasi kredensial statis dan riwayat login yang tercatat.</p>
            </div>
            {adminsError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{adminsError}</p>}
            {adminsLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" /> Memeriksa konfigurasi...</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {adminSlots.map((slot) => (
                  <article key={slot.id} className="rounded-2xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-500/10"><Users className="h-4 w-4 text-emerald-400" /></div>
                        <div><h3 className="text-sm font-semibold">{slot.label}</h3><p className="text-[10px] text-muted-foreground">Credential slot</p></div>
                      </div>
                      <span className={"rounded-full px-2.5 py-1 text-[10px] font-semibold " +
                        (slot.configurationState === "ready" ? "bg-emerald-500/10 text-emerald-400" : slot.configurationState === "incomplete" ? "bg-amber-500/10 text-amber-300" : "bg-red-500/10 text-red-300")}>
                        {slot.configurationState === "ready" ? "Siap" : slot.configurationState === "incomplete" ? "Tidak lengkap" : "Belum diatur"}
                      </span>
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground">
                      {slot.configured ? "Pasangan username dan password terdeteksi lengkap." : slot.configurationState === "incomplete" ? "Satu bagian konfigurasi tersedia; pasangan belum lengkap." : "Pasangan kredensial belum dikonfigurasi."}
                    </p>
                  </article>
                ))}
              </div>
            )}
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                <div>
                  <h3 className="text-sm font-semibold">Pengelolaan akun Admin dinamis belum tersedia</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Source ShariaEarn yang dipulihkan menggunakan pasangan kredensial dari konfigurasi Worker. Belum ada model akun Admin dan sesi terpisah untuk membuat, menonaktifkan, serta mencabut sesi seperti pada Nexus. Panel ini tidak mengubah secret atau kredensial.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Riwayat akses login</h3>
                  <p className="mt-1 text-[11px] text-muted-foreground">Maksimal 100 login sukses terakhir yang sudah tercatat.</p>
                </div>
                <button type="button" onClick={() => void loadAccess()} disabled={accessLoading} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-50">
                  {accessLoading ? "Memuat..." : "Refresh"}
                </button>
              </div>
              {accessError && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{accessError}</p>}
              {accessLoading ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Memuat riwayat akses...</p>
              ) : accessItems.length ? (
                <div className="mt-3 space-y-2">
                  {accessItems.map((item) => (
                    <article key={item.id} className="rounded-xl border border-border px-3 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">{item.account || item.role}</p>
                          <p className="mt-1 text-[10px] text-muted-foreground">{item.role} · {formatDate(item.createdAt)}</p>
                        </div>
                        <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-400">Login sukses</span>
                      </div>
                      <p className="mt-2 text-[10px] text-muted-foreground">{item.location} · {item.ipAddress}</p>
                      {item.timezone && <p className="mt-1 text-[10px] text-muted-foreground">{item.timezone}</p>}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">Belum ada catatan login sukses yang tersedia.</p>
              )}
            </div>
          </section>
        )}

        {activeTab === "system" && (
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">Kontrol Sistem</h2>
              <p className="mt-1 text-xs text-muted-foreground">Kontrol flag Pause / Resume berdasarkan AdminSettings.isGlobalFrozen.</p>
            </div>
            {controlError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{controlError}</p>}
            {controlMessage && <p role="status" className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs text-emerald-300">{controlMessage}</p>}
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Status kontrol aplikasi</h3>
                <button type="button" onClick={() => void loadControl()} disabled={controlLoading || controlSaving} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-50">Refresh</button>
              </div>
              {controlLoading ? (
                <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" /> Membaca status...</div>
              ) : controlPaused === null ? (
                <p className="py-8 text-center text-xs text-muted-foreground">Status belum dapat dipastikan.</p>
              ) : (
                <>
                  <div className="mt-4 flex items-center gap-3">
                    {controlPaused ? <ShieldAlert className="h-6 w-6 text-amber-300" /> : <ShieldCheck className="h-6 w-6 text-emerald-400" />}
                    <div>
                      <p className="text-sm font-bold">{controlPaused ? "Flag Pause aktif" : "Flag Pause nonaktif"}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">Nilai yang tersimpan: {String(controlPaused)}</p>
                    </div>
                  </div>
                  {!controlPaused && (
                    <label className="mt-4 block text-xs font-medium">
                      Alasan Pause (opsional, maksimal 180 karakter)
                      <input
                        value={controlReason}
                        onChange={(event) => setControlReason(event.target.value.slice(0, 180))}
                        maxLength={180}
                        className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                        placeholder="Tulis alasan jika diperlukan"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSystemControl(!controlPaused)}
                    disabled={controlSaving || controlLoading}
                    className={"mt-4 w-full rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50 " +
                      (controlPaused ? "bg-emerald-600 text-white" : "bg-amber-600 text-white")}
                  >
                    {controlSaving ? "Menyimpan..." : controlPaused ? "Resume aplikasi" : "Pause aplikasi"}
                  </button>
                </>
              )}
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
              <p className="text-xs leading-5 text-muted-foreground">
                Endpoint ini membaca dan menyimpan flag AdminSettings.isGlobalFrozen serta mencatat tindakan ke AdminActionLog, mengikuti handler Worker v99. Dampak flag terhadap seluruh alur aplikasi harus tetap dibuktikan melalui integrasi runtime dan pengujian non-produksi sebelum release.
              </p>
            </div>
          </section>
        )}

        <a href="/?admin" className="block pb-3 text-center text-xs text-muted-foreground hover:text-foreground">
          Kembali ke Admin Panel
        </a>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-lg md:hidden" aria-label="Navigasi Owner">
        <div className="mx-auto grid max-w-xl grid-cols-4 px-1 pb-[env(safe-area-inset-bottom)]">
          {OWNER_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={active ? "page" : undefined}
                className={"flex min-w-0 flex-col items-center justify-center gap-1 py-2 text-[10px] font-semibold transition-colors " +
                  (active ? "text-emerald-400" : "text-muted-foreground")}
              >
                <Icon className={"h-[18px] w-[18px] " + (active ? "scale-110" : "")} />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {proof && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setProof(null); }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={proof.title}
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h3 className="text-sm font-semibold">{proof.title}</h3>
              <button type="button" onClick={() => setProof(null)} className="rounded-lg border border-border px-3 py-1.5 text-xs">Tutup</button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center overflow-auto bg-black/20 p-3">
              <img src={proof.url} alt={proof.title} className="max-h-[70vh] max-w-full object-contain" />
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
