"use client";

import { useState, useEffect, useCallback } from "react";
import { useApp } from "@/lib/store";
import { adminApi } from "@/lib/api-client";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand-logo";
import {
  Shield,
  Lock,
  Loader2,
  Settings2,
} from "lucide-react";

/* Import admin shell & tab components */
import { AdminShell, type AdminTab } from "@/components/admin/admin-shell";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { ApprovalQueues } from "@/components/admin/approval-queues";
import { AdminUsers } from "@/components/admin/admin-users";
import { AdminLogs } from "@/components/admin/admin-logs";
import { AuditTrail } from "@/components/admin/audit-trail";
import { TradePending } from "@/components/admin/trade-pending";
import { AccountsList } from "@/components/admin/accounts-list";
import { FeedManager } from "@/components/admin/feed-manager";

/* ------------------------------------------------------------------ */
/*  Admin View (entry point)                                           */
/* ------------------------------------------------------------------ */

export function AdminView() {
  const setIsAdminMode = useApp((s) => s.setIsAdminMode);
  const init = useApp((s) => s.init);

  const [authed, setAuthed] = useState<boolean | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [sessionRetry, setSessionRetry] = useState(0);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);
  const [badges, setBadges] = useState({
    pendingDeposits: 0,
    pendingWithdrawals: 0,
    pendingTrades: 0,
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    setCheckingSession(true);
    setSessionError("");
    adminApi.checkSession(controller.signal)
      .then((authenticated) => {
        if (active) setAuthed(authenticated);
      })
      .catch((error: unknown) => {
        if (!active) return;
        // A network/Worker error is not proof that the Admin session expired.
        setAuthed(null);
        setSessionError(
          controller.signal.aborted
            ? "Pemeriksaan sesi melewati batas waktu. Sesi Admin belum dihapus; coba periksa kembali."
            : error instanceof Error
              ? error.message
              : "Sesi Admin belum dapat diverifikasi. Periksa koneksi lalu coba lagi."
        );
      })
      .finally(() => {
        if (active) setCheckingSession(false);
        window.clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [sessionRetry]);

  /* Fetch badge counts periodically */
  const fetchBadges = useCallback(async () => {
    try {
      const [depositsData, withdrawData, tradesData] = await Promise.all([
        adminApi.getPendingDeposits().catch(() => [] as unknown[]),
        adminApi.getWithdrawPending().catch(() => [] as unknown[]),
        adminApi.getTradePending().catch(() => [] as unknown[]),
      ]);
      setBadges({
        pendingDeposits: Array.isArray(depositsData) ? depositsData.length : 0,
        pendingWithdrawals: Array.isArray(withdrawData) ? withdrawData.length : 0,
        pendingTrades: Array.isArray(tradesData) ? tradesData.length : 0,
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!authed) return;
    fetchBadges();
    const interval = setInterval(fetchBadges, 15000);
    return () => clearInterval(interval);
  }, [authed, refreshKey, fetchBadges]);

  /* Login handler */
  const handleLogin = async () => {
    setLoginLoading(true);
    try {
      await adminApi.login({ username, password });
      toast.success("Login admin berhasil");
      setSessionError("");
      setAuthed(true);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Login admin gagal");
    } finally {
      setLoginLoading(false);
    }
  };

  const triggerRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  /* Exit handler */
  const handleExit = async () => {
    try {
      await adminApi.logout();
    } catch {
      // ignore — exit regardless
    }
    setIsAdminMode(false);
    await init();
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("admin");
      window.history.replaceState({}, "", url.toString());
    }
  };

  /* Navigate to approvals */
  const navigateToApprovals = useCallback(() => setTab("approvals"), []);

  /* Navigate to trades */
  const navigateToTrades = useCallback(() => setTab("trades"), []);

  /* ---------- Session check ---------- */
  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="ml-2 text-sm">Memeriksa sesi admin...</span>
      </div>
    );
  }

  /* ---------- Session verification recovery ---------- */
  if (authed === null) {
    return (
      <div className="admin-session-recovery min-h-screen flex items-center justify-center bg-background px-5">
        <div className="w-full max-w-sm rounded-2xl border border-amber-500/30 bg-card p-5 text-center">
          <Shield className="mx-auto h-8 w-8 text-amber-400" />
          <h1 className="mt-3 text-lg font-bold text-foreground">Sesi Admin belum terverifikasi</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {sessionError || "Server belum memberikan hasil pemeriksaan sesi."}
          </p>
          <button
            type="button"
            onClick={() => setSessionRetry((value) => value + 1)}
            disabled={checkingSession}
            className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {checkingSession ? <Loader2 className="h-4 w-4 animate-spin" /> : "Periksa sesi kembali"}
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="mt-3 text-xs text-muted-foreground hover:text-foreground"
          >
            Kembali ke aplikasi
          </button>
        </div>
      </div>
    );
  }

  /* ---------- Login screen ---------- */
  if (authed === false) {
    return (
      <div className="admin-login-view min-h-screen flex flex-col items-center justify-center px-6 bg-background">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center">
              <BrandLogo alt="ShariaEarn++" width={64} height={64} className="h-16 w-16 object-contain" />
            </div>
            <h1 className="text-xl font-bold text-foreground">Admin Panel</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Akses terbatas — khusus admin
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Settings2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username Admin"
                className="w-full h-12 pl-10 pr-3 rounded-xl bg-card border border-border text-sm text-foreground focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="Password"
                className="w-full h-12 pl-10 pr-3 rounded-xl bg-card border border-border text-sm text-foreground focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
              />
            </div>
            <button
              onClick={handleLogin}
              disabled={loginLoading}
              className="w-full h-12 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loginLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Masuk Admin"}
            </button>
            <button
              onClick={handleExit}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-2"
            >
              ← Kembali ke aplikasi
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Authed: Admin Shell with tabs ---------- */
  return (
    <AdminShell
      active={tab}
      onTabChange={setTab}
      onExit={handleExit}
      badges={badges}
    >
      {tab === "dashboard" && (
        <AdminDashboard onNavigateToApprovals={navigateToApprovals} onNavigateToTrades={navigateToTrades} />
      )}

      {tab === "approvals" && (
        <ApprovalQueues onRefresh={triggerRefresh} />
      )}

      {tab === "deposit-logs" && (
        <AdminLogs defaultType="deposit" />
      )}

      {tab === "withdraw-logs" && (
        <AdminLogs defaultType="withdraw" />
      )}

      {tab === "users" && (
        <AdminUsers />
      )}

      {tab === "trades" && (
        <TradePending onRefresh={triggerRefresh} />
      )}

      {tab === "audit" && (
        <AuditTrail />
      )}

      {tab === "accounts" && (
        <AccountsList />
      )}

      {tab === "feed" && (
        <FeedManager />
      )}

      {/* Footer */}
      <footer className="mt-8 pt-4 border-t border-border">
        <p className="text-center text-[10px] text-muted-foreground pb-2">
          ShariaEarn++ Admin • Hidden Control Panel
        </p>
      </footer>
    </AdminShell>
  );
}