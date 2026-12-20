"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { BrandLogo } from "@/components/brand-logo";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { Phone, Lock, ShieldCheck, TrendingUp, Loader2, Eye, EyeOff, MoonStar, Gem, ArrowRight, Sparkles } from "lucide-react";

export function LandingView() {
  const setView = useApp((s) => s.setView);
  const setUser = useApp((s) => s.setUser);
  const refreshWallet = useApp((s) => s.refreshWallet);
  const [mode, setMode] = useState<"entry" | "login">("entry");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!phone || !password) { toast.error("Isi nomor WhatsApp dan kata sandi"); return; }
    setLoading(true);
    try {
      const res = await api.login(phone, password);
      if (!res.ok) { toast.error(res.error || "Gagal masuk"); return; }
      setUser(res.data!);
      await refreshWallet();
      useApp.getState().setView("home");
      toast.success("Selamat datang kembali");
    } catch {
      toast.error("Koneksi ke server belum tersedia. Coba kembali.");
    } finally { setLoading(false); }
  };

  const tiles = [
    { icon: MoonStar, label: "Syariah", sub: "Prinsip Islami" },
    { icon: TrendingUp, label: "Profit 95%", sub: "Potensi hasil" },
    { icon: ShieldCheck, label: "Aman", sub: "Akses terlindungi" },
  ];

  return (
    <main className="landing-view landing-premium relative min-h-[100svh] overflow-hidden text-white">
      <div className="landing-background-grid" aria-hidden="true" />
      <div className="landing-glow landing-glow--top" aria-hidden="true" />
      <div className="landing-glow landing-glow--bottom" aria-hidden="true" />
      <div className="landing-ribbon landing-ribbon--left" aria-hidden="true" />
      <div className="landing-ribbon landing-ribbon--right" aria-hidden="true" />
      <div className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-xl flex-col px-5 pb-7 pt-8 sm:px-8 sm:pt-12">
        <header className="flex flex-col items-center text-center">
          <div className="landing-emblem-wrap">
            <div className="landing-emblem-orbit" aria-hidden="true" />
            <BrandLogo alt="Logo ShariaEarn++" width={512} height={512} priority className="brand-logo brand-logo--animated h-32 w-32 object-contain sm:h-36 sm:w-36" />
          </div>
          <p className="mt-3 text-[9px] font-semibold uppercase tracking-[0.42em] text-emerald-200/70">Digital assets • Sharia principles</p>
          <h1 className="mt-2 text-[2.05rem] font-extrabold leading-none tracking-tight sm:text-5xl">ShariaEarn <span className="landing-gold-text">++</span></h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/75 sm:text-base sm:leading-7">Perdagangan Emas Syariah &amp; Halal Crypto.<br className="hidden sm:block" /> Aman, transparan, sesuai prinsip Islam.</p>
          <div className="landing-divider mt-5 w-48" aria-hidden="true"><span /></div>
        </header>
        <section className="mt-7 grid grid-cols-3 gap-2.5 sm:mt-9 sm:gap-3" aria-label="Keunggulan">
          {tiles.map(({ icon: Icon, label, sub }) => (
            <div key={label} className="premium-feature">
              <div className="premium-feature-icon"><Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.7} /></div>
              <span className="text-[12px] font-bold text-white sm:text-sm">{label}</span>
              <span className="mt-0.5 text-[9px] text-emerald-50/65 sm:text-[10px]">{sub}</span>
            </div>
          ))}
        </section>
        <section className="mt-7 sm:mt-8" aria-label="Akses akun">
          {mode === "entry" ? (
            <div className="space-y-3">
              <button onClick={() => setView("register")} className="premium-primary-button group"><span>Gabung</span><ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" /></button>
              <button onClick={() => setMode("login")} className="premium-secondary-button">Saya sudah punya akun</button>
              <p className="mx-auto max-w-sm pt-3 text-center text-[11px] leading-5 text-white/50">Dengan bergabung, Anda menyetujui Ketentuan Layanan &amp; Kebijakan Privasi.</p>
            </div>
          ) : (
            <div className="premium-login-panel">
              <div className="mb-5 flex items-center justify-between">
                <div><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-300">Akun Anda</p><h2 className="mt-1 text-xl font-bold text-white">Masuk Akun</h2></div>
                <BrandLogo alt="" width={48} height={48} className="h-12 w-12 object-contain" />
              </div>
              <div className="space-y-3">
                <label className="relative block"><span className="sr-only">Nomor WhatsApp</span><Phone className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-200/70" /><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nomor WhatsApp" inputMode="tel" autoComplete="tel" className="premium-input w-full pl-11 pr-4" /></label>
                <label className="relative block"><span className="sr-only">Kata sandi</span><Lock className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-200/70" /><input type={showPass ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kata sandi" autoComplete="current-password" onKeyDown={(e) => e.key === "Enter" && void handleLogin()} className="premium-input w-full pl-11 pr-12" /><button type="button" onClick={() => setShowPass((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/55 transition hover:text-emerald-200" aria-label={showPass ? "Sembunyikan sandi" : "Tampilkan sandi"}>{showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></label>
                <button onClick={() => void handleLogin()} disabled={loading} className="premium-primary-button mt-2">{loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <span>Masuk</span>}{!loading && <ArrowRight className="h-5 w-5" />}</button>
              </div>
              <button onClick={() => setMode("entry")} className="mt-5 w-full text-center text-xs text-white/55 transition hover:text-emerald-200">← Kembali</button>
              <button onClick={() => setView("register")} className="mt-3 w-full text-center text-xs text-white/60 transition hover:text-emerald-200">Belum punya akun? <span className="font-bold text-emerald-300">Daftar</span></button>
            </div>
          )}
        </section>
        <section className="mt-auto grid grid-cols-1 gap-2.5 pt-7 sm:grid-cols-2 sm:pt-9" aria-label="Tentang ShariaEarn">
          <article className="premium-detail-card"><div className="premium-detail-icon"><Gem className="h-5 w-5" /></div><div><h3>Identitas 3D Dipoles</h3><p>Emblem hijau zamrud dan emas dengan cahaya lembut yang elegan.</p></div></article>
          <article className="premium-detail-card"><div className="premium-detail-icon"><Sparkles className="h-5 w-5" /></div><div><h3>Visual Premium</h3><p>Antarmuka transparan berlapis dengan animasi ringan dan responsif.</p></div></article>
        </section>
        <footer className="pt-5 text-center text-[10px] tracking-wide text-white/35">SHARIAEARN++ <span className="mx-1 text-amber-300/70">•</span> AMANAH · TRANSPARAN</footer>
      </div>
    </main>
  );
}
