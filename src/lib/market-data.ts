export type TradeCandle = { open: number; high: number; low: number; close: number; t: number; volume: number };
export type TradeOrderRow = { price: string; qty: string; pct: number };
export type TradeMarketSnapshot = {
  symbol: string;
  source: "Binance Spot" | "Kraken";
  price: number;
  change: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  candles: TradeCandle[];
  asks: TradeOrderRow[];
  bids: TradeOrderRow[];
  updatedAt: string;
  stale: boolean;
};


const tradeRuntimeCache = globalThis as typeof globalThis & {
  __shariaEarnTradeSnapshots?: Map<string, { fetchedAt: number; data: TradeMarketSnapshot }>;
};

const TRADE_INTERVALS: Record<string, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
  "1M": "1M",
};

type BinanceKline = [number, string, string, string, string, string, number, string];
type BinanceDepth = { asks?: [string, string][]; bids?: [string, string][] };
type Binance24h = {
  lastPrice?: string;
  priceChangePercent?: string;
  highPrice?: string;
  lowPrice?: string;
  quoteVolume?: string;
};

type KrakenOhlcRow = [number, string, string, string, string, string, string, number];
type KrakenDepth = { asks?: [string, string, number][]; bids?: [string, string, number][] };
type KrakenTradeTicker = {
  c?: string[];
  o?: string;
  h?: string[];
  l?: string[];
  v?: string[];
};

