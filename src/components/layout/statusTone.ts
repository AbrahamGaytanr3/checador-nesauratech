import type { Tone } from "@/components/ui";

const map: Record<string, Tone> = {
  Trabajando: "success",
  "A tiempo": "success",
  Activo: "success",
  Activa: "success",
  Resuelta: "success",
  "En descanso": "info",
  Invitado: "info",
  "Salida registrada": "neutral",
  Baja: "neutral",
  Retardo: "warning",
  Abierta: "warning",
  "Sin registro": "danger",
};

export function statusTone(status: string): Tone {
  return map[status] ?? "neutral";
}
