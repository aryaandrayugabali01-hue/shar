const OWNER_COOKIE = "se_owner";
const OWNER_SESSION_SECONDS = 60 * 60 * 4;
const encoder = new TextEncoder();

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function signOwnerPayload(payload: string): Promise<string> {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET is not configured securely");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(signature);
}

function readCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

export async function createOwnerCookie(): Promise<string> {
  const username = process.env.OWNER_USERNAME;
  if (!username) throw new Error("OWNER_USERNAME is not configured");

  const issuedAt = Date.now();
  const payload = "owner:" + username + ":" + issuedAt;
  const signature = await signOwnerPayload(payload);
  const token = issuedAt + "." + signature;

  return OWNER_COOKIE + "=" + token +
    "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + OWNER_SESSION_SECONDS;
}

export function clearOwnerCookie(): string {
  return OWNER_COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
}

export async function isOwner(request: Request): Promise<boolean> {
  const username = process.env.OWNER_USERNAME;
  if (!username || !process.env.OWNER_PASSWORD || !process.env.AUTH_SESSION_SECRET) return false;

  const token = readCookie(request, OWNER_COOKIE);
  if (!token) return false;

  const [issuedAtText, signature] = token.split(".");
  const issuedAt = Number(issuedAtText);
  if (!Number.isSafeInteger(issuedAt) || !signature) return false;

  const age = Date.now() - issuedAt;
  if (age < 0 || age > OWNER_SESSION_SECONDS * 1000) return false;

  const expected = await signOwnerPayload("owner:" + username + ":" + issuedAt);
  return constantTimeEqual(expected, signature);
}

export function ownerCredentialsMatch(username: string, password: string): boolean {
  const expectedUsername = process.env.OWNER_USERNAME || "";
  const expectedPassword = process.env.OWNER_PASSWORD || "";
  if (!expectedUsername || !expectedPassword) return false;
  return constantTimeEqual(expectedUsername, username) &&
    constantTimeEqual(expectedPassword, password);
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export function ownerLoginAllowed(ip: string): boolean {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.resetAt <= now) {
    attempts.delete(ip);
    return true;
  }
  return current.count < 5;
}

export function recordOwnerLoginFailure(ip: string): void {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    current.count += 1;
  }

  while (attempts.size > 500) {
    const oldestIp = attempts.keys().next().value;
    if (!oldestIp) break;
    attempts.delete(oldestIp);
  }
}

export function clearOwnerLoginFailures(ip: string): void {
  attempts.delete(ip);
}
