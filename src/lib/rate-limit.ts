/**
 * IN-MEMORY RATE LIMITER (CRITICAL SECURITY FIX)
 *
 * Why: deposit/withdraw/exchange/trade endpoints had NO rate limiting,
 * which allowed rapid-fire requests (race-condition attempts / spam / abuse)
 * even with idempotency keys (idempotency only blocks duplicate identical
 * requests within a 5-second bucket — different amounts bypass it).
 *
 * Design: token-bucket per (userId, action) tuple. Each action gets a
 * bounded number of operations per rolling window. Backed by a Map in
 * server memory; survives across requests within a single Node process.
 * In a multi-instance deployment, swap this out for Redis-backed limiting.
 *
 * Usage:
 *   import { checkTxRateLimit } from "@/lib/rate-limit";
 *   const rl = checkTxRateLimit(userId, "exchange");
 *   if (!rl.ok) return errorResponse(rl.message, 429);
 */

interface RateBucket {
  /** Timestamps (ms) of recent events, oldest first */
  hits: number[];
}

interface RateLimitConfig {
  /** Maximum number of operations within the window */
  max: number;
  /** Rolling window size in ms */
  windowMs: number;
  /** Human-readable action name for error messages */
  label: string;
}

const TX_RATE_CONFIG: Record<string, RateLimitConfig> = {
  deposit:    { max: 10, windowMs: 60_000,        label: "deposit" },       // 10/min
  withdraw:   { max: 5,  windowMs: 60_000,        label: "withdraw" },      // 5/min (stricter — funds leaving)
  exchange:   { max: 20, windowMs: 60_000,        label: "exchange" },      // 20/min
  trade:      { max: 30, windowMs: 60_000,        label: "trade" },         // 30/min
  bindAccount:{ max: 5,  windowMs: 5 * 60_000,    label: "bind account" },  // 5/5min
};

// Map key: `${action}:${userId}` → bucket
const buckets = new Map<string, RateBucket>();

// Periodic cleanup of stale entries (every 5 minutes)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(now: number): void {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  // Drop buckets whose all hits are older than the longest window
  const maxWindow = Math.max(...Object.values(TX_RATE_CONFIG).map(c => c.windowMs));
  const cutoff = now - maxWindow;
  for (const [key, bucket] of buckets.entries()) {
    bucket.hits = bucket.hits.filter((t) => t > cutoff);
    if (bucket.hits.length === 0) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  ok: boolean;
  /** ms until the oldest hit falls out of the window (retry-after hint) */
  retryAfterMs: number;
  /** remaining operations in current window */
  remaining: number;
  /** human-readable message suitable for client error response */
  message?: string;
}

/**
 * Check rate limit for a transactional action by user.
 * On success, RECORDS the hit (so consecutive checks count).
 *
 * Pattern:
 *   const rl = checkTxRateLimit(userId, "exchange");
 *   if (!rl.ok) return errorResponse(rl.message!, 429);
 *   // ... proceed with the operation ...
 */
export function checkTxRateLimit(
  userId: string,
  action: keyof typeof TX_RATE_CONFIG | string
): RateLimitResult {
  const now = Date.now();
  cleanup(now);

  const cfg = TX_RATE_CONFIG[action];
  if (!cfg) {
    // Unknown action — fail OPEN (allow) but log
    console.warn(`[rate-limit] unknown action: ${action}`);
    return { ok: true, retryAfterMs: 0, remaining: Number.POSITIVE_INFINITY };
  }

  const key = `${action}:${userId}`;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    buckets.set(key, bucket);
  }

  // Drop expired hits
  const cutoff = now - cfg.windowMs;
  bucket.hits = bucket.hits.filter((t) => t > cutoff);

  if (bucket.hits.length >= cfg.max) {
    const oldest = bucket.hits[0];
    const retryAfterMs = cfg.windowMs - (now - oldest);
    return {
      ok: false,
      retryAfterMs: Math.max(retryAfterMs, 1000),
      remaining: 0,
      message: `Terlalu banyak operasi ${cfg.label}. Coba lagi dalam ${Math.ceil(retryAfterMs / 1000)} detik.`,
    };
  }

  // Record this hit
  bucket.hits.push(now);

  return {
    ok: true,
    retryAfterMs: 0,
    remaining: cfg.max - bucket.hits.length,
  };
}

/**
 * Inspect current rate-limit state WITHOUT recording a hit.
 * Useful for pre-flight checks or UI status display.
 */
export function peekTxRateLimit(
  userId: string,
  action: keyof typeof TX_RATE_CONFIG | string
): RateLimitResult {
  const now = Date.now();
  const cfg = TX_RATE_CONFIG[action];
  if (!cfg) {
    return { ok: true, retryAfterMs: 0, remaining: Number.POSITIVE_INFINITY };
  }

  const key = `${action}:${userId}`;
  const bucket = buckets.get(key);
  if (!bucket) {
    return { ok: true, retryAfterMs: 0, remaining: cfg.max };
  }

  const cutoff = now - cfg.windowMs;
  const validHits = bucket.hits.filter((t) => t > cutoff);

  if (validHits.length >= cfg.max) {
    const oldest = validHits[0];
    const retryAfterMs = cfg.windowMs - (now - oldest);
    return {
      ok: false,
      retryAfterMs: Math.max(retryAfterMs, 1000),
      remaining: 0,
    };
  }

  return {
    ok: true,
    retryAfterMs: 0,
    remaining: cfg.max - validHits.length,
  };
}
