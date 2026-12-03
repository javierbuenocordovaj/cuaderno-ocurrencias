import "server-only";
import { createClient } from "@supabase/supabase-js";
import { anonymousClientOptions, getSupabaseConfig } from "@/lib/supabase/config";
import type { OperationalContext, Role } from "@/lib/cuaderno/http";

// One isolated client per request. The user's validated JWT also reaches RLS/RPC.
export async function authenticate(request: Request): Promise<OperationalContext> {
  const header = request.headers.get("authorization");
  if (!header || !/^Bearer [^\s]+$/i.test(header) || header.length > 8192) {
    throw Object.assign(new Error("Authentication required."), { status: 401 });
  }
  const token = header.slice(7);
  const { url, publishableKey } = getSupabaseConfig();
  const client = createClient(url, publishableKey, {
    ...anonymousClientOptions, global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) throw Object.assign(new Error("Invalid authentication."), { status: 401 });
  const { data: profile, error: profileError } = await client.from("perfiles")
    .select("rol,activo").eq("id", user.id).single();
  if (profileError) throw Object.assign(new Error("Profile unavailable."), {
    status: profileError.code === "PGRST116" ? 403 : 503,
  });
  if (!profile?.activo || !["operador", "tecnico", "supervisor"].includes(profile.rol)) {
    throw Object.assign(new Error("Inactive profile."), { status: 403 });
  }
  const { data: zones, error: zoneError } = await client.from("zonas").select("id");
  if (zoneError) throw Object.assign(new Error("Zones unavailable."), { status: 503 });
  return { role: profile.rol as Role, zonas: (zones ?? []).map((zone) => zone.id),
    rpc: (name, args) => client.rpc(name, args) };
}
