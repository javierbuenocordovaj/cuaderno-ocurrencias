import "server-only";
import type { AuthenticatedContext } from "@/lib/cuaderno/auth";
import { monthLabel, reportDimensions, reportPeriodDates, type ReportData, type ReportDimension, type ReportFilters, type ReportMetrics, type ReportPeriod } from "@/lib/cuaderno/report-types";

type RawGroup = { dimension: string; clave: string; total: number };
function reject(status = 400): never { throw Object.assign(new Error("Report unavailable."), { status }); }
function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000") || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) reject();
  return value;
}
function summary(value: unknown): ReportMetrics & { grupos: RawGroup[] } {
  if (!value || typeof value !== "object") reject(503);
  const raw = value as ReportMetrics & { grupos: RawGroup[] };
  for (const name of ["total", "actividades", "incidencias", "pendientes", "finalizadas"] as const) {
    if (!Number.isSafeInteger(raw[name]) || raw[name] < 0) reject(503);
  }
  if (raw.resolucion_promedio_segundos !== null && (typeof raw.resolucion_promedio_segundos !== "number" ||
    !Number.isFinite(raw.resolucion_promedio_segundos) || raw.resolucion_promedio_segundos < 0)) reject(503);
  if (!Array.isArray(raw.grupos) || raw.grupos.some((group) => !group || typeof group.dimension !== "string" || typeof group.clave !== "string" ||
    !Number.isSafeInteger(group.total) || group.total < 0)) reject(503);
  return raw;
}
export async function loadReport(request: Request, ctx: AuthenticatedContext): Promise<ReportData> {
  const params = new URL(request.url).searchParams;
  const allowed = ["period", "from", "to", "zone", "category"];
  for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) reject();
  const period = params.get("period") ?? (params.has("from") || params.has("to") ? "custom" : "all");
  if (!["all", "month", "last3", "last12", "custom"].includes(period)) reject();
  if (period !== "custom" && (params.has("from") || params.has("to"))) reject();
  const asOf = new Date().toISOString();
  const range = reportPeriodDates(period as ReportPeriod, asOf);
  const filters: ReportFilters = { period: period as ReportPeriod, ...range, zone: "", category: "" };
  if (period === "custom") {
    if (params.has("from")) filters.from = date(params.get("from")!);
    if (params.has("to")) filters.to = date(params.get("to")!);
    if (filters.from && filters.to && filters.from > filters.to) reject();
  }
  if (params.has("zone")) {
    const zone = params.get("zone")!;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(zone)) reject();
    filters.zone = zone.toLowerCase();
    if (ctx.role === "operador" && !ctx.zonas.includes(filters.zone)) reject(403);
  }
  if (params.has("category")) {
    const category = params.get("category")!;
    if (!["actividad", "incidencia"].includes(category)) reject();
    filters.category = category;
  }
  const rpcFilters: Record<string, string> = {};
  if (filters.from) rpcFilters.desde = filters.from;
  if (filters.to) rpcFilters.hasta = filters.to;
  if (filters.zone) rpcFilters.zona = filters.zone;
  if (filters.category) rpcFilters.categoria = filters.category;
  // One aggregate invocation for all KPIs and charts; never load occurrence rows.
  const { data, error } = await ctx.rpc("resumen_registros", { p_filtros: rpcFilters });
  if (error) reject(error.code === "42501" ? 403 : 503);
  const raw = summary(data);
  const typeIds = [...new Set(raw.grupos.filter((group) => group.dimension === "incidencias_tipo" || group.dimension === "actividades_tipo").map((group) => group.clave))];
  const profileIds = [...new Set(raw.grupos.filter((group) => group.dimension === "actividades_operador").map((group) => group.clave))]
    .filter((id) => id !== ctx.userId);
  // Labels only, batched once per kind; all lookups keep the same JWT/RLS.
  const [types, profiles] = await Promise.all([
    typeIds.length ? ctx.client.from("tipos_ocurrencia").select("id,nombre").in("id", typeIds) : Promise.resolve({ data: [], error: null }),
    profileIds.length ? ctx.client.from("perfiles").select("id,nombre_completo").in("id", profileIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (types.error || profiles.error) reject(503);
  const typeNames = new Map<string, string>((types.data ?? []).map((type) => [type.id, type.nombre]));
  const profileNames = new Map<string, string>((profiles.data ?? []).map((profile) => [profile.id, profile.nombre_completo]));
  profileNames.set(ctx.userId, ctx.profile.nombre_completo);
  const series: ReportData["series"] = { incidencias_mes: [], incidencias_zona: [], incidencias_tipo: [],
    incidencias_severidad: [], pendientes_zona: [], actividades_operador: [], actividades_tipo: [] };
  for (const group of raw.grupos) {
    if (!(reportDimensions as readonly string[]).includes(group.dimension)) continue;
    const dimension = group.dimension as ReportDimension;
    let label: string;
    if (dimension === "incidencias_mes") {
      if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(group.clave)) reject(503);
      label = monthLabel(group.clave);
    } else if (dimension.endsWith("_zona")) label = ctx.zoneLabels[group.clave] || "Zona no disponible";
    else if (dimension.endsWith("_tipo")) label = typeNames.get(group.clave) || "Tipo no disponible";
    else if (dimension === "actividades_operador") label = profileNames.get(group.clave) || "Operador no disponible";
    else label = ({ baja: "Baja", media: "Media", alta: "Alta" } as Record<string, string>)[group.clave] || "Severidad no disponible";
    series[dimension].push({ key: group.clave, label, value: group.total });
  }
  for (const dimension of reportDimensions) {
    if (dimension === "incidencias_mes") series[dimension].sort((a, b) => a.key.localeCompare(b.key));
    else if (dimension === "incidencias_severidad") series[dimension].sort((a, b) => ["baja", "media", "alta"].indexOf(a.key) - ["baja", "media", "alta"].indexOf(b.key));
    else series[dimension].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "es"));
  }
  const metrics: ReportMetrics = { total: raw.total, actividades: raw.actividades, incidencias: raw.incidencias,
    pendientes: raw.pendientes, finalizadas: raw.finalizadas, resolucion_promedio_segundos: raw.resolucion_promedio_segundos };
  return { metrics, series, filters, asOf,
    zones: Object.entries(ctx.zoneLabels).map(([id, name]) => ({ id, name: name || "Zona no disponible" })).sort((a, b) => a.name.localeCompare(b.name, "es")) };
}
