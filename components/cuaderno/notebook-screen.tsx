"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { RecordDetail } from "@/components/cuaderno/record-detail";
import { Icon } from "@/components/ui/icon";
import { formatDate } from "@/lib/auth/types";
import { emptyHistoryFilters, type HistoryFilters, type HistoryPage } from "@/lib/cuaderno/history-types";

export function NotebookScreen() {
  const { account, token, refresh, dataRevision } = useSession();
  const { writable } = useOperationalAccess();
  const router = useRouter(), searchParams = useSearchParams();
  const role = account?.profile.rol;
  const [draft, setDraft] = useState<HistoryFilters>(emptyHistoryFilters);
  const [filters, setFilters] = useState<HistoryFilters>(emptyHistoryFilters);
  const [chosenTab, setTab] = useState<"history" | "pending" | null>(null);
  const tab = role === "operador" && searchParams.get("tab") === "pending" ? "pending"
    : chosenTab ?? (role === "operador" ? "pending" : "history");
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ key: string; data?: HistoryPage; error?: string } | null>(null);
  const params = new URLSearchParams({ mode: "list", tab, page: String(page) });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  if (tab === "pending") params.set("state", "pendiente");
  const query = params.toString();
  const key = `${token}:${query}:${revision}:${dataRevision}`;
  useEffect(() => {
    if (!token || !role) return;
    const controller = new AbortController();
    void authenticatedRequest<HistoryPage>(token, `/api/cuaderno/consulta?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    }).then((data) => { if (!controller.signal.aborted) { setSnapshot({ key, data }); setPage(data.page); } })
      .catch((error) => {
        if (!controller.signal.aborted) setSnapshot({ key,
          error: error instanceof Error ? error.message : "No se pudo consultar el historial. Vuelve a intentar." });
      });
    return () => controller.abort();
  }, [token, query, key, role]);
  if (!account || !token) return null;
  const operator = account.profile.rol === "operador";
  const current = snapshot?.key === key ? snapshot : null;
  const data = current?.data;
  // Only metadata from the same authenticated token can populate filter options.
  const catalogs = snapshot?.key.startsWith(`${token}:`) ? snapshot.data?.catalogs : undefined;
  const setField = (name: keyof HistoryFilters, value: string) => setDraft((previous) => ({ ...previous, [name]: value,
    ...(name === "category" ? { type: "" } : {}) }));
  function apply(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setFilters({ ...draft, q: draft.q.trim() }); setPage(1); }
  function clear() { setDraft(emptyHistoryFilters); setFilters(emptyHistoryFilters); setPage(1); }
  function switchTab(next: "history" | "pending") {
    setTab(next); setPage(1); setDraft((previous) => ({ ...previous, state: "" })); setFilters((previous) => ({ ...previous, state: "" }));
    if (searchParams.get("tab") === "pending") router.replace("/cuaderno", { scroll: false });
  }
  function reload() { refresh(); setRevision((value) => value + 1); }
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasPendingFilters = !!(filters.from || filters.to || filters.zone || filters.category || filters.type || filters.q || (!operator && filters.operator));
  const appliedType = catalogs?.types.find((type) => type.id === filters.type);
  const appliedSummary = [
    filters.from ? `Desde ${filters.from}` : "", filters.to ? `Hasta ${filters.to}` : "",
    !filters.from && !filters.to ? "Todas las fechas" : "",
    filters.zone ? `Zona: ${catalogs?.zones.find((zone) => zone.id === filters.zone)?.name ?? "seleccionada"}` : "Zonas permitidas",
    filters.category ? filters.category === "actividad" ? "Actividades" : "Incidencias" : "Todas las categorías",
    filters.type ? `Tipo: ${appliedType?.name ?? "seleccionado"}${appliedType && !filters.category ? ` (${appliedType.category === "actividad" ? "Actividad" : "Incidencia"})` : ""}` : "",
    tab === "pending" || filters.state === "pendiente" ? "Pendientes" : filters.state === "finalizada" ? "Finalizadas" : "Todos los estados",
    !operator && filters.operator ? `Operador: ${catalogs?.operators.find((profile) => profile.id === filters.operator)?.name ?? "seleccionado"}` : "",
    filters.q ? `Búsqueda: «${filters.q}»` : "",
  ].filter(Boolean).join(" · ");
  return <div className="notebook-screen compact-workspace">
    <div className="page-heading"><h1>Cuaderno digital</h1><button onClick={reload} className="button secondary"><Icon name="refresh" size={17}/>Actualizar</button></div>
    <div className="history-tabs" role="group" aria-label="Vista del cuaderno"><button type="button" aria-pressed={tab === "history"} className={tab === "history" ? "selected" : ""} onClick={() => switchTab("history")}><Icon name="book" size={17}/>Historial</button><button type="button" aria-pressed={tab === "pending"} className={tab === "pending" ? "selected" : ""} onClick={() => switchTab("pending")}><Icon name="clock" size={17}/>Pendientes</button></div>
    <details className="card history-filters compact-filters">
      <summary><span className="filter-panel-heading"><strong>Filtros del cuaderno</strong><span className="filter-panel-toggle"><span className="filter-show">Mostrar</span><span className="filter-hide">Ocultar</span><Icon name="arrow" size={16}/></span></span><span className="applied-filter-summary"><strong>Aplicados: </strong>{appliedSummary}</span></summary>
      <form className="filter-panel-body" onSubmit={apply}><div className="history-filter-grid">
        <label>Fecha desde<input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => setField("from", event.target.value)}/></label>
        <label>Fecha hasta<input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => setField("to", event.target.value)}/></label>
        <label>Zona<select value={draft.zone} onChange={(event) => setField("zone", event.target.value)}><option value="">{operator ? "Zonas permitidas" : "Todas las zonas"}</option>{catalogs?.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
        <label>Categoría<select value={draft.category} onChange={(event) => setField("category", event.target.value)}><option value="">Todas las categorías</option><option value="actividad">Actividad operativa</option><option value="incidencia">Incidencia operativa</option></select></label>
        <label>Tipo de ocurrencia<select value={draft.type} onChange={(event) => setField("type", event.target.value)}><option value="">Todos los tipos</option>{catalogs?.types.filter((type) => !draft.category || type.category === draft.category).map((type) => <option key={type.id} value={type.id}>{type.name}{!draft.category ? ` · ${type.category === "actividad" ? "Actividad" : "Incidencia"}` : ""}</option>)}</select></label>
        <label>Estado<select value={tab === "pending" ? "pendiente" : draft.state} disabled={tab === "pending"} onChange={(event) => setField("state", event.target.value)}><option value="">Todos los estados</option><option value="pendiente">Pendiente</option><option value="finalizada">Finalizada</option></select></label>
        {!operator && <label>Operador<select value={draft.operator} onChange={(event) => setField("operator", event.target.value)}><option value="">Todos los operadores</option>{catalogs?.operators.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>}
        <label className="history-search">Buscar por ubicación o descripción<input type="search" maxLength={200} placeholder="Ej.: reservorio, fuga, verificación…" value={draft.q} onChange={(event) => setField("q", event.target.value)}/></label>
      </div><div className="history-filter-actions"><button type="submit" className="button primary">Aplicar filtros</button><button type="button" className="button secondary" onClick={clear}>Limpiar filtros</button></div></form>
    </details>
    <section className="card history-results" aria-labelledby="history-results-title" aria-busy={!current}>
      <div className="card-heading"><div><h2 id="history-results-title">{tab === "pending" ? "Ocurrencias pendientes" : "Historial de ocurrencias"}</h2><p>Más recientes primero · America/Lima</p></div><span className={`count-badge${tab === "pending" ? " pending-total" : ""}`} role="status" aria-live="polite">{data ? tab === "pending" ? `${data.total} ${data.total === 1 ? "pendiente" : "pendientes"}${hasPendingFilters ? " con filtros" : ""}` : `${data.total} ${data.total === 1 ? "resultado" : "resultados"}` : current?.error ? "Consulta no disponible" : "Consultando…"}</span></div>
      {!current && <div className="empty-state" role="status"><Icon name="book" size={30}/><h3>Cargando registros…</h3></div>}
      {current?.error && <div className="history-error"><p className="notice error" role="alert">{current.error}</p><button className="button secondary" onClick={() => setRevision((value) => value + 1)}>Reintentar consulta</button></div>}
      {data && !data.records.length && (tab === "pending"
        ? <div className="empty-state pending-empty" role="status"><h3>{hasPendingFilters ? "Sin pendientes con estos filtros" : "Sin ocurrencias pendientes"}</h3><div className="button-row">{hasPendingFilters && <button type="button" className="button secondary" onClick={clear}>Limpiar filtros</button>}{operator && writable && <Link href="/nuevo-registro" className="button primary">Nuevo registro</Link>}</div></div>
        : <div className="empty-state"><Icon name="book" size={30}/><h3>No se encontraron registros</h3><p>{operator ? "No hay coincidencias en tu zona permitida. Puedes ajustar o limpiar los filtros." : "No hay coincidencias con los filtros seleccionados. Prueba con otro rango de fechas."}</p></div>)}
      {data && data.records.length > 0 && <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de registros con desplazamiento horizontal"><table className="history-table"><caption className="sr-only">Ocurrencias originales, sin duplicar seguimientos ni finalizaciones</caption><thead><tr><th scope="col">Fecha y hora</th><th scope="col">Zona</th><th scope="col">Categoría</th><th scope="col">Estado</th><th scope="col">Tipo</th><th scope="col">Ubicación</th><th scope="col">Descripción</th><th scope="col">Responsable</th><th scope="col">Severidad</th><th scope="col" className="history-detail-cell">Detalle</th></tr></thead><tbody>{data.records.map((record) => <tr key={record.id}>
        <td className="nowrap"><time dateTime={record.fecha_creacion}>{formatDate(record.fecha_creacion)}</time></td><td>{record.zona_nombre}</td><td><span className="badge neutral">{record.categoria === "actividad" ? "Actividad" : "Incidencia"}</span></td><td><span className={`badge ${record.estado === "pendiente" ? "pending" : "success"}`}>{record.estado === "pendiente" ? "Pendiente" : "Finalizada"}</span></td><td>{record.tipo_nombre}</td><td>{record.ubicacion}</td><td><strong className="history-description">{record.descripcion}</strong></td><td>{record.responsable_nombre}</td><td>{record.severidad ? <span className={`badge severity ${record.severidad}`}>{record.severidad}</span> : "—"}</td><td className="history-detail-cell"><button type="button" className="history-detail-button" onClick={() => setSelected(record.id)} aria-label={`Ver detalle: ${record.tipo_nombre}, ${formatDate(record.fecha_creacion)}`}>Ver detalle</button></td>
      </tr>)}</tbody></table></div>}
      {data && <div className="history-pagination"><span>{data.total ? `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} de ${data.total}` : "0 registros"} · 20 por página</span><nav aria-label="Paginación del historial"><button className="button secondary" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Anterior</button><span>Página {data.page} de {lastPage}</span><button className="button secondary" disabled={data.page >= lastPage} onClick={() => setPage(data.page + 1)}>Siguiente</button></nav></div>}
    </section>
    {selected && <RecordDetail id={selected} token={token} onClose={() => setSelected(null)}/>}
  </div>;
}
