"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  Landmark,
  Wallet,
  Info,
  Upload,
  X,
  Image as ImageIcon,
  Building2,
  Hash,
  User,
  Lock,
} from "lucide-react";
import { IDR_PER_USDT, BANK_LIST } from "@/lib/types";
import { toFixedSafe, toLocaleSafe, toNumberSafe } from "@/lib/utils";

const PRESETS = [2000000, 3000000, 5000000, 10000000];
const MIN_DEPOSIT = 2000000;
const MAX_FILE_BYTES = 1_200_000;
const MAX_SOURCE_FILE_BYTES = 8 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Format gambar tidak dapat dibaca"));
    };
    reader.onerror = () => reject(new Error("Gagal membaca gambar"));
    reader.readAsDataURL(file);
  });
}

async function prepareProofImage(file: File): Promise<string> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Format gambar harus JPG, PNG, atau WEBP");
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error("Ukuran gambar sumber maksimal 8 MB");
  }

  if (file.size <= MAX_FILE_BYTES) {
    return readFileAsDataUrl(file);
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Gambar tidak dapat diproses. Coba simpan sebagai JPG atau PNG.");
  }

  try {
    const maxDimension = 1800;
    let scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    let width = Math.max(1, Math.round(bitmap.width * scale));
    let height = Math.max(1, Math.round(bitmap.height * scale));
    let quality = 0.9;
    let output: Blob | null = null;

    for (let attempt = 0; attempt < 7; attempt += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Browser tidak dapat memproses gambar");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);

      output = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", quality);
      });
      if (output && output.size <= MAX_FILE_BYTES) break;

      if (quality > 0.72) {
        quality -= 0.06;
      } else {
        width = Math.max(1, Math.round(width * 0.84));
        height = Math.max(1, Math.round(height * 0.84));
        quality = 0.82;
      }
    }

    if (!output || output.size > MAX_FILE_BYTES) {
      throw new Error("Gambar masih terlalu besar setelah dikompres. Pilih gambar yang lebih kecil.");
    }

    return await readFileAsDataUrl(output);
  } finally {
    bitmap.close();
  }
}

