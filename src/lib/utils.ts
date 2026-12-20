import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * SAFE NUMBER CONVERSION (CRITICAL FIX)
 *
 * Problem: Prisma Decimal fields are sometimes serialized as strings
 * or as Decimal instances when reaching the client. Using `as number`
 * is a TypeScript-only cast and does NOT convert at runtime, causing
 * `.toFixed is not a function` crashes when calling .toFixed() on
 * what is actually a string or Decimal.
 *
 * This helper guarantees a finite number from ANY input.
 *
 * Handles:
 *   - number (returned as-is if finite, else 0)
 *   - string (parsed via Number(), e.g. "0.0000" → 0)
 *   - null / undefined (returns 0)
 *   - Prisma Decimal-like ({ toNumber() }) → calls toNumber()
 *   - anything else → Number(v), 0 on failure
 */
export function toNumberSafe(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed === "") return 0;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : 0;
  }
  // Handle Prisma Decimal-like objects (have toNumber())
  if (typeof v === "object" && v !== null) {
    const anyV = v as { toNumber?: unknown };
    if (typeof anyV.toNumber === "function") {
      try {
        const n = anyV.toNumber.call(v) as number;
        return Number.isFinite(n) ? n : 0;
      } catch {
        return 0;
      }
    }
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Safe toFixed — accepts any input (Decimal, string, number, null)
 * and returns a fixed-precision string. NEVER throws.
 *
 * Usage: replace `wallet.usdt.toFixed(5)` with `toFixedSafe(wallet.usdt, 5)`
 */
export function toFixedSafe(v: unknown, digits = 5): string {
  return toNumberSafe(v).toFixed(digits);
}

/**
 * Safe locale string formatter.
 *
 * Usage: replace `(wallet.idr || 0).toLocaleString("id-ID", ...)` with
 * `toLocaleSafe(wallet.idr, "id-ID", { maximumFractionDigits: 0 })`.
 */
export function toLocaleSafe(
  v: unknown,
  locale?: string | string[],
  options?: Intl.NumberFormatOptions
): string {
  return toNumberSafe(v).toLocaleString(locale, options);
}

/**
 * Mask an Indonesian phone number for public display.
 * Format: keep the "08" prefix + 1 leading digit, mask 3 middle digits,
 * show the last 3 digits.
 * Example: 081234567890 → "081***890"
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return ""
  const digits = phone.replace(/\D/g, "")
  if (digits.length < 7) return digits
  const prefix = digits.slice(0, 3) // "081"
  const suffix = digits.slice(-3) // "890"
  return `${prefix}***${suffix}`
}

/** Round stake to a clean number for Kedekatan chips */
function roundStake(n: number): number {
  if (n >= 1000) return Math.round(n / 50) * 50
  if (n >= 100) return Math.round(n / 10) * 10
  if (n >= 10) return Math.round(n)
  return Math.round(n * 10) / 10
}

/** Generate 3 nearest stake chips based on member balance (Kedekatan) */
export function getKedekatanChips(balance: number): number[] {
  if (balance <= 0) return []

  const raw = [balance * 0.3, balance * 0.6, balance * 0.9].map((n) =>
    Math.min(roundStake(n), balance)
  )

  const unique: number[] = []
  for (const v of raw) {
    if (v > 0 && !unique.includes(v)) unique.push(v)
  }

  if (unique.length < 3) {
    const maxChip = roundStake(balance)
    if (maxChip > 0 && !unique.includes(maxChip)) unique.push(maxChip)
  }

  return unique.slice(0, 3)
}