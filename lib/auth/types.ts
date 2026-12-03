export type Profile = {
  id: string;
  nombre_completo: string;
  rol: "operador" | "tecnico" | "supervisor";
  codigo_trabajador: string | null;
};
export type Assignment = {
  id: string; zona_id: string; turno_id: string; inicio: string; fin: string;
  zona_nombre: string; turno_nombre: string;
};
export type ShiftSession = {
  id: string; asignacion_id: string; ingreso: string; zona_id?: string;
  salida: string | null; cierre_administrativo: string | null;
  fin_programado?: string; zona_nombre?: string; turno_nombre?: string;
};
export type PendingRecord = {
  id: string; descripcion: string; ubicacion: string; categoria: string;
  severidad: string | null; fecha_creacion: string; estado: string; sesion_id: string | null;
};
export type ShiftState = "not_required" | "missing" | "ambiguous" | "ready" | "active" | "expired" | "closed";
export type Account = {
  profile: Profile; server_time: string; assignment: Assignment | null;
  shift_session: ShiftSession | null; shift_state: ShiftState; pending: PendingRecord[];
};
// Informational display only. PostgreSQL, not this function, authorizes every write.
export function deriveShiftState(
  assignment: Pick<Assignment, "id" | "fin"> | null,
  session: Pick<ShiftSession, "asignacion_id" | "salida" | "cierre_administrativo"> | null,
  now: string,
): ShiftState {
  if (!assignment || Date.parse(assignment.fin) <= Date.parse(now)) {
    return session && !session.salida && !session.cierre_administrativo ? "expired" : "missing";
  }
  if (!session || session.asignacion_id !== assignment.id) return "ready";
  return session.salida || session.cierre_administrativo ? "closed" : "active";
}
export const roleLabels: Record<Profile["rol"], string> = {
  operador: "Operador", tecnico: "Técnico", supervisor: "Supervisor",
};
export function formatDate(value: string, timeOnly = false) {
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima",
    ...(timeOnly ? {} : { day: "2-digit", month: "short", year: "numeric" }),
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(value));
}
export function requestMessage(status: number) {
  if (status === 401) return "Tu sesión ha vencido. Vuelve a iniciar sesión.";
  if (status === 403) return "Tu perfil no está habilitado o no tiene permiso para esta operación.";
  if (status === 409) return "El turno ya fue iniciado o cambió de estado. Actualiza la información.";
  if (status === 400) return "No fue posible completar la solicitud. Revisa los datos.";
  return "El servicio no está disponible en este momento. Inténtalo nuevamente.";
}

export type OperationalCommand =
  | { action: "start" }
  | { action: "register"; session: string; type: string; location: string; description: string; reason: string; severity: string | null }
  | { action: "followup"; session: string; record: string; description: string; finalize: boolean }
  | { action: "close"; session: string; finalize: string[] };
export type OperationNotice = { message: string; recordId?: string; warning?: boolean };
export type CurrentShiftReview = {
  sesion: (ShiftSession & { zona_id: string; operador_id: string }) | null;
  registros: PendingRecord[];
};
export type RegistrationType = { id: string; name: string; category: "actividad" | "incidencia" };
// Display/interaction guard only. The RPC remains authoritative for identity and time.
export function writableShift(account: Account | null, now = Date.now()) {
  const assignment = account?.assignment, session = account?.shift_session;
  return !!(account?.profile.rol === "operador" && account.shift_state === "active" && assignment && session
    && assignment.id === session.asignacion_id && assignment.zona_id === session.zona_id
    && !session.salida && !session.cierre_administrativo
    && Date.parse(assignment.inicio) <= now && now < Date.parse(assignment.fin));
}

export class OperationalFailure extends Error {
  uncertain: boolean;
  constructor(message: string, uncertain: boolean) {
    super(message); this.name = "OperationalFailure"; this.uncertain = uncertain;
  }
}
