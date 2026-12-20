import { PrismaClient } from "@/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { Decimal } from "@prisma/client/runtime/library";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const configuredUrl = process.env.DATABASE_URL;

  if (!configuredUrl) {
    console.error("[db] DATABASE_URL is not configured; database operations will fail closed.");
  }

  // The placeholder keeps the Worker bundle loadable while the production
  // secret is being configured. It cannot connect to a real database.
  const connectionString =
    configuredUrl || "postgresql://not-configured:not-configured@127.0.0.1:5432/not_configured";

  // Cloudflare Workers isolate requests independently. Neon Pool sockets must
  // not be reused by a later request context; maxUses: 1 retires each socket
  // after its first use and prevents cross-request I/O context failures.
  const adapter = new PrismaNeon({ connectionString, maxUses: 1 });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["query"] : ["error"],
  });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

/**
 * Deep-convert Prisma Decimal fields to native JS numbers for JSON serialization.
 */
export function toNum(val: unknown): unknown {
  if (val instanceof Decimal) return val.toNumber();
  if (Array.isArray(val)) return val.map(toNum);
  if (val && typeof val === "object" && val.constructor === Object) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>)) {
      out[k] = toNum((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

export function json<T>(data: T): T {
  return toNum(data) as T;
}

const PRIVATE_JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(toNum(data)), {
    status,
    headers: PRIVATE_JSON_HEADERS,
  });
}

export function errorResponse(error: string, status = 400): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: PRIVATE_JSON_HEADERS,
  });
}
