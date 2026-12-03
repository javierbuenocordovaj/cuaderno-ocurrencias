"use client";

import { useState } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { formatDate, type ShiftSession, type PendingRecord } from "@/lib/auth/types";
import { Icon } from "@/components/ui/icon";

const stateLabels = { active: "Turno iniciado", ready: "Listo para iniciar", missing: "Sin asignación vigente",
  ambiguous: "Programación por revisar", expired: "Turno vencido", closed: "Turno finalizado", not_required: "Consulta" };
export function ShiftSummary({ compact = false }: { compact?: boolean }) {
  const { account, token, refresh } = useSession();
  const [starting, setStarting] = useState(false), [error, setError] = useState<string | null>(null);
  if (!account || account.profile.rol !== "operador") return null;
  const { assignment, shift_session: session, shift_state: state } = account;
  async function start() {
    if (!token || starting) return;
    setStarting(true); setError(null);
    try {
      const data = await authenticatedRequest<{ sesion: ShiftSession; pendientes: PendingRecord[] }>(token, "/api/cuaderno", {
        method: "POST", body: JSON.stringify({ action: "start" }), signal: AbortSignal.timeout(15000),
      });
      if (!data?.sesion?.id || !Array.isArray(data.pendientes)) throw new Error("No se pudo confirmar el ingreso. Actualiza la información antes de reintentar.");
      refresh();
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TimeoutError" && failure.message !== "Failed to fetch"
        ? failure.message : "No se pudo confirmar el ingreso. Actualiza la información antes de reintentar.");
      refresh();
    } finally { setStarting(false); }
  }
  const action = state === "ready" ? <button className="button primary" disabled={starting} onClick={start}><Icon name="plus" size={18}/>{starting ? "Registrando ingreso…" : "Iniciar turno"}</button>
    : state === "active" ? <button className="button secondary" disabled title="El cierre de turno está pendiente de implementación">Finalizar turno · Próximamente</button> : null;
  if (compact) return <section className="shift-strip" aria-label="Resumen de turno"><span><Icon name="pin" size={17}/>{assignment?.zona_nombre ?? session?.zona_nombre ?? "Zona sin asignar"}</span><span><Icon name="clock" size={17}/>{assignment?.turno_nombre ?? session?.turno_nombre ?? "Sin programación"}</span><span className={`badge ${state === "active" ? "success" : "neutral"}`}>{stateLabels[state]}</span><div className="strip-action">{action}</div>{error && <p className="strip-error" role="alert">{error}</p>}</section>;
  return <section className="card shift-card"><div className="card-heading"><div className="card-title"><span className="section-icon"><Icon name="clock"/></span><div><h2>Tu turno de hoy</h2><p>Programación y registro de ingreso</p></div></div><span className={`badge ${state === "active" ? "success" : "neutral"}`}>{stateLabels[state]}</span></div>
    <dl className="shift-details"><div><dt>Operador</dt><dd>{account.profile.nombre_completo}<small>{account.profile.codigo_trabajador ?? "Sin código asignado"}</small></dd></div><div><dt>Zona programada</dt><dd>{assignment?.zona_nombre ?? "Sin asignación vigente"}</dd></div><div><dt>Turno asignado</dt><dd>{assignment?.turno_nombre ?? "No disponible"}<small>{assignment ? `${formatDate(assignment.inicio, true)} – ${formatDate(assignment.fin, true)}` : "Revisa la programación con el responsable"}</small></dd></div><div><dt>Ingreso registrado</dt><dd>{state === "active" && session ? formatDate(session.ingreso) : "Aún no registrado"}<small>Hora de consulta: {formatDate(account.server_time)}</small></dd></div></dl>
    {state === "missing" && <div className="notice">No tienes una asignación vigente. No es posible iniciar un turno ni registrar actividades.</div>}
    {state === "ambiguous" && <div className="notice warning">Hay más de una asignación vigente. Solicita revisar la programación antes de iniciar.</div>}
    {(state === "expired" || (state === "ready" && session && !session.salida && !session.cierre_administrativo)) && <div className="notice warning">El turno anterior venció sin una salida registrada. El siguiente ingreso autorizado liberará esa sesión sin inventar la hora de salida ni finalizar sus pendientes.</div>}
    {state === "closed" && <div className="notice">Esta asignación ya fue utilizada. Podrás iniciar nuevamente en tu siguiente turno programado.</div>}
    {state === "active" && <div className="notice positive"><Icon name="check" size={18}/>Tu ingreso está registrado. El cierre completo y el formulario de registros se implementarán en la siguiente etapa.</div>}
  </section>;
}
