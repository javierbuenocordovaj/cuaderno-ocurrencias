"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";
import { roleLabels } from "@/lib/auth/types";
import { ShiftSummary } from "@/components/cuaderno/shift-summary";

export function Workspace({ children }: { children: ReactNode }) {
  const { status, account, error, signOut, refresh, notice, operationBusy } = useSession();
  const path = usePathname(), router = useRouter();
  const [exitError, setExitError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (status === "anonymous") router.replace("/login"); }, [status, router]);
  async function logout() {
    setLeaving(true); setExitError(null);
    try { await signOut(); router.replace("/login"); }
    catch { setExitError("No se pudo cerrar sesión. Comprueba la conexión y vuelve a intentar."); }
    finally { setLeaving(false); }
  }
  if (status === "error") return <main className="session-gate"><span className="section-icon"><Icon name="shield" size={28}/></span>
    <h1>No se pudo verificar tu acceso</h1><p role="alert">{error}</p><div className="button-row"><button className="button primary" onClick={refresh}>Reintentar</button><button className="button secondary" onClick={logout} disabled={leaving || operationBusy}>Cerrar sesión</button></div>{exitError && <p role="alert">{exitError}</p>}<Link href="/login">Volver al inicio de sesión</Link></main>;
  if (status !== "authenticated" || !account) return <main className="session-gate" role="status"><Icon name="water" size={36}/><p>Verificando tu sesión…</p></main>;
  const profile = account.profile;
  const navigation = [{ href: "/reportes", label: "Reportes", icon: "chart" as const },
    { href: "/cuaderno", label: "Cuaderno digital", icon: "book" as const },
    ...(profile.rol === "operador" ? [{ href: "/nuevo-registro", label: "Nuevo registro", icon: "plus" as const }] : [])];
  return <div className="workspace"><a href="#contenido" className="skip-link">Saltar al contenido</a>
    <header className="topbar"><div><div className="system-name">Cuaderno Digital de Ocurrencias</div><span className="topbar-subtitle">Área de Distribución de Agua Potable</span></div>
      <div className="user-menu"><span className="avatar" aria-hidden="true">{profile.nombre_completo.slice(0, 1).toUpperCase()}</span><div><strong>{profile.nombre_completo}</strong><small>{roleLabels[profile.rol]}{profile.codigo_trabajador ? ` · ${profile.codigo_trabajador}` : ""}</small></div><button className="logout-button" onClick={logout} disabled={leaving || operationBusy} aria-label="Cerrar sesión" title="Cerrar sesión"><Icon name="logout"/></button></div>
    </header>
    <aside className="sidebar"><Link className="workspace-brand" href="/cuaderno"><span className="brand-mark"><Icon name="water" size={25}/></span><span>Cuaderno Digital<small>DE OCURRENCIAS</small></span></Link>
      <div className="navigation-label">ESPACIO DE TRABAJO</div><nav aria-label="Menú principal">{navigation.map((item) => <Link key={item.href} href={item.href} className={`nav-link ${path === item.href ? "selected" : ""}`} aria-current={path === item.href ? "page" : undefined}><Icon name={item.icon}/>{item.label}</Link>)}</nav>
      <div className="sidebar-foot"><Icon name="shield"/><div>Información protegida<small>Prototipo académico</small></div></div>
    </aside>
    <div className="workspace-main"><main id="contenido" className="page-content" tabIndex={-1}>{exitError && <div role="alert" className="notice error">{exitError}</div>}
      {notice && <div className={`notice operation-notice ${notice.warning ? "warning" : "positive"}`} role={notice.warning ? "alert" : "status"}>{notice.message}</div>}
      {profile.rol === "operador" && <ShiftSummary compact/>}{children}
    </main><footer className="workspace-footer">Registro operativo centralizado <span>Zona horaria: America/Lima</span></footer></div>
  </div>;
}
