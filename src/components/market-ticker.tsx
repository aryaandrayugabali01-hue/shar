"use client";

import { useApp } from "@/lib/store";
import { TrendingUp, TrendingDown } from "lucide-react";
import { toFixedSafe, toNumberSafe } from "@/lib/utils";

export function MarketTicker() {
  const market = useApp((s) => s.market);

  if (market.length === 0) {
    return (
      <div className="border-y border-border bg-card/50 overflow-hidden h-9 flex items-center px-4">
        <span className="text-xs text-muted-foreground">Memuat data pasar...</span>
      </div>
    );
  }

  // Duplicate the array so the marquee loops seamlessly
  const items = [...market, ...market];

  return (
    <div className="border-y border-border bg-card/70 overflow-hidden h-9 flex items-center">
      <div className="ticker-track">
        {items.map((t, i) => {
          const up = t.change >= 0;
          return (
            <div key={i} className="inline-flex items-center gap-1.5 px-3">
              <span className="text-xs font-semibold text-foreground">{t.symbol}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatPrice(t)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${
                  up ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {up ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {up ? "+" : ""}
                {toFixedSafe(t.change, 2)}%
              </span>
              <span className="text-border px-1">|</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatPrice(t: { symbol: string; price: number }) {
  const prefix = "$";
  if (t.symbol === "BTC") return prefix + toNumberSafe(t.price).toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (t.symbol === "HT" || t.symbol === "TEST") return prefix + toFixedSafe(t.price, 4);
  return prefix + toNumberSafe(t.price).toLocaleString("en-US", { maximumFractionDigits: 2 });
}