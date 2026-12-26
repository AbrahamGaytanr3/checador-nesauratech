import { z } from "zod";
import { toCsv, type ReportTable } from "@/lib/reports/tables";
import { INCIDENT_TYPE_LABELS, type IncidentType } from "@/lib/validation/ops";

/**
 * Documento que devuelve fn_jornada_export (formato registro-jornada/1.0).
 * Es la ÚNICA fuente de los cuatro formatos (JSON, CSV, Excel y PDF): así coinciden entre sí y con el hash.
 * Se valida al recibirlo: nunca se confía a ciegas en el JSON de la base.
 */
const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

const recordSchema = z.object({
  fecha: z.string(),
  centro_trabajo: nullableString,
  zona_horaria: nullableString,
  inicio_local: nullableString,
  descanso_inicio_local: nullableString,
  descanso_fin_local: nullableString,
  fin_local: nullableString,
  descansos_min: nullableNumber,
  min_trabajados: nullableNumber,
  min_ordinarios: nullableNumber,
  min_extra: nullableNumber,
  min_retardo: nullableNumber,
  estado: nullableString,
  modalidad: nullableString,
  metodo: nullableString,
  origen: nullableString,
  incidencias: z.array(z.string()),
  correcciones: nullableNumber,
});

const workerSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  curp: nullableString,
  puesto: nullableString,
  totales: z.object({
    dias: z.number(),
    min_trabajados: z.number(),
    min_ordinarios: z.number(),
    min_extra: z.number(),
    retardos: z.number(),
  }),
  registros: z.array(recordSchema),
});

export const exportDocSchema = z.object({
  formato: z.string(),
  generado_en: z.string(),
  periodo: z.object({ desde: z.string(), hasta: z.string() }),
  empleador: z.object({
    nombre_comercial: nullableString,
    razon_social: nullableString,
    rfc: nullableString,
    registro_patronal: nullableString,
  }),
  trabajadores: z.array(workerSchema),
  advertencias: z.array(z.string()),
  integridad: z.object({ algoritmo: z.string(), hash: z.string() }),
});
export type ExportDoc = z.infer<typeof exportDocSchema>;
export type ExportWorker = ExportDoc["trabajadores"][number];

export const MODALITY_LABELS: Record<string, string> = {
  onsite: "Presencial",
  remote: "Teletrabajo",
  hybrid: "Híbrido",
  // Valores que devuelve fn_jornada_report.
  presencial: "Presencial",
  teletrabajo: "Teletrabajo",
  comision: "Comisión",
};
export const ORIGIN_LABELS: Record<string, string> = {
  online: "En línea",
  offline_sync: "Sin conexión (sincronizado)",
  alternative: "Alterno",
  manual: "Manual",
};
const STATE_LABELS: Record<string, string> = {
  working: "Trabajando",
  on_break: "En descanso",
  finished: "Terminada",
  complete: "Completa",
  incomplete: "Incompleta",
  open: "Abierta",
};

/** Códigos de incidencia de la base → texto legible (los desconocidos se muestran tal cual). */
export function incidentText(codes: string[]): string {
  return codes.map((c) => INCIDENT_TYPE_LABELS[c as IncidentType] ?? c).join(", ");
}

/** "2026-12-21T08:02:11" → "08:02". */
export function hhmm(local: string | null): string {
  return local ? local.slice(11, 16) : "";
}
export function minutesText(min: number | null): string {
  if (min === null) return "";
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}
export function dateText(key: string): string {
  return key.split("-").reverse().join("/");
}

const HEADERS = [
  "Código",
  "Nombre",
  "CURP",
  "Puesto",
  "Fecha",
  "Centro de trabajo",
  "Entrada",
  "Inicio descanso",
  "Fin descanso",
  "Salida",
  "Descanso (min)",
  "Trabajado (min)",
  "Ordinarias (min)",
  "Extra (min)",
  "Retardo (min)",
  "Estado",
  "Modalidad",
  "Método",
  "Origen",
  "Incidencias",
  "Correcciones",
] as const;

const WIDTHS = [10, 26, 20, 20, 12, 20, 9, 9, 9, 9, 9, 9, 9, 9, 9, 14, 13, 10, 22, 22, 11];

const num = (n: number | null) => (n === null ? "" : String(n));

/** Una fila por trabajador y día, en el mismo orden que el JSON. */
export function flattenExport(doc: ExportDoc): ReportTable {
  const rows: string[][] = [];
  for (const w of doc.trabajadores) {
    for (const r of w.registros) {
      rows.push([
        w.codigo,
        w.nombre,
        w.curp ?? "",
        w.puesto ?? "",
        r.fecha,
        r.centro_trabajo ?? "",
        hhmm(r.inicio_local),
        hhmm(r.descanso_inicio_local),
        hhmm(r.descanso_fin_local),
        hhmm(r.fin_local),
        num(r.descansos_min),
        num(r.min_trabajados),
        num(r.min_ordinarios),
        num(r.min_extra),
        num(r.min_retardo),
        STATE_LABELS[r.estado ?? ""] ?? r.estado ?? "",
        MODALITY_LABELS[r.modalidad ?? ""] ?? r.modalidad ?? "",
        r.metodo ?? "",
        ORIGIN_LABELS[r.origen ?? ""] ?? r.origen ?? "",
        incidentText(r.incidencias),
        num(r.correcciones),
      ]);
    }
  }
  return {
    name: "Registro de jornada",
    columns: HEADERS.map((header, i) => ({
      header,
      width: WIDTHS[i] ?? 12,
      align: i >= 10 && i <= 14 ? ("right" as const) : ("left" as const),
    })),
    rows,
  };
}

/** Líneas informativas que van arriba del CSV, Excel y PDF. */
export function preambleLines(doc: ExportDoc): string[] {
  const e = doc.empleador;
  const lines = [
    `Registro electrónico de la jornada — ${e.razon_social ?? e.nombre_comercial ?? "Empresa"}`,
    `Razón social: ${e.razon_social ?? "(sin capturar)"} · RFC: ${e.rfc ?? "(sin capturar)"} · Registro patronal: ${e.registro_patronal ?? "(sin capturar)"}`,
    `Periodo: ${dateText(doc.periodo.desde)} al ${dateText(doc.periodo.hasta)} · Generado: ${doc.generado_en}`,
    `Integridad (${doc.integridad.algoritmo}): ${doc.integridad.hash}`,
  ];
  for (const a of doc.advertencias) lines.push(`AVISO: ${a}`);
  return lines;
}

export function exportToCsv(doc: ExportDoc): string {
  return toCsv(flattenExport(doc), preambleLines(doc).map((l) => [l]));
}
