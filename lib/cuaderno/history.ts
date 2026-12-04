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
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function record(value: unknown): value is HistoryRecord {
  return object(value) && ["id", "zona_id", "tipo_id", "creado_por", "fecha_creacion", "categoria",
    "ubicacion", "descripcion", "estado", "tipo_nombre", "responsable_nombre"].every((key) => typeof value[key] === "string");
}
function event(value: unknown): value is HistoryEvent {
  return object(value) && ["id", "registro_id", "evento", "fecha_hora", "operador_id", "descripcion", "responsable_nombre"]
    .every((key) => typeof value[key] === "string") &&
    ["estado_historico", "estado_actual"].every((key) => value[key] === null || typeof value[key] === "string");
}
function label(ctx: AuthenticatedContext, row: HistoryRecord): HistoryRecord {
  return { ...row, zona_nombre: ctx.zoneLabels[row.zona_id] || "Zona no disponible",
    tipo_nombre: row.tipo_nombre || "Tipo no disponible" };
}
async function rpc(ctx: AuthenticatedContext, name: string, args: Record<string, unknown>, signal: AbortSignal) {
  if (signal.aborted) reject(503);
  const { data, error } = await ctx.rpc(name, args);
  if (error) reject(error.code === "42501" ? 403 : error.code === "22023" ? 400 : 503);
  if (signal.aborted) reject(503);
  return data as unknown;
}
function options(value: unknown, ctx: AuthenticatedContext): HistoryCatalogs {
  if (!object(value) || !Array.isArray(value.types) || !Array.isArray(value.operators) ||
    !value.types.every((type) => object(type) && typeof type.id === "string" && typeof type.name === "string" && typeof type.category === "string") ||
    !value.operators.every((operator) => object(operator) && typeof operator.id === "string" && typeof operator.name === "string")) reject(503);
  return { zones: Object.entries(ctx.zoneLabels).map(([id, name]) => ({ id, name: name || "Zona no disponible" }))
    .sort((a, b) => a.name.localeCompare(b.name, "es")),
    types: value.types as HistoryCatalogs["types"],
    operators: ctx.role === "operador" ? [] : value.operators as HistoryCatalogs["operators"] };
}
export async function queryHistory(request: Request, ctx: AuthenticatedContext): Promise<HistoryPage | HistoryDetail> {
  const params = new URL(request.url).searchParams;
  const mode = params.get("mode") ?? "list";
  const allowed = mode === "detail" ? ["mode", "id"] : ["mode", "tab", "from", "to", "zone", "category", "type", "state", "operator", "q", "page"];
  for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) reject();
  if (mode !== "list" && mode !== "detail") reject();
  if (mode === "detail") {
    const id = identifier(params.get("id") ?? "");
    const result = await rpc(ctx, "consultar_historial_detalle", { p_registro: id }, request.signal);
    if (!object(result)) reject(503);
    // Same response for an absent record and a record outside RLS visibility.
    if (result.record === null) reject(403);
    if (!record(result.record) || !Array.isArray(result.events) || !result.events.every(event)) reject(503);
    if (result.record.id !== id || (ctx.role === "operador" && !ctx.zonas.includes(result.record.zona_id))) reject(403);
    if (result.events.some((item) => item.registro_id !== id)) reject(503);
    // Keep the JSON array order from PostgreSQL, including sub-millisecond precision.
    return { record: label(ctx, result.record), events: result.events };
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
  const result = await rpc(ctx, "consultar_historial_pagina", {
    p_filtros: filters, p_busqueda: q, p_pagina: Number(pageText),
  }, request.signal);
  if (!object(result) || !Array.isArray(result.records) || !result.records.every(record) ||
    typeof result.total !== "number" || !Number.isSafeInteger(result.total) || result.total < 0 ||
    typeof result.page !== "number" || result.page !== Math.min(Number(pageText), Math.max(1, Math.ceil(result.total / 20))) ||
    result.pageSize !== 20 || result.records.length !== Math.min(20, result.total - (result.page - 1) * 20)) reject(503);
  return { records: result.records.map((row) => label(ctx, row)), total: result.total,
    page: result.page, pageSize: 20, catalogs: options(result.catalogs, ctx) };
}
