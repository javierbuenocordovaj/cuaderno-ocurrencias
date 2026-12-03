"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { CloseShift } from "@/components/cuaderno/close-shift";
import { formatDate, type ShiftSession, type PendingRecord } from "@/lib/auth/types";
import { Icon } from "@/components/ui/icon";

const stateLabels = { active: "Turno iniciado", ready: "Listo para iniciar", missing: "Sin asignación vigente",
  ambiguous: "Programación por revisar", expired: "Turno vencido", closed: "Turno finalizado", not_required: "Consulta" };
export function ShiftSummary({ compact = false }: { compact?: boolean }) {
  const { account, operate, operationBusy } = useSession();
  const { open, expired } = useOperationalAccess();
  const [error, setError] = useState<string | null>(null), [closing, setClosing] = useState<string | null>(null);
  if (!account || account.profile.rol !== "operador") return null;
  const { assignment, shift_session: session, shift_state: state } = account;
  async function start() {
    setError(null);
    try { await operate<{ sesion: ShiftSession; pendientes: PendingRecord[] }>({ action: "start" }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo confirmar el ingreso."); }
  }
  const controls = <>
    {state === "ready" && <button className="button primary" disabled={operationBusy} onClick={start}><Icon name="plus" size={18}/>{operationBusy ? "Procesando…" : "Iniciar turno"}</button>}
    {open && session && <button className="button secondary" disabled={operationBusy} onClick={() => setClosing(session.id)}>Finalizar {expired ? "turno vencido" : "turno"}</button>}
  </>;
  const recordedTime = session?.salida ? `Salida: ${formatDate(session.salida)}`
    : session?.cierre_administrativo ? `Cierre administrativo: ${formatDate(session.cierre_administrativo)} · Salida no registrada`
    : open && session ? `Ingreso: ${formatDate(session.ingreso)}` : null;
  return <>
    {compact ? <section className="shift-strip" aria-label="Resumen de turno"><span><Icon name="pin" size={17}/>{assignment?.zona_nombre ?? session?.zona_nombre ?? "Zona sin asignar"}</span><span><Icon name="clock" size={17}/>{assignment?.turno_nombre ?? session?.turno_nombre ?? "Sin programación"}</span><span className={`badge ${state === "active" ? "success" : "neutral"}`}>{stateLabels[state]}</span>{recordedTime && <span className="shift-recorded-time">{recordedTime}</span>}<div className="strip-action">{controls}</div>{error && <p className="strip-error" role="alert">{error}</p>}</section>
      : <section className="card shift-card"><div className="card-heading"><h2>Tu turno</h2><span className="badge neutral">{stateLabels[state]}</span></div><dl className="shift-details"><div><dt>Operador</dt><dd>{account.profile.nombre_completo}</dd></div><div><dt>Zona programada</dt><dd>{assignment?.zona_nombre ?? session?.zona_nombre ?? "Sin asignación"}</dd></div><div><dt>Turno</dt><dd>{assignment?.turno_nombre ?? session?.turno_nombre ?? "Sin programación"}</dd></div><div><dt>Registro efectivo</dt><dd>{recordedTime ?? "Aún no registrado"}</dd></div></dl><div className="operation-buttons">{controls}</div></section>}
    {closing && <CloseShift sessionId={closing} onClose={() => setClosing(null)}/>}
  </>;
}
