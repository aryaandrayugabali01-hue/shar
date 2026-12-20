"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import { BrandLogo } from "@/components/brand-logo";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import {
  Phone,
  Lock,
  Shield,
  ChevronRight,
  Loader2,
  Eye,
  EyeOff,
  Check,
  Ticket,
} from "lucide-react";

type Step = "wa" | "password" | "success";

export function RegisterView() {
  const setView = useApp((s) => s.setView);
  const setUser = useApp((s) => s.setUser);
  const refreshWallet = useApp((s) => s.refreshWallet);

  const [step, setStep] = useState<Step>("wa");

  // Step 2 logic: must click "Daftar" before filling form
  const [formUnlocked, setFormUnlocked] = useState(false);

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);

  // Step 3: Konfirmasi button activates when phone is entered
  const phoneReady = phone.trim().length >= 8;

  const handleConfirmPhone = () => {
    if (!phoneReady) {
      toast.error("Masukkan nomor WhatsApp yang valid");
      return;
    }
    // Step 4: redirect to password creation screen
    setStep("password");
    toast.success("Nomor terkonfirmasi, buat kata sandi");
  };

  const handleRegister = async () => {
    if (password.length < 6) {
      toast.error("Kata sandi minimal 6 karakter");
      return;
    }
    if (!inviteCode.trim()) {
      toast.error("Kode undangan wajib diisi");
      return;
    }
    setLoading(true);
    const res = await api.register(phone, password, inviteCode.trim().toUpperCase());
    setLoading(false);
    if (!res.ok) {
      toast.error(res.error || "Pendaftaran gagal");
      return;
    }
    // Step 5: Success state -> auto-login to Home
    setStep("success");
    setTimeout(async () => {
      setUser(res.data!);
      await refreshWallet();
      setView("home");
    }, 2000);
  };

  if (step === "success") {
    return (
      <div className="register-view register-page min-h-screen flex flex-col items-center justify-center px-6 py-8 text-center">
        <BrandLogo alt="ShariaEarn++" width={72} height={72} priority className="mb-5 h-18 w-18 object-contain" />
        <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-emerald-400/20 bg-emerald-500/10 glow-green">
          <Check className="h-10 w-10 text-emerald-400" strokeWidth={3} />
        </div>
        <h2 className="text-xl font-bold">Pendaftaran Berhasil!</h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-xs">
          Akun Anda telah dibuat. Mengalihkan ke beranda...
        </p>
        <Loader2 className="h-5 w-5 animate-spin text-emerald-400 mt-4" />
      </div>
    );
  }

  return (
    <div className="register-view register-page min-h-screen flex w-full flex-col px-5 pt-6 pb-8">
      <div className="register-brand mx-auto w-full max-w-md">
        <span className="register-brand-mark"><BrandLogo alt="" width={42} height={42} priority className="h-9 w-9 object-contain" /></span>
        <span><span className="block text-xs font-extrabold tracking-[0.2em] text-emerald-300">SHARIAEARN++</span><span className="mt-0.5 block text-[10px] text-muted-foreground">PENDAFTARAN MEMBER</span></span>
      </div>

      <div className="register-form-content mx-auto flex w-full max-w-md flex-col">
      {/* Back */}
      <button
        onClick={() => (step === "password" ? setStep("wa") : setView("landing"))}
        className="text-xs text-muted-foreground hover:text-foreground mb-4 self-start"
      >
        ← Kembali
      </button>

      {/* Progress indicator */}
      <div className="mb-6 flex items-center gap-2">
        <div
          className={`register-progress flex-1 ${step === "wa" ? "is-complete" : ""}`}
        />
        <div
          className={`register-progress flex-1 ${step === "password" ? "is-complete" : ""}`}
        />
      </div>

      {step === "wa" ? (
        <div className="register-form-panel space-y-5">
          <div>
            <h2 className="text-xl font-bold">Buat Akun Baru</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Masukkan nomor WhatsApp aktif Anda
            </p>
          </div>

          {/* Step 2 gate: "Daftar" button must be clicked first */}
          {!formUnlocked && (
            <button
              onClick={() => {
                setFormUnlocked(true);
                toast.success("Silakan isi formulir pendaftaran");
              }}
              className="w-full h-12 rounded-xl bg-card border border-border font-bold text-sm hover:bg-accent transition-colors"
            >
              Daftar
            </button>
          )}

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Nomor WhatsApp</label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onFocus={() => {
                  if (!formUnlocked) {
                    toast.error("Harus klik Daftar terlebih dahulu");
                  }
                }}
                readOnly={!formUnlocked}
                placeholder={formUnlocked ? "08xxxxxxxxxx" : "Klik Daftar dulu..."}
                inputMode="tel"
                className={`w-full h-12 pl-10 pr-3 rounded-xl bg-card border text-sm focus:outline-none focus:ring-1 transition-colors ${
                  formUnlocked
                    ? "border-border focus:border-emerald-500/50 focus:ring-emerald-500/30"
                    : "border-border/50 cursor-not-allowed opacity-60"
                }`}
              />
            </div>
            {formUnlocked && (
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Kami akan mengirimkan kode verifikasi via WhatsApp.
              </p>
            )}
          </div>

          {/* Step 3: Konfirmasi button activates when phone entered */}
          <button
            onClick={handleConfirmPhone}
            disabled={!phoneReady}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all disabled:opacity-40 ${
              phoneReady ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 shadow-lg shadow-emerald-950/25 hover:brightness-110" : "bg-muted text-muted-foreground"
            }`}
          >
            Konfirmasi
            {phoneReady && <ChevronRight className="h-4 w-4" />}
          </button>

          <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-2">
            <Shield className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>Data Anda dilindungi dan tidak dibagikan ke pihak ketiga.</span>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-bold">Buat Kata Sandi</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Nomor <span className="text-emerald-400 font-medium">{phone}</span> terverifikasi
            </p>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Kata Sandi</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full h-12 pl-10 pr-10 rounded-xl bg-card border border-border text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                aria-label="Tampilkan sandi"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">
              Kode Undangan <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <Ticket className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-400" />
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Masukkan kode dari mentor"
                className="w-full h-12 pl-10 pr-3 rounded-xl bg-card border border-border text-sm focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
              />
            </div>
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Kode undangan wajib diisi untuk mendaftar.
            </p>
          </div>

          <button
            onClick={handleRegister}
            disabled={loading}
            className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-emerald-950 font-bold text-sm hover:from-emerald-400 hover:to-emerald-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Daftar Sekarang"}
          </button>

          <div className="flex items-start gap-2 text-[11px] text-muted-foreground pt-2 bg-amber-500/5 border border-amber-500/20 rounded-lg p-3">
            <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Dengan mendaftar, Anda menyetujui syarat dan ketentuan yang berlaku
            </span>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}