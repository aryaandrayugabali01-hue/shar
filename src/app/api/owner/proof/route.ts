import { db } from "@/lib/db";
import { isOwner } from "@/lib/owner-auth";

function privateResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  try {
    if (!(await isOwner(request))) {
      return privateResponse({ ok: false, error: "Unauthorized" }, 401);
    }

    const id = (new URL(request.url).searchParams.get("id") || "").trim();
    if (!id || id.length > 128) {
      return privateResponse({ ok: false, error: "ID transaksi tidak valid." }, 400);
    }

    const transaction = await db.transaction.findUnique({
      where: { id },
      select: { id: true, type: true, status: true, proofUrl: true },
    });

    if (
      !transaction ||
      (transaction.type !== "deposit" && transaction.type !== "withdraw") ||
      (transaction.status !== "pending" && transaction.status !== "completed")
    ) {
      return privateResponse({ ok: false, error: "Bukti transaksi tidak ditemukan." }, 404);
    }

    if (!transaction.proofUrl) {
      return privateResponse({ ok: false, error: "Bukti transaksi belum tersedia." }, 404);
    }

    return privateResponse({
      ok: true,
      data: {
        id: transaction.id,
        type: transaction.type,
        proofUrl: transaction.proofUrl,
      },
    });
  } catch (error) {
    console.error("[owner/proof] lookup failed", error instanceof Error ? error.name : "UnknownError");
    return privateResponse({ ok: false, error: "Bukti transaksi gagal dimuat." }, 500);
  }
}
