"use client";

import { useState } from "react";
import {
  Shield,
  LayoutDashboard,
  Users,
  ArrowDownToLine,
  ArrowUpFromLine,
  TrendingUp,
  ScrollText,
  History,
  Radio,
  Building2,
  LogOut,
  Menu,
  X,
  Bell,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand-logo";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type AdminTab =
  | "dashboard"
  | "approvals"
  | "deposit-logs"
  | "withdraw-logs"
  | "users"
  | "trades"
  | "audit"
  | "accounts"
  | "feed";

interface NavItem {
  key: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "pendingDeposits" | "pendingWithdrawals" | "pendingTrades";
  description: string;
}

/* ------------------------------------------------------------------ */
/*  Navigation config                                                  */
/* ------------------------------------------------------------------ */

export const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, description: "Ringkasan KPI platform" },
  { key: "approvals", label: "Antrian Persetujuan", icon: ScrollText, badgeKey: "pendingDeposits", description: "Deposit & withdraw pending" },
  { key: "deposit-logs", label: "Log Deposit", icon: ArrowDownToLine, description: "Riwayat semua deposit" },
  { key: "withdraw-logs", label: "Log Withdraw", icon: ArrowUpFromLine, description: "Riwayat semua withdraw" },
  { key: "users", label: "Pengguna", icon: Users, description: "Daftar user & saldo" },
  { key: "trades", label: "Trade Pending", icon: TrendingUp, badgeKey: "pendingTrades", description: "Settle trade — profit/loss & catatan" },
  { key: "audit", label: "Audit Trail", icon: History, description: "Semua aksi admin" },
  { key: "accounts", label: "Rekening Member", icon: Building2, description: "Bank accounts list" },
  { key: "feed", label: "Feed Berita", icon: Radio, description: "Inject social proof" },
];

/* ------------------------------------------------------------------ */
/*  Bottom nav for mobile                                              */
/* ------------------------------------------------------------------ */

