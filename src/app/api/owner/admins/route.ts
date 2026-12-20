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

    const slots = [
      {
        id: "primary",
        label: "Admin utama",
        configured: Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD),
        configurationState: process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD
          ? "ready"
          : process.env.ADMIN_USERNAME || process.env.ADMIN_PASSWORD
            ? "incomplete"
            : "missing",
      },
      {
        id: "secondary",
        label: "Admin kedua",
        configured: Boolean(process.env.ADMIN_USERNAME2 && process.env.ADMIN_PASSWORD2),
        configurationState: process.env.ADMIN_USERNAME2 && process.env.ADMIN_PASSWORD2
          ? "ready"
          : process.env.ADMIN_USERNAME2 || process.env.ADMIN_PASSWORD2
            ? "incomplete"
            : "missing",
      },
    ];

    return privateResponse({
      ok: true,
      data: {
        slots,
        management: {
          source: "Cloudflare Worker Secrets",
          editableFromOwnerConsole: false,
        },
      },
    });
  } catch (error) {
    console.error("[owner/admins] status check failed:", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return privateResponse({ ok: false, error: "Status konfigurasi Admin belum dapat dimuat." }, 500);
  }
}
