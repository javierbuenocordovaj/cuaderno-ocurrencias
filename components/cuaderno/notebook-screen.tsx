"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { RecordDetail } from "@/components/cuaderno/record-detail";
import { Icon } from "@/components/ui/icon";
import { formatDate } from "@/lib/auth/types";
import { emptyHistoryFilters, type HistoryFilters, type HistoryPage } from "@/lib/cuaderno/history-types";

export function NotebookScreen() {
  const { account, token, refresh, dataRevision } = useSession();
  const [draft, setDraft] = useState<HistoryFilters>(emptyHistoryFilters);
  const [filters, setFilters] = useState<HistoryFilters>(emptyHistoryFilters);
  const [tab, setTab] = useState<"history" | "pending">("history");
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ key: string; data?: HistoryPage; error?: string } | null>(null);
  const params = new URLSearchParams({ mode: "list", tab, page: String(page) });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  if (tab === "pending") params.set("state", "pendiente");
  const query = params.toString();
  const key = `${token}:${query}:${revision}:${dataRevision}`;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void authenticatedRequest<HistoryPage>(token, `/api/cuaderno/consulta?${query}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    }).then((data) => { if (!controller.signal.aborted) { setSnapshot({ key, data }); setPage(data.page); } })
      .catch((error) => {
        if (!controller.signal.aborted) setSnapshot({ key,
          error: error instanceof Error ? error.message : "No se pudo consultar el historial. Vuelve a intentar." });
      });
    return () => controller.abort();
  }, [token, query, key]);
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
  }
  function reload() { refresh(); setRevision((value) => value + 1); }
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return <>
    <div className="page-heading"><div><span className="eyebrow">CONSULTA OPERATIVA</span><h1>Cuaderno digital</h1><p>{operator ? "Historial y pendientes de tu zona autorizada." : "Consulta los registros de todas las zonas."}</p></div><button onClick={reload} className="button secondary"><Icon name="refresh" size={17}/>Actualizar</button></div>
    <div className="history-tabs" role="group" aria-label="Vista del cuaderno"><button type="button" aria-pressed={tab === "history"} className={tab === "history" ? "selected" : ""} onClick={() => switchTab("history")}><Icon name="book" size={17}/>Historial</button><button type="button" aria-pressed={tab === "pending"} className={tab === "pending" ? "selected" : ""} onClick={() => switchTab("pending")}><Icon name="clock" size={17}/>Pendientes</button></div>
    <section className="card history-filters" aria-labelledby="history-filter-title"><div className="history-filter-heading"><h2 id="history-filter-title">Filtrar registros</h2><span>Los filtros se aplican a todos los resultados permitidos.</span></div>
      <form onSubmit={apply}><div className="history-filter-grid">
        <label>Fecha desde<input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => setField("from", event.target.value)}/></label>
        <label>Fecha hasta<input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => setField("to", event.target.value)}/></label>
        <label>Zona<select value={draft.zone} onChange={(event) => setField("zone", event.target.value)}><option value="">{operator ? "Zonas permitidas" : "Todas las zonas"}</option>{catalogs?.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
        <label>Categoría<select value={draft.category} onChange={(event) => setField("category", event.target.value)}><option value="">Todas las categorías</option><option value="actividad">Actividad operativa</option><option value="incidencia">Incidencia operativa</option></select></label>
        <label>Tipo de ocurrencia<select value={draft.type} onChange={(event) => setField("type", event.target.value)}><option value="">Todos los tipos</option>{catalogs?.types.filter((type) => !draft.category || type.category === draft.category).map((type) => <option key={type.id} value={type.id}>{type.name}{!draft.category ? ` · ${type.category === "actividad" ? "Actividad" : "Incidencia"}` : ""}</option>)}</select></label>
        <label>Estado<select value={tab === "pending" ? "pendiente" : draft.state} disabled={tab === "pending"} onChange={(event) => setField("state", event.target.value)}><option value="">Todos los estados</option><option value="pendiente">Pendiente</option><option value="finalizada">Finalizada</option></select></label>
        {!operator && <label>Operador<select value={draft.operator} onChange={(event) => setField("operator", event.target.value)}><option value="">Todos los operadores</option>{catalogs?.operators.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>}
        <label className="history-search">Buscar por ubicación o descripción<input type="search" maxLength={200} placeholder="Ej.: reservorio, fuga, verificación…" value={draft.q} onChange={(event) => setField("q", event.target.value)}/></label>
      </div><div className="history-filter-actions"><button type="submit" className="button primary">Aplicar filtros</button><button type="button" className="button secondary" onClick={clear}>Limpiar filtros</button></div></form>
    </section>
    <section className="card history-results" aria-labelledby="history-results-title" aria-busy={!current}>
      <div className="card-heading"><div><h2 id="history-results-title">{tab === "pending" ? "Ocurrencias pendientes" : "Historial de ocurrencias"}</h2><p>Registros originales · Más recientes primero · America/Lima</p></div><span className="count-badge" role="status" aria-live="polite">{data ? `${data.total} ${data.total === 1 ? "resultado" : "resultados"}` : current?.error ? "Consulta no disponible" : "Consultando…"}</span></div>
      {!current && <div className="empty-state" role="status"><Icon name="book" size={30}/><h3>Cargando registros…</h3><p>Se está consultando el conjunto autorizado de información.</p></div>}
      {current?.error && <div className="history-error"><p className="notice error" role="alert">{current.error}</p><button className="button secondary" onClick={() => setRevision((value) => value + 1)}>Reintentar consulta</button></div>}
      {data && !data.records.length && <div className="empty-state"><Icon name="book" size={30}/><h3>No se encontraron registros</h3><p>{operator ? "No hay coincidencias en tu zona permitida. Puedes ajustar o limpiar los filtros." : "No hay coincidencias con los filtros seleccionados. Prueba con otro rango de fechas."}</p></div>}
      {data && data.records.length > 0 && <div className="table-scroll"><table className="history-table"><caption className="sr-only">Ocurrencias originales, sin duplicar seguimientos ni finalizaciones</caption><thead><tr><th>Fecha y hora</th><th>Zona</th><th>Categoría</th><th>Tipo</th><th>Ubicación</th><th>Descripción</th><th>Responsable</th><th>Severidad</th><th>Estado</th><th className="history-detail-cell">Detalle</th></tr></thead><tbody>{data.records.map((record) => <tr key={record.id}>
        <td className="nowrap"><time dateTime={record.fecha_creacion}>{formatDate(record.fecha_creacion)}</time></td><td>{record.zona_nombre}</td><td>{record.categoria === "actividad" ? "Actividad" : "Incidencia"}</td><td>{record.tipo_nombre}</td><td>{record.ubicacion}</td><td><strong className="history-description">{record.descripcion}</strong></td><td>{record.responsable_nombre}</td><td>{record.severidad ? <span className={`severity ${record.severidad}`}>{record.severidad}</span> : "—"}</td><td><span className={`badge ${record.estado === "pendiente" ? "pending" : "success"}`}>{record.estado === "pendiente" ? "Pendiente" : "Finalizada"}</span></td><td className="history-detail-cell"><button type="button" className="history-detail-button" onClick={() => setSelected(record.id)} aria-label={`Ver detalle: ${record.tipo_nombre}, ${formatDate(record.fecha_creacion)}`}>Ver detalle</button></td>
      </tr>)}</tbody></table></div>}
      {data && <div className="history-pagination"><span>{data.total ? `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} de ${data.total}` : "0 registros"} · 20 por página</span><nav aria-label="Paginación del historial"><button className="button secondary" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Anterior</button><span>Página {data.page} de {lastPage}</span><button className="button secondary" disabled={data.page >= lastPage} onClick={() => setPage(data.page + 1)}>Siguiente</button></nav></div>}
    </section>
    <p className="scope-note"><Icon name="shield" size={17}/><span>Cada ocurrencia se cuenta una sola vez. Los seguimientos y la finalización están disponibles en el detalle para operadores con turno y zona autorizados.</span></p>
    {selected && <RecordDetail id={selected} token={token} onClose={() => setSelected(null)}/>}
  </>;
}
