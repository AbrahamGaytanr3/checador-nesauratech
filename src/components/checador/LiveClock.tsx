"use client";

import { useCallback, useSyncExternalStore } from "react";
import { formatDateLong } from "@/lib/attendance/format";

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
}
/** Diferencia servidor − dispositivo, calculada una sola vez por cada `serverNow` (solo en el cliente). */
const offsets = new Map<string, number>();
function offsetFor(serverNow: string): number {
  let offset = offsets.get(serverNow);
  if (offset === undefined) {
    offset = Date.parse(serverNow) - Date.now();
    offsets.clear();
    offsets.set(serverNow, offset);
  }
  return offset;
}
const getServerSecond = () => null; // en el servidor no se muestra hora (evita desajustes de hidratación)

/**
 * Reloj con la hora del servidor en la zona de la sucursal (RN-05).
 * `serverNow` viene de fn_my_attendance_state; la diferencia con el reloj del dispositivo
 * se calcula una vez al cargar y se aplica en cada segundo, así un celular con la hora
 * mal configurada muestra la hora correcta. Es solo informativa: la hora oficial del
 * registro la pone el servidor al guardar.
 */
export function LiveClock({ serverNow, timeZone }: { serverNow: string; timeZone: string }) {
  const getSecond = useCallback(
    () => Math.floor((Date.now() + offsetFor(serverNow)) / 1000),
    [serverNow],
  );
  const second = useSyncExternalStore(subscribe, getSecond, getServerSecond);
  const now = second === null ? null : new Date(second * 1000);
  const time = now
    ? new Intl.DateTimeFormat("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        timeZone,
      }).format(now)
    : null;
  return (
    <div className="text-center">
      <p className="text-5xl font-bold tracking-tight text-white tabular-nums" suppressHydrationWarning>
        <span className="sr-only">Hora de tu sucursal: </span>
        {time ?? "--:--:--"}
      </p>
      <p className="mt-1 text-blue-100 first-letter:uppercase" suppressHydrationWarning>
        {now ? formatDateLong(now, timeZone) : " "}
      </p>
    </div>
  );
}
