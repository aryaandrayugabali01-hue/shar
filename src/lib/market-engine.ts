import type { MarketTick, NewsFeedItem } from "@/lib/types";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type Listener = (event: MarketEngineEvent) => void;

export interface MarketEngineEvent {
  type: "market" | "feed" | "snapshot";
  market?: MarketTick[];
  feed?: NewsFeedItem;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const MARKET_SYMBOLS: { symbol: string; name: string; basePrice: number; volatility: number }[] = [
  // BUG-FIX: Prices must be in USDT to match wallet balance currency.
  // Previously these were in IDR (billions), causing margin calculation to
  // always exceed any reasonable USDT balance → "Saldo USDT tidak cukup".
  { symbol: "PAXG", name: "PAX Gold",   basePrice: 2_650,  volatility: 0.0003 },
  { symbol: "BTC",  name: "Bitcoin",    basePrice: 102_000, volatility: 0.0015 },
  { symbol: "ETH",  name: "Ethereum",   basePrice: 3_100,  volatility: 0.002 },
  { symbol: "GOLD", name: "XAU/USD",    basePrice: 2_680,  volatility: 0.0004 },
  { symbol: "HT",   name: "Huobi Token", basePrice: 0.90,  volatility: 0.003 },
  { symbol: "TEST", name: "Test Asset",  basePrice: 1.20,  volatility: 0.004 },
];

const TICK_INTERVAL_MS = 2_000;
const FEED_INTERVAL_MS = 5_000;
const MAX_FEED_HISTORY = 50;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function randomIndonesianPhone(): string {
  const prefixes = ["812", "813", "811", "821", "822", "852", "853", "858", "838", "831"];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  let suffix = "";
  for (let i = 0; i < 8; i++) {
    suffix += Math.floor(Math.random() * 10);
  }
  return `0${prefix}${suffix}`;
}

function maskPhoneForFeed(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return digits;
  const prefix = digits.slice(0, 3);
  const suffix = digits.slice(-3);
  return `${prefix}***${suffix}`;
}

function randomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

const FEED_MESSAGES = [
  "0811345**** Deposit berhasil, siap trading",
  "0821678**** menang 511 USDT di PAXG/USDT",
  "0899123**** Withdrawal diproses ✅",
  "0857456**** menang 1,250 USDT di PAXG/USDT",
  "0812789**** Deposit berhasil, siap trading",
  "0881234**** menang 836 USDT di PAXG/USDT",
  "0838567**** Withdrawal diproses ✅",
  "0852890**** menang 2,343 USDT di PAXG/USDT",
  "0877123**** Deposit berhasil, siap trading",
  "0819456**** menang 999 USDT di PAXG/USDT",
  "0895678**** Withdrawal diproses ✅",
  "0833901**** menang 1,099 USDT di PAXG/USDT",
  "0815234**** Deposit berhasil, siap trading",
  "0888567**** menang 750 USDT di PAXG/USDT",
  "0823890**** Withdrawal diproses ✅",
  "0856123**** menang 1,820 USDT di PAXG/USDT",
  "0813456**** Deposit berhasil, siap trading",
  "0897789**** menang 1,500 USDT di PAXG/USDT",
  "0878012**** Withdrawal diproses ✅",
  "0853345**** menang 3,100 USDT di PAXG/USDT",
  "0817678**** Deposit berhasil, siap trading",
  "0882901**** menang 620 USDT di PAXG/USDT",
  "0822234**** Withdrawal diproses ✅",
  "0898567**** menang 2,500 USDT di PAXG/USDT",
  "0855890**** Deposit berhasil, siap trading",
  "0814123**** menang 1,350 USDT di PAXG/USDT",
  "0885456**** Withdrawal diproses ✅",
  "0851789**** menang 4,000 USDT di PAXG/USDT",
  "0831012**** Deposit berhasil, siap trading",
  "0818345**** menang 880 USDT di PAXG/USDT",
  "0896678**** Withdrawal diproses ✅",
  "0821901**** menang 1,175 USDT di PAXG/USDT",
  "0858234**** Deposit berhasil, siap trading",
  "0889567**** menang 3,450 USDT di PAXG/USDT",
  "0816890**** Withdrawal diproses ✅",
  "0832123**** menang 950 USDT di PAXG/USDT",
  "0877456**** Deposit berhasil, siap trading",
  "0852789**** menang 2,100 USDT di PAXG/USDT",
  "0899012**** Withdrawal diproses ✅",
  "0812345**** menang 1,420 USDT di PAXG/USDT",
  "0883678**** Deposit berhasil, siap trading",
  "0819901**** menang 511 USDT di PAXG/USDT",
  "0856234**** Withdrawal diproses ✅",
  "0838567**** menang 2,800 USDT di PAXG/USDT",
  "0822890**** Deposit berhasil, siap trading",
  "0897123**** menang 1,690 USDT di PAXG/USDT",
  "0815456**** Withdrawal diproses ✅",
  "0853789**** menang 999 USDT di PAXG/USDT",
  "0887012**** Deposit berhasil, siap trading",
  "0811345**** menang 3,200 USDT di PAXG/USDT",
  "0823678**** Withdrawal diproses ✅",
  "0858901**** menang 1,250 USDT di PAXG/USDT",
  "0813234**** Deposit berhasil, siap trading",
  "0898567**** menang 836 USDT di PAXG/USDT",
  "0878890**** Withdrawal diproses ✅",
  "0833123**** menang 1,950 USDT di PAXG/USDT",
  "0851456**** Deposit berhasil, siap trading",
  "0817789**** menang 2,343 USDT di PAXG/USDT",
  "0884012**** Withdrawal diproses ✅",
  "0895345**** menang 1,110 USDT di PAXG/USDT",
  "0821678**** Deposit berhasil, siap trading",
  "0855901**** menang 750 USDT di PAXG/USDT",
  "0814234**** Withdrawal diproses ✅",
  "0888567**** menang 4,500 USDT di PAXG/USDT",
  "0831890**** Deposit berhasil, siap trading",
  "0859123**** menang 1,380 USDT di PAXG/USDT",
  "0818456**** Withdrawal diproses ✅",
  "0899789**** menang 2,200 USDT di PAXG/USDT",
  "0852012**** Deposit berhasil, siap trading",
  "0822345**** menang 980 USDT di PAXG/USDT",
  "0877678**** Withdrawal diproses ✅",
  "0816901**** menang 1,540 USDT di PAXG/USDT",
  "0838234**** Deposit berhasil, siap trading",
  "0882567**** menang 3,750 USDT di PAXG/USDT",
  "0812890**** Withdrawal diproses ✅",
  "0857123**** menang 611 USDT di PAXG/USDT",
  "0896456**** Deposit berhasil, siap trading",
  "0819789**** menang 2,950 USDT di PAXG/USDT",
  "0885012**** Withdrawal diproses ✅",
  "0832345**** menang 1,250 USDT di PAXG/USDT",
  "0823678**** Deposit berhasil, siap trading",
  "0815901**** menang 1,099 USDT di PAXG/USDT",
  "0898234**** Withdrawal diproses ✅",
  "0853567**** menang 511 USDT di PAXG/USDT",
  "0889890**** Deposit berhasil, siap trading",
  "0811123**** menang 1,800 USDT di PAXG/USDT",
  "0856456**** Withdrawal diproses ✅",
  "0833789**** menang 2,343 USDT di PAXG/USDT",
  "0878012**** Deposit berhasil, siap trading",
  "0817345**** menang 836 USDT di PAXG/USDT",
  "0897678**** Withdrawal diproses ✅",
  "0821901**** menang 1,399 USDT di PAXG/USDT",
  "0858234**** Deposit berhasil, siap trading",
  "0881567**** menang 3,100 USDT di PAXG/USDT",
  "0813890**** Withdrawal diproses ✅",
  "0851123**** menang 1,150 USDT di PAXG/USDT",
  "0831456**** Deposit berhasil, siap trading",
  "0899789**** menang 2,050 USDT di PAXG/USDT",
  "0852012**** Withdrawal diproses ✅",
  "0818345**** menang 4,200 USDT di PAXG/USDT"
];

/* ------------------------------------------------------------------ */
/*  Market Engine                                                      */
/* ------------------------------------------------------------------ */

class MarketEngine {
  private ticks: Map<string, MarketTick> = new Map();
  private feedHistory: NewsFeedItem[] = [];
  private listeners: Set<Listener> = new Set();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private feedTimer: ReturnType<typeof setInterval> | null = null;
  private started = false;

