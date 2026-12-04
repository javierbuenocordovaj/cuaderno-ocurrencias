export type ReportPeriod = "all" | "month" | "last3" | "last12" | "custom";
export type ReportFilters = { period: ReportPeriod; from: string; to: string; zone: string; category: string };
export const emptyReportFilters: ReportFilters = { period: "all", from: "", to: "", zone: "", category: "" };
export const reportDimensions = ["incidencias_mes", "incidencias_zona", "incidencias_tipo", "incidencias_severidad",
  "pendientes_zona", "actividades_operador", "actividades_tipo"] as const;
export type ReportDimension = typeof reportDimensions[number];
export type ChartPoint = { key: string; label: string; value: number };
export type ReportMetrics = {
  total: number; actividades: number; incidencias: number; pendientes: number; finalizadas: number;
  resolucion_promedio_segundos: number | null;
};
export type ReportData = {
  metrics: ReportMetrics; series: Record<ReportDimension, ChartPoint[]>;
  zones: { id: string; name: string }[]; filters: ReportFilters; asOf: string;
};
export function limaDay(instant: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(instant));
  const get = (name: string) => parts.find((part) => part.type === name)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
// Calendar months including the current month, through today's inclusive Lima date.
export function reportPeriodDates(period: ReportPeriod, instant: string) {
  if (period === "all" || period === "custom") return { from: "", to: "" };
  const today = limaDay(instant), [year, month] = today.split("-").map(Number);
  const back = period === "month" ? 0 : period === "last3" ? 2 : 11;
  const index = year * 12 + month - 1 - back;
  return { from: `${Math.floor(index / 12).toString().padStart(4, "0")}-${(index % 12 + 1).toString().padStart(2, "0")}-01`, to: today };
}
export function resolutionLabel(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds === 0) return "0 min";
  if (seconds < 60) return "<1 min";
  const [value, unit]: [number, string] = seconds < 3600 ? [seconds / 60, "min"] : seconds < 86400 ? [seconds / 3600, "h"] : [seconds / 86400, "días"];
  return `${new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 }).format(value)} ${unit}`;
}
export function monthLabel(key: string) {
  return new Intl.DateTimeFormat("es-PE", { month: "short", year: "numeric", timeZone: "America/Lima" })
    .format(new Date(`${key}T12:00:00-05:00`));
}
