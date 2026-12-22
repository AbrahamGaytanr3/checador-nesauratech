import { describe, expect, it } from "vitest";
import { IMPORT_TEMPLATE, normalizeRemoteDays, parseCsv, parseImportText } from "@/lib/jornada/csv";

describe("parseCsv", () => {
  it("lee comas, comillas y saltos de línea dentro de comillas", () => {
    expect(parseCsv('a,b\r\n"x,1","línea\n2"\r\n')).toEqual([
      ["a", "b"],
      ["x,1", "línea\n2"],
    ]);
  });
  it("detecta punto y coma (Excel en español)", () => {
    expect(parseCsv("a;b\n1;2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
  it("ignora filas vacías y el BOM", () => {
    expect(parseCsv("\uFEFFa,b\n\n,\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("normalizeRemoteDays", () => {
  it("convierte nombres de día a números", () => {
    expect(normalizeRemoteDays("Miércoles, viernes")).toBe("3,5");
    expect(normalizeRemoteDays("lunes y martes")).toBe("1,2");
    expect(normalizeRemoteDays("1,3")).toBe("1,3");
  });
  it("deja lo desconocido para que el servidor lo reporte", () => {
    expect(normalizeRemoteDays("quincena")).toBe("quincena");
  });
});

describe("parseImportText", () => {
  it("interpreta la plantilla descargable", () => {
    const r = parseImportText(IMPORT_TEMPLATE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ employee_code: "E001", full_name: "Ana López Pérez", work_mode: "presencial", remote_days: "" });
    expect(r.rows[1]).toMatchObject({ employee_code: "E002", work_mode: "híbrido", remote_days: "3,5" });
  });
  it("acepta encabezados en inglés y avisa de columnas ignoradas", () => {
    const r = parseImportText("employee_code,full_name,sueldo\nA1,Pedro,100");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ignoredColumns).toEqual(["sueldo"]);
  });
  it("rechaza si faltan código o nombre", () => {
    const r = parseImportText("nombre,correo\nAna,a@b.com");
    expect(r.ok).toBe(false);
  });
  it("rechaza archivo vacío, solo encabezados y más de 500 filas", () => {
    expect(parseImportText("").ok).toBe(false);
    expect(parseImportText("codigo,nombre").ok).toBe(false);
    const big = ["codigo,nombre", ...Array.from({ length: 501 }, (_, i) => `E${i},N${i}`)].join("\n");
    expect(parseImportText(big).ok).toBe(false);
  });
});