  constructor() {
    // Initialize deterministically at module load. Cloudflare Workers forbid
    // random-number generation in global scope; live price variation starts in doTick().
    for (const sym of MARKET_SYMBOLS) {
      const price = sym.basePrice;
      this.ticks.set(sym.symbol, {
        symbol: sym.symbol,
        name: sym.name,
        price,
        change: 0,
        prevPrice: price,
      });
    }
  }

  /* ---- Lifecycle ---- */

  start(): void {
    if (this.started) return;
    this.started = true;

    // Tick every 2s
    this.tickTimer = setInterval(() => {
      this.doTick();
      this.broadcast({ type: "market", market: this.getCurrentTicks() });
    }, TICK_INTERVAL_MS);

    // Fake feed every 5s
    this.feedTimer = setInterval(() => {
      const item = this.generateFeedItem();
      this.addFeedToHistory(item);
      this.broadcast({ type: "feed", feed: item });
    }, FEED_INTERVAL_MS);

    console.log("[market-engine] started");
  }

  stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.feedTimer) clearInterval(this.feedTimer);
    this.tickTimer = null;
    this.feedTimer = null;
    this.started = false;
    this.listeners.clear();
    console.log("[market-engine] stopped");
  }

  /* ---- Subscribe ---- */

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    this.start();

    // Immediately send current snapshot + feed history
    listener({
      type: "snapshot",
      market: this.getCurrentTicks(),
    });
    for (const item of this.feedHistory) {
      listener({ type: "feed", feed: item });
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  /* ---- Admin-injected feed ---- */

  broadcastFeed(item: NewsFeedItem): void {
    this.addFeedToHistory(item);
    this.broadcast({ type: "feed", feed: item });
  }

  /* ---- Current state ---- */

  getCurrentTicks(): MarketTick[] {
    return Array.from(this.ticks.values());
  }

  /**
   * Advance the simulated market by one tick and return the latest snapshot.
   * The public API polls this method instead of relying on a long-lived Worker timer.
   */
  nextMarketSnapshot(): MarketTick[] {
    this.doTick();
    return this.getCurrentTicks();
  }

  getTicker(symbol: string): MarketTick | undefined {
    return this.ticks.get(symbol);
  }

  /* ---- Internals ---- */

  private doTick(): void {
    for (const sym of MARKET_SYMBOLS) {
      const current = this.ticks.get(sym.symbol)!;
      const changePercent = (Math.random() - 0.48) * 2 * sym.volatility; // slight upward bias
      const newPrice = Math.max(current.price * (1 + changePercent), sym.basePrice * 0.5);
      const prevPrice = current.price;

      this.ticks.set(sym.symbol, {
        symbol: sym.symbol,
        name: sym.name,
        price: newPrice,
        change: (newPrice - prevPrice) / prevPrice * 100,
        prevPrice,
      });
    }
  }

  private generateFeedItem(): NewsFeedItem {
    const phone = randomIndonesianPhone();
    const masked = maskPhoneForFeed(phone);
    const symbol = randomElement(MARKET_SYMBOLS);
    const message = randomElement(FEED_MESSAGES);
    // BUG-FIX: Feed amounts are in IDR (displayed as profit notifications).
    // Use symbol basePrice (now in USDT) to determine realistic IDR profit ranges.
    const isLargeAsset = symbol.basePrice > 1_000;
    const amount = isLargeAsset
      ? Math.round(randomBetween(50_000, 500_000))
      : Math.round(randomBetween(100_000, 5_000_000));

    return {
      id: `feed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      username: masked,
      amount,
      currency: symbol.symbol,
      message,
      createdAt: new Date().toISOString(),
    };
  }

  private addFeedToHistory(item: NewsFeedItem): void {
    this.feedHistory.push(item);
    if (this.feedHistory.length > MAX_FEED_HISTORY) {
      this.feedHistory = this.feedHistory.slice(-MAX_FEED_HISTORY);
    }
  }

  private broadcast(event: MarketEngineEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("[market-engine] listener error:", err);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Singleton on globalThis for HMR survival                           */
/* ------------------------------------------------------------------ */

const globalForEngine = globalThis as unknown as {
  marketEngine: MarketEngine | undefined;
};

export const marketEngine = globalForEngine.marketEngine ?? new MarketEngine();

if (process.env.NODE_ENV !== "production") {
  globalForEngine.marketEngine = marketEngine;
}

