"use client";

import { useSyncExternalStore } from "react";

const TZ = process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE || "America/Mexico_City";

function format(now: Date) {
  const time = new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: TZ,
  }).format(now);
  const date = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TZ,
  }).format(now);
  return { time, date };
}

/**
 * Reloj en vivo. En la etapa 2 usa la hora del dispositivo y se marca como "referencial".
 * PENDIENTE (etapa 5A): sincronizar con `server_now` de fn_my_attendance_state y la zona de la sucursal.
 */
function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
}
const getSecond = () => Math.floor(Date.now() / 1000);
const getServerSecond = () => null; // en el servidor no se muestra hora (evita desajustes de hidratación)

export function LiveClock() {
  const second = useSyncExternalStore(subscribe, getSecond, getServerSecond);
  const value = second === null ? null : format(new Date(second * 1000));
  return (
    <div className="text-center">
      <p
        className="text-5xl font-bold tracking-tight text-white tabular-nums"
        suppressHydrationWarning
      >
        <span className="sr-only">Hora actual: </span>
        {value?.time ?? "--:--:--"}
      </p>
      <p className="mt-1 text-blue-100 first-letter:uppercase">{value?.date ?? " "}</p>
      <p className="mt-1 text-xs text-blue-50">Hora referencial del dispositivo</p>
    </div>
  );
}
