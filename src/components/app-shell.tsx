"use client";

import { useEffect } from "react";
import { useApp } from "@/lib/store";
import {
  Home,
  Receipt,
  CandlestickChart,
  User,
} from "lucide-react";
import type { AppView } from "@/lib/types";

interface NavItem {
  view: AppView;
  label: string;
  icon: typeof Home;
}

// Four-item primary navigation: Home, Transactions, Trade, Profile.
const NAV: NavItem[] = [
  { view: "home", label: "Home", icon: Home },
  { view: "transactions", label: "Transaksi", icon: Receipt },
  { view: "trade", label: "Trade", icon: CandlestickChart },
  { view: "profile", label: "Profil", icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const refreshWallet = useApp((s) => s.refreshWallet);

  // Keep the displayed wallet aligned with committed backend ledger mutations.
  // Refresh on app entry, while the page is visible, and when the user returns to the tab.
  useEffect(() => {
    let disposed = false;
    let refreshing = false;

    const syncWallet = async () => {
      if (disposed || refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        await refreshWallet();
      } finally {
        refreshing = false;
      }
    };

    void syncWallet();
    const interval = window.setInterval(() => void syncWallet(), 15000);
    const handleFocus = () => void syncWallet();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void syncWallet();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshWallet]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <main className="app-main flex-1 w-full min-w-0 px-0 pb-16">{children}</main>

      {/* Compact four-item mobile navigation */}
      <footer className="app-bottom-nav fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 backdrop-blur-lg safe-bottom">
        <nav className="w-full min-w-0 grid grid-cols-4">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = view === item.view;
            return (
              <button
                key={item.label}
                onClick={() => setView(item.view)}
                className={`flex min-w-0 flex-col items-center justify-center gap-0 py-1.5 transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={`h-[18px] w-[18px] ${active ? "scale-110" : ""} transition-transform`} />
                <span className="max-w-full truncate text-[10px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </footer>
    </div>
  );
}