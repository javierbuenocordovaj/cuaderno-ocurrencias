"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icon";

export function LoginScreen({ children }: { children: ReactNode }) {
  const { status, error, signIn } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { if (status === "authenticated") router.replace("/cuaderno"); }, [status, router]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(null); setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = await signIn(String(data.get("email") ?? ""), String(data.get("password") ?? ""));
    setMessage(result); setBusy(false);
    if (result) (form.elements.namedItem("password") as HTMLInputElement).value = "";
  }
  return <main className="login-layout">
    <section className="login-brand" aria-label="Acerca del sistema">
      <div className="brand-lockup"><span className="brand-mark"><Icon name="water" size={28}/></span><span>CUADERNO DIGITAL<span className="brand-kicker">DISTRIBUCIÓN DE AGUA</span></span></div>
      <div className="login-intro"><span className="eyebrow light">INFORMACIÓN OPERATIVA CENTRALIZADA</span>{children}
        <div className="login-rule"/><p className="login-description">El registro de cada turno, organizado y disponible para dar continuidad al trabajo de tu zona.</p>
        <div className="login-benefits"><span><Icon name="clock"/> Turnos autorizados</span><span><Icon name="book"/> Historial trazable</span></div>
      </div>
      <div className="login-brand-foot"><span className="status-dot"/> Prototipo académico · Acceso autorizado</div>
    </section>
    <section className="login-form-area"><div className="login-form-card">
      <span className="section-icon"><Icon name="shield" size={25}/></span>
      <h2>Bienvenido de nuevo</h2><p className="muted">Ingresa con tu cuenta para acceder al cuaderno digital.</p>
      <form onSubmit={submit} className="login-form">
        <label htmlFor="email">Correo electrónico</label>
        <input id="email" name="email" type="email" autoComplete="username" placeholder="tu.correo@ejemplo.com" required maxLength={254} disabled={busy}
          onInvalid={(event) => event.currentTarget.setCustomValidity(event.currentTarget.validity.valueMissing ? "Ingresa tu correo electrónico." : "Ingresa un correo electrónico válido.")}
          onInput={(event) => event.currentTarget.setCustomValidity("")}/>
        <label htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" placeholder="Ingresa tu contraseña" required disabled={busy}
          onInvalid={(event) => event.currentTarget.setCustomValidity("Ingresa tu contraseña.")}
          onInput={(event) => event.currentTarget.setCustomValidity("")}/>
        {(message || error) && <div className="notice error" role="alert">{message || error}</div>}
        <button type="submit" className="button primary full" disabled={busy || status === "loading" || status === "authenticated"}>
          {busy ? "Ingresando…" : status === "loading" ? "Verificando sesión…" : "Iniciar sesión"}<Icon name="arrow" size={18}/>
        </button>
      </form>
      <div className="login-help"><Icon name="shield" size={17}/><span>Usa la cuenta asignada a tu rol. Si no tienes acceso, consulta al responsable de la demostración.</span></div>
      <p className="login-session-note">En una computadora compartida, recuerda cerrar sesión al terminar.</p>
    </div><footer className="login-footer">Cuaderno Digital de Ocurrencias <span>·</span> Área de Distribución de Agua Potable</footer></section>
  </main>;
}
