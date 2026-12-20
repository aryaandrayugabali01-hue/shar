import { errorResponse, jsonResponse } from "@/lib/db";
import { getLiveTradeMarketData, isSupportedTradeInterval } from "@/lib/market-data";
import { getLiveUsdtIdrRate } from "@/lib/exchange-rate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LivePrice = { price: number; change: number };
type PriceSnapshot = {
  fetchedAt: number;
  source: "Kraken" | "Binance" | "CoinGecko";
  prices: Map<string, LivePrice>;
};

type KrakenTicker = {
  c?: string[];
  o?: string;
};

const CACHE_TTL_MS = 5_000;
const MAX_STALE_MS = 60_000;
const runtimeCache = globalThis as typeof globalThis & {
  __shariaEarnLivePrices?: PriceSnapshot;
};

function isValidPrice(price: number, open: number) {
  return Number.isFinite(price) && price > 0 && Number.isFinite(open) && open > 0;
}

async function getKrakenPrices(): Promise<Map<string, LivePrice>> {
  const response = await fetch(
    "https://api.kraken.com/0/public/Ticker?pair=PAXGUSD,XBTUSD,ETHUSD,BNBUSD,SOLUSD,XRPUSD",
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    }
  );
  if (!response.ok) throw new Error(`Kraken HTTP ${response.status}`);

  const payload = await response.json() as {
    error?: string[];
    result?: Record<string, KrakenTicker>;
  };
  if (payload.error?.length || !payload.result) {
    throw new Error(payload.error?.join(", ") || "Invalid Kraken ticker response");
  }

  const prices = new Map<string, LivePrice>();
  for (const [pair, ticker] of Object.entries(payload.result)) {
    const symbol = pair.includes("PAXG")
      ? "PAXG"
      : pair.includes("XBT") || pair.includes("BTC")
        ? "BTC"
        : pair.includes("ETH") ? "ETH"
          : pair.includes("BNB") ? "BNB"
          : pair.includes("SOL") ? "SOL"
          : pair.includes("XRP") ? "XRP"
          : undefined;
    if (!symbol) continue;

    const price = Number(ticker.c?.[0]);
    const open = Number(ticker.o);
    if (isValidPrice(price, open)) {
      prices.set(symbol, { price, change: ((price - open) / open) * 100 });
    }
  }

  if (["PAXG", "BTC", "ETH", "BNB", "SOL", "XRP"].some((symbol) => !prices.has(symbol))) {
    throw new Error("Kraken ticker missing a required market");
  }
  prices.set("USDT", { price: 1, change: 0 });
  return prices;
}

type BinanceTicker = {
  symbol?: string;
  lastPrice?: string;
  openPrice?: string;
  priceChangePercent?: string;
};

