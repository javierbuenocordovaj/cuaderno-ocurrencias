"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSessionSupabaseClient } from "@/lib/supabase/client";
import { requestMessage, type Account } from "@/lib/auth/types";

export async function authenticatedRequest<T>(token: string, url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try { response = await fetch(url, { ...options, headers, cache: "no-store" }); }
  catch { throw new Error("No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentar."); }
  if (!response.ok) throw new Error(requestMessage(response.status));
  let body: { data?: T };
  try { body = await response.json(); }
  catch { throw new Error("No se pudo leer la respuesta del servidor. Actualiza la información."); }
  if (!body || !("data" in body)) throw new Error("La respuesta del servidor está incompleta. Actualiza la información.");
  return body.data as T;
}

type SessionContext = {
  status: "loading" | "anonymous" | "authenticated" | "error";
  account: Account | null; token: string | null; error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>; refresh: () => void;
};
const Context = createContext<SessionContext | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useRef<SupabaseClient | null>(null);
  const [auth, setAuth] = useState<{ ready: boolean; session: Session | null }>({ ready: false, session: null });
  const [snapshot, setSnapshot] = useState<{ token: string; account: Account | null; error: string | null } | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    const receive = (session: Session | null) => {
      if (live) setAuth((previous) => previous.ready && previous.session?.access_token === session?.access_token
        ? previous : { ready: true, session });
    };
    void (async () => {
      try {
        const sdk = getSessionSupabaseClient(); client.current = sdk;
        let eventReceived = false;
        const { data } = sdk.auth.onAuthStateChange((_event, session) => { eventReceived = true; receive(session); });
        unsubscribe = () => data.subscription.unsubscribe();
        const result = await sdk.auth.getSession();
        // An older hydration result must not overwrite a newer Auth event.
        if (!eventReceived) {
          if (result.error) throw result.error;
          receive(result.data.session);
        }
      } catch {
        if (live) { setSetupError("No se pudo preparar la sesión. Revisa la conexión y la configuración de Supabase."); receive(null); }
      }
    })();
    return () => { live = false; unsubscribe?.(); };
  }, []);
  const token = auth.session?.access_token ?? null;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void authenticatedRequest<Account>(token, "/api/cuenta", { signal: controller.signal })
      .then((account) => { if (!controller.signal.aborted) setSnapshot({ token, account, error: null }); })
      .catch((error) => {
        if (!controller.signal.aborted) setSnapshot({ token, account: null,
          error: error instanceof Error && error.message !== "Failed to fetch" ? error.message : "No se pudo recuperar tu perfil. Comprueba la conexión y vuelve a intentar." });
      });
    return () => controller.abort();
  }, [token, revision]);
  const signIn = useCallback(async (email: string, password: string) => {
    if (!client.current) return "La conexión no está preparada. Recarga la página para volver a intentar.";
    try {
      const { error } = await client.current.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return error.code === "invalid_credentials" ? "Correo o contraseña incorrectos."
        : error.status === 429 ? "Demasiados intentos. Espera un momento y vuelve a intentar."
        : "No se pudo iniciar sesión. Revisa tus datos y tu conexión.";
      return null;
    } catch { return "No se pudo iniciar sesión. Comprueba la conexión e inténtalo nuevamente."; }
  }, []);
  const signOut = useCallback(async () => {
    const { error } = await getSessionSupabaseClient().auth.signOut({ scope: "local" });
    if (error) throw new Error("No se pudo cerrar sesión. Comprueba la conexión y vuelve a intentar.");
    setAuth({ ready: true, session: null }); setSnapshot(null);
  }, []);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const current = snapshot?.token === token ? snapshot : null;
  const status = !auth.ready ? "loading" : setupError ? "error" : !token ? "anonymous"
    : current?.error ? "error" : current?.account ? "authenticated" : "loading";
  return <Context.Provider value={{ status, token, account: current?.account ?? null,
    error: setupError ?? current?.error ?? null, signIn, signOut, refresh }}>{children}</Context.Provider>;
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error("SessionProvider required.");
  return value;
}
