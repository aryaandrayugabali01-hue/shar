"use client";

import { useApp } from "@/lib/store";
import { MarketTicker } from "@/components/market-ticker";
import { BrandLogo } from "@/components/brand-logo";
import { PUBLIC_ASSETS } from "@/lib/assets";
import {
  Bell,
  ChevronRight,
  Flame,
  Trophy,
  Zap,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Receipt,
} from "lucide-react";
import type { MarketTick } from "@/lib/types";
import { useState, useEffect, useCallback } from "react";
import { maskPhone, toFixedSafe, toNumberSafe, toLocaleSafe } from "@/lib/utils";

const MARKET_META: Record<string, { name: string; vol: string }> = {
  "PAX Gold": { name: "PAXG Emas", vol: "245.8M" },
  "Bitcoin": { name: "Bitcoin", vol: "1.2B" },
  "Ethereum": { name: "Ethereum", vol: "880.4M" },
  "BNB": { name: "BNB", vol: "—" },
  "Solana": { name: "Solana", vol: "—" },
  "XRP": { name: "XRP", vol: "—" },
  "Tether": { name: "Tether USD", vol: "—" },
  "XAU/USD": { name: "Emas Spot", vol: "318.4M" },
  "Huobi Token": { name: "Huobi Token", vol: "12.3M" },
  "Test Asset": { name: "Test Token", vol: "5.1M" },
};

const BANNERS = PUBLIC_ASSETS.banners;

const QUICK_ACTIONS = [
  { label: "Deposit", detail: "Tambah saldo", icon: ArrowDownToLine, view: "deposit" as const },
  { label: "Exchange", detail: "Tukar aset", icon: ArrowLeftRight, view: "exchange" as const },
  { label: "Withdraw", detail: "Tarik saldo", icon: ArrowUpFromLine, view: "withdraw" as const },
  { label: "Riwayat", detail: "Aktivitas akun", icon: Receipt, view: "transactions" as const },
];

