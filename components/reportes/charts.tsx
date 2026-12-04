import type { ReactNode } from "react";
import type { ChartPoint, ReportMetrics } from "@/lib/cuaderno/report-types";
const number = (value: number) => new Intl.NumberFormat("es-PE").format(value);
export function ChartCard({ title, description, wide = false, children }: { title: string; description: string; wide?: boolean; children: ReactNode }) {
  return <section className={`card report-chart ${wide ? "report-chart-wide" : ""}`} aria-label={title}>
    <div className="report-chart-heading"><h2>{title}</h2><p>{description}</p></div>{children}
  </section>;
}
function EmptyChart({ children }: { children: ReactNode }) {
  return <p className="report-chart-empty">{children}</p>;
}
export function BarChart({ title, description, points, tone = "blue", wide = false, severity = false }: {
  title: string; description: string; points: ChartPoint[]; tone?: "blue" | "amber"; wide?: boolean; severity?: boolean;
}) {
  const max = Math.max(0, ...points.map((point) => point.value));
  return <ChartCard title={title} description={description} wide={wide}>
    {!max ? <EmptyChart>No hay datos para esta agrupación con los filtros aplicados.</EmptyChart>
      : <ul className="report-bars" aria-label={title}>{points.map((point) => <li key={point.key}>
        <div className="report-bar-label"><span>{point.label}</span><strong>{number(point.value)}</strong></div>
        <div className="report-bar-track" aria-hidden="true"><span className={`report-bar-fill ${severity ? ({ baja: "green", media: "amber", alta: "red" } as Record<string, string>)[point.key] ?? "blue" : tone}`} style={{ width: `${point.value / max * 100}%` }}/></div>
      </li>)}</ul>}
  </ChartCard>;
}
export function MonthlyChart({ points }: { points: ChartPoint[] }) {
  const max = Math.max(0, ...points.map((point) => point.value));
  return <ChartCard title="Evolución mensual de incidencias" description="Meses con incidencias, en orden cronológico · America/Lima" wide>
    {!max ? <EmptyChart>No hay incidencias en el periodo y ámbito seleccionados.</EmptyChart>
      : <div className="report-month-scroll"><ol className="report-months" aria-label="Incidencias por mes" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(64px, 1fr))` }}>{points.map((point) => <li key={point.key}>
        <span className="report-month-label">{point.label}</span><strong className="report-month-value">{number(point.value)}</strong><div className="report-month-track" aria-hidden="true"><span style={{ height: `${point.value / max * 100}%` }}/></div>
      </li>)}</ol></div>}
    <p className="report-chart-note">Se muestran los meses devueltos por el resumen. Los meses sin incidencias no generan una barra; no indican un error de consulta.</p>
  </ChartCard>;
}
export function StatusChart({ metrics }: { metrics: ReportMetrics }) {
  const finalized = metrics.total ? metrics.finalizadas / metrics.total * 100 : 0;
  const pending = metrics.total ? metrics.pendientes / metrics.total * 100 : 0;
  return <ChartCard title="Estado de los registros" description="Actividades e incidencias del mismo conjunto filtrado">
    {!metrics.total ? <EmptyChart>No hay registros para representar su estado.</EmptyChart> : <div className="report-status">
      <div className="report-donut"><svg viewBox="0 0 120 120" role="img" aria-label={`${number(metrics.finalizadas)} finalizados y ${number(metrics.pendientes)} pendientes`}>
        <circle cx="60" cy="60" r="46" fill="none" stroke="#edf1f6" strokeWidth="13"/>
        <g transform="rotate(-90 60 60)"><circle cx="60" cy="60" r="46" fill="none" stroke="#36815d" strokeWidth="13" pathLength="100" strokeDasharray={`${finalized} ${100 - finalized}`}/><circle cx="60" cy="60" r="46" fill="none" stroke="#c18a2c" strokeWidth="13" pathLength="100" strokeDasharray={`${pending} ${100 - pending}`} strokeDashoffset={-finalized}/></g>
      </svg><div className="report-donut-total"><strong>{number(metrics.total)}</strong><span>registros</span></div></div>
      <ul className="report-state-legend"><li><span className="report-dot green"/>Finalizados<strong>{number(metrics.finalizadas)}</strong></li><li><span className="report-dot amber"/>Pendientes<strong>{number(metrics.pendientes)}</strong></li></ul>
    </div>}
  </ChartCard>;
}
