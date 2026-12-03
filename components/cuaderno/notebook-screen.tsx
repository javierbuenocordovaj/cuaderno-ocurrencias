"use client";
import { useSession } from "@/components/auth/session-provider";
import { ShiftSummary } from "@/components/cuaderno/shift-summary";
import { Icon } from "@/components/ui/icon";
import { formatDate } from "@/lib/auth/types";

export function NotebookScreen() {
  const { account, refresh } = useSession();
  if (!account) return null;
  const operator = account.profile.rol === "operador";
  return <><div className="page-heading"><div><span className="eyebrow">OPERACIÓN DIARIA</span><h1>Cuaderno digital</h1><p>La información de tu jornada, organizada en un solo lugar.</p></div><button onClick={refresh} className="button secondary"><Icon name="refresh" size={17}/>Actualizar</button></div>
    {operator ? <><ShiftSummary/><section className="card pending-card"><div className="card-heading"><div><h2>Pendientes de tu zona</h2><p>Registros pendientes recuperados al iniciar tu turno.</p></div>{account.shift_state === "active" && <span className="count-badge">{account.pending.length}</span>}</div>
      {account.shift_state !== "active" ? <div className="empty-state"><Icon name="book" size={30}/><h3>Primero, registra tu ingreso</h3><p>Los pendientes de tu zona estarán disponibles al iniciar un turno autorizado.</p></div>
        : !account.pending.length ? <div className="empty-state"><Icon name="check" size={30}/><h3>No hay pendientes en tu zona</h3><p>La consulta actual no encontró registros pendientes.</p></div>
        : <div className="table-scroll"><table><caption className="sr-only">Registros pendientes de la zona del turno iniciado</caption><thead><tr><th>Registro</th><th>Categoría</th><th>Severidad</th><th>Fecha de registro</th><th>Estado</th></tr></thead><tbody>{account.pending.map((record) => <tr key={record.id}><td><strong>{record.descripcion}</strong><small>{record.ubicacion}</small></td><td>{record.categoria === "incidencia" ? "Incidencia" : "Actividad"}</td><td>{record.severidad ? <span className={`severity ${record.severidad}`}>{record.severidad}</span> : "—"}</td><td className="nowrap">{formatDate(record.fecha_creacion)}</td><td><span className="badge pending">Pendiente</span></td></tr>)}</tbody></table></div>}
    </section></> : <section className="card empty-state"><Icon name="book" size={34}/><h2>Consulta del cuaderno</h2><p>Tu perfil tiene acceso de consulta a todas las zonas y no necesita iniciar turno.</p><span className="badge neutral">Historial y filtros · Pendiente de implementación</span></section>}
    <div className="scope-note"><Icon name="shield" size={17}/><span>El historial completo y los filtros se incorporarán en una próxima etapa. No se muestran datos simulados.</span></div>
  </>;
}
