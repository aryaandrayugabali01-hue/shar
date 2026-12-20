"use client";

import { useEffect } from "react";
import { useApp } from "@/lib/store";
import { AppShell } from "@/components/app-shell";
import { BrandLogo } from "@/components/brand-logo";
import { LandingView } from "@/components/views/landing-view";
import { RegisterView } from "@/components/views/register-view";
import { HomeView } from "@/components/views/home-view";
import { ProfileView } from "@/components/views/profile-view";
import { DepositView } from "@/components/views/deposit-view";
import { ExchangeView } from "@/components/views/exchange-view";
import { TradeView } from "@/components/views/trade-view";
import { WithdrawView } from "@/components/views/withdraw-view";
import { TransactionsView } from "@/components/views/transactions-view";
import { AdminView } from "@/components/views/admin-view";
import type { MarketTick } from "@/lib/types";

function useMarketPolling() {
  const setMarket = useApp((s) => s.setMarket);

  useEffect(() => {
    let disposed = false;
    let loading = false;
    let activeController: AbortController | null = null;

    const loadSnapshot = async () => {
      if (disposed || loading) return;
      loading = true;
      activeController = new AbortController();
      const timeout = window.setTimeout(() => activeController?.abort(), 8000);

      try {
        const response = await fetch("/api/market", {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: activeController.signal,
        });
        if (!response.ok) throw new Error(`Market API returned HTTP ${response.status}`);

        const payload = await response.json() as {
          ok?: boolean;
          data?: { market?: MarketTick[] };
        };
        if (payload.ok === true && Array.isArray(payload.data?.market) && !disposed) {
          setMarket(payload.data.market);
        }
      } catch {
        // Retain the last valid snapshot and retry on the next polling cycle.
      } finally {
        window.clearTimeout(timeout);
        activeController = null;
        loading = false;
      }
    };

    void loadSnapshot();
    const interval = window.setInterval(() => void loadSnapshot(), 3000);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      activeController?.abort();
    };
  }, [setMarket]);
}

function AppContent() {
  const view = useApp((s) => s.view);
  const isAdminMode = useApp((s) => s.isAdminMode);
  const authLoading = useApp((s) => s.authLoading);
  const init = useApp((s) => s.init);
  const setIsAdminMode = useApp((s) => s.setIsAdminMode);

  useEffect(() => {
    // Check for ?admin query param to enter admin mode
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("admin")) {
        setIsAdminMode(true);
        return;
      }
    }
    init();
  }, [init, setIsAdminMode]);

  useMarketPolling();

  if (isAdminMode || view === "admin") {
    return <AdminView />;
  }

  if (authLoading) {
    return (
      <main className="brand-loader">
        <div className="brand-loader-aura" aria-hidden="true" />
        <div className="brand-loader-content">
          <BrandLogo alt="ShariaEarn++" width={512} height={512} priority className="brand-logo brand-logo--animated h-36 w-36 object-contain sm:h-44 sm:w-44" />
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white">ShariaEarn <span className="landing-gold-text">++</span></h1>
          <p className="mt-3 text-xs uppercase tracking-[0.28em] text-emerald-100/65">Menyiapkan aplikasi</p>
          <div className="brand-loader-track mt-7"><span /></div>
          <p className="mt-3 text-[11px] text-white/45">Mengamankan sesi dan memuat data akun…</p>
        </div>
      </main>
    );
  }

  if (view === "landing") return <LandingView />;
  if (view === "register") return <RegisterView />;

  return (
    <AppShell>
      {view === "home" && <HomeView />}
      {view === "profile" && <ProfileView />}
      {view === "deposit" && <DepositView />}
      {view === "exchange" && <ExchangeView />}
      {view === "trade" && <TradeView />}
      {view === "withdraw" && <WithdrawView />}
      {view === "transactions" && <TransactionsView />}
    </AppShell>
  );
}

export default function Home() {
  return <AppContent />;
}