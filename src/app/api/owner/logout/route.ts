import { clearOwnerCookie } from "@/lib/owner-auth";

export async function POST(): Promise<Response> {
  return new Response(JSON.stringify({ ok: true, data: { loggedOut: true } }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store, max-age=0",
      "Set-Cookie": clearOwnerCookie(),
    },
  });
}
