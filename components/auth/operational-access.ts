"use client";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { writableShift } from "@/lib/auth/types";
export function useOperationalAccess() {
  const { account, operationBusy } = useSession();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const session = account?.shift_session;
  const open = !!(account?.profile.rol === "operador" && session && !session.salida && !session.cierre_administrativo);
  return { writable: writableShift(account, now) && !operationBusy, open,
    expired: !session?.fin_programado || Date.parse(session.fin_programado) <= now, now };
}
