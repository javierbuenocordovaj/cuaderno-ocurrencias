import "server-only";
import type { AuthenticatedContext } from "@/lib/cuaderno/auth";
import type { HistoryCatalogs, HistoryDetail, HistoryEvent, HistoryPage, HistoryRecord } from "@/lib/cuaderno/history-types";

function reject(status = 400): never { throw Object.assign(new Error("Query unavailable."), { status }); }
function identifier(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) reject();
  return value.toLowerCase();
}
function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000") || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) reject();
  return value;
}
// No SQL or PostgREST expression is constructed from the text search.
function searchable(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es"); }
async function allRows<T>(ctx: AuthenticatedContext, name: string, filters: Record<string, string>, signal: AbortSignal): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    if (signal.aborted) reject(503);
    const { data, error } = await ctx.rpc(name, { p_filtros: filters, p_limite: 500, p_offset: rows.length });
    if (error) reject(error.code === "42501" ? 403 : 503);
    if (!Array.isArray(data)) reject(503);
    // An API row cap can be smaller than 500; only an empty page proves completion.
    if (!data.length) return rows;
    rows.push(...data as T[]);
  }
}
async function catalogs(ctx: AuthenticatedContext) {
  const [types, profiles] = await Promise.all([
    ctx.client.from("tipos_ocurrencia").select("id,nombre,categoria").order("nombre"),
    ctx.client.from("perfiles").select("id,nombre_completo,rol").order("nombre_completo"),
  ]);
  if (types.error || profiles.error) reject(503);
  const names = new Map<string, string>((profiles.data ?? []).map((profile) => [profile.id, profile.nombre_completo]));
  const options: HistoryCatalogs = {
    zones: Object.entries(ctx.zoneLabels).map(([id, name]) => ({ id, name: name || "Zona no disponible" }))
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
    types: (types.data ?? []).filter((type) => type.categoria).map((type) => ({ id: type.id, name: type.nombre, category: type.categoria })),
    operators: ctx.role === "operador" ? [] : (profiles.data ?? []).filter((profile) => profile.rol === "operador")
      .map((profile) => ({ id: profile.id, name: profile.nombre_completo })),
  };
  const label = (row: HistoryRecord): HistoryRecord => ({ ...row,
    zona_nombre: ctx.zoneLabels[row.zona_id] || "Zona no disponible",
    tipo_nombre: row.tipo_nombre || options.types.find((type) => type.id === row.tipo_id)?.name || "Tipo no disponible",
    responsable_nombre: names.get(row.creado_por) || "Responsable no disponible",
    finalizador_nombre: row.finalizado_por ? names.get(row.finalizado_por) || "Responsable no disponible" : null,
  });
  return { options, names, label };
}
export async function queryHistory(request: Request, ctx: AuthenticatedContext): Promise<HistoryPage | HistoryDetail> {
  const params = new URL(request.url).searchParams;
  const mode = params.get("mode") ?? "list";
  const allowed = mode === "detail" ? ["mode", "id"] : ["mode", "tab", "from", "to", "zone", "category", "type", "state", "operator", "q", "page"];
  for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) reject();
  if (mode !== "list" && mode !== "detail") reject();
  if (mode === "detail") {
    const id = identifier(params.get("id") ?? "");
    const records = await allRows<HistoryRecord>(ctx, "consultar_registros", {}, request.signal);
    const record = records.find((row) => row.id === id);
    // Same response for an absent record and a record outside RLS visibility.
    if (!record || (ctx.role === "operador" && !ctx.zonas.includes(record.zona_id))) reject(403);
    const metadata = await catalogs(ctx);
    const events = await allRows<HistoryEvent>(ctx, "consultar_cuaderno", { zona: record.zona_id }, request.signal);
    return { record: metadata.label(record), events: events.filter((event) => event.registro_id === id)
      // Preserve PostgreSQL chronology, including sub-millisecond precision.
      .map((event) => ({ ...event, responsable_nombre: metadata.names.get(event.operador_id) || "Responsable no disponible" })) };
  }
  const filters: Record<string, string> = {};
  for (const [key, target] of [["from", "desde"], ["to", "hasta"], ["zone", "zona"], ["type", "tipo"], ["operator", "operador"]]) {
    const value = params.get(key);
    if (value !== null) filters[target] = key === "from" || key === "to" ? date(value) : identifier(value);
  }
  if (filters.desde && filters.hasta && filters.desde > filters.hasta) reject();
  if (ctx.role === "operador" && (filters.operador || (filters.zona && !ctx.zonas.includes(filters.zona)))) reject(403);
  for (const [key, target, values] of [["category", "categoria", ["actividad", "incidencia"]], ["state", "estado", ["pendiente", "finalizada"]]] as const) {
    const value = params.get(key);
    if (value !== null) { if (!(values as readonly string[]).includes(value)) reject(); filters[target] = value; }
  }
  const tab = params.get("tab") ?? "history";
  if (!["history", "pending"].includes(tab)) reject();
  if (tab === "pending") {
    if (filters.estado && filters.estado !== "pendiente") reject();
    filters.estado = "pendiente";
  }
  const q = (params.get("q") ?? "").trim();
  if (q.length > 200) reject();
  const pageText = params.get("page") ?? "1";
  if (!/^[1-9]\d*$/.test(pageText) || Number(pageText) > 1000000) reject();
  const [records, metadata] = await Promise.all([
    allRows<HistoryRecord>(ctx, "consultar_registros", filters, request.signal), catalogs(ctx),
  ]);
  const needle = searchable(q);
  // The RPC supplies exact (timestamp, id) ascending order; reverse, never reparse dates.
  const filtered = records.filter((row) => !needle || searchable(`${row.ubicacion}\n${row.descripcion}`).includes(needle)).reverse();
  const pageSize = 20, total = filtered.length;
  const page = Math.min(Number(pageText), Math.max(1, Math.ceil(total / pageSize)));
  return { records: filtered.slice((page - 1) * pageSize, page * pageSize).map(metadata.label),
    total, page, pageSize, catalogs: metadata.options };
}
