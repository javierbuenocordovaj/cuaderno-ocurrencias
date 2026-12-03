"use client";
import { useEffect, useState, type FormEvent } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
import { formatDate, OperationalFailure, type CurrentShiftReview } from "@/lib/auth/types";

export function CloseShift({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const { account, token, operate, operationBusy, refresh } = useSession();
  const { open, expired } = useOperationalAccess();
  const [snapshot, setSnapshot] = useState<{ key: string; data?: CurrentShiftReview; error?: string } | null>(null);
  const [selected, setSelected] = useState<string[]>([]), [confirmed, setConfirmed] = useState(false);
  const [revision, setRevision] = useState(0), [error, setError] = useState<string | null>(null), [uncertain, setUncertain] = useState(false);
  const key = `${token}:${sessionId}:${revision}`;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void authenticatedRequest<CurrentShiftReview>(token, "/api/cuaderno?view=current", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then((data) => {
      if (!data?.sesion || data.sesion.id !== sessionId || !Array.isArray(data.registros)) throw new Error("Session unavailable.");
      if (!controller.signal.aborted) setSnapshot({ key, data });
    }).catch(() => {
      if (!controller.signal.aborted) { setSnapshot({ key, error: "No se pudo recuperar este turno abierto. Puede haber cambiado de estado; actualiza la información." }); refresh(); }
    });
    return () => controller.abort();
  }, [token, sessionId, key, refresh]);
  if (!account) return null;
  const current = snapshot?.key === key ? snapshot : null, review = current?.data;
  const pending = review?.registros.filter((record) => record.estado === "pendiente") ?? [];
  const ids = expired ? [] : selected.filter((id) => pending.some((record) => record.id === id));
  const metadata = account.shift_session?.id === sessionId ? account.shift_session : null;
  const allowed = account.profile.rol === "operador" && open && !!metadata &&
    !!review?.sesion && review.sesion.operador_id === account.profile.id && !review.sesion.salida && !review.sesion.cierre_administrativo;
  function reload() { setSelected([]); setConfirmed(false); setError(null); setRevision((value) => value + 1); }
  function toggle(id: string, checked: boolean) { setConfirmed(false); setSelected((previous) => checked ? [...previous, id] : previous.filter((value) => value !== id)); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null);
    if (!allowed || !confirmed || uncertain || operationBusy || !review?.sesion) return;
    // UI clock follows the displayed schedule; PostgreSQL rechecks under its lock.
    if (expired && selected.length) { reload(); setError("El turno venció. Revisa nuevamente y confirma el cierre sin seleccionar finalizaciones."); return; }
    if (ids.length > 500) { setError("Puedes seleccionar como máximo 500 registros; los demás seguirán pendientes."); return; }
    try { await operate<string>({ action: "close", session: review.sesion.id, finalize: ids }); onClose(); }
    catch (failure) {
      setError(failure instanceof Error ? `${failure.message} Si el turno venció, ciérralo sin seleccionar pendientes.` : "No se pudo completar el cierre.");
      setUncertain(failure instanceof OperationalFailure && failure.uncertain); setConfirmed(false);
    }
  }
  return <Modal title="Revisar y finalizar turno" eyebrow="CIERRE OPERATIVO" busy={operationBusy} onClose={onClose}
    footer={<><Icon name="shield" size={16}/>Cerrar el turno no cierra tu sesión de autenticación.</>}>
    {!current && <p className="notice" role="status">Recuperando el turno y todos los pendientes de la zona…</p>}
    {current?.error && <div><p className="notice error" role="alert">{current.error}</p><button className="button secondary" onClick={reload}>Actualizar revisión</button></div>}
    {review?.sesion && <><dl className="detail-fields"><div><dt>Operador</dt><dd>{account.profile.nombre_completo}</dd></div><div><dt>Zona del turno</dt><dd>{metadata?.zona_nombre ?? "Zona no disponible"}</dd></div><div><dt>Turno programado</dt><dd>{metadata?.turno_nombre ?? "Programación no disponible"}{metadata?.fin_programado && <small>Fin programado: {formatDate(metadata.fin_programado)}</small>}</dd></div><div><dt>Hora de ingreso</dt><dd>{formatDate(review.sesion.ingreso)}</dd></div></dl>
      {expired && <p className="notice warning">Turno vencido: puedes registrar la salida real, pero no realizar nuevas finalizaciones. Todos los pendientes permanecerán pendientes.</p>}
      <form onSubmit={submit}><fieldset disabled={operationBusy || !allowed || uncertain}>
        <h3>Pendientes de la zona ({pending.length})</h3><p className="muted">Selecciona solo lo que deseas finalizar. No seleccionar nada también permite cerrar el turno.</p>
        {!pending.length ? <p className="notice">No hay pendientes. Puedes cerrar aunque no hayas registrado actividades.</p> : <div className="closure-records">{pending.map((record) => <label key={record.id} className="closure-record"><input type="checkbox" disabled={expired} checked={!expired && selected.includes(record.id)} onChange={(event) => toggle(record.id, event.target.checked)}/><span><strong>{record.descripcion}</strong><small>{record.ubicacion} · {record.categoria === "actividad" ? "Actividad" : "Incidencia"}{record.severidad ? ` · Severidad ${record.severidad}` : ""}</small></span></label>)}</div>}
        <p className="notice">La función existente registrará «Finalizada al cierre de turno» para cada seleccionado. No recibe descripciones personalizadas. Los ya finalizados y los no seleccionados no cambian.</p>
        <div className="closure-count">Se finalizarán {ids.length}. Permanecerán pendientes {pending.length - ids.length}.</div>
        <label className="confirmation-check"><input type="checkbox" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}/><span>Confirmo el cierre y la selección revisada. La hora de salida se registrará automáticamente.</span></label>
        <div className="operation-buttons"><button type="submit" className="button primary" disabled={!confirmed || operationBusy || !allowed || ids.length > 500}>{operationBusy ? "Cerrando turno…" : "Confirmar cierre de turno"}</button><button type="button" className="button secondary" onClick={reload}>Actualizar pendientes</button></div>
      </fieldset>{error && <p className="notice error" role="alert">{error}</p>}{uncertain && <p className="notice warning">Cierra esta revisión y comprueba el estado del turno antes de volver a intentar. No se repetirá el cierre automáticamente.</p>}</form>
    </>}
  </Modal>;
}
