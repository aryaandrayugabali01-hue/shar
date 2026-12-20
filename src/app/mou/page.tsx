"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  ChangeEvent,
  FormEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import { BrandLogo } from "@/components/brand-logo";

interface FormState {
  fullName: string;
  address: string;
  phone: string;
  tenor: string;
}

const MAX_KTP_SIZE = 5 * 1024 * 1024;
const ALLOWED_KTP_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRupiahDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID").format(parseInt(digits, 10));
}

export default function MouPage() {
  const [form, setForm] = useState<FormState>({
    fullName: "",
    address: "",
    phone: "",
    tenor: "",
  });

  const [amountRaw, setAmountRaw] = useState<string>("");
  const [amountDisplay, setAmountDisplay] = useState<string>("");

  const [ktpFile, setKtpFile] = useState<File | null>(null);
  const [ktpPreview, setKtpPreview] = useState<string | null>(null);
  const [ktpError, setKtpError] = useState<string | null>(null);

  const [agreed, setAgreed] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [currentDate, setCurrentDate] = useState<string>("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = window.devicePixelRatio || 1;
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;

    canvas.width = displayWidth * ratio;
    canvas.height = displayHeight * ratio;

    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, displayWidth, displayHeight);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111827";
  }, []);

  useEffect(() => {
    setupCanvas();
    window.addEventListener("resize", setupCanvas);
    return () => window.removeEventListener("resize", setupCanvas);
  }, [setupCanvas]);

  useEffect(() => {
    // Set tanggal otomatis saat komponen dimuat di client
    setCurrentDate(
      new Date().toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    );
  }, []);

  useEffect(() => {
    if (!showSuccessModal) return;
    if (countdown <= 0) {
      window.location.href = "/";
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [showSuccessModal, countdown]);

  function getCanvasPoint(
    canvas: HTMLCanvasElement,
    e: ReactPointerEvent<HTMLCanvasElement>
  ) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function startDraw(e: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const point = getCanvasPoint(canvas, e);
    lastPointRef.current = point;
    setIsDrawing(true);
  }

  function draw(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const point = getCanvasPoint(canvas, e);
    const last = lastPointRef.current;
    if (last) {
      const midX = (last.x + point.x) / 2;
      const midY = (last.y + point.y) / 2;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.quadraticCurveTo(last.x, last.y, midX, midY);
      ctx.stroke();
    }
    lastPointRef.current = point;
    setHasSignature(true);
  }

  function endDraw(e: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    lastPointRef.current = null;
    setIsDrawing(false);
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width / ratio, canvas.height / ratio);
    setHasSignature(false);
  }

  function handleKtpChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setKtpError(null);
    if (!file) {
      setKtpFile(null);
      setKtpPreview(null);
      return;
    }

    if (!ALLOWED_KTP_TYPES.includes(file.type)) {
      setKtpError("Format file harus JPG, JPEG, PNG, atau WEBP");
      setKtpFile(null);
      setKtpPreview(null);
      e.target.value = "";
      return;
    }

    if (file.size > MAX_KTP_SIZE) {
      setKtpError("Ukuran file maksimal 5 MB");
      setKtpFile(null);
      setKtpPreview(null);
      e.target.value = "";
      return;
    }

    setKtpFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setKtpPreview(reader.result);
      else {
        setKtpError("Gambar KTP tidak dapat dibaca. Pilih file lain.");
        setKtpFile(null);
      }
    };
    reader.onerror = () => {
      setKtpError("Gagal membaca gambar KTP. Periksa file lalu coba kembali.");
      setKtpFile(null);
      setKtpPreview(null);
    };
    reader.readAsDataURL(file);
  }

  function handleInputChange(
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleAmountChange(e: ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/\D/g, "");
    setAmountRaw(digits);
    setAmountDisplay(formatRupiahDisplay(digits));
  }

  function validateForm(): string | null {
    if (!form.fullName.trim()) return "Nama wajib diisi";
    if (!form.address.trim()) return "Alamat wajib diisi";
    if (!/^\d{9,15}$/.test(form.phone.trim())) return "No HP Terdaftar tidak valid";
    if (!amountRaw || parseInt(amountRaw, 10) <= 0) return "Jumlah Investasi wajib diisi";
    if (!form.tenor.trim()) return "Tenor wajib diisi";
    if (!ktpFile) return "Upload KTP wajib diisi";
    if (!hasSignature) return "Tanda tangan wajib diisi";
    if (!agreed) return "Anda harus menyetujui perjanjian terlebih dahulu";
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || !ktpFile) return;

    setLoading(true);

    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError("Gagal memproses tanda tangan, silakan coba lagi");
        setLoading(false);
        return;
      }

      try {
        const formData = new FormData();
        formData.append("fullName", form.fullName.trim());
        formData.append("address", form.address.trim());
        formData.append("phone", form.phone.trim());
        formData.append("tenor", form.tenor.trim());
        formData.append("investmentAmount", amountRaw);
        formData.append("ktp", ktpFile);
        formData.append("signature", blob, "signature.png");

        const res = await fetch("/api/mou", {
          method: "POST",
          body: formData,
        });

        let data: { success: boolean; agreementNo?: string; message?: string };
        try {
          data = await res.json();
        } catch {
          setError("Terjadi kesalahan pada server, silakan coba lagi");
          setLoading(false);
          return;
        }

        if (!res.ok || !data.success) {
          setError(data.message || "Terjadi kesalahan, silakan coba lagi");
          setLoading(false);
          return;
        }

        setLoading(false);
        setCountdown(5);
        setShowSuccessModal(true);
      } catch {
        setError("Terjadi kesalahan koneksi, silakan coba lagi");
        setLoading(false);
      }
    }, "image/png");
  }

  return (
    <div className="min-h-screen bg-[#0a0f1c] py-6 px-4 sm:py-10 sm:px-6 font-sans relative overflow-hidden">
      {/* Background Decorative Glows */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-80 w-80 sm:h-96 sm:w-96 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-40 h-80 w-80 sm:h-96 sm:w-96 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-1/4 h-60 w-60 sm:h-72 sm:w-72 rounded-full bg-emerald-500/5 blur-3xl" />

      <div className="mx-auto max-w-4xl relative">
        {/* Header Section */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-3 mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-emerald-950/70 p-1 shadow-lg shadow-emerald-950/30">
              <BrandLogo alt="ShariaEarn++" width={48} height={48} className="h-full w-full object-contain" />
            </div>
          </div>
          <p className="text-amber-400 text-[10px] sm:text-xs tracking-[0.3em] sm:tracking-[0.4em] uppercase font-semibold mb-2">
            SHARIAEARN++ · PLATFORM SYARIAH
          </p>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white tracking-tight px-2">
            Memorandum of Understanding
          </h1>
          <div className="mt-4 flex items-center justify-center gap-3">
            <span className="h-px w-8 sm:w-12 bg-gradient-to-r from-transparent to-amber-500/60" />
            <p className="text-xs sm:text-sm text-slate-400 italic">
              Perjanjian Kerja Sama Investasi
            </p>
            <span className="h-px w-8 sm:w-12 bg-gradient-to-l from-transparent to-amber-500/60" />
          </div>
        </div>

        {/* Main Form & Document Card */}
        <form onSubmit={handleSubmit} className="rounded-xl sm:rounded-2xl bg-white shadow-2xl shadow-black/50 overflow-hidden ring-1 ring-amber-500/20">
          
          {/* Document Ribbon Header */}
          <div className="relative bg-gradient-to-r from-[#0a0f1c] via-[#111a2e] to-[#0a0f1c] px-5 py-4 sm:px-8 sm:py-5 border-b-2 border-amber-500/40">
            <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600" />
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-amber-400 text-[9px] sm:text-[10px] tracking-[0.2em] sm:tracking-[0.3em] uppercase font-semibold">
                  Dokumen Resmi · MoU
                </p>
                <h2 className="mt-1 text-lg sm:text-xl font-bold text-white">
                  Isi Perjanjian
                </h2>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-slate-400 text-[10px] sm:text-xs">No. Dokumen</p>
                <p className="text-white font-semibold text-xs sm:text-sm tracking-wider">
                  GLN-MOU-2024-001
                </p>
                {/* TANGGAL OTOMATIS */}
                <p className="text-slate-400 text-[10px] sm:text-xs mt-2">Tanggal</p>
                <p className="text-white font-semibold text-xs sm:text-sm tracking-wider">
                  {currentDate || "Memuat..."}
                </p>
              </div>
            </div>
          </div>

          {/* 1. AWAL HALAMAN: FORM DATA PIHAK PERTAMA (INVESTOR) */}
          <div className="px-4 py-6 sm:px-8 sm:py-8 space-y-5 sm:space-y-6 bg-white border-b border-slate-100">
            <div className="flex items-center gap-3 mb-2">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-300" />
              <h2 className="text-[10px] sm:text-xs font-semibold tracking-[0.2em] sm:tracking-[0.3em] uppercase text-amber-700">
                Data Pihak Pertama (Investor)
              </h2>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-300" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                  Nama
                </label>
                <input
                  type="text"
                  name="fullName"
                  value={form.fullName}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 sm:px-4 py-2.5 sm:py-3 text-sm text-black placeholder-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:bg-white outline-none transition"
                  placeholder="Contoh: Budi Santoso"
                />
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                  No HP Terdaftar
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  name="phone"
                  value={form.phone}
                  onChange={handleInputChange}
                  className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 sm:px-4 py-2.5 sm:py-3 text-sm text-black placeholder-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:bg-white outline-none transition"
                  placeholder="Contoh: 081234567890"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                Alamat
              </label>
              <textarea
                name="address"
                value={form.address}
                onChange={handleInputChange}
                rows={3}
                className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 sm:px-4 py-2.5 sm:py-3 text-sm text-black placeholder-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:bg-white outline-none transition resize-none"
                placeholder="Alamat lengkap sesuai KTP"
              />
            </div>

            {/* JUMLAH INVESTASI & TENOR (VERTIKAL) */}
            <div>
              <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                Jumlah Investasi
              </label>
              <div className="relative">
                <span className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-amber-600">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amountDisplay}
                  onChange={handleAmountChange}
                  className="w-full rounded-md border border-slate-300 bg-slate-50/50 pl-10 sm:pl-12 pr-3 sm:pr-4 py-2.5 sm:py-3 text-base sm:text-lg font-semibold text-black placeholder-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:bg-white outline-none transition"
                  placeholder="10.000.000"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                Tenor
              </label>
              <input
                type="text"
                name="tenor"
                value={form.tenor}
                onChange={handleInputChange}
                className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 sm:px-4 py-2.5 sm:py-3 text-base sm:text-lg font-semibold text-black placeholder-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:bg-white outline-none transition"
                placeholder="jangka waktu investasi"
              />
            </div>
          </div>

          {/* 2. TENGAH HALAMAN: INFORMASI PIHAK KEDUA & ISI PERJANJIAN */}
          <div className="px-4 py-5 sm:px-8 sm:py-7 bg-[#fdfcf8] border-b border-slate-100">
            <div className="flex items-center gap-3 mb-6">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-300" />
              <h2 className="text-[10px] sm:text-xs font-semibold tracking-[0.2em] sm:tracking-[0.3em] uppercase text-amber-700">
                Identitas Pihak Kedua & Ketentuan
              </h2>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-300" />
            </div>

            <div className="max-h-[30rem] overflow-y-auto rounded-lg border border-amber-200/60 bg-white p-4 sm:p-6 text-slate-800 space-y-5 shadow-inner 
                            [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar-thumb]:bg-amber-400/50 [&::-webkit-scrollbar-thumb]:rounded-full">
              
              {/* TENTANG DOKUMEN & PIHAK KEDUA */}
              <section className="mb-8 rounded-xl border border-blue-200 bg-blue-50 p-5">
                <h3 className="mb-3 text-lg font-bold text-slate-900">
                  Tentang Dokumen Ini
                </h3>
                <div className="space-y-4 text-[13px] leading-relaxed text-slate-700 sm:text-sm">
                  <p>
                    Dokumen ini merupakan <strong>Perjanjian Kerja Sama Investasi (MOU)</strong> antara <strong>Investor (PIHAK PERTAMA)</strong> dan <strong>Pengelola (PIHAK KEDUA)</strong>.
                  </p>
                  
                  {/* LAYOUT PIHAK KEDUA (RESPONSIF FLEX) */}
                  <div className="rounded-lg border border-blue-100 bg-white p-4">
                    <h4 className="mb-3 font-semibold text-slate-900">
                      Identitas PIHAK KEDUA
                    </h4>
                    <div className="space-y-2 text-[13px] sm:text-sm">
                      <div className="flex flex-col sm:flex-row sm:items-start">
                        <span className="w-28 flex-shrink-0 font-medium text-slate-500">Nama</span>
                        <span className="font-semibold text-slate-900 mt-0.5 sm:mt-0 sm:flex-1">: Drs. H. EDY DJAUHARI, M.Si</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start">
                        <span className="w-28 flex-shrink-0 font-medium text-slate-500">Jabatan</span>
                        <span className="text-slate-700 mt-0.5 sm:mt-0 sm:flex-1">: PENSIUNAN</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start">
                        <span className="w-28 flex-shrink-0 font-medium text-slate-500">Alamat</span>
                        <span className="text-slate-700 mt-0.5 sm:mt-0 sm:flex-1">: KOMP. BULOG BLOK I/19 JL. POS PENGUMBEN RT 012/RW 003</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start">
                        <span className="w-28 flex-shrink-0 font-medium text-slate-500">NIK</span>
                        <span className="text-slate-700 mt-0.5 sm:mt-0 sm:flex-1">: 3578080112560001</span>
                      </div>
                    </div>
                    <p className="mt-3 italic text-slate-600">
                      Untuk selanjutnya dalam Perjanjian ini disebut sebagai <strong>PIHAK KEDUA</strong>.
                    </p>
                  </div>

                  <p>
                    Dokumen ini dibuat sebagai dasar kesepakatan kerja sama investasi antara kedua belah pihak. Sebelum melanjutkan proses investasi, mohon membaca seluruh isi perjanjian ini dengan saksama.
                  </p>
                  <p>
                    Dengan melanjutkan proses hingga penandatanganan elektronik, Anda menyatakan telah membaca, memahami, serta menyetujui seluruh isi Perjanjian Kerja Sama Investasi ini.
                  </p>
                </div>
              </section>

              {/* PEMBUKAAN */}
              <section className="space-y-4">
                <h2 className="text-center text-xl font-bold tracking-wide text-slate-900">
                  PEMBUKAAN
                </h2>
                <p className="text-center italic text-slate-600">Bahwa:</p>
                <div className="space-y-3 text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  <p>
                    1. Bahwa PIHAK PERTAMA adalah selaku INVESTOR yang memiliki modal sebesar <strong className="font-semibold text-slate-900">sesuai Jumlah Investasi yang tercantum pada bagian identitas PIHAK PERTAMA</strong>, untuk selanjutnya disebut sebagai MODAL INVESTASI bidang crypto atau management keuangan.
                  </p>
                  <p>
                    2. Dan PIHAK KEDUA adalah pengelola dana investasi di bidang Crypto dan management keuangan yang menerima DANA INVESTASI dari PIHAK PERTAMA.
                  </p>
                  <p>
                    3. Bahwa PIHAK PERTAMA dan PIHAK KEDUA setuju untuk saling mengikatkan diri dalam satu perjanjian kerja sama investasi dalam peningkatan modal investasi, kedua belah pihak memiliki status yang setara dan tanpa ada unsur paksaan serta sesuai dengan ketentuan hukum yang berlaku.
                  </p>
                  <p>
                    4. Berdasarkan hal-hal tersebut di atas, kedua belah pihak menyatakan sepakat dan setuju untuk mengadakan perjanjian kerja sama yang dilaksanakan dengan ketentuan dan syarat-syarat sebagai berikut.
                  </p>
                </div>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL I */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL I</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">MAKSUD DAN TUJUAN</h3>
                <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  1. PIHAK PERTAMA memberikan jumlah investasi yang telah disepakati kedua belah pihak sebesar <strong className="font-semibold text-slate-900">sesuai Jumlah Investasi yang tercantum pada bagian identitas PIHAK PERTAMA</strong>, secara sukarela dan sadar mempercayakan pengelolaannya kepada PIHAK KEDUA.
                </p>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL II */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL II</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">TRANSAKSI KEUANGAN</h3>
                <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  2. Semua transaksi keuangan antara PIHAK PERTAMA dan PIHAK KEDUA akan dilakukan melalui sistem transfer bank melalui masing-masing pihak. Kedua belah pihak tidak melakukan transaksi secara tunai atau barter dengan cara apa pun.
                </p>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL III */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL III</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">JANGKA WAKTU INVESTASI</h3>
                <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  3. Perjanjian kerja sama ini mulai berlaku sejak tanggal ditandatanganinya dokumen ini oleh kedua belah pihak serta setelah penyerahan dana investasi oleh PIHAK PERTAMA kepada PIHAK KEDUA yang dibuktikan dengan alat bukti transaksi yang sah. Jangka waktu investasi seperti yg tercatat di atas dimulai sejak terpenuhinya kedua ketentuan tersebut.
                </p>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL IV */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL IV</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">PEMBAGIAN HASIL</h3>
                <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  4. Dalam perjanjian kerja sama investasi ini, kedua belah pihak sepakat di dalam hal pembagian hasil investasi penyertaan dana sebagai berikut: Di mana PIHAK KEDUA menjamin investor, pengoperasian investasi pada pasar saham dan mengelola dana, tanpa ada risiko untuk PIHAK PERTAMA (INVESTOR). Maka PIHAK PERTAMA (INVESTOR) melakukan pembayaran langsung dari <strong>Jumlah Investasi</strong> sebagai dasar perhitungan profit keuntungan. Batas waktu pembayaran terhitung 1 × 24 jam setelah menutup transaksi pasar saham. Jika pembayaran belum dilakukan maka PIHAK KEDUA berhak menunda transaksi sampai PIHAK PERTAMA (INVESTOR) melakukan dan menyelesaikan pembayaran.
                </p>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL V */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL V</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">WANPRESTASI</h3>
                <div className="space-y-3 text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  <p>
                    5. Dalam hal salah satu pihak telah melanggar kewajibannya yang tercantum dalam salah satu pasal perjanjian ini, telah cukup bukti dan tanpa perlu dibuktikan lebih lanjut, bahwa pihak yang melanggar tersebut telah melakukan tindakan wanprestasi.
                  </p>
                  <p>
                    Selama dalam waktu kerja sama PIHAK KEDUA wajib memberitahu PIHAK PERTAMA (INVESTOR) agar dapat mempersiapkan untuk melakukan investasi.
                  </p>
                  <p>
                    Selain transaksi yang diotorisasikan atau telah disetujui PIHAK KEDUA, PIHAK PERTAMA (INVESTOR) tidak melakukan transaksi seperti membeli lot tanpa disetujui yang belum dinilai sesuai persyaratan, melakukan withdraw tanpa izin, dan menutup posisi tidak pada waktunya.
                  </p>
                  <p>
                    Pihak KEDUA wajib meminta pertanggungjawaban dari PIHAK PERTAMA (INVESTOR).
                  </p>
                  <p>
                    • Pihak yang merasa dirugikan atas tindakan wanprestasi tersebut dalam ayat 1 berhak meminta ganti kerugian dari pihak yang melakukan wanprestasi tersebut atas sejumlah kerugian yang dideritanya.
                  </p>
                </div>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PASAL VI */}
              <section className="space-y-4">
                <h2 className="text-center font-bold text-slate-900">PASAL VI</h2>
                <h3 className="text-center font-semibold uppercase text-slate-700">LAIN-LAIN ATAU PENUTUP</h3>
                <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  6. Perjanjian ini dibuat dan akan sah setelah disetujui secara bersama dan masing-masing pihak menyatakan dalam keadaan sadar tanpa adanya tekanan, pengaruh, ataupun paksaan dari pihak mana pun.
                </p>
              </section>

              <hr className="my-8 border-slate-200" />

              {/* PERNYATAAN PERSETUJUAN */}
              <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                <h3 className="font-bold text-slate-900 mb-3">
                  Pernyataan Persetujuan
                </h3>
                <div className="space-y-3 text-[13px] sm:text-sm leading-relaxed text-slate-700">
                  <p>
                    Sebagai bentuk persetujuan atas seluruh isi Perjanjian Kerja Sama Investasi (MOU) Glassnode, saya menyatakan bahwa seluruh data yang saya berikan adalah benar dan dapat dipertanggungjawabkan.
                  </p>
                  <p>
                    Dengan mengunggah foto KTP dan membubuhkan tanda tangan elektronik pada formulir ini, saya menyatakan telah membaca, memahami, dan menyetujui seluruh isi perjanjian ini tanpa adanya paksaan dari pihak mana pun.
                  </p>
                </div>
              </section>
            </div>
          </div>

          {/* 3. BAGIAN AKHIR: UPLOAD KTP & TANDA TANGAN */}
          <div className="px-4 py-6 sm:px-8 sm:py-8 space-y-5 sm:space-y-6 bg-white">
            <div className="flex items-center gap-3 mb-2">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-300" />
              <h2 className="text-[10px] sm:text-xs font-semibold tracking-[0.2em] sm:tracking-[0.3em] uppercase text-amber-700">
                Verifikasi Dokumen & Tanda Tangan
              </h2>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-300" />
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600 mb-2">
                Upload KTP
              </label>
              <div className="flex items-start gap-4 flex-wrap">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/50 px-6 py-5 text-sm text-slate-500 hover:bg-amber-50/40 hover:border-amber-400 transition group w-full sm:w-auto">
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleKtpChange}
                    className="hidden"
                  />
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-8 w-8 text-slate-400 group-hover:text-amber-500 transition mb-2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span className="font-semibold text-slate-700 group-hover:text-amber-700 transition">Pilih File KTP</span>
                  <span className="mt-1 text-xs text-slate-400">
                    JPG, PNG, WEBP — maks 5 MB
                  </span>
                </label>
                {ktpPreview && ktpFile && (
                  <div className="flex flex-col gap-2">
                    <img
                      src={ktpPreview}
                      alt="Preview KTP"
                      className="h-24 w-36 sm:h-28 sm:w-44 rounded-lg border-2 border-slate-200 object-cover shadow-md"
                    />
                    <div className="text-xs text-slate-500">
                      <p className="font-semibold text-slate-700">{ktpFile.name}</p>
                      <p>{formatBytes(ktpFile.size)}</p>
                    </div>
                  </div>
                )}
              </div>
              {ktpError && (
                <p className="mt-2 text-xs font-medium text-red-600">{ktpError}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-600">
                  Tanda Tangan
                </label>
                <span className="text-[9px] sm:text-[10px] text-slate-400 italic">Tanda tangani di area di bawah</span>
              </div>
              <div className="rounded-lg border-2 border-slate-300 bg-white p-3 shadow-inner relative">
                <div className="absolute top-2 left-3 text-[9px] sm:text-[10px] text-slate-300 tracking-widest pointer-events-none">
                  ✕ Tanda tangan
                </div>
                <canvas
                  ref={canvasRef}
                  className="h-40 sm:h-48 md:h-52 w-full touch-none rounded-md border border-slate-200 bg-white"
                  onPointerDown={startDraw}
                  onPointerMove={draw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  onPointerCancel={endDraw}
                />
                <div className="mt-3 flex justify-between items-center">
                  <span className="h-px flex-1 bg-slate-200 mr-4" />
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:border-amber-300 transition"
                  >
                    Hapus Tanda Tangan
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 pt-2 cursor-pointer group">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-2 border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer flex-shrink-0"
              />
              <span className="text-xs sm:text-sm text-slate-600 group-hover:text-slate-800 transition">
                Saya telah membaca dan menyetujui seluruh isi perjanjian
                investasi di atas
              </span>
            </label>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600 flex items-start gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5 flex-shrink-0 mt-0.5">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 py-3 sm:py-4 text-sm font-bold tracking-wider uppercase text-white shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 hover:from-amber-700 hover:via-amber-600 hover:to-amber-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {loading ? "Mengirim..." : "KIRIM"}
            </button>
          </div>

          {/* Footer ribbon */}
          <div className="bg-[#0a0f1c] px-4 py-3 sm:px-8 sm:py-4 border-t-2 border-amber-500/40">
            <p className="text-center text-[9px] sm:text-[10px] tracking-[0.2em] sm:tracking-[0.3em] uppercase text-slate-500">
             
            </p>
          </div>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500 px-4">
         
        </p>
      </div>

      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a0f1c]/80 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm rounded-xl sm:rounded-2xl bg-white p-6 sm:p-8 text-center shadow-2xl ring-1 ring-amber-500/30 relative overflow-hidden">
            <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600" />
            <div className="mx-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-50 to-emerald-100 ring-4 ring-emerald-100/50">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-8 w-8 sm:h-10 sm:w-10 text-emerald-600"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <p className="mt-4 sm:mt-5 text-[10px] tracking-[0.3em] uppercase text-amber-600 font-semibold">
              Dokumen Diterima
            </p>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold text-[#0a0f1c]">Terima Kasih</h2>
            <p className="mt-3 text-sm text-slate-600">
              Perjanjian Investasi berhasil dikirim. Data Anda telah kami
              terima dan akan diproses.
            </p>
            <div className="mt-4 sm:mt-5 rounded-lg bg-slate-50 py-3">
              <p className="text-xs text-slate-500">
                Anda akan diarahkan ke halaman utama dalam
              </p>
              <p className="mt-1 text-3xl sm:text-4xl font-bold text-amber-600">
                {countdown}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}