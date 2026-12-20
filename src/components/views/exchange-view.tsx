"use client";

import { useState, useEffect } from "react";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { ArrowLeft, Loader2, ArrowRightLeft, Check } from "lucide-react";
import { EXCHANGE_RATES, EXCHANGEABLE_WALLET_ASSETS } from "@/lib/types";
import type { WalletData } from "@/lib/types";
import { toFixedSafe, toLocaleSafe, toNumberSafe } from "@/lib/utils";

type Direction = "idr-to-asset" | "asset-to-idr";

const CURRENCIES = EXCHANGEABLE_WALLET_ASSETS.map(({ key, label, exchangeInputDecimals }) => ({
  key,
  label,
  exchangeInputDecimals,
}));

export function ExchangeView() {
  const setView = useApp((s) => s.setView);
  const wallet = useApp((s) => s.wallet);
  const refreshWallet = useApp((s) => s.refreshWallet);

  const [direction, setDirection] = useState<Direction>("idr-to-asset");
  const [selectedAsset, setSelectedAsset] = useState("usdt");
  const [inputAmount, setInputAmount] = useState("");
  const [semua, setSemua] = useState(false);
  const [loading, setLoading] = useState(false);
  const [usdtIdrRate, setUsdtIdrRate] = useState<number | null>(null);
  const [rateSource, setRateSource] = useState("");
  const [rateUpdatedAt, setRateUpdatedAt] = useState("");
  useEffect(() => {
    let disposed = false;
    let active = false;
    const load = async () => {
      if (active || disposed) return;
      active = true;
      try {
        const response = await fetch("/api/market?rates=exchange", { cache: "no-store" });
        const payload = await response.json() as { ok?: boolean; data?: { rate?: number; source?: string; updatedAt?: string } };
        if (!response.ok || payload.ok !== true || !Number.isFinite(payload.data?.rate)) throw new Error("Kurs live tidak tersedia");
        if (!disposed) { setUsdtIdrRate(payload.data!.rate!); setRateSource(payload.data!.source || ""); setRateUpdatedAt(payload.data!.updatedAt || ""); }
      } catch { if (!disposed) setUsdtIdrRate(null); }
      finally { active = false; }
    };
    void load();
    const timer = window.setInterval(() => void load(), 60000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, []);

  const target = CURRENCIES.find((c) => c.key === selectedAsset)!;
  const rate = selectedAsset === "usdt" ? usdtIdrRate : EXCHANGE_RATES[selectedAsset as keyof typeof EXCHANGE_RATES];
  const rateValue = rate ?? 0;
  const isIdrToAsset = direction === "idr-to-asset";

  // Balances
  const idrBalance = toNumberSafe(wallet?.idr);
  const assetBalance = toNumberSafe(wallet?.[selectedAsset as keyof WalletData]);
  const sourceBalance = isIdrToAsset ? idrBalance : assetBalance;
  const decimals = isIdrToAsset ? 0 : target.exchangeInputDecimals;

  // Parse input
  const numAmount = semua
    ? parseFloat(toFixedSafe(sourceBalance, isIdrToAsset ? 0 : decimals))
    : parseFloat(inputAmount || "0") || 0;

  // Calculate estimated receive
  const estReceive = rateValue > 0 ? (isIdrToAsset ? numAmount / rateValue : numAmount * rateValue) : 0;

  const handleSemua = () => {
    const next = !semua;
    setSemua(next);
    if (next) {
      const val = toFixedSafe(sourceBalance, isIdrToAsset ? 0 : decimals);
      setInputAmount(val);
      const label = isIdrToAsset
        ? `Rp ${toLocaleSafe(Math.floor(idrBalance), "id-ID")}`
        : `${val} ${target.label}`;
      toast.success(`Menggunakan seluruh saldo: ${label}`);
    } else {
      setInputAmount("");
    }
  };

  const handleSwapDirection = () => {
    setDirection((d) => (d === "idr-to-asset" ? "asset-to-idr" : "idr-to-asset"));
    setInputAmount("");
    setSemua(false);
  };

  const handleExchange = async () => {
    if (selectedAsset === "usdt" && !(rateValue > 0)) { toast.error("Kurs USDT/IDR live belum tersedia. Coba kembali sebentar lagi."); return; }
    if (numAmount <= 0) {
      toast.error(isIdrToAsset ? "Masukkan jumlah IDR" : `Masukkan jumlah ${target.label}`);
      return;
    }
    if (numAmount > sourceBalance + 1e-10) {
      toast.error(isIdrToAsset ? "Saldo IDR tidak cukup" : `Saldo ${target.label} tidak cukup`);
      return;
    }

    const from = isIdrToAsset ? "idr" : selectedAsset;
    const to = isIdrToAsset ? selectedAsset : "idr";

    setLoading(true);
    const res = await api.exchange(from, to, numAmount);
    setLoading(false);

    if (!res.ok) {
      toast.error(res.error || "Penukaran gagal");
      return;
    }
    const serverData = res.data as { receivedAmount?: number; newBalance?: number };
    await refreshWallet();

    const receivedNum = toNumberSafe(serverData?.receivedAmount);

    if (isIdrToAsset) {
      const receivedDisplay = serverData?.receivedAmount != null
        ? toFixedSafe(receivedNum, 5)
        : toFixedSafe(estReceive, 5);
      toast.success(
        `Berhasil menukar Rp ${toLocaleSafe(numAmount, "id-ID")} → ${receivedDisplay} ${target.label}`
      );
    } else {
      const receivedDisplay = serverData?.receivedAmount != null
        ? toLocaleSafe(Math.floor(receivedNum), "id-ID")
        : toLocaleSafe(Math.floor(estReceive), "id-ID");
      toast.success(
        `Berhasil menukar ${toFixedSafe(numAmount, decimals)} ${target.label} → Rp ${receivedDisplay}`
      );
    }

    setInputAmount("");
    setSemua(false);
  };

  const titleText = isIdrToAsset ? `IDR TO ${target.label}` : `${target.label} TO IDR`;

  return (
    <div className="exchange-view flex w-full min-w-0 flex-col overflow-x-hidden">
      <header className="exchange-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
        <div className="flex items-center gap-3 px-4 h-14">
          <button onClick={() => setView("home")} aria-label="Kembali">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold">Transfer</h1>
        </div>
      </header>

      <div className="exchange-content w-full min-w-0 px-4 py-4 space-y-4 overflow-x-hidden">
        {/* Title */}
        <div className="text-center">
          <h2 className="text-lg font-bold">Penukaran Mata Uang</h2>
          <p className="text-xs text-muted-foreground">{titleText}</p>
        </div>

        {/* From card */}
        <div className="exchange-panel min-w-0 overflow-hidden rounded-2xl bg-card border border-border p-4">
          <div className="flex min-w-0 items-center justify-between gap-2 mb-2">
            <span className="min-w-0 text-[11px] text-muted-foreground">Dari</span>
            <span className="min-w-0 max-w-[72%] truncate text-right text-[11px] text-muted-foreground">
              {isIdrToAsset ? (
                <>Saldo: Rp {toLocaleSafe(idrBalance, "id-ID", { maximumFractionDigits: 0 })}</>
              ) : (
                <>Saldo: {toFixedSafe(assetBalance, decimals)} {target.label}</>
              )}
            </span>
          </div>
          <div className="flex w-full min-w-0 items-center gap-2">
            {isIdrToAsset ? (
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary">
                <span className="text-sm font-bold text-amber-400">Rp</span>
                <span className="text-sm font-semibold">IDR</span>
              </div>
            ) : (
              <div className="relative">
                <select
                  value={selectedAsset}
                  onChange={(e) => {
                    setSelectedAsset(e.target.value);
                    setInputAmount("");
                    setSemua(false);
                  }}
                  className="appearance-none w-[6.5rem] max-w-[42%] min-w-0 shrink-0 pl-3 pr-7 py-2 rounded-lg bg-secondary text-sm font-semibold focus:outline-none cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <svg
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none"
                  viewBox="0 0 12 12"
                  fill="none"
                >
                  <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
            )}
            <input
              value={inputAmount}
              onChange={(e) => {
                setSemua(false);
                if (isIdrToAsset) {
                  // IDR: digits only
                  const v = e.target.value.replace(/\D/g, "");
                  setInputAmount(v);
                } else {
                  // Crypto: allow decimal
                  const v = e.target.value;
                  setInputAmount(v);
                }
              }}
              placeholder="0"
              inputMode={isIdrToAsset ? "numeric" : "decimal"}
              className="h-11 w-0 min-w-0 flex-1 overflow-hidden bg-transparent text-right text-sm font-bold tabular-nums tracking-tight focus:outline-none sm:text-xl"
            />
          </div>

          {/* Semua checkbox */}
          <label className="mt-3 flex items-center gap-2 cursor-pointer select-none">
            <button
              type="button"
              onClick={handleSemua}
              className={`h-5 w-5 rounded-md border-2 flex items-center justify-center transition-colors ${
                semua
                  ? "bg-emerald-500 border-emerald-500"
                  : "border-border bg-background hover:border-emerald-500/50"
              }`}
              aria-checked={semua}
              role="checkbox"
            >
              {semua && <Check className="h-3.5 w-3.5 text-emerald-950" strokeWidth={3} />}
            </button>
            <span className="text-xs font-medium text-muted-foreground">
              {isIdrToAsset
                ? "Semua (gunakan seluruh saldo IDR)"
                : `Semua (gunakan seluruh saldo ${target.label})`}
            </span>
          </label>
        </div>

        {/* Swap/reverse button */}
        <div className="flex justify-center -my-2 relative z-10">
          <button
            onClick={handleSwapDirection}
            className="h-10 w-10 rounded-full bg-emerald-500 border-4 border-background flex items-center justify-center hover:bg-emerald-400 transition-colors"
            aria-label="Balik arah penukaran"
          >
            <ArrowRightLeft className="h-4 w-4 text-emerald-950" />
          </button>
        </div>

        {/* To card */}
        <div className="exchange-panel min-w-0 overflow-hidden rounded-2xl bg-card border border-border p-4">
          <div className="flex min-w-0 items-center justify-between gap-2 mb-2">
            <span className="min-w-0 max-w-[72%] truncate text-right text-[11px] text-muted-foreground">Ke</span>
            <span className="min-w-0 max-w-[72%] truncate text-right text-[11px] text-muted-foreground">
              {isIdrToAsset ? (
                <>Saldo: {toFixedSafe(wallet?.[selectedAsset as keyof WalletData], 5)}</>
              ) : (
                <>Saldo: Rp {toLocaleSafe(idrBalance, "id-ID", { maximumFractionDigits: 0 })}</>
              )}
            </span>
          </div>
          <div className="flex w-full min-w-0 items-center gap-2">
            {isIdrToAsset ? (
              // To = crypto dropdown
              <div className="relative">
                <select
                  value={selectedAsset}
                  onChange={(e) => {
                    setSelectedAsset(e.target.value);
                    setInputAmount("");
                    setSemua(false);
                  }}
                  className="appearance-none flex max-w-[8.5rem] shrink-0 items-center gap-1.5 pl-3 pr-8 py-2 rounded-lg bg-secondary text-sm font-semibold focus:outline-none cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <svg
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none"
                  viewBox="0 0 12 12"
                  fill="none"
                >
                  <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
            ) : (
              // To = IDR
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary">
                <span className="text-sm font-bold text-amber-400">Rp</span>
                <span className="text-sm font-semibold">IDR</span>
              </div>
            )}
            <input
              value={estReceive > 0
                ? (isIdrToAsset ? estReceive.toFixed(5) : Math.floor(estReceive).toLocaleString("id-ID"))
                : ""}
              readOnly
              placeholder={isIdrToAsset ? "0.00000" : "0"}
              className="h-11 w-0 min-w-0 flex-1 overflow-hidden bg-transparent text-right text-sm font-bold tabular-nums tracking-tight text-emerald-400 focus:outline-none sm:text-xl"
            />
          </div>
        </div>

        {/* Rate info */}
        <div className="rounded-xl bg-secondary/50 border border-border p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Kurs</span>
            <span className="text-xs font-semibold">
{rateValue > 0 ? `1 ${target.label} = Rp ${rateValue.toLocaleString("id-ID", { maximumFractionDigits: 2 })}` : "Memuat kurs live..."}
            </span>
          </div>
          {selectedAsset === "usdt" && rateValue > 0 && (
            <p className="mt-1 text-[10px] text-muted-foreground text-right">Sumber: {rateSource}{rateUpdatedAt ? ` • ${new Date(rateUpdatedAt).toLocaleTimeString("id-ID")}` : ""}</p>
          )}
        </div>

        {/* Summary */}
        {numAmount > 0 && (
          <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Anda membayar</span>
              <span className="font-semibold tabular-nums">
                {isIdrToAsset
                  ? `Rp ${numAmount.toLocaleString("id-ID")}`
                  : `${toFixedSafe(numAmount, decimals)} ${target.label}`}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Anda terima</span>
              <span className="font-semibold tabular-nums text-emerald-400">
                {isIdrToAsset
                  ? `${estReceive.toFixed(5)} ${target.label}`
                  : `Rp ${Math.floor(estReceive).toLocaleString("id-ID")}`}
              </span>
            </div>
          </div>
        )}

        {/* Submit */}
        <button
          onClick={handleExchange}
          disabled={loading || numAmount <= 0 || (selectedAsset === "usdt" && !(rateValue > 0))}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Konfirmasi Penukaran"}
        </button>
      </div>
    </div>
  );
}