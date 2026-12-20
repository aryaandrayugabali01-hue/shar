import { create } from "zustand";
import type { UserData, WalletData, AppView, MarketTick, NewsFeedItem, TransactionData } from "@/lib/types";
import { authApi, walletApi, txApi } from "@/lib/api-client";

/* ------------------------------------------------------------------ */
/*  State shape                                                        */
/* ------------------------------------------------------------------ */

interface AppState {
  // Auth
  user: UserData | null;
  authLoading: boolean;

  // Navigation
  view: AppView;

  // Wallet
  wallet: WalletData | null;

  // Market & feed
  market: MarketTick[];
  feed: NewsFeedItem[];

  // Transactions
  transactions: TransactionData[];

  // Trade context
  tradeSymbol: string;
  tradeDirection: "long" | "short";

  // Admin
  isAdminMode: boolean;

  // Actions
  init: () => Promise<void>;
  setUser: (user: UserData | null) => void;
  setView: (view: AppView) => void;
  setWallet: (wallet: WalletData | null) => void;
  refreshWallet: () => Promise<void>;
  refreshTransactions: (params?: { type?: string; status?: string }) => Promise<void>;
  setMarket: (ticks: MarketTick[]) => void;
  addFeed: (item: NewsFeedItem) => void;
  setFeedHistory: (items: NewsFeedItem[]) => void;
  setTradeContext: (symbol?: string, direction?: "long" | "short") => void;
  setIsAdminMode: (v: boolean) => void;
  logout: () => Promise<void>;
}

/* ------------------------------------------------------------------ */
/*  Store                                                              */
/* ------------------------------------------------------------------ */

export const useAppStore = create<AppState>((set, get) => ({
  // Initial state
  user: null,
  authLoading: true,
  view: "landing",
  wallet: null,
  market: [],
  feed: [],
  transactions: [],
  tradeSymbol: "PAXG",
  tradeDirection: "long",
  isAdminMode: false,

  // Actions
  init: async () => {
    set({ authLoading: true });
    try {
      const res = await authApi.me();
      if (res?.id) {
        set({ user: res, view: "home" });
        // Fetch wallet
        try {
          const w = await walletApi.get();
          if (w) set({ wallet: w });
        } catch {
          // wallet fetch can fail silently
        }
      } else {
        set({ user: null, view: "landing" });
      }
    } catch {
      set({ user: null, view: "landing" });
    } finally {
      set({ authLoading: false });
    }
  },

  setUser: (user) => set({ user }),

  setView: (view) => set({ view }),

  setWallet: (wallet) => set({ wallet }),

  refreshWallet: async () => {
    try {
      const w = await walletApi.get();
      if (w) set({ wallet: w });
    } catch {
      // silent
    }
  },

  refreshTransactions: async (params) => {
    try {
      const res = await txApi.list({
        type: params?.type,
        status: params?.status,
        limit: 50,
      });
      if (Array.isArray(res)) set({ transactions: res });
    } catch {
      // silent
    }
  },

  setMarket: (ticks) => set({ market: ticks }),

  addFeed: (item) =>
    set((state) => ({
      feed: [item, ...state.feed].slice(0, 50),
    })),

  setFeedHistory: (items) => set({ feed: items }),

  setTradeContext: (symbol, direction) =>
    set((state) => ({
      tradeSymbol: symbol ?? state.tradeSymbol,
      tradeDirection: direction ?? state.tradeDirection,
    })),

  setIsAdminMode: (v) => set({ isAdminMode: v }),

  logout: async () => {
    try {
      await authApi.logout();
    } catch {
      // silent
    }
    set({
      user: null,
      wallet: null,
      transactions: [],
      view: "landing",
      isAdminMode: false,
    });
  },
}));

/* Compatibility alias — components import `useApp` */
export const useApp = useAppStore;

/* Re-export TradeResult type for components that need it */
export type { TradeResult } from "@/lib/types";