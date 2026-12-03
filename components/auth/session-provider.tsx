"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSessionSupabaseClient } from "@/lib/supabase/client";
import { requestMessage, formatDate, deriveShiftState, OperationalFailure, type Account, type OperationalCommand, type OperationNotice } from "@/lib/auth/types";

export async function authenticatedRequest<T>(token: string, url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try { response = await fetch(url, { ...options, headers, cache: "no-store" }); }
  catch { throw new Error("No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentar."); }
  if (!response.ok) throw Object.assign(new Error(requestMessage(response.status)), { status: response.status });
  let body: { data?: T };
  try { body = await response.json(); }
  catch { throw new Error("No se pudo leer la respuesta del servidor. Actualiza la información."); }
  if (!body || typeof body !== "object" || !("data" in body)) throw new Error("La respuesta del servidor está incompleta. Actualiza la información.");
  return body.data as T;
}

type SessionContext = {
  status: "loading" | "anonymous" | "authenticated" | "error";
  account: Account | null; token: string | null; error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>; refresh: () => void;
  dataRevision: number; operationBusy: boolean; notice: OperationNotice | null;
  operate: <T>(command: OperationalCommand) => Promise<T>;
};
const Context = createContext<SessionContext | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useRef<SupabaseClient | null>(null);
  const identity = useRef<{ token: string | null; userId: string | null }>({ token: null, userId: null });
  const accountGeneration = useRef(0), operationLock = useRef(false);
  const [auth, setAuth] = useState<{ ready: boolean; session: Session | null }>({ ready: false, session: null });
  const [snapshot, setSnapshot] = useState<{ token: string; account: Account | null; error: string | null } | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [dataRevision, setDataRevision] = useState(0), [operationBusy, setOperationBusy] = useState(false);
  const [operationNotice, setOperationNotice] = useState<{ owner: string; notice: OperationNotice } | null>(null);
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    const receive = (session: Session | null) => {
      if (!live) return;
      const nextToken = session?.access_token ?? null;
      if (identity.current.token !== nextToken) accountGeneration.current++;
      identity.current = { token: nextToken, userId: session?.user.id ?? null };
      setAuth((previous) => previous.ready && previous.session?.access_token === session?.access_token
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
    const controller = new AbortController(), generation = ++accountGeneration.current;
    const valid = () => !controller.signal.aborted && generation === accountGeneration.current && identity.current.token === token;
    void authenticatedRequest<Account>(token, "/api/cuenta", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then((account) => { if (valid()) setSnapshot({ token, account, error: null }); })
      .catch((error) => {
        if (valid()) setSnapshot({ token, account: null,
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
    identity.current = { token: null, userId: null }; accountGeneration.current++;
    setAuth({ ready: true, session: null }); setSnapshot(null); setOperationNotice(null);
  }, []);
  const refresh = useCallback(() => { setRevision((value) => value + 1); setDataRevision((value) => value + 1); }, []);
  const current = snapshot?.token === token ? snapshot : null;
  const actor = current?.account?.profile.id;
  const operate = useCallback(async <T,>(command: OperationalCommand): Promise<T> => {
    if (!token || !actor || identity.current.token !== token) throw new OperationalFailure("Primero verifica tu sesión.", false);
    if (operationLock.current) throw new OperationalFailure("Hay una operación en curso. Espera a que termine.", false);
    operationLock.current = true; setOperationBusy(true); setOperationNotice(null);
    let result: T | undefined, failure: OperationalFailure | null = null;
    try {
      try {
        result = await authenticatedRequest<T>(token, "/api/cuaderno", {
          method: "POST", body: JSON.stringify(command), signal: AbortSignal.timeout(15000),
        });
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const start = result as { sesion?: { id?: unknown }; pendientes?: unknown };
        const valid = command.action === "close" ? typeof result === "string" && /^\d{4}-\d{2}-\d{2}T/.test(result) && Number.isFinite(Date.parse(result))
          : command.action === "start" ? !!(start && typeof start.sesion?.id === "string" && uuid.test(start.sesion.id) && Array.isArray(start.pendientes))
          : typeof result === "string" && uuid.test(result);
        if (!valid) throw new Error("No se recibió una confirmación válida.");
      } catch (error) {
        const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
        const uncertain = !status || status >= 500;
        const message = uncertain ? "No se pudo confirmar el resultado. Revisa el cuaderno antes de repetir la operación."
          : status === 409 ? "El turno o la ocurrencia ya cambió de estado. Actualiza la información."
          : error instanceof Error ? error.message : "No se pudo completar la operación.";
        failure = new OperationalFailure(message, uncertain);
      }
      // Reconcile with the latest token for the SAME verified person, never a new account.
      const active = identity.current;
      if (active.userId === actor && active.token) {
        const freshToken = active.token, generation = ++accountGeneration.current;
        setDataRevision((value) => value + 1);
        // A confirmed database exit disables the old session immediately, even if a
        // newer account refresh supersedes this request. Never invent a local exit.
        if (!failure && command.action === "close") setSnapshot((previous) => {
          const account = previous?.token === freshToken ? previous.account : null;
          if (!account || account.profile.id !== actor || account.shift_session?.id !== command.session) return previous;
          const session = { ...account.shift_session, salida: result as string };
          return { token: freshToken, error: null, account: { ...account, shift_session: session,
            shift_state: deriveShiftState(account.assignment, session, result as string) } };
        });
        if (failure) setOperationNotice({ owner: actor, notice: { message: failure.message, warning: true,
          recordId: command.action === "followup" ? command.record : undefined } });
        if (!failure) {
          const message = command.action === "register" ? "Ocurrencia registrada correctamente."
            : command.action === "followup" ? command.finalize ? "Ocurrencia finalizada correctamente." : "Seguimiento registrado correctamente."
            : command.action === "close" ? `Turno cerrado. Salida registrada: ${formatDate(result as string)}.` : "Ingreso registrado correctamente.";
          setOperationNotice({ owner: actor, notice: { message,
            recordId: command.action === "followup" ? command.record : command.action === "register" ? result as string : undefined } });
        }
        try {
          const account = await authenticatedRequest<Account>(freshToken, "/api/cuenta", { signal: AbortSignal.timeout(15000) });
          if (generation === accountGeneration.current && identity.current.token === freshToken) setSnapshot({ token: freshToken, account, error: null });
        } catch {
          if (generation === accountGeneration.current && identity.current.token === freshToken) setSnapshot({ token: freshToken, account: null,
            error: failure ? "No se pudo reconciliar el estado. Reintenta la consulta antes de volver a escribir."
              : "La operación fue confirmada, pero no se pudo actualizar la vista. Reintenta la consulta; no repitas el guardado." });
        }
      }
      if (failure) throw failure;
      return result as T;
    } finally { operationLock.current = false; setOperationBusy(false); }
  }, [token, actor]);
  const status = !auth.ready ? "loading" : setupError ? "error" : !token ? "anonymous"
    : current?.error ? "error" : current?.account ? "authenticated" : "loading";
  return <Context.Provider value={{ status, token, account: current?.account ?? null,
    error: setupError ?? current?.error ?? null, signIn, signOut, refresh, dataRevision, operationBusy, operate,
    notice: operationNotice && current?.account?.profile.id === operationNotice.owner ? operationNotice.notice : null }}>{children}</Context.Provider>;
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error("SessionProvider required.");
  return value;
}
