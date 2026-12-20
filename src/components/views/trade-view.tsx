"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import {
  Loader2,
  Check,
  Pencil,
  Wallet,
  Minus,
  Plus,
  Info,
  Menu,
  Bell,
} from "lucide-react";
import type { TradeResult } from "@/lib/types";
import { toNumberSafe, toFixedSafe } from "@/lib/utils";

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  t: number;
  volume: number;
}

interface OrderRow {
  price: string;
  qty: string;
  pct: number;
}

interface TradeMarketData {
  symbol: string;
  source: string;
  price: number;
  change: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  candles: Candle[];
  asks: OrderRow[];
  bids: OrderRow[];
  updatedAt: string;
  stale: boolean;
}

const TIME_PERIODS = [
  { key: "1m", label: "1m" },
  { key: "5m", label: "5m" },
  { key: "15m", label: "15m" },
  { key: "1H", label: "1H" },
  { key: "4H", label: "4H" },
  { key: "1D", label: "1D" },
];

const MULTIPLIERS = [0.01, 0.04, 0.16, 1.2, 2.4];
const MIN_TRADE_BALANCE = 5;
const MAX_MANUAL_MULTIPLIER = 1_000_000;

function formatMultiplier(value: number): string {
  return value.toString().replace(".", ",");
}

function normalizeDecimalInput(value: string): string {
  const normalized = value.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [integerPart = "", ...fractionParts] = normalized.split(",");
  const whole = integerPart || (fractionParts.length ? "0" : "");
  return fractionParts.length ? whole + "," + fractionParts.join("").slice(0, 8) : whole;
}

