/**
 * Returns Cloudflare's IP-derived location metadata for audit records.
 * Values are approximate network geolocation, not GPS coordinates or a street address.
 */
export type RequestGeoMetadata = {
  city: string | null;
  region: string | null;
  country: string | null;
  timezone: string | null;
};

export function getRequestGeoMetadata(request: Request): RequestGeoMetadata {
  const cloudflareRequest = request as Request & {
    cf?: {
      city?: unknown;
      region?: unknown;
      country?: unknown;
      timezone?: unknown;
    };
  };
  const cf = cloudflareRequest.cf || {};
  return {
    city: typeof cf.city === "string" && cf.city.trim() ? cf.city : null,
    region: typeof cf.region === "string" && cf.region.trim() ? cf.region : null,
    country: typeof cf.country === "string" && cf.country.trim() ? cf.country : null,
    timezone: typeof cf.timezone === "string" && cf.timezone.trim() ? cf.timezone : null,
  };
}
