import "server-only";

export type Role = "operador" | "tecnico" | "supervisor";
type RpcResult = { data: unknown; error: { code?: string } | null };
export type OperationalContext = {
  role: Role;
  zonas: string[];
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<RpcResult>;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function fail(message = "Invalid request.", status = 400): never {
  throw Object.assign(new Error(message), { status });
}
function uuid(value: unknown) {
  if (typeof value !== "string" || !uuidPattern.test(value)) fail();
  return value.toLowerCase();
}
function text(value: unknown, max = 4000) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) fail();
  return value.trim();
}
function onlyKeys(body: Record<string, unknown>, keys: string[]) {
  if (Object.keys(body).some((key) => !keys.includes(key))) fail();
}
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
export function failure(error: unknown) {
  const status = typeof error === "object" && error !== null && "status" in error ? error.status : 503;
  const safe = [400, 401, 403, 409, 503].includes(Number(status)) ? Number(status) : 503;
  return json({ error: ({ 400: "Invalid request.", 401: "Authentication required.",
    403: "Operation not authorized.", 409: "Operation conflicts with the current state.",
    503: "Service unavailable." } as Record<number, string>)[safe] }, safe);
}
async function rpc(ctx: OperationalContext, name: string, args: Record<string, unknown>) {
  const { data, error } = await ctx.rpc(name, args);
  if (error) {
    const code = error.code ?? "";
    fail("Operation failed.", code === "42501" ? 403 : code === "23505" ? 409 :
      /^(22|23)/.test(code) ? 400 : 503);
  }
  return json({ data });
}

export async function handlePost(request: Request, ctx: OperationalContext) {
  try {
    if (ctx.role !== "operador") fail("Forbidden.", 403);
    const body: Record<string, unknown> = await request.json().catch(() => fail());
    if (!body || typeof body !== "object" || Array.isArray(body)) fail();
    switch (body.action) {
      case "start":
        onlyKeys(body, ["action"]);
        return await rpc(ctx, "iniciar_turno", {});
      case "register": {
        onlyKeys(body, ["action", "session", "type", "location", "description", "reason", "severity", "reservoir", "state"]);
        if (body.severity != null && (typeof body.severity !== "string" || !["baja", "media", "alta"].includes(body.severity))) fail();
        if (body.state !== undefined && (typeof body.state !== "string" || !["pendiente", "finalizada"].includes(body.state))) fail();
        return await rpc(ctx, "registrar_registro", {
          p_sesion: uuid(body.session), p_tipo: uuid(body.type), p_ubicacion: text(body.location, 300),
          p_descripcion: text(body.description), p_motivo: text(body.reason),
          p_severidad: body.severity ?? null, p_reservorio: body.reservoir == null ? null : uuid(body.reservoir),
          p_estado: body.state ?? "pendiente",
        });
      }
      case "followup":
        onlyKeys(body, ["action", "session", "record", "description", "finalize"]);
        if (body.finalize !== undefined && typeof body.finalize !== "boolean") fail();
        return await rpc(ctx, "actualizar_registro", { p_sesion: uuid(body.session), p_registro: uuid(body.record),
          p_descripcion: text(body.description), p_finalizar: body.finalize ?? false });
      case "close": {
        onlyKeys(body, ["action", "session", "finalize"]);
        const selected = body.finalize === undefined ? [] : body.finalize;
        if (!Array.isArray(selected) || selected.length > 500) fail();
        const ids = selected.map(uuid);
        if (new Set(ids.map((id) => id.toLowerCase())).size !== ids.length) fail();
        return await rpc(ctx, "cerrar_turno", { p_sesion: uuid(body.session), p_finalizar: ids });
      }
      default: fail();
    }
  } catch (error) { return failure(error); }
}

function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value) fail();
  return value;
}
function hour(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail();
  return value;
}
export async function handleGet(request: Request, ctx: OperationalContext) {
  try {
    const params = new URL(request.url).searchParams;
    const allowed = ["view", "from", "to", "hourFrom", "hourTo", "zone", "operator", "shift", "category", "type", "state", "severity", "limit", "offset"];
    for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) fail();
    const view = params.get("view") ?? "notebook";
    if (!["notebook", "records", "pending", "reports", "current"].includes(view)) fail();
    const filters: Record<string, string> = {};
    for (const [key, target, validate] of [
      ["from", "desde", date], ["to", "hasta", date], ["hourFrom", "hora_desde", hour], ["hourTo", "hora_hasta", hour],
      ["zone", "zona", uuid], ["operator", "operador", uuid], ["shift", "turno", uuid], ["type", "tipo", uuid],
    ] as const) {
      const value = params.get(key);
      if (value !== null) filters[target] = validate(value);
    }
    if (filters.desde && filters.hasta && filters.desde > filters.hasta) fail();
    if (ctx.role === "operador" && filters.zona && !ctx.zonas.includes(filters.zona)) fail("Forbidden.", 403);
    for (const [key, target, values] of [
      ["category", "categoria", ["actividad", "incidencia"]], ["state", "estado", ["pendiente", "finalizada"]],
      ["severity", "severidad", ["baja", "media", "alta"]],
    ] as const) {
      const value = params.get(key);
      if (value !== null) { if (!(values as readonly string[]).includes(value)) fail(); filters[target] = value; }
    }
    const integer = (key: string, fallback: number, min: number, max: number) => {
      const value = params.get(key);
      if (value === null) return fallback;
      if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) fail();
      return Number(value);
    };
    const limit = integer("limit", 100, 1, 500), offset = integer("offset", 0, 0, 1_000_000);
    if (view === "current") {
      if (Array.from(params.keys()).some((key) => key !== "view")) fail();
      return await rpc(ctx, "consultar_turno", {});
    }
    if (view === "pending") {
      if (filters.estado && filters.estado !== "pendiente") fail();
      filters.estado = "pendiente";
    }
    if (view === "reports") {
      if (params.has("limit") || params.has("offset")) fail();
      return await rpc(ctx, "resumen_registros", { p_filtros: filters });
    }
    return await rpc(ctx, view === "notebook" ? "consultar_cuaderno" : "consultar_registros", {
      p_filtros: filters, p_limite: limit, p_offset: offset,
    });
  } catch (error) { return failure(error); }
}