async function getBinancePrices(): Promise<Map<string, LivePrice>> {
  const symbols = encodeURIComponent(JSON.stringify(["PAXGUSDT", "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"]));
  const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  let lastError: unknown;

  for (const host of hosts) {
    try {
      const response = await fetch(`${host}/api/v3/ticker/24hr?symbols=${symbols}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error(`Binance HTTP ${response.status}`);

      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) throw new Error("Invalid Binance ticker response");

      const names: Record<string, string> = {
        PAXGUSDT: "PAXG",
        BTCUSDT: "BTC",
        ETHUSDT: "ETH",
        BNBUSDT: "BNB",
        SOLUSDT: "SOL",
        XRPUSDT: "XRP",
      };
      const prices = new Map<string, LivePrice>();
      for (const row of payload as BinanceTicker[]) {
        const symbol = row.symbol ? names[row.symbol] : undefined;
        const price = Number(row.lastPrice);
        const change = Number(row.priceChangePercent);
        if (symbol && Number.isFinite(price) && price > 0 && Number.isFinite(change)) {
          prices.set(symbol, { price, change });
        }
      }
      if (["PAXG", "BTC", "ETH", "BNB", "SOL", "XRP"].some((symbol) => !prices.has(symbol))) {
        throw new Error("Binance ticker missing a required market");
      }
      prices.set("USDT", { price: 1, change: 0 });
      return prices;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Binance market data unavailable");
}

type CoinGeckoPayload = Record<string, { usd?: number; usd_24h_change?: number }>;

async function getCoinGeckoPrices(): Promise<Map<string, LivePrice>> {
  const response = await fetch(
    "https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,bitcoin,ethereum,binancecoin,solana,ripple&vs_currencies=usd&include_24hr_change=true",
    { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5_000) }
  );
  if (!response.ok) throw new Error(`CoinGecko HTTP ${response.status}`);
  const payload = await response.json() as CoinGeckoPayload;
  const mapping = { "pax-gold": "PAXG", bitcoin: "BTC", ethereum: "ETH", binancecoin: "BNB", solana: "SOL", ripple: "XRP" } as const;
  const prices = new Map<string, LivePrice>();
  for (const [id, symbol] of Object.entries(mapping)) {
    const price = Number(payload[id]?.usd);
    const change = Number(payload[id]?.usd_24h_change);
    if (Number.isFinite(price) && price > 0 && Number.isFinite(change)) {
      prices.set(symbol, { price, change });
    }
  }
  if (prices.size !== 6) throw new Error("CoinGecko response is incomplete");
  prices.set("USDT", { price: 1, change: 0 });
  return prices;
}

async function getLivePrices(): Promise<PriceSnapshot> {
  const now = Date.now();
  const cached = runtimeCache.__shariaEarnLivePrices;
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) return cached;

  try {
    const prices = await getKrakenPrices();
    const snapshot: PriceSnapshot = { fetchedAt: Date.now(), source: "Kraken", prices };
    runtimeCache.__shariaEarnLivePrices = snapshot;
    return snapshot;
  } catch (krakenError) {
    try {
      const prices = await getBinancePrices();
      const snapshot: PriceSnapshot = { fetchedAt: Date.now(), source: "Binance", prices };
      runtimeCache.__shariaEarnLivePrices = snapshot;
      return snapshot;
    } catch (binanceError) {
      try {
        const prices = await getCoinGeckoPrices();
        const snapshot: PriceSnapshot = { fetchedAt: Date.now(), source: "CoinGecko", prices };
        runtimeCache.__shariaEarnLivePrices = snapshot;
        return snapshot;
      } catch (coinGeckoError) {
        if (cached && now - cached.fetchedAt <= MAX_STALE_MS) return cached;
        console.error("[market/snapshot] public sources unavailable:", {
          kraken: krakenError instanceof Error ? krakenError.message : "unavailable",
          binance: binanceError instanceof Error ? binanceError.message : "unavailable",
          coinGecko: coinGeckoError instanceof Error ? coinGeckoError.message : "unavailable",
        });
        throw new Error("Harga pasar sementara tidak tersedia dari sumber publik.");
      }
    }
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("rates") === "exchange") {
    try { return jsonResponse({ ok: true, data: await getLiveUsdtIdrRate() }); }
    catch { return errorResponse("Kurs USDT/IDR live sementara tidak tersedia.", 503); }
  }
  const requestedSymbol = url.searchParams.get("symbol")?.trim().toUpperCase();
  if (requestedSymbol) {
    const requestedInterval = url.searchParams.get("interval") || "1m";
    if (!isSupportedTradeInterval(requestedInterval)) return errorResponse("Interval chart tidak valid", 400);
    if (!["PAXG", "BTC", "ETH", "GOLD"].includes(requestedSymbol)) {
      return errorResponse("Data pasar live belum tersedia untuk simbol ini", 404);
    }

    try {
      const data = await getLiveTradeMarketData(requestedSymbol, requestedInterval);
      return jsonResponse({ ok: true, data });
    } catch (error) {
      console.error("[market/trade-data] public source unavailable:", {
        symbol: requestedSymbol,
        interval: requestedInterval,
        name: error instanceof Error ? error.name : "UnknownError",
      });
      return errorResponse("Data candlestick dan order book live sementara tidak tersedia.", 503);
    }
  }

  try {
    const snapshot = await getLivePrices();
    const names: Record<string, string> = {
      PAXG: "PAX Gold",
      BTC: "Bitcoin",
      ETH: "Ethereum",
      BNB: "BNB",
      SOL: "Solana",
      XRP: "XRP",
      USDT: "Tether",
    };

    // Return only assets with verified external prices. No simulated HT/TEST/GOLD values.
    const market = Array.from(snapshot.prices.entries()).map(([symbol, live]) => {
      const previous = live.price / (1 + live.change / 100);
      return {
        symbol,
        name: names[symbol],
        price: live.price,
        change: live.change,
        prevPrice: Number.isFinite(previous) && previous > 0 ? previous : live.price,
        source: snapshot.source,
        updatedAt: new Date(snapshot.fetchedAt).toISOString(),
      };
    });

    if (market.length !== 7) throw new Error("Live market snapshot is incomplete");
    return jsonResponse({
      ok: true,
      data: {
        market,
        source: snapshot.source,
        updatedAt: new Date(snapshot.fetchedAt).toISOString(),
        stale: Date.now() - snapshot.fetchedAt > CACHE_TTL_MS * 2,
      },
    });
  } catch {
    return errorResponse("Harga pasar sementara tidak tersedia.", 503);
  }
}
