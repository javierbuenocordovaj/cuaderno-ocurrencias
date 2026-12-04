"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { CloseShift } from "@/components/cuaderno/close-shift";
import { formatDate, type ShiftSession, type PendingRecord } from "@/lib/auth/types";
import { Icon } from "@/components/ui/icon";

const stateLabels = { active: "Turno iniciado", ready: "Listo para iniciar", missing: "Sin asignación vigente",
  ambiguous: "Programación por revisar", expired: "Turno vencido", closed: "Turno finalizado", not_required: "Consulta" };
const shiftDayFormatter = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima" });
export function ShiftSummary({ compact = false }: { compact?: boolean }) {
  const { account, operate, operationBusy } = useSession();
  const router = useRouter();
  const { open, expired } = useOperationalAccess();
  const [error, setError] = useState<string | null>(null), [closing, setClosing] = useState<string | null>(null);
  if (!account || account.profile.rol !== "operador") return null;
  const { assignment, shift_session: session, shift_state: state } = account;
  async function start() {
    setError(null);
    try {
      await operate<{ sesion: ShiftSession; pendientes: PendingRecord[] }>({ action: "start" });
      router.push("/cuaderno?tab=pending");
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo confirmar el ingreso."); }
  }
  const controls = <>
    {state === "ready" && <button className="button primary" disabled={operationBusy} onClick={start}><Icon name="plus" size={18}/>{operationBusy ? "Procesando…" : "Iniciar turno"}</button>}
    {open && session && <button className="button secondary" disabled={operationBusy} onClick={() => setClosing(session.id)}>Finalizar {expired ? "turno vencido" : "turno"}</button>}
  </>;
  const currentSession = assignment && session?.asignacion_id === assignment.id ? session : null;
  const visibleSession = state === "expired" && open ? session
    : state === "active" || state === "closed" ? currentSession : null;
  const recordedTime = visibleSession ? `Ingreso: ${formatDate(visibleSession.ingreso)}${visibleSession.salida
    ? ` · Salida: ${formatDate(visibleSession.salida)}` : visibleSession.cierre_administrativo
      ? ` · Cierre administrativo: ${formatDate(visibleSession.cierre_administrativo)} · Salida no registrada` : ""}` : null;
  const scheduledTime = state === "ready" && assignment
    ? `${formatDate(assignment.inicio, true)} – ${formatDate(assignment.fin, true)}` : null;
  const endsNextDay = scheduledTime && assignment && shiftDayFormatter.format(new Date(assignment.inicio))
    !== shiftDayFormatter.format(new Date(assignment.fin));
  const scheduledLabel = scheduledTime && <>{scheduledTime}{endsNextDay && <small className="shift-next-day"> (día siguiente)</small>}</>;
  const zoneName = state === "expired" && open ? visibleSession?.zona_nombre ?? "Zona sin asignar"
    : assignment?.zona_nombre ?? "Zona sin asignar";
  const shiftName = state === "expired" && open ? visibleSession?.turno_nombre ?? "Sin programación"
    : assignment?.turno_nombre ?? "Sin programación";
  return <>
    {compact ? <section className="shift-strip" aria-label="Resumen de turno"><span><Icon name="pin" size={17}/>{zoneName}</span><span><Icon name="clock" size={17}/>{shiftName}</span>{scheduledTime && <span className="shift-scheduled-time">{scheduledLabel}</span>}<span className={`badge ${state === "active" ? "success" : "neutral"}`}>{stateLabels[state]}</span>{recordedTime && <span className="shift-recorded-time">{recordedTime}</span>}<div className="strip-action">{controls}</div>{error && <p className="strip-error" role="alert">{error}</p>}</section>
      : <section className="card shift-card"><div className="card-heading"><h2>Tu turno</h2><span className="badge neutral">{stateLabels[state]}</span></div><dl className="shift-details"><div><dt>Operador</dt><dd>{account.profile.nombre_completo}</dd></div><div><dt>Zona programada</dt><dd>{zoneName}</dd></div><div><dt>Turno</dt><dd>{shiftName}</dd></div><div><dt>{scheduledTime ? "Horario programado" : "Registro efectivo"}</dt><dd>{scheduledLabel ?? recordedTime ?? "Sin registro actual"}</dd></div></dl><div className="operation-buttons">{controls}</div></section>}
    {closing && <CloseShift sessionId={closing} onClose={() => setClosing(null)}/>}
  </>;
}
