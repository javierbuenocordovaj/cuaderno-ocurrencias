"use client";
import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";

// Only the dashboard/report module remains outside the implemented workflow.
export function PendingModule() {
  const { account } = useSession();
  if (!account) return null;
  return <><div className="page-heading"><div><span className="eyebrow">INFORMACIÓN OPERATIVA</span><h1>Reportes</h1><p>Una visión clara de la información registrada.</p></div></div>
    <section className="card empty-state module-placeholder"><span className="section-icon"><Icon name="chart" size={30}/></span><span className="badge neutral">Pendiente de implementación</span><h2>Los reportes se incorporarán en la siguiente etapa</h2><p>Esta ruta está preparada para consultas, estadísticas y reportes. No se muestran cifras de ejemplo ni resultados simulados.</p></section>
  </>;
}
