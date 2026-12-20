import { db } from "@/lib/db";

const SESSION_SECRET = process.env.SESSION_SECRET || "";
const AUTH_SESSION_SECRET = process.env.AUTH_SESSION_SECRET || "";
const USER_SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).split("=").join("").replaceAll("+", "-").replaceAll("/", "_");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getSessionSigningKey(): Promise<CryptoKey> {
  if (AUTH_SESSION_SECRET.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must contain at least 32 characters");
  }
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(AUTH_SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function sign(payload: string): Promise<string> {
  const payloadBytes = encoder.encode(payload);
  const signature = await crypto.subtle.sign("HMAC", await getSessionSigningKey(), payloadBytes);
  return encodeBase64Url(payloadBytes) + "." + encodeBase64Url(new Uint8Array(signature));
}

function unsignLegacy(token: string): string | null {
  if (!SESSION_SECRET) return null;
  try {
    // Older production builds signed session payloads as base64url(payload + "." + SESSION_SECRET).
    const decoded = decoder.decode(decodeBase64Url(token));
    const separator = decoded.lastIndexOf(".");
    if (separator <= 0) return null;
    const payload = decoded.slice(0, separator);
    const signature = decoded.slice(separator + 1);
    return constantTimeEqual(signature, SESSION_SECRET) ? payload : null;
  } catch {
    return null;
  }
}

async function unsign(token: string): Promise<string | null> {
  try {
    const separator = token.indexOf(".");
    if (separator > 0 && separator < token.length - 1) {
      const payloadBytes = decodeBase64Url(token.slice(0, separator));
      const signatureBytes = decodeBase64Url(token.slice(separator + 1));
      const valid = await crypto.subtle.verify(
        "HMAC",
        await getSessionSigningKey(),
        signatureBytes.buffer as ArrayBuffer,
        payloadBytes.buffer as ArrayBuffer
      );
      if (valid) return decoder.decode(payloadBytes);
    }
  } catch {
    // Try the previous production token format below during this deployment.
  }

  // Preserve sessions that were issued before AUTH_SESSION_SECRET was introduced.
  return unsignLegacy(token);
}

/**
 * Session tokens contain payload + HMAC signature, never the signing secret.
 * SESSION_SECRET remains dedicated to compatibility with existing password hashes.
 */
export async function createSessionToken(userId: string): Promise<string> {
  return sign(`${userId}:${Date.now()}`);
}

export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  const payload = await unsign(token);
  if (!payload) return null;
  const colonIdx = payload.lastIndexOf(":");
  if (colonIdx === -1) return payload;
  const userId = payload.slice(0, colonIdx);
  const issuedAt = Number(payload.slice(colonIdx + 1));
  if (!userId || !Number.isFinite(issuedAt)) return null;
  const ageMs = Date.now() - issuedAt;
  if (ageMs < 0 || ageMs > USER_SESSION_MAX_AGE * 1000) return null;
  return userId;
}

const PASSWORD_HASH_ALGORITHM = "pbkdf2-sha256";
const PASSWORD_HASH_ITERATIONS = 100_000;
const LEGACY_PASSWORD_ITERATIONS = 100_000;

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

async function derivePasswordDigest(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBuffer = new ArrayBuffer(salt.length);
  new Uint8Array(saltBuffer).set(salt);
  const derivedBits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBuffer, iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(derivedBits))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyLegacyPassword(password: string, hash: string): Promise<boolean> {
  if (!SESSION_SECRET) return false;
  const legacySalt = encoder.encode(SESSION_SECRET);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password + SESSION_SECRET),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: legacySalt,
      iterations: LEGACY_PASSWORD_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  const computed = Array.from(new Uint8Array(derivedBits))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return constantTimeEqual(computed, hash);
}

