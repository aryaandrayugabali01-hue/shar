/**
 * Cloudinary upload adapter for Cloudflare Workers.
 *
 * Uses Cloudinary's signed REST upload endpoint and Web Crypto. This avoids
 * Node streams used by cloudinary.uploader.upload_stream, which are not a
 * reliable fit for the Workers runtime.
 */

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha1(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(value)
  );
  return toHex(digest);
}

export async function uploadImage(
  buffer: Buffer | Uint8Array,
  mimeType: string,
  folder: string
): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary belum dikonfigurasi. Tambahkan CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET sebagai Worker secrets."
    );
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signatureParams = `folder=${folder}&timestamp=${timestamp}`;
  const signature = await sha1(signatureParams + apiSecret);

  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(buffer)], { type: mimeType || "application/octet-stream" }),
    "upload"
  );
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: "POST", body: form }
  );

  const result = (await response.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!response.ok || !result?.secure_url) {
    const message =
      result?.error?.message || `Upload Cloudinary gagal (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return result.secure_url;
}