export function DepositView() {
  const setView = useApp((s) => s.setView);
  const wallet = useApp((s) => s.wallet);
  const user = useApp((s) => s.user);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Rekening Pribadi");
  const [proofUrl, setProofUrl] = useState("");
  const [processingImage, setProcessingImage] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  // First-deposit bank account binding
  const alreadyBound = !!user?.accountNumber;
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  const numAmount = parseInt(amount || "0", 10) || 0;
  const estUsdt = numAmount / IDR_PER_USDT;
  const bankFormValid =
    alreadyBound || (!!bank && !!accountNumber.trim() && !!accountName.trim());
  const canSubmit =
    numAmount >= MIN_DEPOSIT && !!proofUrl && bankFormValid && !loading && !processingImage;

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setProcessingImage(true);
    setPreviewFailed(false);
    try {
      const prepared = await prepareProofImage(file);
      setProofUrl(prepared);
      toast.success(file.size > MAX_FILE_BYTES ? "Gambar berhasil dioptimalkan dan siap dikirim" : "Gambar siap dikirim");
    } catch (error) {
      setProofUrl("");
      toast.error(error instanceof Error ? error.message : "Gagal memproses gambar");
    } finally {
      setProcessingImage(false);
    }
  };

  const handleDeposit = async () => {
    if (numAmount < MIN_DEPOSIT) {
      toast.error("Minimum deposit Rp 2.000.000 untuk mengikuti kelas trading");
      return;
    }
    if (!proofUrl) {
      toast.error("Bukti transfer wajib diunggah");
      return;
    }
    if (!bankFormValid) {
      toast.error("Lengkapi data rekening untuk deposit pertama");
      return;
    }
    setLoading(true);
    try {
      const res = alreadyBound
        ? await api.deposit(numAmount, method, proofUrl)
        : await api.deposit(
            numAmount,
            method,
            proofUrl,
            bank,
            accountNumber.replace(/[^\d]/g, ""),
            accountName.trim()
          );
      if (!res.ok) {
        toast.error(res.error || "Deposit gagal");
        return;
      }
      toast.success(
        alreadyBound
          ? "Bukti dikirim. Menunggu Persetujuan Admin."
          : "Bukti dikirim. Rekening terikat. Menunggu Persetujuan Admin."
      );
      setProofUrl("");
      try {
        await useApp.getState().refreshWallet();
        const meRes = await api.me();
        if (meRes.ok && meRes.data?.id) {
          useApp.getState().setUser(meRes.data!);
        }
      } catch {
        // Refreshing account data is best effort after the request is saved.
      }
      window.setTimeout(() => setView("transactions"), 800);
    } catch {
      toast.error("Koneksi terputus saat mengirim bukti. Periksa riwayat transaksi sebelum mengirim ulang.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="deposit-view flex flex-col">
      <header className="deposit-header sticky top-0 z-40 bg-background/90 backdrop-blur-lg border-b border-border">
        <div className="flex items-center gap-3 px-4 h-14">
          <button onClick={() => setView("profile")} aria-label="Kembali">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-bold">Deposit IDR</h1>
        </div>
      </header>

      <div className="deposit-content px-4 py-4 space-y-4">
        <div className="rounded-xl bg-card border border-border p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
              <Wallet className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Saldo IDR Saat Ini</p>
              <p className="text-lg font-bold tabular-nums">
                Rp {toLocaleSafe(wallet?.idr, "id-ID", { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>
        </div>

        {/* Bank account binding section */}
        <div className="rounded-xl bg-card border border-border p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">Rekening Penarikan</h2>
            {alreadyBound && (
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center gap-1">
                <Lock className="h-2.5 w-2.5" /> TERKUNCI
              </span>
            )}
          </div>

          {alreadyBound ? (
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="text-muted-foreground">Bank</span>
                <span className="ml-auto font-semibold text-foreground">
                  {user?.bank}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="text-muted-foreground">No. Rekening</span>
                <span className="ml-auto font-semibold text-foreground tabular-nums">
                  {user?.accountNumber}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="text-muted-foreground">Atas Nama</span>
                <span className="ml-auto font-semibold text-foreground">
                  {user?.accountName}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground pt-2 border-t border-border">
                Rekening ini dikunci saat deposit pertama dan tidak dapat diubah.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[11px] text-muted-foreground">
                Deposit pertama wajib mengisi rekening. Rekening ini akan{" "}
                <span className="text-amber-400 font-semibold">terkunci</span>{" "}
                dan otomatis dipakai untuk seluruh withdraw.
              </p>

              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Pilih Bank / E-Wallet <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <select
                    value={bank}
                    onChange={(e) => setBank(e.target.value)}
                    className={`w-full h-12 pl-10 pr-10 rounded-xl bg-card border border-border text-sm font-medium focus:outline-none focus:border-emerald-500/50 appearance-none cursor-pointer ${
                      bank ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    <option value="">— Pilih Bank —</option>
                    {BANK_LIST.map((b) => (
                      <option key={b} value={b} className="text-foreground">
                        {b}
                      </option>
                    ))}
                  </select>
                  <svg
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none text-muted-foreground"
                    viewBox="0 0 12 12"
                    fill="none"
                  >
                    <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Nomor Rekening <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    value={accountNumber}
                    onChange={(e) =>
                      setAccountNumber(e.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder="1234567890"
                    inputMode="numeric"
                    className="w-full h-12 pl-10 pr-3 rounded-xl bg-card border border-border text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Nama Pemilik Rekening <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Nama lengkap sesuai rekening"
                    className="w-full h-12 pl-10 pr-3 rounded-xl bg-card border border-border text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        <div>
          <label className="text-xs text-muted-foreground mb-1.5 block">Metode Pembayaran</label>
          <button className="w-full flex items-center gap-3 rounded-xl bg-card border border-border px-4 py-3">
            <Landmark className="h-5 w-5 text-emerald-400" />
            <div className="flex-1 text-left">
              <p className="text-sm font-semibold">Rekening Pribadi</p>
              <p className="text-[11px] text-muted-foreground">Transfer instan, 0 biaya</p>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">
              AKTIF
            </span>
          </button>
        </div>

        <div>
          <label className="text-xs text-muted-foreground mb-1.5 block">Jumlah Deposit (IDR)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
              Rp
            </span>
            <input
              value={amount}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                setAmount(v);
              }}
              placeholder="0"
              inputMode="numeric"
              className="w-full h-14 pl-10 pr-3 rounded-xl bg-card border border-border text-2xl font-bold tabular-nums focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3">
            {PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => setAmount(String(p))}
                className="rounded-lg bg-card border border-border py-2.5 text-xs font-semibold hover:border-emerald-500/40 hover:bg-accent/50 transition-colors"
              >
                {p >= 1000000 ? `${p / 1000000} Juta` : `${p / 1000}rb`}
              </button>
            ))}
          </div>
        </div>

        {numAmount > 0 && (
          <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Estimasi setelah konversi</span>
              <span className="text-sm font-bold text-emerald-400 tabular-nums">
                ≈ {toFixedSafe(estUsdt, 4)} USDT
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              Kurs 1 USDT = Rp {IDR_PER_USDT.toLocaleString("id-ID")}
            </p>
          </div>
        )}

        <div>
          <label className="text-xs text-muted-foreground mb-1.5 block">Bukti Transfer</label>
          {proofUrl ? (
            <div className="relative rounded-xl bg-card border border-border p-3 flex items-center gap-3">
              {previewFailed ? (
                <div className="grid h-[120px] w-[120px] shrink-0 place-items-center rounded-lg border border-red-500/20 bg-red-500/5 text-red-400">
                  <ImageIcon className="h-6 w-6" />
                </div>
              ) : (
                <img
                  src={proofUrl}
                  alt="Pratinjau bukti transfer"
                  onError={() => setPreviewFailed(true)}
                  className="h-[120px] w-[120px] shrink-0 rounded-lg border border-border bg-background object-contain"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                  Bukti siap dikirim
                </p>
                <label className="inline-flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-emerald-400 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Ganti
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={processingImage || loading}
                    onChange={(e) => {
                      void handleFile(e.target.files?.[0] || null);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProofUrl("");
                  setPreviewFailed(false);
                }}
                aria-label="Hapus bukti"
                className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500 text-white flex items-center justify-center shadow-lg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <label className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-4 py-7 transition-colors ${processingImage || loading ? "cursor-wait opacity-70" : "cursor-pointer hover:border-emerald-500/40 hover:bg-accent/30"}`}>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10">
                {processingImage ? <Loader2 className="h-5 w-5 animate-spin text-emerald-400" /> : <Upload className="h-5 w-5 text-emerald-400" />}
              </div>
              <p className="text-sm font-semibold">{processingImage ? "Mengoptimalkan gambar..." : "Unggah Bukti Transfer"}</p>
              <p className="text-center text-[11px] text-muted-foreground">JPG / PNG / WEBP • Maks 8 MB, kompresi otomatis ke 1.2 MB</p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={processingImage || loading}
                onChange={(e) => {
                  void handleFile(e.target.files?.[0] || null);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-card border border-border p-3">
          <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Gunakan Rekening terdftar untuk mempercepat proses{" "}
            <span className="text-emerald-400 font-semibold">Terverifikasi</span>{" "}
            dan Anda dapat menukar IDR ke USDT di menu{" "}
            <span className="text-emerald-400 font-semibold">Transfer</span>.
          </p>
        </div>

        <button
          onClick={handleDeposit}
          disabled={!canSubmit}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            `Deposit Rp ${numAmount > 0 ? numAmount.toLocaleString("id-ID") : 0}`
          )}
        </button>
      </div>
    </div>
  );
}