/** Store a per-password random salt with a versioned PBKDF2-SHA256 hash. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await derivePasswordDigest(password, salt, PASSWORD_HASH_ITERATIONS);
  return [
    PASSWORD_HASH_ALGORITHM,
    String(PASSWORD_HASH_ITERATIONS),
    encodeBase64Url(salt),
    digest,
  ].join("$");
}

/** Legacy hashes are verified during login and upgraded transparently. */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash.startsWith(PASSWORD_HASH_ALGORITHM + "$")) {
    return verifyLegacyPassword(password, hash);
  }

  const [algorithm, iterationText, saltText, expectedDigest, ...extra] = hash.split("$");
  const iterations = Number(iterationText);
  if (
    algorithm !== PASSWORD_HASH_ALGORITHM ||
    extra.length > 0 ||
    !Number.isInteger(iterations) ||
    iterations < LEGACY_PASSWORD_ITERATIONS ||
    iterations > 1_000_000 ||
    !/^[0-9a-f]{64}$/i.test(expectedDigest || "")
  ) {
    return false;
  }

  try {
    const salt = decodeBase64Url(saltText || "");
    if (salt.length !== 16) return false;
    const actualDigest = await derivePasswordDigest(password, salt, iterations);
    return constantTimeEqual(actualDigest, expectedDigest);
  } catch {
    return false;
  }
}

export function needsPasswordRehash(hash: string): boolean {
  if (!hash.startsWith(PASSWORD_HASH_ALGORITHM + "$")) return true;
  const iterations = Number(hash.split("$")[1]);
  return !Number.isInteger(iterations) || iterations < PASSWORD_HASH_ITERATIONS;
}

export const SESSION_COOKIE = "se_session";

export async function getCurrentUser(request: Request): Promise<{
  id: string;
  phone: string;
  isFrozen: boolean;
  isAdmin: boolean;
  isVerified: boolean;
  bank: string | null;
  accountNumber: string | null;
  accountName: string | null;
} | null> {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [k, ...v] = c.trim().split("=");
      return [k, v.join("=")];
    })
  );
  const userId = await verifySessionToken(cookies[SESSION_COOKIE]);
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      isFrozen: true,
      isAdmin: true,
      isVerified: true,
      bank: true,
      accountNumber: true,
      accountName: true,
    },
  });
  return user;
}

export async function setSessionCookie(userId: string): Promise<string> {
  const token = await createSessionToken(userId);
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${USER_SESSION_MAX_AGE}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export const ADMIN_COOKIE = "se_admin";
const ADMIN_TOKEN_PREFIX = "admin";
const ADMIN_MAX_AGE = 60 * 60 * 2;

async function createAdminToken(username?: string): Promise<string> {
  const issuedAt = Date.now();
  const identity = username ? encodeBase64Url(encoder.encode(username)) : "";
  const payload = identity
    ? `${ADMIN_TOKEN_PREFIX}:${identity}:${issuedAt}`
    : `${ADMIN_TOKEN_PREFIX}:${issuedAt}`;
  return sign(payload);
}

async function readAdminToken(token: string | undefined | null): Promise<{
  username: string | null;
} | null> {
  if (!token) return null;
  try {
    const payload = await unsign(token);
    if (!payload) return null;
    const parts = payload.split(":");
    if (parts[0] !== ADMIN_TOKEN_PREFIX || (parts.length !== 2 && parts.length !== 3)) {
      return null;
    }
    const issuedAt = Number(parts[parts.length - 1]);
    if (!Number.isFinite(issuedAt)) return null;
    const ageMs = Date.now() - issuedAt;
    if (ageMs < 0 || ageMs > ADMIN_MAX_AGE * 1000) return null;
    const username = parts.length === 3 ? decoder.decode(decodeBase64Url(parts[1])) : null;
    return { username };
  } catch {
    return null;
  }
}

async function verifyAdminToken(token: string | undefined | null): Promise<boolean> {
  return Boolean(await readAdminToken(token));
}

export async function getCurrentAdmin(request: Request): Promise<boolean> {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [k, ...v] = c.trim().split("=");
      return [k, v.join("=")];
    })
  );
  return await verifyAdminToken(cookies[ADMIN_COOKIE]);
}

