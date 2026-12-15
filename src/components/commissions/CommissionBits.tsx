import { Badge, type Tone } from "@/components/ui";
import { formatDateKey } from "@/lib/reports/tables";

export type CommissionPhase = "scheduled" | "in_progress" | "finished" | "cancelled";

export const PHASE_LABELS: Record<CommissionPhase, string> = {
  scheduled: "Programada",
  in_progress: "En curso",
  finished: "Terminada",
  cancelled: "Cancelada",
};
const PHASE_TONES: Record<CommissionPhase, Tone> = {
  scheduled: "info",
  in_progress: "success",
  finished: "neutral",
  cancelled: "danger",
};

/** Fase según el estado guardado y las fechas, comparadas con el día de hoy en la zona de la comisión. */
export function commissionPhase(
  c: { status: string; starts_on: string; ends_on: string },
  today: string,
): CommissionPhase {
  if (c.status === "cancelled") return "cancelled";
  if (today < c.starts_on) return "scheduled";
  if (today > c.ends_on) return "finished";
  return "in_progress";
}

export function CommissionPhaseBadge({ phase }: { phase: CommissionPhase }) {
  return <Badge tone={PHASE_TONES[phase]}>{PHASE_LABELS[phase]}</Badge>;
}

/** "10/12/2026" o "10/12/2026 al 14/12/2026". */
export function rangeText(start: string, end: string): string {
  return start === end ? formatDateKey(start) : `${formatDateKey(start)} al ${formatDateKey(end)}`;
}

/** Enlace que abre la app de mapas del celular (Google Maps) en el punto exacto del destino. */
export function mapUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Mensaje listo para compartir por WhatsApp (el enlace al mapa es solo de consulta). */
export function shareMessage(c: {
  employeeName: string;
  destinationName: string;
  startsOn: string;
  endsOn: string;
  lat: number;
  lng: number;
  appUrl: string;
}): string {
  const map = mapUrl(c.lat, c.lng);
  return [
    `Comisión de ${c.employeeName}`,
    `Destino: ${c.destinationName}`,
    `Fechas: ${rangeText(c.startsOn, c.endsOn)}`,
    `Mapa: ${map}`,
    `Registra tu asistencia estando en el destino: ${c.appUrl}/inicio`,
  ].join("\n");
}
