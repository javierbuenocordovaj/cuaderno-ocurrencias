import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  let config: ReturnType<typeof getSupabaseConfig>;

  try {
    config = getSupabaseConfig();
  } catch {
    return Response.json(
      { status: "error", supabase: "not_configured" },
      { status: 503, headers },
    );
  }

  try {
    // The Auth health endpoint supports publishable keys without reading user data.
    const response = await fetch(`${config.url}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: config.publishableKey },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error("Supabase is unavailable.");

    return Response.json({ status: "ok", supabase: "reachable" }, { headers });
  } catch {
    return Response.json(
      { status: "error", supabase: "unreachable" },
      { status: 503, headers },
    );
  }
}