async function getKrakenTradeSnapshot(symbol: string, interval: string): Promise<TradeMarketSnapshot> {
  const krakenIntervals: Record<string, number> = {
    "1m": 1,
    "5m": 5,
    "15m": 15,
    "1h": 60,
    "4h": 240,
    "1d": 1440,
    "1w": 10080,
    "1M": 1440,
  };
  const krakenInterval = krakenIntervals[interval];
  if (!krakenInterval) throw new Error("Unsupported Kraken chart interval");

  const krakenPair = symbol === "BTC" ? "XBTUSD" : symbol === "ETH" ? "ETHUSD" : "PAXGUSD";
  const [ohlcResponse, depthResponse, tickerResponse] = await Promise.all([
    fetch(`https://api.kraken.com/0/public/OHLC?pair=${krakenPair}&interval=${krakenInterval}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(7_000),
    }),
    fetch(`https://api.kraken.com/0/public/Depth?pair=${krakenPair}&count=10`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(7_000),
    }),
    fetch(`https://api.kraken.com/0/public/Ticker?pair=${krakenPair}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(7_000),
    }),
  ]);

  if (!ohlcResponse.ok || !depthResponse.ok || !tickerResponse.ok) {
    throw new Error(`Kraken trade data HTTP ${ohlcResponse.status}/${depthResponse.status}/${tickerResponse.status}`);
  }

  const [ohlcPayload, depthPayload, tickerPayload] = await Promise.all([
    ohlcResponse.json() as Promise<{ error?: string[]; result?: Record<string, unknown> }>,
    depthResponse.json() as Promise<{ error?: string[]; result?: Record<string, KrakenDepth> }>,
    tickerResponse.json() as Promise<{ error?: string[]; result?: Record<string, KrakenTradeTicker> }>,
  ]);
  if (ohlcPayload.error?.length || depthPayload.error?.length || tickerPayload.error?.length) {
    throw new Error("Kraken returned an error for trade market data");
  }

  const ohlcKey = Object.keys(ohlcPayload.result || {}).find((key) => key !== "last");
  const depthKey = Object.keys(depthPayload.result || {})[0];
  const tickerKey = Object.keys(tickerPayload.result || {})[0];
  const rawOhlc = ohlcKey ? ohlcPayload.result?.[ohlcKey] : undefined;
  const depth = depthKey ? depthPayload.result?.[depthKey] : undefined;
  const ticker = tickerKey ? tickerPayload.result?.[tickerKey] : undefined;
  if (!Array.isArray(rawOhlc) || !depth?.asks?.length || !depth.bids?.length || !ticker) {
    throw new Error("Kraken response is incomplete");
  }

  const ohlcRows = rawOhlc as KrakenOhlcRow[];
  const candles = ohlcRows.slice(interval === "1M" ? -30 : -60).map((row) => ({
    t: Number(row[0]) * 1000,
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[6]),
  })).filter((row) =>
    Number.isFinite(row.t) &&
    [row.open, row.high, row.low, row.close, row.volume].every(Number.isFinite) &&
    row.open > 0 && row.high > 0 && row.low > 0 && row.close > 0 && row.volume >= 0
  );

  const price = Number(ticker.c?.[0]);
  const open = Number(ticker.o);
  const change = open > 0 ? ((price - open) / open) * 100 : Number.NaN;
  const high24h = Number(ticker.h?.[1] ?? ticker.h?.[0]);
  const low24h = Number(ticker.l?.[1] ?? ticker.l?.[0]);
  // Kraken reports base-asset volume; convert it to quote-currency turnover for the UI.
  const volume24h = Number(ticker.v?.[1] ?? ticker.v?.[0]) * price;
  if (
    candles.length < 2 ||
    !Number.isFinite(price) || price <= 0 ||
    !Number.isFinite(change) ||
    !Number.isFinite(high24h) || high24h <= 0 ||
    !Number.isFinite(low24h) || low24h <= 0 ||
    !Number.isFinite(volume24h) || volume24h < 0
  ) {
    throw new Error("Kraken trade data contains invalid numeric fields");
  }

  const toRows = (rows: [string, string, number][], reverse = false): TradeOrderRow[] => {
    const selected = rows.slice(0, 6);
    const maxQty = Math.max(...selected.map((row) => Number(row[1])).filter(Number.isFinite), 0);
    const mapped = selected.map(([rawPrice, rawQty]) => {
      const rowPrice = Number(rawPrice);
      const qty = Number(rawQty);
      if (!Number.isFinite(rowPrice) || rowPrice <= 0 || !Number.isFinite(qty) || qty <= 0) {
        throw new Error("Kraken returned an invalid order book row");
      }
      return {
        price: rowPrice.toFixed(4),
        qty: qty.toFixed(4),
        pct: maxQty > 0 ? (qty / maxQty) * 100 : 0,
      };
    });
    return reverse ? mapped.reverse() : mapped;
  };

  return {
    symbol,
    source: "Kraken",
    price,
    change,
    high24h,
    low24h,
    volume24h,
    candles,
    asks: toRows(depth.asks, true),
    bids: toRows(depth.bids),
    updatedAt: new Date().toISOString(),
    stale: false,
  };
}

async function getBinanceTradeSnapshot(symbol: string, interval: string): Promise<TradeMarketSnapshot> {
  const cacheKey = `${symbol}:${interval}`;
  const cache = tradeRuntimeCache.__shariaEarnTradeSnapshots ??= new Map();
  const cached = cache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < 5_000) return cached.data;

  const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  let lastError: unknown;

  for (const host of hosts) {
    try {
      const base = `${host}/api/v3`;
      const marketSymbol = symbol === "GOLD" || symbol === "PAXG" ? "PAXGUSDT" : `${symbol}USDT`;
      const query = `symbol=${marketSymbol}`;
      const [klineResponse, depthResponse, tickerResponse] = await Promise.all([
        fetch(`${base}/klines?${query}&interval=${encodeURIComponent(interval)}&limit=60`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(7_000),
        }),
        fetch(`${base}/depth?${query}&limit=10`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(7_000),
        }),
        fetch(`${base}/ticker/24hr?${query}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(7_000),
        }),
      ]);

      if (!klineResponse.ok || !depthResponse.ok || !tickerResponse.ok) {
        throw new Error(`Binance market detail HTTP ${klineResponse.status}/${depthResponse.status}/${tickerResponse.status}`);
      }

      const [rawKlines, rawDepth, rawTicker] = await Promise.all([
        klineResponse.json() as Promise<unknown>,
        depthResponse.json() as Promise<BinanceDepth>,
        tickerResponse.json() as Promise<Binance24h>,
      ]);

      if (!Array.isArray(rawKlines) || rawKlines.length < 2) {
        throw new Error("Binance returned insufficient candlestick data");
      }
      if (!Array.isArray(rawDepth.asks) || !Array.isArray(rawDepth.bids) || !rawDepth.asks.length || !rawDepth.bids.length) {
        throw new Error("Binance returned an empty order book");
      }

      const candles = (rawKlines as BinanceKline[]).map((row) => ({
        t: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
      })).filter((row) =>
        Number.isFinite(row.t) &&
        [row.open, row.high, row.low, row.close, row.volume].every(Number.isFinite) &&
        row.open > 0 && row.high > 0 && row.low > 0 && row.close > 0 && row.volume >= 0
      );

      const price = Number(rawTicker.lastPrice);
      const change = Number(rawTicker.priceChangePercent);
      const high24h = Number(rawTicker.highPrice);
      const low24h = Number(rawTicker.lowPrice);
      const volume24h = Number(rawTicker.quoteVolume);
      if (
        candles.length < 2 ||
        !Number.isFinite(price) || price <= 0 ||
        !Number.isFinite(change) ||
        !Number.isFinite(high24h) || high24h <= 0 ||
        !Number.isFinite(low24h) || low24h <= 0 ||
        !Number.isFinite(volume24h) || volume24h < 0
      ) {
        throw new Error("Binance market detail contains invalid numeric fields");
      }

      const toRows = (rows: [string, string][], reverse = false): TradeOrderRow[] => {
        const selected = rows.slice(0, 6);
        const maxQty = Math.max(...selected.map((row) => Number(row[1])).filter(Number.isFinite), 0);
        const mapped = selected.map(([rawPrice, rawQty]) => {
          const rowPrice = Number(rawPrice);
          const qty = Number(rawQty);
          if (!Number.isFinite(rowPrice) || rowPrice <= 0 || !Number.isFinite(qty) || qty <= 0) {
            throw new Error("Binance returned an invalid order book row");
          }
          return {
            price: rowPrice.toFixed(4),
            qty: qty.toFixed(4),
            pct: maxQty > 0 ? (qty / maxQty) * 100 : 0,
          };
        });
        return reverse ? mapped.reverse() : mapped;
      };

      const data: TradeMarketSnapshot = {
        symbol,
        source: "Binance Spot",
        price,
        change,
        high24h,
        low24h,
        volume24h,
        candles,
        asks: toRows(rawDepth.asks, true),
        bids: toRows(rawDepth.bids),
        updatedAt: new Date().toISOString(),
        stale: false,
      };
      cache.set(cacheKey, { fetchedAt: Date.now(), data });
      return data;
    } catch (error) {
      lastError = error;
    }
  }

  try {
    const data = await getKrakenTradeSnapshot(symbol, interval);
    cache.set(cacheKey, { fetchedAt: Date.now(), data });
    return data;
  } catch (krakenError) {
    if (cached && now - cached.fetchedAt <= 60_000) {
      return { ...cached.data, stale: true };
    }
    throw new Error(
      `Public trade market data unavailable: Binance ${lastError instanceof Error ? lastError.message : "failed"}; Kraken ${krakenError instanceof Error ? krakenError.message : "failed"}`
    );
  }
}

export async function getLiveTradeMarketData(symbol: string, intervalKey = "1m"): Promise<TradeMarketSnapshot> {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const interval = TRADE_INTERVALS[intervalKey];
  if (!interval) throw new Error("Interval chart tidak valid");
  if (!["PAXG", "BTC", "ETH", "GOLD"].includes(normalizedSymbol)) {
    throw new Error("Data pasar live belum tersedia untuk simbol ini");
  }
  return getBinanceTradeSnapshot(normalizedSymbol, interval);
}


export function isSupportedTradeInterval(intervalKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(TRADE_INTERVALS, intervalKey);
}

