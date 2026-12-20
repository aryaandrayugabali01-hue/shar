export interface WalletData {
  usdt: number;
  idr: number;
  btc: number;
  eth: number;
  ht: number;
  test: number;
  totalIdr?: number;
}

export interface UserData {
  id: string;
  phone: string;
  isFrozen: boolean;
  isAdmin: boolean;
  isVerified: boolean;
  bank: string | null;
  accountNumber: string | null;
  accountName: string | null;
}

export interface TransactionData {
  id: string;
  userId?: string;          // present in admin views; absent in some user-facing responses
  type: string;
  amount: number;
  status: string;
  detail: string | null;
  createdAt: string;
  asset?: string | null;
  proofUrl?: string | null;
  bank?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rejectReason?: string | null;
  user?: {
    id: string;
    phone: string;
    isFrozen?: boolean;
    isVerified?: boolean;
    bank?: string | null;
    accountNumber?: string | null;
    accountName?: string | null;
  };
}

export type AppView =
  | "landing"
  | "register"
  | "home"
  | "profile"
  | "deposit"
  | "exchange"
  | "trade"
  | "withdraw"
  | "transactions"
  | "admin";

export interface MarketTick {
  symbol: string;
  name: string;
  price: number;
  change: number;
  prevPrice: number;
  source?: "Kraken" | "Binance" | "CoinGecko";
  updatedAt?: string;
}

export interface NewsFeedItem {
  id: string;
  username: string;
  amount: number;
  currency: string;
  message: string;
  createdAt: string;
}

export interface TradeResult {
  direction: "long" | "short";
  stake: number; // margin amount
  newBalance: number;
  entryPrice: number;
  exitPrice: number;
  symbol?: string;
}

export const IDR_PER_USDT = 15000;

export const EXCHANGE_RATES = {
  usdt: IDR_PER_USDT,
  btc: 650_000_000,
  eth: 30_000_000,
  ht: 13_000,
  test: 18_000,
} as const;

export type ExchangeableAsset = keyof typeof EXCHANGE_RATES;

export const BANK_LIST = [
  "BCA", "BNI", "BRI", "MANDIRI", "CIMB NIAGA", "DANAMON", "JAGO",
  "PERMATA", "BSI", "MEGA", "KALTIM", "BENGKULU", "BTN", "OCBC", "BI",
  "OVO", "GOPAY", "DANA",
];

/**
 * Canonical wallet asset registry used by profile, exchange, withdraw and admin views.
 * Business permissions and rates remain governed by the existing API rules.
 */
export const WALLET_ASSETS = [
  { key: "usdt", label: "USDT", icon: "₮", name: "Tether", balanceDecimals: 4, exchangeInputDecimals: 2, withdrawable: false },
  { key: "idr", label: "IDR", icon: "Rp", name: "Rupiah", balanceDecimals: 0, exchangeInputDecimals: 0, withdrawable: true },
  { key: "btc", label: "BTC", icon: "₿", name: "Bitcoin", balanceDecimals: 8, exchangeInputDecimals: 8, withdrawable: false },
  { key: "eth", label: "ETH", icon: "Ξ", name: "Ethereum", balanceDecimals: 8, exchangeInputDecimals: 6, withdrawable: false },
  { key: "ht", label: "HT", icon: "H", name: "Huobi Token", balanceDecimals: 4, exchangeInputDecimals: 4, withdrawable: false },
  { key: "test", label: "TEST", icon: "T", name: "Test Asset", balanceDecimals: 4, exchangeInputDecimals: 4, withdrawable: false },
] as const;

type WalletAsset = (typeof WALLET_ASSETS)[number];

export const EXCHANGEABLE_WALLET_ASSETS = WALLET_ASSETS.filter(
  (asset): asset is Extract<WalletAsset, { key: ExchangeableAsset }> =>
    asset.key in EXCHANGE_RATES
);

export const WITHDRAWABLE_WALLET_ASSETS = WALLET_ASSETS.filter(
  (asset): asset is Extract<WalletAsset, { withdrawable: true }> =>
    asset.withdrawable
);

export type WithdrawableWalletAsset = (typeof WITHDRAWABLE_WALLET_ASSETS)[number]["label"];