"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Building2,
  Hash,
  User,
  Clock,
  Home,
  Lock,
} from "lucide-react";
import { toFixedSafe, toLocaleSafe, toNumberSafe } from "@/lib/utils";
type WithdrawAsset = "IDR";
const WITHDRAW_ASSET: WithdrawAsset = "IDR";

export function WithdrawView() {
  const setView = useApp((s) => s.setView);
  const wallet = useApp((s) => s.wallet);
  const user = useApp((s) => s.user);
  const refreshWallet = useApp((s) => s.refreshWallet);

  const asset = WITHDRAW_ASSET;
  const [quantity, setQuantity] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Bank details from bound account
  const boundBank = user?.bank || "";
  const boundAccountNumber = user?.accountNumber || "";
  const boundAccountName = user?.accountName || "";
  const hasBoundAccount = !!boundAccountNumber;
  const isVerified = !!user?.isVerified;

  // IDR withdrawals use whole Rupiah amounts only.
  const validPattern = /^\d+$/;
  const hasInvalidChars = /[.,\s]/.test(quantity);
  const isDigitsOnly = validPattern.test(quantity) && quantity.length > 0;
  const showError = hasInvalidChars && quantity.length > 0;

  // The withdrawal balance is always the IDR wallet balance.
  const available = toNumberSafe(wallet?.idr);

  // Pre-submit validation
  const parsedQty = parseFloat(quantity);
  const hasValidNumber = isDigitsOnly && Number.isFinite(parsedQty) && parsedQty > 0;
  const exceedsBalance = hasValidNumber && parsedQty > available + 1e-8;
  const canSubmit = hasValidNumber && !exceedsBalance && !showError;

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuantity(e.target.value);
  };

  const handleWithdraw = async () => {
    if (!hasBoundAccount) {
      toast.error("Selesaikan deposit pertama untuk mengikat rekening");
      return;
    }
    if (!isVerified) {
      toast.error("Akun belum terverifikasi. Tunggu persetujuan deposit pertama.");
      return;
    }
    if (!hasValidNumber) {
      toast.error("Format salah: gunakan jumlah Rupiah tanpa titik atau koma (contoh: 3900000)");
      return;
    }
    if (exceedsBalance) {
      toast.error(
        `Saldo tidak cukup. Tersedia: Rp ${toLocaleSafe(available, "id-ID", { maximumFractionDigits: 0 })}`
      );
      return;
    }

    setLoading(true);
    const res = await api.withdraw(asset, quantity);
    setLoading(false);
    if (!res.ok) {
      toast.error(res.error || "Withdraw gagal");
      return;
    }
    await refreshWallet();
    toast.success("Permintaan withdraw dikirim");
    setDone(true);
  };

  // ---------- Not-bound state ----------
  if (!hasBoundAccount) {
    return (
      <div className="withdraw-view flex flex-col">
        <header className="withdraw-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
          <div className="flex items-center gap-3 px-4 h-14">
            <button onClick={() => setView("profile")} aria-label="Kembali">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-base font-bold">Withdraw</h1>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="h-20 w-20 rounded-full bg-amber-500/15 flex items-center justify-center mb-5">
            <AlertTriangle className="h-11 w-11 text-amber-400" />
          </div>
          <h2 className="text-lg font-bold">Belum Ada Rekening Terikat</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xs">
            Selesaikan deposit pertama Anda untuk mengikat rekening. Withdraw
            hanya bisa dilakukan ke rekening yang sudah terikat.
          </p>
          <button
            onClick={() => setView("deposit")}
            className="mt-6 w-full max-w-sm h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all"
          >
            Ke Halaman Deposit
          </button>
        </div>
      </div>
    );
  }

  // ---------- Not verified state ----------
  if (!isVerified) {
    return (
      <div className="withdraw-view flex flex-col">
        <header className="withdraw-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
          <div className="flex items-center gap-3 px-4 h-14">
            <button onClick={() => setView("profile")} aria-label="Kembali">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-base font-bold">Withdraw</h1>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="h-20 w-20 rounded-full bg-amber-500/15 flex items-center justify-center mb-5">
            <Clock className="h-11 w-11 text-amber-400" />
          </div>
          <h2 className="text-lg font-bold">Akun Belum Terverifikasi</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xs">
            Withdraw hanya bisa dilakukan setelah deposit pertama Anda
            disetujui oleh admin. Mohon tunggu.
          </p>
          <button
            onClick={() => setView("transactions")}
            className="mt-6 w-full max-w-sm h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all"
          >
            Lihat Status Deposit
          </button>
        </div>
      </div>
    );
  }

  // ---------- Pending / success state ----------
  if (done) {
    return (
      <div className="withdraw-view flex flex-col">
        <header className="withdraw-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
          <div className="flex items-center gap-3 px-4 h-14">
            <button onClick={() => setView("home")} aria-label="Kembali">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-base font-bold">Withdraw</h1>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="h-20 w-20 rounded-full bg-emerald-500/15 flex items-center justify-center mb-5">
            <Clock className="h-11 w-11 text-emerald-400" />
          </div>
          <h2 className="text-lg font-bold">Withdraw Dalam Antrian</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xs">
            Permintaan withdraw Anda menunggu persetujuan admin.
          </p>

          <div className="w-full max-w-sm mt-6 rounded-xl bg-card border border-border p-4 text-left space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Anda menarik</span>
              <span className="font-bold tabular-nums">
                {toLocaleSafe(parsedQty, "id-ID", { maximumFractionDigits: 0 })} {asset}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Tujuan</span>
              <span className="font-semibold">{boundBank}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">No. Rekening</span>
              <span className="font-semibold tabular-nums">{boundAccountNumber}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Atas Nama</span>
              <span className="font-semibold">{boundAccountName}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Status</span>
              <span className="text-amber-400 font-semibold">Menunggu</span>
            </div>
          </div>

          <div className="w-full max-w-sm mt-6 space-y-2">
            <button
              onClick={() => setView("home")}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all flex items-center justify-center gap-2"
            >
              <Home className="h-4 w-4" />
              Kembali ke Beranda
            </button>
            <button
              onClick={() => {
                setDone(false);
                setQuantity("");
              }}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-2"
            >
              Buat permintaan withdraw lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="withdraw-view flex flex-col">
      <header className="withdraw-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
        <div className="flex items-center gap-3 px-4 h-14">
          <button onClick={() => setView("profile")} aria-label="Kembali">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold">Withdraw</h1>
        </div>
      </header>

      <div className="withdraw-content px-4 py-4 space-y-4">
        {/* Bound bank account — read-only */}
        <div className="rounded-xl bg-card border border-border p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">Rekening Tujuan</h2>
            <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center gap-1">
              <Lock className="h-2.5 w-2.5" /> TERKUNCI
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="text-muted-foreground">Bank</span>
              <span className="ml-auto font-semibold text-foreground">{boundBank}</span>
            </div>
            <div className="flex items-center gap-2">
              <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="text-muted-foreground">No. Rekening</span>
              <span className="ml-auto font-semibold text-foreground tabular-nums">
                {boundAccountNumber}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="text-muted-foreground">Atas Nama</span>
              <span className="ml-auto font-semibold text-foreground">{boundAccountName}</span>
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground pt-2 border-t border-border">
            Rekening terikat pada deposit pertama. Tidak dapat diubah.
          </p>
        </div>

        {/* IDR is the only supported withdrawal asset. */}
        <div>
          <label className="text-xs text-muted-foreground mb-1.5 block">Aset Penarikan</label>
          <div className="flex h-12 items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/15 text-sm font-black text-emerald-300">Rp</span>
              <div>
                <p className="text-sm font-bold text-foreground">IDR</p>
                <p className="text-[10px] text-muted-foreground">Rupiah Indonesia</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[9px] font-bold tracking-wide text-emerald-300">AKTIF</span>
          </div>
        </div>

        {/* Quantity input - real-time validation */}
        <div>
          <label className="text-xs text-muted-foreground mb-1.5 block">Kuantitas</label>
          <div className="relative">
            <input
              value={quantity}
              onChange={handleQuantityChange}
              placeholder="0"
              inputMode="numeric"
              className={`w-full h-14 px-4 pr-20 rounded-xl bg-card border text-xl font-bold tabular-nums focus:outline-none transition-colors ${
                showError || exceedsBalance
                  ? "border-red-500 bg-red-500/5 text-red-400"
                  : "border-border focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
              }`}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
              {asset}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1.5">
            <span className="text-[11px] text-muted-foreground">
              Tersedia: Rp {toLocaleSafe(available, "id-ID", { maximumFractionDigits: 0 })}
            </span>
            {available > 0 && (
              <button
                onClick={() => setQuantity(String(toFixedSafe(available, 0)))}
                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
              >
                MAX
              </button>
            )}
          </div>

          {showError ? (
            <div className="mt-2 rounded-lg bg-red-500/10 border border-red-500/30 p-2.5 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-red-400">Format Salah</p>
                <p className="text-[11px] text-red-400/80 mt-0.5">
                  {"Gunakan angka Rupiah tanpa titik atau koma. Contoh: 3900000"}
                </p>
              </div>
            </div>
          ) : exceedsBalance ? (
            <div className="mt-2 rounded-lg bg-red-500/10 border border-red-500/30 p-2.5 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-red-400">Saldo Tidak Cukup</p>
                <p className="text-[11px] text-red-400/80 mt-0.5">
                  Saldo tersedia: Rp {toLocaleSafe(available, "id-ID", { maximumFractionDigits: 0 })}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <AlertTriangle className="h-3 w-3 text-amber-400" />
              <span>
                <>Masukkan jumlah Rupiah tanpa titik, koma, atau spasi. Contoh: <span className="font-mono">3900000</span></>
              </span>
            </div>
          )}

          <div className="flex gap-2 mt-2">
            {["100", "1000", "10000"].map((ex) => (
              <button
                key={ex}
                onClick={() => setQuantity(ex)}
                className="rounded-md bg-secondary/70 border border-border px-2.5 py-1 text-[11px] font-semibold hover:bg-accent transition-colors"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        {/* Summary */}
        {quantity && !showError && !exceedsBalance && hasValidNumber && (
          <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Anda menarik</span>
              <span className="font-semibold tabular-nums">
                {toLocaleSafe(parsedQty, "id-ID", { maximumFractionDigits: 0 })} {asset}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Tujuan</span>
              <span className="font-semibold">{boundBank}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">No. Rekening</span>
              <span className="font-semibold tabular-nums">{boundAccountNumber}</span>
            </div>
          </div>
        )}

        {/* Submit */}
        <button
          onClick={handleWithdraw}
          disabled={loading || !canSubmit}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Kirim"}
        </button>
      </div>
    </div>
  );
}