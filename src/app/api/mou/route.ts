import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Decimal } from "@prisma/client/runtime/library";
import { db } from "@/lib/db";
import { uploadImage } from "@/lib/cloudinary";

export const runtime = "nodejs";

const MAX_KTP_SIZE = 5 * 1024 * 1024;
const ALLOWED_KTP_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

interface MouResponse {
  success: boolean;
  agreementNo?: string;
  message?: string;
}

function generateAgreementNo(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const h = pad(now.getHours());
  const mi = pad(now.getMinutes());
  const s = pad(now.getSeconds());
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `MOU-${y}${m}${d}-${h}${mi}${s}-${suffix}`;
}

function jsonResponse(body: MouResponse, status: number) {
  return NextResponse.json(body, { status });
}

function uploadFailureMessage(error: unknown, documentLabel: string): string {
  const message = error instanceof Error ? error.message : "";
  console.error("[mou] Cloudinary upload failed:", {
    document: documentLabel,
    reason: message || "Unknown upload error",
  });
  if (message.includes("Cloudinary belum dikonfigurasi")) {
    return "Upload dokumen belum aktif karena pengaturan penyimpanan gambar pada Worker belum lengkap. Hubungi pengelola aplikasi.";
  }
  return `Gagal mengunggah ${documentLabel}. Periksa koneksi internet lalu coba kembali.`;
}

export async function POST(req: NextRequest) {
  let formData: FormData;

  try {
    formData = await req.formData();
  } catch {
    return jsonResponse(
      { success: false, message: "Data yang dikirim tidak valid" },
      400
    );
  }

  const fullName = formData.get("fullName");
  const address = formData.get("address");
  const phone = formData.get("phone");
  const investmentAmount = formData.get("investmentAmount");
  const ktpFile = formData.get("ktp");
  const signatureFile = formData.get("signature");

  if (typeof fullName !== "string" || fullName.trim() === "") {
    return jsonResponse({ success: false, message: "Nama wajib diisi" }, 400);
  }

  if (typeof address !== "string" || address.trim() === "") {
    return jsonResponse({ success: false, message: "Alamat wajib diisi" }, 400);
  }

  if (typeof phone !== "string" || !/^\d{9,15}$/.test(phone.trim())) {
    return jsonResponse({ success: false, message: "No HP Terdaftar tidak valid" }, 400);
  }

  if (typeof investmentAmount !== "string" || investmentAmount.trim() === "") {
    return jsonResponse({ success: false, message: "Jumlah Investasi wajib diisi" }, 400);
  }

  let amount: Decimal;
  try {
    amount = new Decimal(investmentAmount.trim());
  } catch {
    return jsonResponse({ success: false, message: "Jumlah Investasi tidak valid" }, 400);
  }
  if (
    !amount.isFinite() ||
    !amount.gt(0) ||
    amount.decimalPlaces() > 2 ||
    amount.gt("999999999999999999.99")
  ) {
    return jsonResponse(
      { success: false, message: "Jumlah Investasi harus positif, maksimal 2 angka desimal, dan sesuai batas penyimpanan" },
      400
    );
  }

  if (!(ktpFile instanceof File) || ktpFile.size === 0) {
    return jsonResponse({ success: false, message: "Upload KTP wajib diisi" }, 400);
  }

  if (!ALLOWED_KTP_TYPES.includes(ktpFile.type)) {
    return jsonResponse(
      { success: false, message: "Format KTP harus JPG, JPEG, PNG, atau WEBP" },
      400
    );
  }

  if (ktpFile.size > MAX_KTP_SIZE) {
    return jsonResponse({ success: false, message: "Ukuran KTP maksimal 5 MB" }, 400);
  }

  if (!(signatureFile instanceof File) || signatureFile.size === 0) {
    return jsonResponse({ success: false, message: "Tanda tangan wajib diisi" }, 400);
  }

  if (!ALLOWED_KTP_TYPES.includes(signatureFile.type)) {
    return jsonResponse(
      { success: false, message: "Format tanda tangan harus JPG, JPEG, PNG, atau WEBP" },
      400
    );
  }

  if (signatureFile.size > MAX_KTP_SIZE) {
    return jsonResponse({ success: false, message: "Ukuran tanda tangan maksimal 5 MB" }, 400);
  }

  let ktpUrl: string;
  let signatureUrl: string;

  try {
    const ktpBuffer = Buffer.from(await ktpFile.arrayBuffer());
    ktpUrl = await uploadImage(ktpBuffer, ktpFile.type, "investment-agreements/ktp");
  } catch (error) {
    return jsonResponse(
      { success: false, message: uploadFailureMessage(error, "KTP") },
      502
    );
  }

  try {
    const signatureBuffer = Buffer.from(await signatureFile.arrayBuffer());
    signatureUrl = await uploadImage(
      signatureBuffer,
      signatureFile.type,
      "investment-agreements/signature"
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: uploadFailureMessage(error, "tanda tangan") },
      502
    );
  }

  const agreementNo = generateAgreementNo();
  const id = crypto.randomUUID();

  try {
    await db.$executeRaw`
      INSERT INTO investment_agreements
        (id, agreement_no, full_name, address, phone, investment_amount, ktp_url, signature_url, status, created_at, updated_at)
      VALUES
        (${id}::uuid, ${agreementNo}, ${fullName.trim()}, ${address.trim()}, ${phone.trim()}, ${amount.toString()}, ${ktpUrl}, ${signatureUrl}, 'SIGNED', NOW(), NOW())
    `;
  } catch (error) {
    console.error("DATABASE INSERT ERROR:", error);
    return jsonResponse(
      { success: false, message: "Gagal menyimpan data perjanjian, silakan coba lagi" },
      500
    );
  }

  return jsonResponse({ success: true, agreementNo }, 201);
}
