"use client";

import { useEffect, useId, useRef, useState } from "react";
import { authenticatedRequest } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";
import { formatDate } from "@/lib/auth/types";
import type { HistoryDetail } from "@/lib/cuaderno/history-types";

const eventLabels: Record<string, string> = { actividad: "Registro inicial", incidencia: "Registro inicial",
  seguimiento: "Seguimiento", finalizacion: "Finalización" };
const states: Record<string, string> = { pendiente: "Pendiente", finalizada: "Finalizada", en_atencion: "En atención",
  solucionada_por_confirmar: "Solución registrada", cerrada: "Cerrada (modelo anterior)" };
export function RecordDetail({ id, token, onClose }: { id: string; token: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [snapshot, setSnapshot] = useState<{ key: string; data?: HistoryDetail; error?: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const key = `${token}:${id}:${revision}`;
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = "hidden";
    return () => { element?.close(); document.body.style.overflow = previousOverflow; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ mode: "detail", id });
    void authenticatedRequest<HistoryDetail>(token, `/api/cuaderno/consulta?${params}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    }).then((data) => { if (!controller.signal.aborted) setSnapshot({ key, data }); })
      .catch(() => { if (!controller.signal.aborted) setSnapshot({ key,
        error: "No se pudo consultar el detalle. El registro puede no estar disponible para tu perfil. Comprueba la conexión y vuelve a intentar." }); });
    return () => controller.abort();
  }, [id, token, key]);
  const current = snapshot?.key === key ? snapshot : null;
  const record = current?.data?.record;
  return <dialog ref={dialog} className="record-dialog" aria-labelledby={titleId} onCancel={onClose}>
    <header className="detail-header"><div><span className="eyebrow">CONSULTA DE SOLO LECTURA</span><h2 id={titleId}>Detalle de la ocurrencia</h2></div><button className="button secondary" type="button" onClick={onClose}>Cerrar</button></header>
    <div className="detail-body">
      {!current && <div className="empty-state" role="status"><Icon name="book" size={28}/><p>Cargando información del registro…</p></div>}
      {current?.error && <div className="detail-error"><p className="notice error" role="alert">{current.error}</p><button className="button secondary" onClick={() => setRevision((value) => value + 1)}>Reintentar consulta</button></div>}
      {record && current?.data && <>
        <div className="detail-overview"><span className={`badge ${record.estado === "pendiente" ? "pending" : "success"}`}>{record.estado === "pendiente" ? "Pendiente" : "Finalizada"}</span><h3>{record.tipo_nombre}</h3><p>{record.descripcion}</p></div>
        <dl className="detail-fields"><div><dt>Fecha y hora de creación</dt><dd>{formatDate(record.fecha_creacion)}</dd></div><div><dt>Responsable original</dt><dd>{record.responsable_nombre}</dd></div><div><dt>Zona</dt><dd>{record.zona_nombre}</dd></div><div><dt>Ubicación</dt><dd>{record.ubicacion}</dd></div><div><dt>Categoría</dt><dd>{record.categoria === "actividad" ? "Actividad operativa" : "Incidencia operativa"}</dd></div><div><dt>Severidad</dt><dd>{record.severidad ?? "No corresponde"}</dd></div><div><dt>Estado actual</dt><dd>{record.estado === "pendiente" ? "Pendiente" : "Finalizada"}</dd></div><div><dt>Motivo</dt><dd>{record.motivo || "No registrado en el modelo anterior"}</dd></div></dl>
        {record.fecha_finalizacion && <section className="detail-finalization"><Icon name="check"/><div><h3>Información de finalización</h3><p>{formatDate(record.fecha_finalizacion)} · {record.finalizador_nombre ?? "Responsable no disponible"}</p></div></section>}
        <section className="detail-timeline"><h3>Historial del registro</h3><p className="muted">Orden cronológico · America/Lima</p>
          {!current.data.events.length ? <p className="notice">No hay eventos disponibles para este registro.</p> : <ol>{current.data.events.map((event) => <li key={`${event.evento}:${event.id}`}>
            <span className={`timeline-mark ${event.evento === "finalizacion" ? "complete" : ""}`}><Icon name={event.evento === "finalizacion" ? "check" : "book"} size={15}/></span>
            <div><div className="timeline-heading"><strong>{eventLabels[event.evento] ?? "Evento del registro"}</strong><time dateTime={event.fecha_hora}>{formatDate(event.fecha_hora)}</time></div><p className="timeline-owner">{event.responsable_nombre}</p>
              {(event.evento === "seguimiento" || event.evento === "finalizacion") && <p className="timeline-description">{event.descripcion}</p>}
              {event.estado_historico && <span className="timeline-state">Estado en este evento: {states[event.estado_historico] ?? "Estado histórico no disponible"}</span>}
            </div></li>)}</ol>}
        </section>
      </>}
    </div><footer className="detail-footer"><Icon name="shield" size={16}/>Esta vista no modifica registros, seguimientos ni estados.</footer>
  </dialog>;
}
