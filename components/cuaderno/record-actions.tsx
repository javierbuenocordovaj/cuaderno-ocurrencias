"use client";
import { useState, type FormEvent } from "react";
import { useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { writableShift } from "@/lib/auth/types";
import type { HistoryRecord } from "@/lib/cuaderno/history-types";

export function RecordActions({ record }: { record: HistoryRecord }) {
  const { account, operate, operationBusy } = useSession();
  const { now } = useOperationalAccess();
  const [action, setAction] = useState<"followup" | "finalize">("followup");
  const [confirmed, setConfirmed] = useState(false), [error, setError] = useState<string | null>(null);
  const allowed = writableShift(account, now) && account?.assignment?.zona_id === record.zona_id;
  if (record.estado === "finalizada") return <p className="notice positive">Esta ocurrencia está finalizada y no admite nuevas modificaciones.</p>;
  if (!allowed) return <p className="notice">Vista de consulta. Para agregar acciones necesitas un turno propio vigente en la zona del registro.</p>;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null);
    const description = String(new FormData(event.currentTarget).get("description") ?? "").trim();
    if (!description) { setError("Describe la acción realizada o la solución."); return; }
    if (!writableShift(account) || !account?.shift_session || account.assignment?.zona_id !== record.zona_id) { setError("El turno no está vigente o no corresponde a esta zona."); return; }
    if (action === "finalize" && !confirmed) { setError("Confirma la finalización antes de continuar."); return; }
    try { await operate<string>({ action: "followup", session: account.shift_session.id, record: record.id,
      description, finalize: action === "finalize" }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo guardar la acción."); }
  }
  return <section className="record-actions"><h3>Acciones del operador</h3><p className="muted">La información original se conserva. Cada acción registra su autor y fecha desde el servidor.</p>
    <form onSubmit={submit} onInvalid={(event) => (event.target as HTMLInputElement).setCustomValidity("Completa este campo antes de continuar.")}
      onInput={(event) => (event.target as HTMLInputElement).setCustomValidity("")}>
      <fieldset disabled={operationBusy}><div className="operation-grid">
        <label className="operation-wide">Acción<select value={action} onChange={(event) => { setAction(event.target.value as "followup" | "finalize"); setConfirmed(false); }}><option value="followup">Agregar seguimiento</option><option value="finalize">Finalizar ocurrencia</option></select></label>
        <label className="operation-wide">{action === "finalize" ? "Descripción de la solución o finalización" : "Descripción de la acción realizada"}<textarea name="description" required rows={4} maxLength={4000}/></label>
      </div>{action === "finalize" && <label className="confirmation-check"><input type="checkbox" checked={confirmed} required onChange={(event) => setConfirmed(event.target.checked)}/><span>Confirmo que deseo finalizar esta ocurrencia. No se podrá modificar después.</span></label>}
      <button className="button primary" type="submit" disabled={operationBusy || (action === "finalize" && !confirmed)}>{operationBusy ? "Guardando…" : action === "finalize" ? "Confirmar finalización" : "Guardar seguimiento"}</button></fieldset>
      {error && <p className="notice error" role="alert">{error}</p>}
    </form>
  </section>;
}
