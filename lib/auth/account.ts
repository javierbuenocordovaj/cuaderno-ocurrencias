import "server-only";
import type { AuthenticatedContext } from "@/lib/cuaderno/auth";
import { deriveShiftState, type Account, type Assignment, type PendingRecord, type ShiftSession } from "@/lib/auth/types";

type ScheduledRow = Omit<Assignment, "zona_nombre" | "turno_nombre">;
export async function loadAccount(ctx: AuthenticatedContext): Promise<Account> {
  if (!ctx.profile.nombre_completo) throw new Error("Profile unavailable.");
  const now = new Date().toISOString();
  const base: Account = { profile: ctx.profile, server_time: now, assignment: null,
    shift_session: null, shift_state: "not_required", pending: [] };
  if (ctx.role !== "operador") return base;
  const { data: shifts, error: shiftError } = await ctx.client.from("turnos")
    .select("id,nombre").eq("vigente", true);
  if (shiftError || !shifts?.length) throw new Error("Shift catalog unavailable.");
  const [assignments, sessions, current] = await Promise.all([
    ctx.client.from("asignaciones_turno").select("id,zona_id,turno_id,inicio,fin")
      .eq("operador_id", ctx.userId).in("turno_id", shifts.map((shift) => shift.id))
      .lte("inicio", now).gt("fin", now).order("inicio").limit(2),
    ctx.client.from("sesiones_turno").select("id,asignacion_id,zona_id,ingreso,salida,cierre_administrativo")
      .eq("operador_id", ctx.userId).order("ingreso", { ascending: false }).limit(1).maybeSingle(),
    ctx.rpc("consultar_turno", {}),
  ]);
  if (assignments.error || sessions.error || current.error) throw new Error("Context unavailable.");
  const rows = (assignments.data ?? []) as ScheduledRow[];
  const normalize = (row: ScheduledRow): Assignment => ({ ...row,
    zona_nombre: ctx.zoneLabels[row.zona_id] || "Zona no disponible",
    turno_nombre: shifts.find((shift) => shift.id === row.turno_id)?.nombre ?? "Turno no disponible",
  });
  const assignment = rows.length === 1 ? normalize(rows[0]) : null;
  const session = sessions.data as ShiftSession | null;
  if (session) {
    let schedule = rows.find((row) => row.id === session.asignacion_id);
    if (!schedule) {
      const result = await ctx.client.from("asignaciones_turno").select("id,zona_id,turno_id,inicio,fin")
        .eq("id", session.asignacion_id).eq("operador_id", ctx.userId).maybeSingle();
      if (result.error) throw new Error("Session schedule unavailable.");
      schedule = result.data as ScheduledRow | undefined;
    }
    if (schedule) Object.assign(session, { fin_programado: schedule.fin,
      zona_nombre: normalize(schedule).zona_nombre, turno_nombre: normalize(schedule).turno_nombre });
  }
  const currentData = current.data as { sesion?: ShiftSession; registros?: PendingRecord[] } | null;
  const pending = currentData?.sesion && currentData.sesion.id === session?.id &&
    currentData.sesion.asignacion_id === assignment?.id && Array.isArray(currentData.registros)
    ? currentData.registros.filter((record) => record.estado === "pendiente") : [];
  return { ...base, assignment, shift_session: session, pending,
    shift_state: rows.length > 1 ? "ambiguous" : deriveShiftState(assignment, session, now) };
}
