import { localDateKey, startOfLocalDay } from "@/lib/attendance/format";

/**
 * Convierte "AAAA-MM-DDTHH:MM" (hora local de la sucursal) al instante UTC.
 * Se usa para registros manuales: el administrador escribe la hora tal como
 * la ve en la sucursal, y el servidor guarda el instante exacto (RN-05).
 */
export function localDateTimeToUtc(local: string, timeZone: string): Date {
  const [datePart, timePart] = local.split("T") as [string, string];
  const [h, m] = timePart.split(":").map(Number) as [number, number];
  const midnight = startOfLocalDay(datePart, timeZone);
  const guess = new Date(midnight.getTime() + (h * 60 + m) * 60_000);
  // Si entre medianoche y esa hora hubo cambio de horario, corrige con la hora local real.
  const shown = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(guess);
  const [sh, sm] = shown.split(":").map(Number) as [number, number];
  const drift = sh * 60 + sm - (h * 60 + m);
  const fixed = drift === 0 ? guess : new Date(guess.getTime() - drift * 60_000);
  return fixed;
}

/** "AAAA-MM-DDTHH:MM" local de un instante, para precargar un <input type="datetime-local">. */
export function toLocalInputValue(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function todayKey(timeZone: string, now: Date = new Date()): string {
  return localDateKey(now, timeZone);
}

/** "08:00" desde "08:00:00". */
export function hhmm(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : "—";
}