/* ── market row ── */
function MarketRow({ t }: { t: MarketTick }) {
  const setView = useApp((s) => s.setView);
  const setTradeContext = useApp((s) => s.setTradeContext);
  const up = t.change >= 0;
  const tradeSupported = ["PAXG", "BTC", "ETH"].includes(t.symbol);
  const meta = MARKET_META[t.name];

  const points = up
    ? "0,18 8,14 16,10 24,11 32,6 40,4"
    : "0,4 8,8 16,10 24,8 32,14 40,18";

  return (
    <button
      onClick={() => {
        if (!tradeSupported) return;
        setTradeContext(t.symbol, "long");
        setView("trade");
      }}
      aria-disabled={!tradeSupported}
      className={`home-market-row w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${tradeSupported ? "hover:bg-accent/50" : "cursor-default"}`}
    >
      <div className="flex flex-col items-center w-14 shrink-0">
        <div
          className={`h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold ${
            up
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-red-500/15 text-red-400"
          }`}
        >
          {t.symbol.slice(0, 3)}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{t.name}</p>
        <p className="text-[11px] text-muted-foreground">
          Vol {meta?.vol || "—"}
        </p>
      </div>

      <svg width="48" height="22" className="shrink-0">
        <polyline
          points={points}
          fill="none"
          stroke={up ? "#00e676" : "#ff1744"}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>

      <div className="text-right shrink-0 w-24">
        <p className="text-sm font-semibold tabular-nums">{formatPrice(t)}</p>
        <p
          className={`text-[11px] font-medium tabular-nums ${
            up ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {up ? "+" : ""}
          {toFixedSafe(t.change, 2)}%
        </p>
      </div>

      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
    </button>
  );
}

function formatPrice(t: MarketTick) {
  const prefix = "$";
  if (t.symbol === "BTC")
    return prefix + t.price.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (t.symbol === "USDT") return prefix + toFixedSafe(t.price, 4);
  if (t.symbol === "HT" || t.symbol === "TEST") return prefix + toFixedSafe(t.price, 4);
  return prefix + toNumberSafe(t.price).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/* ── main view ── */
export function HomeView() {
  const market = useApp((s) => s.market);
  const feed = useApp((s) => s.feed);
  const user = useApp((s) => s.user);
  const wallet = useApp((s) => s.wallet);
  const setView = useApp((s) => s.setView);

  const [currentBanner, setCurrentBanner] = useState(0);
  const [failedBanners, setFailedBanners] = useState<number[]>([]);
  const [isPaused, setIsPaused] = useState(false);

  const nextBanner = useCallback(() => {
    setCurrentBanner((p) => (p + 1) % BANNERS.length);
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(nextBanner, 3500);
    return () => clearInterval(id);
  }, [isPaused, nextBanner]);

  const goTo = (i: number) => {
    setCurrentBanner(i);
    setIsPaused(true);
    setTimeout(() => setIsPaused(false), 5000);
  };

  return (
    <div className="home-view flex flex-col min-h-screen">
      {/* ─── 1. Header ─── */}
      <header className="home-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-2">
            <BrandLogo alt="ShariaEarn++" width={36} height={36} className="h-9 w-9 object-contain" />
            <div>
              <p className="text-sm font-bold leading-none">
                ShariaEarn <span className="text-amber-400">++</span>
              </p>
              <p className="text-[10px] text-muted-foreground leading-none mt-0.5">
                Halo, {maskPhone(user?.phone) || "User"}
              </p>
            </div>
          </div>
          <button
            onClick={() => setView("profile")}
            className="relative h-9 w-9 rounded-full bg-card border border-border flex items-center justify-center hover:bg-accent transition-colors"
            aria-label="Profil"
          >
            <Bell className="h-4 w-4 text-muted-foreground" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-16">
        {/* ─── 2. Ringkasan portofolio ─── */}
        <section className="px-4 pt-4" aria-label="Ringkasan portofolio">
          <div className="home-portfolio-card relative isolate overflow-hidden rounded-[1.4rem] px-5 py-5 sm:px-6">
            <img
              src="/illustrations/portfolio-orbit.svg"
              alt=""
              aria-hidden="true"
              className="home-portfolio-art"
              loading="lazy"
              decoding="async"
            />
            <div className="relative z-10 max-w-[76%]">
              <p className="home-portfolio-eyebrow">SHARIAEARN++ • PORTOFOLIO</p>
              <p className="mt-4 text-xs font-medium text-emerald-50/65">Total estimasi aset</p>
              <p className="home-portfolio-value mt-1">
                {wallet
                  ? `Rp ${toLocaleSafe(toNumberSafe(wallet.totalIdr), "id-ID", { maximumFractionDigits: 0 })}`
                  : "—"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="home-portfolio-balance">
                  IDR <strong>{wallet ? toLocaleSafe(toNumberSafe(wallet.idr), "id-ID", { maximumFractionDigits: 0 }) : "—"}</strong>
                </span>
                <span className="home-portfolio-balance">
                  USDT <strong>{wallet ? toFixedSafe(wallet.usdt, 4) : "—"}</strong>
                </span>
              </div>
            </div>
            <div className="home-portfolio-footnote">
              <span className="home-live-dot" />
              DATA SALDO AKUN
            </div>
          </div>
        </section>

        {/* ─── 3. Akses cepat ─── */}
        <section className="px-4 pt-5" aria-label="Akses cepat">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight">Akses cepat</h2>
            <span className="text-[10px] font-medium text-muted-foreground">Layanan akun</span>
          </div>
          <div className="home-quick-actions">
            {QUICK_ACTIONS.map(({ label, detail, icon: Icon, view }) => (
              <button
                key={view}
                type="button"
                onClick={() => setView(view)}
                className="home-quick-action"
                aria-label={`${label}: ${detail}`}
              >
                <span className="home-quick-action-icon"><Icon className="h-[19px] w-[19px]" strokeWidth={1.8} /></span>
                <span className="home-quick-action-label">{label}</span>
                <span className="home-quick-action-detail">{detail}</span>
              </button>
            ))}
          </div>
        </section>

        {/* ─── 4. Mulai Trading Emas ─── */}
        <section className="px-4 pt-4">
          <button
            onClick={() => {
              useApp.getState().setTradeContext("PAXG", "long");
              setView("trade");
            }}
            className="w-full flex items-center gap-3 rounded-xl bg-card border border-border px-4 py-3 hover:border-amber-500/30 active:scale-[0.98] transition-all"
          >
            <div className="h-10 w-10 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5 text-amber-400" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-sm font-bold text-foreground">
                Mulai Trading Emas
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-xs font-semibold text-amber-400">
                  PAXG/USDT
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">
                  Profit instan
                </span>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>
        </section>

        {/* ─── 5. Aktivitas simulasi ─── */}
        {feed.length > 0 && (
          <section className="px-4 pt-4">
            <div className="flex items-center gap-1.5 mb-2.5">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-semibold">
                Berita Kemenangan Terkini
              </span>
            </div>
            <div className="space-y-1.5">
              {feed.slice(0, 5).map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15 px-3 py-2"
                >
                  <Trophy className="h-3 w-3 text-emerald-400 shrink-0" />
                  <p className="text-[11px] text-muted-foreground truncate">
                    {f.message}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ─── 6. Banner Carousel ─── */}
        <section className="px-4 pt-4">
          <div
            className="relative rounded-2xl overflow-hidden bg-secondary shadow-lg shadow-black/20"
            style={{ aspectRatio: "16 / 7" }}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setTimeout(() => setIsPaused(false), 4000)}
          >
            <div
              className="flex h-full will-change-transform"
              style={{
                transform: `translateX(-${currentBanner * 100}%)`,
                transition: "transform 500ms cubic-bezier(.4,0,.2,1)",
              }}
            >
              {BANNERS.map((src, i) => (
                <div key={i} className="w-full h-full shrink-0">
                  {failedBanners.includes(i) ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-950 via-[#071a12] to-[#101914] text-center">
                      <BrandLogo alt="ShariaEarn++" width={56} height={56} className="h-14 w-14 object-contain opacity-90" />
                      <span className="text-[10px] font-semibold tracking-[0.2em] text-emerald-100/70">SHARIAEARN++</span>
                    </div>
                  ) : (
                    <img
                      src={src}
                      alt={`Banner ShariaEarn ${i + 1}`}
                      className="h-full w-full object-cover"
                      loading={i === currentBanner ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      onError={() => setFailedBanners((previous) => previous.includes(i) ? previous : [...previous, i])}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
              {BANNERS.map((_, i) => (
                <button
                  key={i}
                  onClick={() => goTo(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === currentBanner
                      ? "w-6 bg-amber-400"
                      : "w-1.5 bg-white/40 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ─── 7. Market Ticker ─── */}
        <div className="pt-4">
          <MarketTicker />
        </div>

        {/* ─── 8. Pasar Populer ─── */}
        <section id="market-section" className="scroll-mt-16 pt-2">
          <div className="flex items-center justify-between px-4 py-2">
            <h2 className="text-sm font-bold">Pasar Populer</h2>
            <span className="text-[11px] text-muted-foreground">
              {market[0]?.source ? `LIVE • ${market[0].source}` : "Menunggu data live"}
            </span>
          </div>

          {market.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              Memuat pasar...
            </div>
          ) : (
            <div className="divide-y divide-border border-y border-border">
              {market
                .filter((m) => MARKET_META[m.name])
                .map((t) => (
                  <MarketRow key={t.name} t={t} />
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}