"use client";
import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";
export function PendingModule({ module }: { module: "reports" | "register" }) {
  const { account } = useSession();
  if (!account) return null;
  const register = module === "register";
  if (register && account.profile.rol !== "operador") return <section className="card empty-state" role="alert"><Icon name="shield" size={34}/><h1>Acceso no autorizado</h1><p>Solo el operador puede registrar actividades durante un turno autorizado.</p></section>;
  return <><div className="page-heading"><div><span className="eyebrow">{register ? "OPERACIÓN DIARIA" : "INFORMACIÓN OPERATIVA"}</span><h1>{register ? "Nuevo registro" : "Reportes"}</h1><p>{register ? "Actividades e incidencias de tu zona." : "Una visión clara de la información registrada."}</p></div></div>
    <section className="card empty-state module-placeholder"><span className="section-icon"><Icon name={register ? "plus" : "chart"} size={30}/></span><span className="badge neutral">Pendiente de implementación</span><h2>{register ? "El formulario estará disponible próximamente" : "Los reportes se incorporarán en la siguiente etapa"}</h2><p>{register ? "Esta etapa permite autenticarte e iniciar tu turno. Todavía no se registran actividades desde la interfaz." : "Esta ruta está preparada para consultas, estadísticas y reportes. No se muestran cifras de ejemplo ni resultados simulados."}</p>{register && account.shift_state !== "active" && <div className="notice warning">Además, necesitas un turno vigente iniciado para registrar información.</div>}</section>
  </>;
}
