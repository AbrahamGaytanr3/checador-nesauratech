import { z } from "zod";
import { addDays, startOfLocalDay, startOfWeek } from "./format";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const historyFiltersSchema = z.object({
  periodo: z.enum(["semana", "mes", "rango"]).catch("semana"),
  desde: dateKey.optional().catch(undefined),
  hasta: dateKey.optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type HistoryFilters = z.infer<typeof historyFiltersSchema>;

export const HISTORY_PAGE_SIZE = 40;
export const MAX_RANGE_DAYS = 92;

/**
 * Intervalo [desde, hasta) en UTC para el periodo pedido, calculado en la zona de la sucursal.
 * `today` es la fecha local del servidor (de fn_my_attendance_state).
 */
export function historyRange(
  f: HistoryFilters,
  today: string,
  timeZone: string,
): { from: Date; to: Date; fromKey: string; toKey: string; error?: string } {
  let fromKey: string;
  let toKey: string; // inclusivo
  let error: string | undefined;
  if (f.periodo === "mes") {
    fromKey = `${today.slice(0, 7)}-01`;
    toKey = today;
  } else if (f.periodo === "rango" && f.desde && f.hasta) {
    fromKey = f.desde;
    toKey = f.hasta;
    if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey];
    if (addDays(fromKey, MAX_RANGE_DAYS) < toKey) {
      error = `El rango máximo es de ${MAX_RANGE_DAYS} días; se muestran los primeros ${MAX_RANGE_DAYS}.`;
      toKey = addDays(fromKey, MAX_RANGE_DAYS - 1);
    }
  } else {
    if (f.periodo === "rango") error = "Elige fecha de inicio y de fin. Se muestra esta semana.";
    fromKey = startOfWeek(today);
    toKey = today;
  }
  return {
    from: startOfLocalDay(fromKey, timeZone),
    to: startOfLocalDay(addDays(toKey, 1), timeZone),
    fromKey,
    toKey,
    error,
  };
}

export function historyHref(f: HistoryFilters, pagina: number): string {
  const p = new URLSearchParams({ periodo: f.periodo });
  if (f.periodo === "rango") {
    if (f.desde) p.set("desde", f.desde);
    if (f.hasta) p.set("hasta", f.hasta);
  }
  if (pagina > 1) p.set("pagina", String(pagina));
  return `/historial?${p.toString()}`;
}