function parseDecimalInput(value: string): number {
  const normalized = value.replace(",", ".");
  if (!normalized || normalized === ".") return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatUsdt(value: number, digits = 4): string {
  return value.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const COLOR_UP = "#00e676";
const COLOR_DOWN = "#ff1744";
const COLOR_GRID = "rgba(255,255,255,0.06)";
const COLOR_PRICE_LINE = "#ffd54f";

// BUG-FIX: Per-asset tangan (lot) size.
// 1 tangan represents a fraction of 1 full unit of the asset.
// Previously the code treated 1 tangan = 1 full unit, making margin 5x too high for PAXG.
const TANGAN_SIZE: Record<string, number> = {
  PAXG: 0.20,
  BTC: 0.001,
  ETH: 0.01,
  GOLD: 0.01,
  HT: 1,
  TEST: 1,
};

function getTanganSize(symbol: string): number {
  return TANGAN_SIZE[symbol] ?? 1;
}


export function TradeView() {
  const market = useApp((s) => s.market);
  const wallet = useApp((s) => s.wallet);
  const tradeSymbol = useApp((s) => s.tradeSymbol);
  const tradeDirection = useApp((s) => s.tradeDirection);

  const tick = market.find((m) => m.symbol === tradeSymbol);

  const [activeTab, setActiveTab] = useState<"long" | "short">(
    tradeDirection === "short" ? "short" : "long"
  );
  const [activePeriod, setActivePeriod] = useState("1m");
  const [quantity, setQuantity] = useState("");
  const [multiplier, setMultiplier] = useState(0.01);
  const [manualMultiplier, setManualMultiplier] = useState("0,01");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<TradeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [marketDetails, setMarketDetails] = useState<TradeMarketData | null>(null);
  const [marketError, setMarketError] = useState("");
  const [marketLoading, setMarketLoading] = useState(true);

  // BUG-FIX: Apply tangan size so margin = quantityNum * tanganSize * price / leverage.
  // Previously: margin = quantityNum * (price / leverage) — missing tanganSize factor.
  const tanganSize = getTanganSize(tradeSymbol);
  const currentPrice = marketDetails?.price ?? toNumberSafe(tick?.price) ?? 0;
  const priceUp = (marketDetails?.change ?? toNumberSafe(tick?.change)) >= 0;
  const candles = marketDetails?.candles ?? [];
  const asks = marketDetails?.asks ?? [];
  const bids = marketDetails?.bids ?? [];
  const canTrade = Boolean(marketDetails && !marketDetails.stale && !marketLoading && marketDetails.price > 0 && !marketError);
  const direction = activeTab === "short" ? "short" : "long";
  const quantityNum = parseDecimalInput(quantity);
  // CRITICAL FIX: wallet.usdt may arrive as string/Decimal at runtime.
  // `|| 0` doesn't convert — non-empty string "0" is truthy, so toFixed crashes.
  const usdtBalance = toNumberSafe(wallet?.usdt);

  const isManualMode = multiplier === -1;
  const manualNum = parseDecimalInput(manualMultiplier);
  const effectiveMultiplier = isManualMode ? manualNum : multiplier;
  const manualValid = !isManualMode || (
    Number.isFinite(manualNum) &&
    manualNum >= 0.01 &&
    manualNum <= MAX_MANUAL_MULTIPLIER
  );
  const rawRequiredMargin =
    quantityNum > 0 && effectiveMultiplier > 0 && currentPrice > 0
      ? (quantityNum * tanganSize * currentPrice) / effectiveMultiplier
      : 0;
  const requiredMargin = Number.isFinite(rawRequiredMargin)
    ? Math.round((rawRequiredMargin + Number.EPSILON) * 10_000) / 10_000
    : 0;
  const hasRequiredAmount =
    quantityNum > 0 &&
    Number.isFinite(quantityNum) &&
    effectiveMultiplier >= 0.01 &&
    manualValid &&
    currentPrice > 0 &&
    requiredMargin > 0;
  const balanceSufficient =
    hasRequiredAmount &&
    usdtBalance >= MIN_TRADE_BALANCE &&
    requiredMargin <= usdtBalance;

  const adjustQuantity = (direction: -1 | 1) => {
    const next = Math.min(
      1_000_000,
      Math.max(0, Number((quantityNum + direction * 0.01).toFixed(8)))
    );
    setQuantity(next === 0 ? "" : formatMultiplier(next));
  };

  // Load real public candlesticks, 24h statistics, and order book.
  // No local/random market values are used when the provider is unavailable.
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    setMarketDetails(null);
    setMarketError("");
    setMarketLoading(true);

    const loadMarketDetails = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const params = new URLSearchParams({
          symbol: tradeSymbol,
          interval: activePeriod,
        });
        const response = await fetch("/api/market?" + params.toString(), {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        });
        const payload = await response.json() as {
          ok?: boolean;
          error?: string;
          data?: TradeMarketData;
        };
        if (!response.ok || !payload.ok || !payload.data) {
          throw new Error(payload.error || "Data pasar live tidak tersedia");
        }
        const data = payload.data;
        if (
          !Number.isFinite(data.price) || data.price <= 0 ||
          !Array.isArray(data.candles) || data.candles.length < 2 ||
          !Array.isArray(data.asks) || !data.asks.length ||
          !Array.isArray(data.bids) || !data.bids.length
        ) {
          throw new Error("Data candlestick atau order book belum lengkap");
        }
        if (!cancelled) {
          setMarketDetails(data);
          setMarketError("");
        }
      } catch (error) {
        if (!cancelled) {
          setMarketDetails(null);
          setMarketError(error instanceof Error ? error.message : "Data pasar live tidak tersedia");
        }
      } finally {
        inFlight = false;
        if (!cancelled) setMarketLoading(false);
      }
    };

    void loadMarketDetails();
    const refreshId = window.setInterval(() => void loadMarketDetails(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, [tradeSymbol, activePeriod]);

  // ── Handlers ──
  const handleTradeClick = () => {
    if (!canTrade) return toast.error("Data pasar live belum tersedia. Order dinonaktifkan sementara.");
    if (quantityNum <= 0 || !Number.isFinite(quantityNum)) return toast.error("Masukkan jumlah tangan yang valid");
    if (isManualMode && !manualValid) {
      return toast.error("Pengganda manual minimal 0,01X dan maksimal 1.000.000X");
    }
    if (!Number.isFinite(effectiveMultiplier) || effectiveMultiplier < 0.01) {
      return toast.error("Pilih pengganda yang valid");
    }
    if (usdtBalance < MIN_TRADE_BALANCE) {
      return toast.error("Saldo minimum untuk mulai trading adalah 5 USDT");
    }
    if (requiredMargin > usdtBalance) {
      return toast.error("Saldo USDT tidak cukup. Kebutuhan: " + formatUsdt(requiredMargin, 4) + " USDT");
    }
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setConfirmOpen(false);
    if (!canTrade || !marketDetails) {
      return toast.error("Data pasar live tidak tersedia. Trade belum dikirim.");
    }
    setLoading(true);
    const tradePrice = marketDetails.price;
    const previewMargin = quantityNum * tanganSize * (tradePrice / effectiveMultiplier);
    const res = await api.tradeOpen(tradeSymbol, direction, quantityNum, effectiveMultiplier, previewMargin, tradePrice);
    setLoading(false);
    if (!res.ok) return toast.error(res.error || "Trade gagal");

    // The server recalculates margin and entry price from the live market source.
    await useApp.getState().refreshWallet();
    await useApp.getState().refreshTransactions();
    const actualStake = toNumberSafe(res.data?.stake) || previewMargin;
    const actualEntryPrice = toNumberSafe(res.data?.entryPrice) || tradePrice;
    setResult({
      direction,
      stake: actualStake,
      newBalance: toNumberSafe(useApp.getState().wallet?.usdt),
      entryPrice: actualEntryPrice,
      exitPrice: 0,
      symbol: tradeSymbol,
    });
    setQuantity("");
  };

  // Unified Trade workspace: market chart, order book and order controls in one scrollable page.
  return (
    <div className="trade-view trade-workspace-view">
      <div className="trade-workspace-scroll">
        <div className="trade-workspace-brand">
          <span className="trade-brand-menu" aria-hidden="true"><Menu className="h-6 w-6" /></span>
          <span className="trade-brand-name">Sharia<span>Earn++</span></span>
          <span className="trade-brand-notice" aria-hidden="true"><Bell className="h-6 w-6" /><i /></span>
        </div>

        <header className="trade-workspace-market">
          <div className="trade-market-quote">
            <div className="trade-market-symbol">
              <span>{tradeSymbol}/USDT</span>
              <small>{marketDetails?.source || (marketLoading ? "Memuat harga live..." : "Sumber harga")}</small>
            </div>
            <div className="trade-market-price">
              <strong className={priceUp ? "is-up" : "is-down"}>{toFixedSafe(currentPrice, 4)}</strong>
              <span className={priceUp ? "is-up" : "is-down"}>
                {priceUp ? "+" : ""}{toFixedSafe(marketDetails?.change ?? tick?.change, 2)}%
              </span>
            </div>
            <div className="trade-balance-strip">
              <Wallet className="h-4 w-4 shrink-0" />
              <div className="trade-balance-copy">
                <span>Saldo Saya</span>
                <strong>{formatUsdt(usdtBalance, 5)} USDT</strong>
              </div>
            </div>
          </div>
        </header>

        <div className="trade-market-panels">
          <section className="trade-chart-panel" aria-label="Grafik harga">
            <div className="trade-panel-timeframes">
              <div className="trade-period-buttons">
                {TIME_PERIODS.map((p) => (
                  <button
                    type="button"
                    key={p.key}
                    onClick={() => setActivePeriod(p.key)}
                    className={activePeriod === p.key ? "is-selected" : ""}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span>{marketDetails?.stale ? "Data tersimpan" : marketDetails ? "Live" : marketLoading ? "..." : "Offline"}</span>
            </div>
            <div className="trade-chart-canvas">
              {marketError ? (
                <div className="trade-market-error">
                  {marketError}. Grafik dan order dinonaktifkan sampai data aktual tersedia.
                </div>
              ) : (
                <CandleChart candles={candles} currentPrice={currentPrice} />
              )}
            </div>
          </section>

          <section className="trade-orderbook-panel" aria-label="Order book">
            <div className="trade-orderbook-heading">
              <strong>Order Book</strong>
            </div>
            <div className="trade-orderbook-labels">
              <span>Harga (USDT)</span>
              <span>Jumlah (PAXG)</span>
            </div>
            {asks.length > 0 ? asks.slice(0, 4).map((row, i) => (
              <OrderBookRow key={"ask-" + i} {...row} side="ask" />
            )) : (
              <p className="trade-empty-market">{marketLoading ? "Memuat..." : "Ask tidak tersedia"}</p>
            )}
            <div className={"trade-orderbook-current " + (priceUp ? "is-up" : "is-down")}>
              <strong>{toFixedSafe(currentPrice, 4)}</strong>
              <span>Harga Terkini</span>
            </div>
            {bids.length > 0 ? bids.slice(0, 4).map((row, i) => (
              <OrderBookRow key={"bid-" + i} {...row} side="bid" />
            )) : (
              <p className="trade-empty-market">{marketLoading ? "Memuat..." : "Bid tidak tersedia"}</p>
            )}
          </section>
        </div>

        <div className="trade-direction-toggle" role="group" aria-label="Arah transaksi">
          <button
            type="button"
            onClick={() => setActiveTab("long")}
            aria-pressed={activeTab === "long"}
            className={activeTab === "long" ? "is-active-long" : ""}
          >
            Panjang (Long)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("short")}
            aria-pressed={activeTab === "short"}
            className={activeTab === "short" ? "is-active-short" : ""}
          >
            Pendek (Short)
          </button>
        </div>

        <section className="trade-workspace-controls">
          <div className="trade-control-title">
            <strong>Pilih Pengganda (Leverage)</strong>
            <span>5 pilihan + Manual</span>
          </div>
          <div className="trade-multiplier-grid">
            {MULTIPLIERS.map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => {
                  setMultiplier(m);
                  setManualMultiplier(formatMultiplier(m));
                }}
                className={multiplier === m ? "is-selected" : ""}
                aria-pressed={multiplier === m}
              >
                {formatMultiplier(m)}X
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMultiplier(-1)}
              className={"trade-manual-button " + (isManualMode ? "is-selected" : "")}
              aria-pressed={isManualMode}
            >
              <Pencil className="h-3.5 w-3.5" />
              Manual
            </button>
          </div>

          {isManualMode && (
            <div className="trade-manual-input-wrap">
              <label htmlFor="trade-manual-multiplier">Pengganda Manual (X)</label>
              <input
                id="trade-manual-multiplier"
                type="text"
                value={manualMultiplier}
                onChange={(e) => setManualMultiplier(normalizeDecimalInput(e.target.value))}
                placeholder="Contoh: 10 atau 25,5"
                inputMode="decimal"
                aria-invalid={!manualValid}
                className={manualValid ? "" : "is-invalid"}
              />
              {!manualValid && (
                <p>Pengganda minimal 0,01X dan maksimal 1.000.000X.</p>
              )}
            </div>
          )}

          <div className="trade-quantity-block">
            <div className="trade-input-label-row">
              <strong>Jumlah Tangan <Info className="trade-info-icon" aria-hidden="true" /></strong>
              <span>1 tangan = {formatMultiplier(tanganSize)} {tradeSymbol}</span>
            </div>
            <div className="trade-quantity-stepper">
              <button
                type="button"
                onClick={() => adjustQuantity(-1)}
                disabled={quantityNum <= 0}
                aria-label="Kurangi jumlah tangan"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(normalizeDecimalInput(e.target.value))}
                placeholder="0,5"
                inputMode="decimal"
                aria-label="Jumlah tangan"
              />
              <button
                type="button"
                onClick={() => adjustQuantity(1)}
                aria-label="Tambah jumlah tangan"
                disabled={quantityNum >= 1_000_000}
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>
        </section>

      </div>

      <footer className="trade-action-footer">
        <button
          type="button"
          onClick={handleTradeClick}
          disabled={loading || !canTrade || !hasRequiredAmount}
          className={"trade-open-button " + (direction === "long" ? "is-long" : "is-short")}
          aria-live="polite"
        >
          <span className="trade-open-title">
            {loading ? (
              <><Loader2 className="h-5 w-5 animate-spin" /> Memproses...</>
            ) : (
              direction === "long" ? "Buka Posisi Panjang (Long)" : "Buka Posisi Pendek (Short)"
            )}
          </span>
          <span
            className={
              "trade-open-required " +
              (hasRequiredAmount ? (balanceSufficient ? "is-sufficient" : "is-insufficient") : "is-idle")
            }
          >
            Required: {hasRequiredAmount ? formatUsdt(requiredMargin, 4) + " USDT" : "— USDT"}
          </span>
        </button>
      </footer>

        {/* Modals */}
        {confirmOpen && (
          <Modal onClose={() => setConfirmOpen(false)}>
            <h3 className="text-[14px] font-bold text-foreground text-center mb-4">
              {tradeSymbol}
            </h3>
            <div className="rounded-xl bg-secondary/50 border border-border p-3 space-y-2.5">
              <ModalRow
                label="Tipe"
                value={direction === "long" ? "Panjang" : "Pendek"}
                cls={direction === "long" ? "text-emerald-400" : "text-red-400"}
              />
              <ModalRow label="Jumlah tangan" value={String(quantityNum)} />
              <ModalRow
                label="Pengganda"
                value={isManualMode ? `${manualNum}X (Manual)` : `${formatMultiplier(multiplier)}X`}
              />
              <ModalRow label="Harga Masuk" value={toFixedSafe(currentPrice, 4)} />
              <ModalRow
                label="Estimasi Margin"
                value={`${toFixedSafe(quantityNum * tanganSize * (currentPrice / effectiveMultiplier), 4)} USDT`}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                onClick={() => setConfirmOpen(false)}
                className="h-10 rounded-xl bg-secondary border border-border text-[12px] font-semibold text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleConfirm}
                className={`h-10 rounded-xl text-[12px] font-bold transition-colors ${
                  direction === "long"
                    ? "bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                    : "bg-red-500 text-white hover:bg-red-400"
                }`}
              >
                Konfirmasi
              </button>
            </div>
          </Modal>
        )}

        {result && (
          <Modal onClose={() => setResult(null)} dismissable={false}>
            <div className="text-center">
              <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3 bg-amber-500/20 border-2 border-amber-500/40">
                <Check className="h-7 w-7 text-amber-400" strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-black text-amber-400">
                Trade Selesai
              </h3>

              <div className="w-full h-px bg-border my-3" />

              <div className="mt-1 rounded-xl p-4 border border-amber-700/30 bg-amber-950/20">
                <p className="text-[11px] font-bold leading-snug text-red-400 tracking-wide">
                  HUBUNGI INSTRUKTUR UNTUK INFORMASI LEBIH LANJUT
                </p>
                <p className="text-sm font-black text-amber-400 mt-2">
                  TRANSAKSI SEDANG DI PROSES
                </p>

                <div className="mt-3 pt-3 border-t border-amber-700/20 space-y-2 text-left">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">Harga Masuk</span>
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {toFixedSafe(result.entryPrice, 2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">Harga Keluar</span>
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {result.exitPrice > 0 ? toFixedSafe(result.exitPrice, 2) : "Menunggu..."}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-xl p-3 bg-orange-900/20 border border-orange-700/30 text-left">
                <p className="text-[11px] leading-relaxed text-orange-300/90">
                  Silahkan Simpan tangkapan layar ini
                </p>
              </div>

              <button
                onClick={() => setResult(null)}
                className="w-full h-11 mt-4 rounded-xl bg-secondary border border-border text-sm font-bold text-foreground hover:bg-accent transition-colors"
              >
                Tutup
              </button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

/* ═══ Sub Components ═══ */

function OrderBookRow({
  price,
  qty,
  pct,
  side,
}: OrderRow & { side: "ask" | "bid" }) {
  return (
    <div className={"trade-orderbook-row flex items-center px-2 py-[4px] relative overflow-hidden " + (side === "ask" ? "is-ask" : "is-bid")}>
      <div
        className="absolute inset-y-0 right-0 trade-orderbook-depth"
        style={{
          width: `${pct}%`,
          background:
            side === "ask" ? "rgba(255,23,68,0.08)" : "rgba(0,230,118,0.08)",
        }}
      />
      <span
        className={`flex-1 text-[12px] tabular-nums relative z-10 font-medium ${
          side === "ask" ? "text-red-400" : "text-emerald-400"
        }`}
      >
        {price}
      </span>
      <span className="flex-1 min-w-0 text-right text-[10px] sm:text-[12px] text-muted-foreground tabular-nums relative z-10">
        {qty}
      </span>
    </div>
  );
}

function ModalRow({
  label,
  value,
  cls,
}: {
  label: string;
  value: string;
  cls?: string;
}) {
  return (
    <div className="flex justify-between text-[12px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-semibold tabular-nums text-foreground ${cls || ""}`}>
        {value}
      </span>
    </div>
  );
}

function CandleChart({
  candles,
  currentPrice,
}: {
  candles: Candle[];
  currentPrice: number;
}) {
  const W = 400;
  const chartH = 180;
  const volH = 40;
  const H = chartH + volH;
  const pad = 6;

  if (candles.length < 2)
    return (
      <div className="h-full bg-background flex items-center justify-center text-xs text-muted-foreground">
        Menunggu data candlestick aktual...
      </div>
    );

  const max = Math.max(...candles.map((c) => c.high), currentPrice);
  const min = Math.min(...candles.map((c) => c.low), currentPrice);
  const range = max - min || 1;
  const maxVol = Math.max(...candles.map((c) => c.volume), 1);
  const slotW = W / candles.length;
  const bodyW = Math.max(2, slotW * 0.5);

  const y = (p: number) => pad + ((max - p) / range) * (chartH - pad * 2);
  const volY = (v: number) => chartH + volH - (v / maxVol) * (volH - 3);

  const priceLabels = [
    max,
    min + range * 0.25,
    min + range * 0.5,
    min + range * 0.75,
    min,
  ];

  return (
    <div className="h-full bg-background relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full block"
        preserveAspectRatio="none"
      >
        {[0.25, 0.5, 0.75].map((g) => (
          <line
            key={g}
            x1={0}
            x2={W}
            y1={pad + g * (chartH - pad * 2)}
            y2={pad + g * (chartH - pad * 2)}
            stroke={COLOR_GRID}
            strokeWidth={0.5}
          />
        ))}
        <line
          x1={0}
          x2={W}
          y1={chartH}
          y2={chartH}
          stroke={COLOR_GRID}
          strokeWidth={0.5}
        />

        {candles.map((c, i) => {
          const cx = i * slotW + slotW / 2;
          return (
            <rect
              key={`v${i}`}
              x={cx - bodyW / 2}
              y={volY(c.volume)}
              width={bodyW}
              height={chartH + volH - volY(c.volume)}
              fill={c.close >= c.open ? COLOR_UP : COLOR_DOWN}
              opacity={0.2}
            />
          );
        })}

        {candles.map((c, i) => {
          const up = c.close >= c.open;
          const color = up ? COLOR_UP : COLOR_DOWN;
          const cx = i * slotW + slotW / 2;
          const bodyTop = y(Math.max(c.open, c.close));
          const bodyBot = y(Math.min(c.open, c.close));
          return (
            <g key={i}>
              <line
                x1={cx}
                x2={cx}
                y1={y(c.high)}
                y2={y(c.low)}
                stroke={color}
                strokeWidth={0.8}
                opacity={0.5}
              />
              <rect
                x={cx - bodyW / 2}
                y={bodyTop}
                width={bodyW}
                height={Math.max(1, bodyBot - bodyTop)}
                fill={color}
                opacity={0.9}
                rx={0.5}
              />
            </g>
          );
        })}

        <line
          x1={0}
          x2={W}
          y1={y(currentPrice)}
          y2={y(currentPrice)}
          stroke={COLOR_PRICE_LINE}
          strokeWidth={0.6}
          strokeDasharray="3 2"
          opacity={0.7}
        />
        <rect
          x={W - 60}
          y={y(currentPrice) - 6}
          width={60}
          height={12}
          rx={2}
          fill={COLOR_PRICE_LINE}
        />
        <text
          x={W - 3}
          y={y(currentPrice) + 2}
          textAnchor="end"
          fill="#0a0a0b"
          fontSize={7}
          fontWeight="bold"
          fontFamily="monospace"
        >
          {toFixedSafe(currentPrice, 2)}
        </text>
      </svg>

      <div className="absolute top-0 right-0 h-full flex flex-col justify-between py-1.5 px-1 text-[9px] text-muted-foreground tabular-nums pointer-events-none">
        {priceLabels.map((p, i) => (
          <span key={i}>{toFixedSafe(p, 2)}</span>
        ))}
      </div>
    </div>
  );
}

function Modal({
  children,
  onClose,
  dismissable = true,
}: {
  children: React.ReactNode;
  onClose: () => void;
  dismissable?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={dismissable ? onClose : undefined}
    >
      <div
        className="w-full max-w-[320px] rounded-2xl bg-card border border-border p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
