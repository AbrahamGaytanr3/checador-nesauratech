import { describe, expect, it } from "vitest";
import { exportDocSchema, exportToCsv, flattenExport, type ExportDoc } from "@/lib/jornada/export";
import { buildJornadaPdf } from "@/lib/jornada/pdf";

function record(day: number, over: Partial<ExportDoc["trabajadores"][number]["registros"][number]> = {}) {
  const d = String(day).padStart(2, "0");
  return {
    fecha: `2026-12-${d}`,
    centro_trabajo: "Matriz",
    zona_horaria: "America/Mexico_City",
    inicio_local: `2026-12-${d}T08:02:11`,
    descanso_inicio_local: `2026-12-${d}T13:00:00`,
    descanso_fin_local: `2026-12-${d}T13:30:00`,
    fin_local: `2026-12-${d}T17:05:00`,
    descansos_min: 30,
    min_trabajados: 513,
    min_ordinarios: 480,
    min_extra: 33,
    min_retardo: 2,
    estado: "finished",
    modalidad: "onsite",
    metodo: "gps",
    origen: "online",
    incidencias: ["late", "otro_codigo"],
    correcciones: 0,
    ...over,
  };
}

function doc(daysPerWorker: number): ExportDoc {
  const worker = (code: string, name: string) => ({
    codigo: code,
    nombre: name,
    curp: "LOPA900101MGTPRN09",
    puesto: "Recepcionista",
    totales: { dias: daysPerWorker, min_trabajados: 513 * daysPerWorker, min_ordinarios: 480 * daysPerWorker, min_extra: 33 * daysPerWorker, retardos: daysPerWorker },
    registros: Array.from({ length: daysPerWorker }, (_, i) => record(i + 1, i % 2 ? { modalidad: "remote", origen: "alternative" } : {})),
  });
  return {
    formato: "registro-jornada/1.0",
    generado_en: "2026-12-22T17:00:00Z",
    periodo: { desde: "2026-12-01", hasta: "2026-12-31" },
    empleador: { nombre_comercial: "NesAura", razon_social: "NesAura Tech SA de CV", rfc: null, registro_patronal: null },
    trabajadores: [worker("E001", "Ana López Pérez"), worker("E002", "Niño Ñandú — “Prueba” (x)")],
    advertencias: ["Falta el RFC o el registro patronal de la empresa."],
    integridad: { algoritmo: "sha256", hash: "a".repeat(64) },
  };
}

describe("exportDocSchema", () => {
  it("acepta el documento de la función y rechaza uno incompleto", () => {
    expect(exportDocSchema.safeParse(doc(2)).success).toBe(true);
    expect(exportDocSchema.safeParse({ formato: "x" }).success).toBe(false);
  });
});

describe("CSV", () => {
  it("lleva encabezado de empresa, advertencias, columnas y una fila por día", () => {
    const csv = exportToCsv(doc(3));
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("NesAura Tech SA de CV");
    expect(csv).toContain("AVISO: Falta el RFC");
    expect(csv).toContain("Código,Nombre,CURP");
    expect(flattenExport(doc(3)).rows).toHaveLength(6);
  });
  it("traduce los códigos de incidencia y conserva los desconocidos", () => {
    const csv = exportToCsv(doc(1));
    expect(csv).toContain('"Retardo, otro_codigo"');
    expect(csv).not.toContain("late,");
  });
  it("neutraliza fórmulas en celdas", () => {
    const d = doc(1);
    d.trabajadores[0]!.nombre = "=SUMA(A1)";
    expect(exportToCsv(d)).toContain("'=SUMA(A1)");
  });
});

describe("PDF", () => {
  const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

  it("genera un PDF válido: cabecera, xref consistente y fin de archivo", () => {
    const s = text(buildJornadaPdf(doc(3)));
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
    const at = Number(/startxref\n(\d+)\n%%EOF/.exec(s)?.[1]);
    expect(s.slice(at, at + 4)).toBe("xref");
  });
  it("reparte muchos días en varias páginas y numera", () => {
    const s = text(buildJornadaPdf(doc(60)));
    const count = Number(/\/Count (\d+)/.exec(s)?.[1]);
    expect(count).toBeGreaterThan(2);
    expect(s).toContain(`Página ${count} de ${count}`);
  });
  it("conserva acentos y reemplaza lo que no existe en la fuente", () => {
    const s = text(buildJornadaPdf(doc(1)));
    expect(s).toContain("L\xF3pez"); // ó en WinAnsi/Latin-1
    expect(s).toContain("\\(x\\)"); // paréntesis escapados
  });
  it("funciona sin trabajadores", () => {
    const d = doc(1);
    d.trabajadores = [];
    expect(text(buildJornadaPdf(d))).toContain("Sin registros en el periodo.");
  });
});
