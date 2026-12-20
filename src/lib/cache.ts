type CacheEntry<T> = { value: T; expiresAt: number };

type CacheRuntime = typeof globalThis & {
  __shariaEarnCache?: Map<string, CacheEntry<unknown>>;
  __shariaEarnCacheGeneration?: Map<string, number>;
};

const runtime = globalThis as CacheRuntime;
const entries = runtime.__shariaEarnCache ??= new Map<string, CacheEntry<unknown>>();
const generations = runtime.__shariaEarnCacheGeneration ??= new Map<string, number>();

function pruneExpired(now: number): void {
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) entries.delete(key);
  }

  while (entries.size > 300) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    entries.delete(oldestKey);
  }
}

/**
 * Isolate-local TTL cache.
 *
 * Only completed values are shared between requests. In-flight Promises are
 * deliberately never stored on globalThis: Cloudflare Workers can execute
 * concurrent requests in different request contexts, and sharing a Promise
 * across those contexts can cancel work or produce cross-request-context
 * warnings.
 */
export async function remember<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  pruneExpired(now);

  const cached = entries.get(key);
  if (cached && cached.expiresAt > now) return cached.value as T;

  const generation = generations.get(key) ?? 0;
  if (!generations.has(key)) generations.set(key, generation);

  // Each request owns its own loader Promise. Concurrent cache misses may
  // issue duplicate reads, but cannot leak a request-scoped Promise to peers.
  const value = await loader();

  if ((generations.get(key) ?? 0) === generation) {
    entries.set(key, {
      value,
      expiresAt: Date.now() + Math.max(0, ttlMs),
    });
    pruneExpired(Date.now());
  }

  return value;
}

/**
 * Invalidate cached values and mark in-flight reads stale so that they cannot
 * repopulate the cache after a write.
 */
export function invalidateCache(prefix: string): void {
  const keys = new Set([...entries.keys(), ...generations.keys()]);

  for (const key of keys) {
    if (!key.startsWith(prefix)) continue;
    entries.delete(key);
    generations.set(key, (generations.get(key) ?? 0) + 1);
  }
}
