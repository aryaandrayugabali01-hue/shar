import { clearAdminCookie } from "@/lib/auth";

export async function POST() {
  const cookie = clearAdminCookie();
  return new Response(
    JSON.stringify({ ok: true, data: { loggedOut: true } }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": cookie,
      },
    }
  );
}