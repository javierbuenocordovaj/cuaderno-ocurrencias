"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";
import { formatDate } from "@/lib/auth/types";
import { emptyReportFilters, reportPeriodDates, resolutionLabel, type ReportData, type ReportFilters, type ReportPeriod } from "@/lib/cuaderno/report-types";
import { BarChart, MonthlyChart, StatusChart } from "@/components/reportes/charts";

const number = (value: number) => new Intl.NumberFormat("es-PE").format(value);
const periods: { key: ReportPeriod; label: string }[] = [
  { key: "month", label: "Mes actual" }, { key: "last3", label: "Últimos tres meses" },
  { key: "last12", label: "Últimos doce meses" }, { key: "all", label: "Todo el historial" },
];
function queryFor(filters: ReportFilters) {
  const params = new URLSearchParams({ period: filters.period });
  if (filters.period === "custom") { if (filters.from) params.set("from", filters.from); if (filters.to) params.set("to", filters.to); }
  if (filters.zone) params.set("zone", filters.zone);
  if (filters.category) params.set("category", filters.category);
  return params.toString();
}
function calendarDate(value: string) {
  return new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Lima" })
    .format(new Date(`${value}T12:00:00-05:00`));
}
function periodLabel(filters: ReportFilters) {
  if (filters.from && filters.to) return `${calendarDate(filters.from)} – ${calendarDate(filters.to)}`;
  if (filters.from) return `Desde ${calendarDate(filters.from)}`;
  if (filters.to) return `Hasta ${calendarDate(filters.to)}`;
  return "Todo el historial autorizado";
}
export function Dashboard() {
  const { account, token, dataRevision } = useSession();
  const [draft, setDraft] = useState<ReportFilters>(emptyReportFilters);
  const [applied, setApplied] = useState<ReportFilters>(emptyReportFilters);
  const [revision, setRevision] = useState(0), [formError, setFormError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ key: string; data?: ReportData; error?: string } | null>(null);
  const query = queryFor(applied), key = `${token}:${query}:${revision}:${dataRevision}`;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void authenticatedRequest<ReportData>(token, `/api/cuaderno/reportes?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    }).then((data) => {
      if (controller.signal.aborted) return;
      setSnapshot({ key, data });
      // Resolve quick periods using the response clock without overwriting new edits.
      setDraft((previous) => queryFor(previous) === query ? { ...previous, from: data.filters.from, to: data.filters.to } : previous);
    }).catch((error) => { if (!controller.signal.aborted) setSnapshot({ key, error: error instanceof Error ? error.message : "No se pudo consultar el reporte. Vuelve a intentar." }); });
    return () => controller.abort();
  }, [token, query, key]);
  if (!account || !token) return null;
  const current = snapshot?.key === key ? snapshot : null, data = current?.data;
  const previous = snapshot?.key.startsWith(`${token}:`) ? snapshot.data : undefined;
  const zones = data?.zones ?? previous?.zones ?? [];
  const operator = account.profile.rol === "operador";
  function quick(period: ReportPeriod) {
    setFormError(null); setDraft((old) => ({ ...old, period, ...reportPeriodDates(period, data?.asOf ?? previous?.asOf ?? account!.server_time) }));
  }
  function setDate(field: "from" | "to", value: string) { setDraft((old) => ({ ...old, period: "custom", [field]: value })); }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) { setFormError("La fecha desde no puede ser posterior a la fecha hasta."); return; }
    setFormError(null); setApplied({ ...draft });
  }
  function clear() { setFormError(null); setDraft(emptyReportFilters); setApplied(emptyReportFilters); }
  const completed = data && data.metrics.total > 0 ? data.metrics.finalizadas / data.metrics.total * 100 : null;
  const metrics = data ? [
    { label: "Total de registros", value: number(data.metrics.total), hint: "Actividades e incidencias", icon: "book" as const },
    { label: "Actividades operativas", value: number(data.metrics.actividades), hint: "Registros de actividad", icon: "check" as const },
    { label: "Incidencias operativas", value: number(data.metrics.incidencias), hint: "Registros de incidencia", icon: "water" as const },
    { label: "Registros pendientes", value: number(data.metrics.pendientes), hint: "Pendientes del conjunto filtrado", icon: "clock" as const },
    { label: "Registros finalizados", value: number(data.metrics.finalizadas), hint: completed === null ? "Sin base porcentual" : `${new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 }).format(completed)} % del total filtrado`, icon: "check" as const },
    { label: "Resolución media de incidencias", value: resolutionLabel(data.metrics.resolucion_promedio_segundos), hint: data.metrics.resolucion_promedio_segundos === null ? "Sin incidencias finalizadas" : "Solo incidencias finalizadas", icon: "clock" as const },
  ] : [];
  const summaryFilters = data?.filters ?? applied;
  const summaryPeriod = summaryFilters.from || summaryFilters.to || summaryFilters.period === "all" || summaryFilters.period === "custom"
    ? periodLabel(summaryFilters) : periods.find((period) => period.key === summaryFilters.period)?.label;
  return <div className="reports-screen compact-workspace">
    <div className="page-heading"><h1>Reportes</h1><button className="button secondary" onClick={() => setRevision((value) => value + 1)}><Icon name="refresh" size={17}/>Actualizar reporte</button></div>
    <details className="card report-filters compact-filters">
      <summary><span className="filter-panel-heading"><strong>Filtros del reporte</strong><span className="filter-panel-toggle"><span className="filter-show">Mostrar</span><span className="filter-hide">Ocultar</span><Icon name="arrow" size={16}/></span></span><span className="applied-filter-summary"><strong>Aplicados: </strong>{summaryPeriod} · {summaryFilters.zone ? zones.find((zone) => zone.id === summaryFilters.zone)?.name ?? "Zona seleccionada" : "Todas las zonas permitidas"} · {summaryFilters.category ? summaryFilters.category === "actividad" ? "Actividades" : "Incidencias" : "Todas las categorías"}</span></summary>
      <div className="filter-panel-body">
      <div className="report-presets" role="group" aria-label="Periodos rápidos">{periods.map((period) => <button key={period.key} className={draft.period === period.key ? "selected" : ""} type="button" aria-pressed={draft.period === period.key} onClick={() => quick(period.key)}>{period.label}</button>)}</div>
      <form onSubmit={apply}><div className="history-filter-grid"><label>Fecha desde<input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => setDate("from", event.target.value)}/></label><label>Fecha hasta<input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => setDate("to", event.target.value)}/></label>
        <label>Zona<select value={draft.zone} onChange={(event) => setDraft((old) => ({ ...old, zone: event.target.value }))}><option value="">{operator ? "Zonas permitidas" : "Todas las zonas"}</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
        <label>Categoría<select value={draft.category} onChange={(event) => setDraft((old) => ({ ...old, category: event.target.value }))}><option value="">Todas las categorías</option><option value="actividad">Actividad operativa</option><option value="incidencia">Incidencia operativa</option></select></label></div>
        <p className="report-period-help">Fechas en America/Lima. Los periodos rápidos incluyen el mes actual.</p>
        {formError && <p className="notice error" role="alert">{formError}</p>}<div className="history-filter-actions"><button className="button primary" type="submit">Aplicar filtros</button><button className="button secondary" type="button" onClick={clear}>Limpiar filtros</button></div>
      </form>
      </div>
    </details>
    {!current && <section className="card empty-state" role="status"><Icon name="chart" size={34}/><h2>Consultando el reporte…</h2></section>}
    {current?.error && <section className="card history-error"><p className="notice error" role="alert">{current.error}</p><button className="button secondary" onClick={() => setRevision((value) => value + 1)}>Reintentar consulta</button></section>}
    {data && <><div className="report-scope"><small>Consulta: {formatDate(data.asOf)} · Lima</small></div>
      {data.metrics.total === 0 && <p className="notice report-no-results" role="status">No hay registros con los filtros aplicados. Los ceros corresponden a esta consulta; no son un error. Ajusta el periodo o limpia los filtros.</p>}
      <dl className="report-kpis">{metrics.map((metric) => <div className="card report-kpi" key={metric.label}><dt><span>{metric.label}</span><Icon name={metric.icon} size={18}/></dt><dd>{metric.value}</dd><p>{metric.hint}</p></div>)}</dl>
      <div className="report-chart-grid">
        <MonthlyChart points={data.series.incidencias_mes}/>
        <BarChart title="Incidencias por zona" description="Distribución en las zonas permitidas por tu perfil" points={data.series.incidencias_zona}/>
        <StatusChart metrics={data.metrics}/>
        <BarChart title="Incidencias por tipo" description="Clasificación de las incidencias registradas" points={data.series.incidencias_tipo}/>
        <BarChart title="Incidencias por severidad" description="Baja, media y alta, según los registros disponibles" points={data.series.incidencias_severidad} severity/>
        <BarChart title="Pendientes por zona" description="Actividades e incidencias pendientes" points={data.series.pendientes_zona} tone="amber"/>
        <BarChart title="Actividades por operador" description={operator ? "Responsables de actividades en tu zona autorizada" : "Responsables originales de actividades en el ámbito seleccionado"} points={data.series.actividades_operador}/>
        <BarChart title="Actividades por tipo" description="Distribución de las actividades operativas" points={data.series.actividades_tipo} wide/>
      </div><p className="scope-note"><Icon name="shield" size={17}/><span>El volumen de registros no equivale a productividad laboral.</span></p>
    </>}
  </div>;
}
