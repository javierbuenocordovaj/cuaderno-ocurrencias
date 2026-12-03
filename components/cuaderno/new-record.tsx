"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authenticatedRequest, useSession } from "@/components/auth/session-provider";
import { useOperationalAccess } from "@/components/auth/operational-access";
import { OperationalFailure, writableShift, type RegistrationType } from "@/lib/auth/types";
import { Icon } from "@/components/ui/icon";

export function NewRecord() {
  const { account, token, dataRevision, operate, operationBusy, refresh } = useSession();
  const { writable, now } = useOperationalAccess();
  const form = useRef<HTMLFormElement>(null), router = useRouter();
  const [category, setCategory] = useState<"actividad" | "incidencia">("actividad"), [type, setType] = useState("");
  const [catalog, setCatalog] = useState<{ key: string; types?: RegistrationType[]; error?: string } | null>(null);
  const [saved, setSaved] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState<string | null>(null);
  const catalogKey = `${token}:${dataRevision}`;
  useEffect(() => {
    if (!token || account?.profile.rol !== "operador" || account.shift_state !== "active") return;
    const controller = new AbortController();
    void authenticatedRequest<RegistrationType[]>(token, "/api/cuaderno/catalogo", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then((types) => { if (!controller.signal.aborted) setCatalog({ key: catalogKey, types }); })
      .catch(() => { if (!controller.signal.aborted) setCatalog({ key: catalogKey, error: "No se pudo recuperar el catálogo activo. Actualiza la información para reintentar." }); });
    return () => controller.abort();
  }, [token, catalogKey, account?.profile.rol, account?.shift_state]);
  if (!account) return null;
  if (account.profile.rol !== "operador") return <section className="card empty-state" role="alert"><Icon name="shield" size={32}/><h1>Acceso no autorizado</h1><p>Tu perfil es de consulta y no puede registrar actividades operativas.</p></section>;
  const current = catalog?.key === catalogKey ? catalog : null;
  const options = current?.types?.filter((item) => item.category === category) ?? [];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null);
    if (!writableShift(account) || !account?.shift_session || uncertain) { setError("Necesitas un turno propio vigente. Verifica la información antes de registrar."); return; }
    const values = new FormData(event.currentTarget);
    const location = String(values.get("location") ?? "").trim(), description = String(values.get("description") ?? "").trim(), reason = String(values.get("reason") ?? "").trim();
    if (!location || !description || !reason || !options.some((item) => item.id === type)) { setError("Completa ubicación, descripción, motivo y un tipo válido del catálogo."); return; }
    try {
      await operate<string>({ action: "register", session: account.shift_session.id, type, location, description, reason,
        severity: category === "incidencia" ? String(values.get("severity") ?? "") : null });
      setSaved(true);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo registrar la ocurrencia."); setUncertain(failure instanceof OperationalFailure && failure.uncertain); }
  }
  function another() { form.current?.reset(); setCategory("actividad"); setType(""); setSaved(false); setError(null); setUncertain(false); }
  return <><div className="page-heading"><div><span className="eyebrow">OPERACIÓN DIARIA</span><h1>Nuevo registro</h1><p>Registra una actividad o incidencia del turno autorizado.</p></div></div>
    <section className="card operation-context"><div><span>Operador</span><strong>{account.profile.nombre_completo}</strong></div><div><span>Zona</span><strong>{account.assignment?.zona_nombre ?? "Sin asignación vigente"}</strong></div><div><span>Turno</span><strong>{account.assignment?.turno_nombre ?? "Sin turno activo"}</strong></div></section>
    {saved ? <section className="card empty-state operation-success" role="status"><Icon name="check" size={34}/><h2>Ocurrencia registrada</h2><p>Se guardó como pendiente. El responsable, la zona y la fecha fueron determinados por el servidor.</p><div className="button-row"><Link href="/cuaderno" className="button secondary">Volver al cuaderno</Link><button className="button primary" onClick={another} disabled={!writable || operationBusy}>Registrar otra ocurrencia</button></div></section>
      : !writableShift(account, now) ? <section className="card empty-state"><Icon name="clock" size={30}/><h2>No tienes un turno vigente iniciado</h2><p>Consulta o inicia tu turno desde el resumen superior. No puedes registrar con una sesión vencida, finalizada o cerrada administrativamente.</p><Link href="/cuaderno" className="button secondary">Volver al cuaderno</Link></section>
      : <section className="card operational-form-card"><h2>Información de la ocurrencia</h2><p className="muted">Los campos son obligatorios. No se pueden cambiar el operador, la zona ni la fecha.</p>
        {!current && <p role="status" className="notice">Cargando tipos vigentes…</p>}{current?.error && <div className="notice error" role="alert">{current.error}<button className="button secondary" type="button" onClick={refresh}>Actualizar</button></div>}
        <form ref={form} onSubmit={submit} onInvalid={(event) => (event.target as HTMLInputElement).setCustomValidity("Completa este campo con un valor válido.")}
          onInput={(event) => (event.target as HTMLInputElement).setCustomValidity("")}><fieldset disabled={operationBusy || uncertain || !current?.types?.length}>
          <div className="operation-grid"><label>Categoría<select value={category} onChange={(event) => { setCategory(event.target.value as "actividad" | "incidencia"); setType(""); }}><option value="actividad">Actividad operativa</option><option value="incidencia">Incidencia operativa</option></select></label>
          <label>Tipo de ocurrencia<select value={type} required onChange={(event) => setType(event.target.value)}><option value="">Selecciona un tipo</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="operation-wide">Ubicación<input name="location" required maxLength={300} placeholder="Describe la ubicación en tu zona"/></label>
          <label className="operation-wide">Descripción<textarea name="description" required maxLength={4000} rows={4} placeholder="Describe lo sucedido o la actividad realizada"/></label>
          <label className="operation-wide">Motivo<textarea name="reason" required maxLength={4000} rows={3} placeholder="Indica el motivo del registro"/></label>
          {category === "incidencia" && <label>Severidad<select name="severity" required defaultValue=""><option value="">Selecciona severidad</option><option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option></select></label>}</div>
          {current?.types && !options.length && <p className="notice warning">No hay tipos activos para esta categoría.</p>}
        </fieldset><div className="operation-buttons"><button type="submit" className="button primary" disabled={operationBusy || uncertain || !writable || !options.length}>{operationBusy ? "Guardando…" : "Registrar"}</button><button type="button" className="button secondary" disabled={operationBusy} onClick={() => router.push("/cuaderno")}>Cancelar</button></div>
        {error && <p className="notice error" role="alert">{error}</p>}{uncertain && <p className="notice warning">No vuelvas a enviar este formulario sin comprobar primero el historial. <Link href="/cuaderno">Ir al cuaderno</Link></p>}</form>
      </section>}
  </>;
}
