type LiveRate = { rate: number; source: "CoinGecko" | "ExchangeRate-API"; updatedAt: string };
const cache = globalThis as typeof globalThis & { __shariaEarnUsdtIdr?: { at: number; data: LiveRate } };
const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 10000 && n <= 30000;
export async function getLiveUsdtIdrRate(): Promise<LiveRate> {
  const now = Date.now();
  const previous = cache.__shariaEarnUsdtIdr;
  if (previous && now - previous.at < 60000) return previous.data;
  try {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=idr", { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("CoinGecko HTTP " + response.status);
    const payload = await response.json() as { tether?: { idr?: number } };
    if (!valid(payload.tether?.idr)) throw new Error("Invalid Tether IDR quote");
    const data: LiveRate = { rate: payload.tether.idr, source: "CoinGecko", updatedAt: new Date().toISOString() };
    cache.__shariaEarnUsdtIdr = { at: Date.now(), data }; return data;
  } catch (primaryError) {
    try {
      const response = await fetch("https://open.er-api.com/v6/latest/USD", { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error("ExchangeRate-API HTTP " + response.status);
      const payload = await response.json() as { result?: string; rates?: { IDR?: number }; time_last_update_utc?: string };
      if (payload.result !== "success" || !valid(payload.rates?.IDR)) throw new Error("Invalid USD/IDR quote");
      const data: LiveRate = { rate: payload.rates.IDR, source: "ExchangeRate-API", updatedAt: payload.time_last_update_utc || new Date().toISOString() };
      cache.__shariaEarnUsdtIdr = { at: Date.now(), data }; return data;
    } catch (fallbackError) {
      if (previous && now - previous.at < 600000) return previous.data;
      console.error("[exchange-rate] live quote unavailable", primaryError, fallbackError);
      throw new Error("Kurs USDT/IDR live tidak tersedia");
    }
  }
}
