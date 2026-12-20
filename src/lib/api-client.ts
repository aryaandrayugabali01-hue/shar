import type { WalletData, UserData, TransactionData, NewsFeedItem, MarketTick } from "@/lib/types";

/* ------------------------------------------------------------------ */
/*  Core request helper — unwraps { ok: true, data: ... } pattern  */
/* ------------------------------------------------------------------ */

interface ApiEnvelope<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function request<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = path;
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.headers ?? {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  // Handle 204 No Content
  if (res.status === 204) {
    return undefined as unknown as T;
  }

  const text = await res.text();

  // Handle non-OK
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = JSON.parse(text);
      if (typeof body.error === "string") message = body.error;
      else if (body.message) message = body.message;
    } catch {
      // keep default message
    }
    const err = new Error(message) as Error & { status: number };
    err.status = res.status;
    throw err;
  }

  // Handle empty body
  if (!text) {
    return undefined as unknown as T;
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json") && !contentType.includes("+json")) {
    const error = new Error(`Server mengembalikan respons non-JSON (HTTP ${res.status}).`) as Error & { status: number };
    error.status = res.status;
    throw error;
  }

  try {
    const parsed = JSON.parse(text) as ApiEnvelope<T>;
    // Unwrap the standard { ok, data } envelope.
    if (parsed && typeof parsed === "object" && "ok" in parsed && parsed.ok && "data" in parsed) {
      return parsed.data as T;
    }
    return parsed as unknown as T;
  } catch {
    const error = new Error(`Respons JSON server tidak valid (HTTP ${res.status}).`) as Error & { status: number };
    error.status = res.status;
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/*  Auth                                                               */
/* ------------------------------------------------------------------ */

export const authApi = {
  register(body: { phone: string; password: string; inviteCode: string }) {
    return request<UserData>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  login(body: { phone: string; password: string }) {
    return request<UserData>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  logout() {
    return request("/api/auth/logout", { method: "POST" });
  },

  me() {
    return request<UserData>("/api/auth/me");
  },
};

/* ------------------------------------------------------------------ */
/*  Wallet                                                             */
/* ------------------------------------------------------------------ */

export const walletApi = {
  get() {
    return request<WalletData>("/api/wallet");
  },

  deposit(body: { amount: number; method: string; proofUrl: string; bank?: string; accountNumber?: string; accountName?: string }) {
    return request<{ submitted: boolean }>("/api/wallet/deposit", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  exchange(body: { from: string; to: string; amount: number }) {
    return request<{ receivedAmount: number; newBalance: number }>("/api/wallet/exchange", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

/* ------------------------------------------------------------------ */
/*  Trade                                                              */
/* ------------------------------------------------------------------ */

export const tradeApi = {
  open(body: { symbol: string; direction: "long" | "short"; quantity: number; multiplier: number; stake?: number; entryPrice?: number }) {
    return request<{
      submitted: boolean;
      transactionId: string;
      stake: number;
      entryPrice: number;
      marketSource: string;
      newBalance: number;
    }>("/api/trade/open", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

/* ------------------------------------------------------------------ */
/*  Withdraw                                                           */
/* ------------------------------------------------------------------ */

export const withdrawApi = {
  submit(body: { asset: string; quantity: number }) {
    return request<{ submitted: boolean }>("/api/withdraw/request", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

/* ------------------------------------------------------------------ */
/*  Transactions                                                       */
/* ------------------------------------------------------------------ */

export const txApi = {
  list(params?: { type?: string; status?: string; limit?: number; offset?: number }) {
    const search = new URLSearchParams();
    if (params?.type) search.set("type", params.type);
    if (params?.status) search.set("status", params.status);
    if (params?.limit) search.set("limit", String(params.limit));
    if (params?.offset) search.set("offset", String(params.offset));
    const qs = search.toString();
    // API returns { ok, data: TransactionData[] } — unwrapped to array
    return request<TransactionData[]>(
      `/api/transactions${qs ? `?${qs}` : ""}`
    );
  },
};

/* ------------------------------------------------------------------ */
/*  User                                                               */
/* ------------------------------------------------------------------ */

export const userApi = {
  bindAccount(body: { bank: string; accountNumber: string; accountName: string }) {
    return request<{ bank: string; accountNumber: string; accountName: string; isVerified: boolean }>("/api/user/bind-account", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getBoundAccount() {
    return request<{ bank: string | null; accountNumber: string | null; accountName: string | null }>(
      "/api/user/bind-account"
    );
  },
};

/* ------------------------------------------------------------------ */
/*  Admin                                                              */
/* ------------------------------------------------------------------ */

export interface AdminStats {
  users: { total: number; verified: number; frozen: number; unverified: number };
  deposits: { count: number; totalAmount: number; pending: number };
  withdrawals: {
    count: number;
    pending: number;
    byAsset: { asset: string | null; amount: number; count: number }[];
  };
  trades: { pending: number; settled: number };
  monthlyFlow: { deposits: number; withdrawals: number };
  walletTotals: { usdt: number; idr: number; btc: number; eth: number; ht: number; test: number };
  series: { date: string; deposits: number; withdrawals: number }[];
}

export interface AdminTxLogItem {
  id: string;
  userId: string;
  type: string;
  amount: number;
  status: string;
  detail: string | null;
  proofUrl: string | null;
  asset: string | null;
  bank: string | null;
  accountNumber: string | null;
  accountName: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  user?: { id: string; phone: string; bank: string | null; accountNumber: string | null; accountName: string | null };
}

export interface AdminAuditItem {
  id: string;
  adminName: string;
  action: string;
  targetType: string | null;
  targetUserId: string | null;
  targetTxId: string | null;
  amount: number | null;
  asset: string | null;
  detail: string | null;
  metadata: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminAccountItem {
  id: string;
  phone: string;
  isFrozen: boolean;
  isVerified: boolean;
  bank: string | null;
  accountNumber: string | null;
  accountName: string | null;
  createdAt: string;
  wallet: { usdt: number; idr: number; btc: number; eth: number; ht: number; test: number } | null;
  transactionCount: number;
}

export const adminApi = {
  checkSession(signal?: AbortSignal) {
    return request<{ authenticated: boolean }>("/api/admin/login", {
      signal,
      cache: "no-store",
    }).then((data) => {
      if (!data || typeof data.authenticated !== "boolean") {
        throw new Error("Respons pemeriksaan sesi Admin tidak valid.");
      }
      return data.authenticated;
    });
  },

  login(body: { username: string; password: string }) {
    return request("/api/admin/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  logout() {
    return request("/api/admin/logout", { method: "POST" });
  },

  freezeUser(userId: string, freeze: boolean) {
    return request("/api/admin/user/freeze", {
      method: "POST",
      body: JSON.stringify({ userId, freeze }),
    });
  },

  setUserBalance(userId: string, usdt: number) {
    return request<{ usdt: number }>("/api/admin/user/balance", {
      method: "POST",
      body: JSON.stringify({ userId, usdt }),
    });
  },

  injectFeed(body: { username: string; amount: number; currency: string; message: string }) {
    return request("/api/admin/feed/inject", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getFeed() {
    return request<NewsFeedItem[]>("/api/admin/feed");
  },

  getPendingDeposits() {
    return request<(TransactionData & { user?: { id: string; phone: string; bank: string | null; accountNumber: string | null; accountName: string | null; isVerified: boolean } })[]>("/api/admin/pending-deposits");
  },

  approveDeposit(transactionId: string) {
    return request("/api/admin/approve-deposit", {
      method: "POST",
      body: JSON.stringify({ transactionId, action: "approve" }),
    });
  },

  rejectDeposit(transactionId: string, reason: string) {
    return request("/api/admin/approve-deposit", {
      method: "POST",
      body: JSON.stringify({ transactionId, action: "reject", reason }),
    });
  },

  getWithdrawPending() {
    return request<(TransactionData & { user?: { id: string; phone: string; bank: string | null; accountNumber: string | null; accountName: string | null; isVerified: boolean } })[]>("/api/admin/withdraw/pending");
  },

  approveWithdraw(transactionId: string) {
    return request("/api/admin/withdraw/approve", {
      method: "POST",
      body: JSON.stringify({ transactionId }),
    });
  },

  rejectWithdraw(transactionId: string, reason: string) {
    return request("/api/admin/withdraw/reject", {
      method: "POST",
      body: JSON.stringify({ transactionId, reason }),
    });
  },

  getTradePending() {
    return request<(TransactionData & { user?: { id: string; phone: string; isFrozen: boolean } })[]>("/api/admin/trade/pending");
  },

  settleTrade(transactionId: string, profitLoss: number, notes?: string) {
    return request<{ status: string; type: string; margin: number; profitLoss: number; returnedBalance: number }>("/api/admin/trade/resolve", {
      method: "POST",
      body: JSON.stringify({ transactionId, profitLoss, notes }),
    });
  },

  getStats(signal?: AbortSignal) {
    return request<AdminStats>("/api/admin/stats", {
      signal,
      cache: "no-store",
    });
  },

  getTxLogs(params?: { type?: string; status?: string; q?: string; limit?: number; offset?: number }) {
    const sp = new URLSearchParams();
    if (params?.type) sp.set("type", params.type);
    if (params?.status) sp.set("status", params.status);
    if (params?.q) sp.set("q", params.q);
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.offset) sp.set("offset", String(params.offset));
    const qs = sp.toString();
    return request<{ items: AdminTxLogItem[]; total: number; limit: number; offset: number; stats: { totalAmount: number; totalCount: number; byStatus: Record<string, number> } }>(`/api/admin/logs${qs ? `?${qs}` : ""}`);
  },

  getAudit(params?: { action?: string; targetType?: string; q?: string; limit?: number; offset?: number }) {
    const sp = new URLSearchParams();
    if (params?.action) sp.set("action", params.action);
    if (params?.targetType) sp.set("targetType", params.targetType);
    if (params?.q) sp.set("q", params.q);
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.offset) sp.set("offset", String(params.offset));
    const qs = sp.toString();
    return request<{ items: AdminAuditItem[]; total: number; limit: number; offset: number }>(`/api/admin/audit${qs ? `?${qs}` : ""}`);
  },

  getAccounts() {
    return request<AdminAccountItem[]>("/api/admin/accounts");
  },

  getUsers() {
    return request<AdminAccountItem[]>("/api/admin/users");
  },
};

/* ------------------------------------------------------------------ */
/*  Market SSE                                                         */
/* ------------------------------------------------------------------ */

export function createMarketSSE(onEvent: (data: MarketTick[] | NewsFeedItem) => void): () => void {
  const controller = new AbortController();

  fetch("/api/market/stream", {
    credentials: "include",
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              onEvent(data);
            } catch {
              // ignore malformed SSE
            }
          }
        }
      }
    })
    .catch((err) => {
      if (err.name !== "AbortError") {
        console.error("[market-sse] connection error:", err);
      }
    });

  return () => controller.abort();
}

/* ------------------------------------------------------------------ */
/*  Compatibility shim — `api` object used by frontend components    */
/*  Wraps the individual API functions into a unified                */
/*  `{ ok, data, error }` return format.                            */
/* ------------------------------------------------------------------ */

type ApiResult<T = unknown> = Promise<{ ok: boolean; data?: T; error?: string }>;

function safe<T>(fn: () => Promise<T>): ApiResult<T> {
  return fn()
    .then((data) => ({ ok: true, data }))
    .catch((err: Error & { status?: number }) => ({
      ok: false,
      error: err?.message || "Terjadi kesalahan",
    }));
}

export const api = {
  /* Auth */
  register: (phone: string, password: string, inviteCode: string) =>
    safe(() => authApi.register({ phone, password, inviteCode })),

  login: (phone: string, password: string) =>
    safe(() => authApi.login({ phone, password })),

  logout: () => safe(() => authApi.logout()),

  me: () => safe(() => authApi.me()),

  /* Wallet */
  wallet: () => safe(() => walletApi.get()),

  deposit: (
    amount: number,
    method: string,
    proofUrl: string,
    bank?: string,
    accountNumber?: string,
    accountName?: string
  ) =>
    safe(() =>
      walletApi.deposit({
        amount,
        method,
        proofUrl,
        bank,
        accountNumber,
        accountName,
      })
    ),

  exchange: (from: string, toCurrency: string, amount: number) =>
    safe(() =>
      walletApi.exchange({
        from,
        to: toCurrency,
        amount,
      })
    ),

  /* Trade */
  tradeOpen: (symbol: string, direction: "long" | "short", quantity: number, multiplier: number, stake?: number, entryPrice?: number) =>
    safe(() =>
      tradeApi.open({
        symbol,
        direction,
        quantity,
        multiplier,
        stake,
        entryPrice,
      })
    ),

  /* Withdraw */
 withdraw: (asset: string, quantity: string) =>
  safe(() =>
    withdrawApi.submit({
      asset: asset.toLowerCase(),
      quantity: parseFloat(quantity),
    })
  ),

  /* Transactions */
  transactions: () => safe(() => txApi.list({ limit: 50 })),

  /* Admin */
  adminLogin: (username: string, password: string) =>
    safe(() => adminApi.login({ username, password })),

  adminLogout: () => safe(() => adminApi.logout()),

  adminFreezeUser: (userId: string, freeze: boolean) =>
    safe(() => adminApi.freezeUser(userId, freeze)),

  adminRejectDeposit: (transactionId: string, reason?: string) =>
    safe(() => adminApi.rejectDeposit(transactionId, reason || "")),

  adminInjectFeed: (username: string, amount: number, currency: string, message: string) =>
    safe(() => adminApi.injectFeed({ username, amount, currency, message })),

  adminFeed: () => safe(() => adminApi.getFeed()),

  adminPendingDeposits: () => safe(() => adminApi.getPendingDeposits()),

  adminApproveDeposit: (transactionId: string, action: "approve" | "reject", reason?: string) =>
    action === "approve"
      ? safe(() => adminApi.approveDeposit(transactionId))
      : safe(() => adminApi.rejectDeposit(transactionId, reason || "")),

  adminWithdrawPending: () => safe(() => adminApi.getWithdrawPending()),

  adminWithdrawApprove: (transactionId: string) =>
    safe(() => adminApi.approveWithdraw(transactionId)),

  adminWithdrawReject: (transactionId: string, reason?: string) =>
    safe(() => adminApi.rejectWithdraw(transactionId, reason || "")),

  adminSetUserBalance: (userId: string, usdt: number) =>
    safe(() => adminApi.setUserBalance(userId, usdt)),

  bindAccount: (bank: string, accountNumber: string, accountName: string, _forceUpdate?: boolean) =>
    safe(() => userApi.bindAccount({ bank, accountNumber, accountName })),

  getBoundAccount: () => safe(() => userApi.getBoundAccount()),

  adminGetAccounts: () => safe(() => adminApi.getAccounts()),

  adminGetUsers: () => safe(() => adminApi.getUsers()),

  adminTradePending: () => safe(() => adminApi.getTradePending()),

  adminSettleTrade: (transactionId: string, profitLoss: number, notes?: string) =>
    safe(() => adminApi.settleTrade(transactionId, profitLoss, notes)),

  adminTxLogs: (params?: { type?: string; status?: string; q?: string; limit?: number; offset?: number }) =>
    safe(() => adminApi.getTxLogs(params)),

  adminAudit: (params?: { action?: string; q?: string; limit?: number; offset?: number }) =>
    safe(() => adminApi.getAudit(params)),

  adminStats: () => safe(() => adminApi.getStats()),
};