/** Returns the signed-in Admin identity for new sessions; legacy sessions return null. */
export async function getCurrentAdminUsername(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [k, ...v] = c.trim().split("=");
      return [k, v.join("=")];
    })
  );
  const identity = await readAdminToken(cookies[ADMIN_COOKIE]);
  return identity?.username || null;
}

export async function setAdminCookie(username?: string): Promise<string> {
  const token = await createAdminToken(username);
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ADMIN_MAX_AGE}`;
}

export function clearAdminCookie(): string {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function normalizePhone(input: string): string {
  let s = (input || "").trim();
  if (!s) return "";
  if (s.startsWith("+")) {
    s = "+" + s.slice(1).replace(/[^\d]/g, "");
  } else {
    s = s.replace(/[^\d]/g, "");
  }
  if (s.startsWith("+62")) s = "0" + s.slice(3);
  else if (s.startsWith("62") && s.length >= 4) s = "0" + s.slice(2);
  return s;
}

function capLoginAttemptEntries(map: Map<string, number[]>, maxEntries = 500): void {
  for (const key of map.keys()) {
    if (map.size <= maxEntries) break;
    map.delete(key);
  }
}

const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
const adminLoginAttempts = new Map<string, number[]>();

export function checkAdminLoginRateLimit(ip: string): {
  ok: boolean;
  retryAfterMs: number;
  remaining: number;
} {
  const now = Date.now();
  const attempts = (adminLoginAttempts.get(ip) || []).filter(
    (t) => now - t < ADMIN_LOGIN_WINDOW_MS
  );
  if (attempts.length >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    const oldest = attempts[0];
    const retryAfterMs = ADMIN_LOGIN_WINDOW_MS - (now - oldest);
    return { ok: false, retryAfterMs, remaining: 0 };
  }
  return {
    ok: true,
    retryAfterMs: 0,
    remaining: ADMIN_LOGIN_MAX_ATTEMPTS - attempts.length,
  };
}

export function recordAdminLoginFailure(ip: string): void {
  const now = Date.now();
  const attempts = (adminLoginAttempts.get(ip) || []).filter(
    (t) => now - t < ADMIN_LOGIN_WINDOW_MS
  );
  attempts.push(now);
  adminLoginAttempts.set(ip, attempts);
  capLoginAttemptEntries(adminLoginAttempts);
}

export function clearAdminLoginFailures(ip: string): void {
  adminLoginAttempts.delete(ip);
}

// User login rate limiting
const USER_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const USER_LOGIN_MAX_ATTEMPTS = 10;
const userLoginAttempts = new Map<string, number[]>();

export function checkUserLoginRateLimit(ip: string): {
  ok: boolean;
  retryAfterMs: number;
  remaining: number;
} {
  const now = Date.now();
  const attempts = (userLoginAttempts.get(ip) || []).filter(
    (t) => now - t < USER_LOGIN_WINDOW_MS
  );
  if (attempts.length >= USER_LOGIN_MAX_ATTEMPTS) {
    const oldest = attempts[0];
    const retryAfterMs = USER_LOGIN_WINDOW_MS - (now - oldest);
    return { ok: false, retryAfterMs, remaining: 0 };
  }
  return {
    ok: true,
    retryAfterMs: 0,
    remaining: USER_LOGIN_MAX_ATTEMPTS - attempts.length,
  };
}

export function recordUserLoginFailure(ip: string): void {
  const now = Date.now();
  const attempts = (userLoginAttempts.get(ip) || []).filter(
    (t) => now - t < USER_LOGIN_WINDOW_MS
  );
  attempts.push(now);
  userLoginAttempts.set(ip, attempts);
  capLoginAttemptEntries(userLoginAttempts);
}

export function clearUserLoginFailures(ip: string): void {
  userLoginAttempts.delete(ip);
}

export function getRequestIp(request: Request): string {
  const connectingIp = request.headers.get("cf-connecting-ip");
  if (connectingIp) return connectingIp.trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  // Fallback for local/proxied development only.
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}