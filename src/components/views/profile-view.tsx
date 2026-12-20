"use client";

import { useApp } from "@/lib/store";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand-logo";
import { maskPhone, toFixedSafe, toNumberSafe, toLocaleSafe } from "@/lib/utils";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Receipt,
  LogOut,
  Shield,
  ShieldCheck,
  ShieldAlert,
  ChevronRight,
  Copy,
  Building2,
  Hash,
  User,
  Eye,
  EyeOff,
  Check,
  Wallet,
  LockKeyhole,
  CircleUserRound,
} from "lucide-react";
import { useState } from "react";

function maskAccountNumber(value: string | null | undefined): string {
  const number = (value || "").trim();
  if (!number) return "Belum tersedia";
  if (number.length <= 4) return "••••";
  return "••••••" + number.slice(-4);
}

export function ProfileView() {
  const wallet = useApp((s) => s.wallet);
  const user = useApp((s) => s.user);
  const setView = useApp((s) => s.setView);
  const logout = useApp((s) => s.logout);

  const [copied, setCopied] = useState<"phone" | "account" | null>(null);
  const [showAccountNumber, setShowAccountNumber] = useState(false);

  const copyValue = async (value: string, kind: "phone" | "account", label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      toast.success(label + " berhasil disalin");
      window.setTimeout(() => setCopied((current) => current === kind ? null : current), 1600);
    } catch {
      toast.error("Clipboard tidak tersedia pada perangkat ini");
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Berhasil keluar");
  };

  const totalIdr = toNumberSafe(wallet?.totalIdr);
  const isVerified = !!user?.isVerified;
  const hasBoundAccount = !!user?.accountNumber;
  const menu = [
    { icon: Receipt, label: "Riwayat Transaksi", description: "Lihat seluruh aktivitas saldo", view: "transactions" as const },
    { icon: ArrowDownToLine, label: "Deposit IDR", description: "Kirim bukti pembayaran", view: "deposit" as const },
    { icon: ArrowLeftRight, label: "Penukaran Mata Uang", description: "Konversi antar aset", view: "exchange" as const },
    { icon: ArrowUpFromLine, label: "Withdraw", description: "Ajukan penarikan saldo", view: "withdraw" as const },
  ];

  return (
    <div className="profile-page profile-view flex min-h-full flex-col pb-6">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-emerald-400">ShariaEarn++</p>
            <h1 className="text-sm font-bold tracking-tight">Profil & Dompet</h1>
          </div>
          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
            Akun Saya
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pt-4">
        <section className="profile-hero relative overflow-hidden rounded-3xl border border-emerald-400/20 p-4 sm:p-5">
          <div className="profile-hero-glow profile-hero-glow--one" aria-hidden="true" />
          <div className="profile-hero-glow profile-hero-glow--two" aria-hidden="true" />
          <div className="relative z-10 flex items-center gap-3">
            <div className="profile-avatar-wrap">
              <BrandLogo alt="Logo ShariaEarn++" width={56} height={56} className="h-12 w-12 object-contain sm:h-14 sm:w-14" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-100/60">Nomor akun</p>
              <div className="mt-1 flex items-center gap-2">
                <p className="truncate text-base font-extrabold tracking-wide text-white sm:text-lg">
                  {maskPhone(user?.phone) || "—"}
                </p>
                <button
                  type="button"
                  onClick={() => void copyValue(user?.phone || "", "phone", "Nomor akun")}
                  aria-label="Salin nomor akun"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/65 transition hover:border-emerald-300/40 hover:text-emerald-200"
                >
                  {copied === "phone" ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${isVerified ? "bg-emerald-400/15 text-emerald-200" : "bg-amber-400/15 text-amber-200"}`}>
                  {isVerified ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {isVerified ? "TERVERIFIKASI" : "BELUM TERVERIFIKASI"}
                </span>
                {user?.isAdmin && (
                  <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-1 text-[9px] font-bold text-amber-200">ADMIN</span>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-5 border-t border-white/10 pt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] text-emerald-50/65">Total estimasi aset</p>
                <p className="mt-1 text-2xl font-black tracking-tight text-white tabular-nums sm:text-3xl">
                  Rp {toLocaleSafe(totalIdr, "id-ID", { maximumFractionDigits: 0 })}
                </p>
                <p className="mt-1 text-[11px] text-emerald-50/60">
                  Perkiraan setara {toFixedSafe(wallet?.usdt, 4)} USDT
                </p>
              </div>
              <div className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-amber-300/20 bg-amber-300/10 text-amber-200">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
          </div>
        </section>

        <section className="profile-panel rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="profile-icon-chip"><Building2 className="h-4 w-4" /></div>
              <div>
                <h2 className="text-sm font-bold">Rekening Terikat</h2>
                <p className="text-[10px] text-muted-foreground">Informasi rekening yang terdaftar</p>
              </div>
            </div>
            {hasBoundAccount ? (
              <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-400">TERKAIT</span>
            ) : (
              <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[9px] font-bold text-amber-300">BELUM ADA</span>
            )}
          </div>

          {hasBoundAccount ? (
            <div className="space-y-3">
              <div className="profile-info-row">
                <div className="flex min-w-0 items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Bank / E-Wallet</span>
                </div>
                <span className="max-w-[58%] truncate text-right text-xs font-bold text-foreground">{user?.bank || "—"}</span>
              </div>
              <div className="profile-info-row">
                <div className="flex min-w-0 items-center gap-2">
                  <Hash className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Nomor rekening</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                    {showAccountNumber ? user?.accountNumber : maskAccountNumber(user?.accountNumber)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAccountNumber((value) => !value)}
                    aria-label={showAccountNumber ? "Sembunyikan nomor rekening" : "Tampilkan nomor rekening"}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  >
                    {showAccountNumber ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyValue(user?.accountNumber || "", "account", "Nomor rekening")}
                    aria-label="Salin nomor rekening"
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  >
                    {copied === "account" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div className="profile-info-row">
                <div className="flex min-w-0 items-center gap-2">
                  <CircleUserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Atas nama</span>
                </div>
                <span className="max-w-[58%] truncate text-right text-xs font-bold text-foreground">{user?.accountName || "—"}</span>
              </div>
              <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/15 bg-amber-500/5 p-3">
                <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <p className="text-[10px] leading-4 text-muted-foreground">
                  Rekening ini mengikuti pengaturan rekening terikat aplikasi dan digunakan pada proses penarikan.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-background/60 px-4 py-6 text-center">
              <Building2 className="mx-auto h-7 w-7 text-muted-foreground/60" />
              <p className="mt-2 text-xs font-semibold text-foreground">Rekening belum terhubung</p>
              <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                Informasi rekening akan muncul setelah mengikuti proses deposit pertama.
              </p>
              <button type="button" onClick={() => setView("deposit")} className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/15">
                Buka Deposit
              </button>
            </div>
          )}
        </section>

        <section className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setView("deposit")} className="profile-action">
            <ArrowDownToLine className="h-5 w-5 text-emerald-400" />
            <span>Deposit</span>
          </button>
          <button type="button" onClick={() => setView("withdraw")} className="profile-action">
            <ArrowUpFromLine className="h-5 w-5 text-amber-300" />
            <span>Withdraw</span>
          </button>
          <button type="button" onClick={() => setView("exchange")} className="profile-action">
            <ArrowLeftRight className="h-5 w-5 text-sky-300" />
            <span>Transfer</span>
          </button>
        </section>

        <section className="profile-panel overflow-hidden rounded-2xl border border-border bg-card">
          <div className="border-b border-border/70 px-4 py-3">
            <h2 className="text-sm font-bold">Menu Akun</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">Akses cepat ke layanan akun</p>
          </div>
          <div className="divide-y divide-border/70">
            {menu.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setView(item.view)}
                className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-accent/40"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-background text-muted-foreground transition group-hover:border-emerald-500/20 group-hover:text-emerald-400">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-foreground">{item.label}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">{item.description}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
              </button>
            ))}
          </div>
        </section>

        <section className="flex items-start gap-3 rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.04] p-4">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">Keamanan Akun</p>
            <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
              Jaga kerahasiaan kata sandi dan kode verifikasi. Nomor rekening ditampilkan tersamarkan sampai Anda memilih untuk melihatnya.
            </p>
          </div>
        </section>

        <section className="pb-2">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/20 bg-red-500/[0.07] py-3.5 text-xs font-bold text-red-400 transition hover:border-red-500/35 hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4" />
            Keluar dari Akun
          </button>
          <p className="mt-4 text-center text-[9px] tracking-[0.16em] text-muted-foreground/60">SHARIAEARN++ · AMANAH · TRANSPARAN</p>
        </section>
      </div>
    </div>
  );
}