const MOBILE_NAV = [
  { key: "dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
  { key: "users" as const, label: "User", icon: Users },
  { key: "approvals" as const, label: "Pending", icon: ScrollText },
  { key: "accounts" as const, label: "Rekening", icon: Building2 },
  { key: "feed" as const, label: "Feed", icon: Radio },
];

/* ------------------------------------------------------------------ */
/*  Shell component                                                    */
/* ------------------------------------------------------------------ */

interface AdminShellProps {
  active: AdminTab;
  onTabChange: (t: AdminTab) => void;
  onExit: () => void;
  badges: {
    pendingDeposits: number;
    pendingWithdrawals: number;
    pendingTrades: number;
  };
  children: React.ReactNode;
}

/* ---- Nav list (extracted to avoid component-during-render lint) ---- */

function SidebarNav({
  active,
  badges,
  onTabChange,
  onCloseMobile,
}: {
  active: AdminTab;
  badges: AdminShellProps["badges"];
  onTabChange: (t: AdminTab) => void;
  onCloseMobile: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1 px-2" role="navigation" aria-label="Admin navigation">
      {NAV.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.key;
        const badge =
          item.key === "approvals"
            ? badges.pendingDeposits + badges.pendingWithdrawals + badges.pendingTrades
            : item.badgeKey
              ? badges[item.badgeKey]
              : 0;

        return (
          <button
            key={item.key}
            onClick={() => {
              onTabChange(item.key);
              onCloseMobile();
            }}
            className={cn(
              "group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all",
              isActive
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/50 border border-transparent"
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0", isActive && "text-emerald-400")} />
            <span className="flex-1 text-left font-medium">{item.label}</span>
            {badge > 0 && (
              <span className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full bg-amber-500 text-black">
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function AdminShell({
  active,
  onTabChange,
  onExit,
  badges,
  children,
}: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem = NAV.find((n) => n.key === active);
  const totalBadges = badges.pendingDeposits + badges.pendingWithdrawals + badges.pendingTrades;

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="admin-shell min-h-screen bg-background flex flex-col">
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-border bg-card/50">
          {/* Logo */}
          <div className="px-4 py-5 border-b border-border flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 flex items-center justify-center">
              <BrandLogo alt="ShariaEarn++" width={36} height={36} className="h-9 w-9 object-contain" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-foreground">ShariaEarn++</p>
              <p className="text-[10px] text-muted-foreground leading-tight">Admin Panel</p>
            </div>
          </div>

          {/* Nav items */}
          <div className="flex-1 overflow-y-auto py-3 scroll-thin">
            <SidebarNav active={active} badges={badges} onTabChange={onTabChange} onCloseMobile={closeMobile} />
          </div>

          {/* Admin info + Logout */}
          <div className="p-3 border-t border-border">
            <div className="flex items-center gap-2 px-3 py-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <span className="text-xs font-bold text-emerald-400">A</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">Administrator</p>
                <p className="text-[10px] text-muted-foreground">Owner</p>
              </div>
            </div>
            <a
              href="/owner"
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-emerald-400 hover:bg-emerald-500/10 transition-colors"
            >
              <Shield className="h-4 w-4" />
              Owner Activity
            </a>
            <button
              onClick={onExit}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Keluar Admin
            </button>
          </div>
        </aside>

        {/* Mobile sidebar drawer */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-72 max-w-[80vw] bg-card border-r border-border flex flex-col">
              <div className="px-4 py-5 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                    <BrandLogo alt="ShariaEarn++" width={36} height={36} className="h-9 w-9 object-contain" />
                  </div>
                  <div>
                    <p className="text-sm font-bold leading-tight">ShariaEarn++</p>
                    <p className="text-[10px] text-muted-foreground leading-tight">Admin Panel</p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="h-8 w-8 rounded-md hover:bg-accent flex items-center justify-center"
                  aria-label="Tutup menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto py-3 scroll-thin">
                <SidebarNav active={active} badges={badges} onTabChange={onTabChange} onCloseMobile={closeMobile} />
              </div>
              <div className="p-3 border-t border-border">
                <a
                  href="/owner"
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                >
                  <Shield className="h-4 w-4" />
                  Owner Activity
                </a>
                <button
                  onClick={onExit}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar Admin
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Mobile top bar */}
          <header className="lg:hidden sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
            <div className="flex items-center gap-3 px-4 h-14">
              <button
                onClick={() => setMobileOpen(true)}
                className="h-9 w-9 rounded-md hover:bg-accent flex items-center justify-center"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
                <h1 className="text-base font-bold truncate">{activeItem?.label}</h1>
              </div>
              {totalBadges > 0 && (
                <Badge className="bg-amber-500 text-black text-[10px] px-1.5 py-0.5">
                  {totalBadges}
                </Badge>
              )}
            </div>
          </header>

          {/* Desktop header */}
          <header className="hidden lg:flex sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
            <div className="flex items-center justify-between px-6 h-14 w-full">
              <div>
                <h1 className="text-base font-bold text-foreground">{activeItem?.label}</h1>
                <p className="text-[11px] text-muted-foreground">{activeItem?.description}</p>
              </div>
              <div className="flex items-center gap-3">
                {/* Notification bell */}
                <button
                  type="button"
                  onClick={() => onTabChange("approvals")}
                  title="Buka antrian persetujuan"
                  className="relative h-9 w-9 rounded-full hover:bg-accent flex items-center justify-center transition-colors"
                  aria-label="Buka antrian persetujuan"
                >
                  <Bell className="h-4 w-4 text-muted-foreground" />
                  {totalBadges > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center">
                      {totalBadges > 9 ? "9+" : totalBadges}
                    </span>
                  )}
                </button>
                {/* Admin avatar */}
                <div className="h-9 w-9 rounded-full bg-emerald-500/15 flex items-center justify-center border border-emerald-500/20">
                  <span className="text-xs font-bold text-emerald-400">A</span>
                </div>
              </div>
            </div>
          </header>

          {/* Content area */}
          <div className="flex-1 overflow-y-auto">
            <div className="admin-page-content p-4 lg:p-6 pb-24 lg:pb-6 max-w-[1400px] w-full mx-auto">
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="admin-bottom-nav lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-lg border-t border-border"
        role="navigation"
        aria-label="Mobile navigation"
      >
        <div className="flex items-center justify-around h-14 px-2">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            const showBadge =
              item.key === "approvals" ? totalBadges > 0 : false;
            return (
              <button
                key={item.key}
                onClick={() => onTabChange(item.key)}
                className={cn(
                  "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0 py-1 transition-colors",
                  isActive ? "text-emerald-400" : "text-muted-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="max-w-full truncate text-[9px] font-semibold leading-none">{item.label}</span>
                {showBadge && (
                  <span className="absolute top-0.5 right-1/2 translate-x-4 h-4 min-w-4 px-1 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center">
                    {totalBadges > 9 ? "9+" : totalBadges}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}