import { describe, expect, it } from "vitest";
import { checkDocument, hasPdfSignature } from "@/lib/absences/pdf";
import { absenceErrorMessage } from "@/lib/absences/errors";

const bytes = (s: string, pad = 0) => new Uint8Array([...Buffer.from(s), ...new Array(pad).fill(0)]);

describe("comprobante PDF", () => {
  it("acepta un PDF real y rechaza otros archivos aunque se llamen .pdf", () => {
    expect(hasPdfSignature(bytes("%PDF-1.7\n"))).toBe(true);
    expect(hasPdfSignature(bytes("MZ\x90\x00"))).toBe(false);
    expect(hasPdfSignature(bytes("<html>"))).toBe(false);
    expect(checkDocument(bytes("GIF89a")).ok).toBe(false);
  });
  it("rechaza vacío y archivos de más de 5 MB", () => {
    expect(checkDocument(new Uint8Array()).ok).toBe(false);
    expect(checkDocument(bytes("%PDF-1.4", 5 * 1024 * 1024)).ok).toBe(false);
    expect(checkDocument(bytes("%PDF-1.4", 1024)).ok).toBe(true);
  });
});

describe("mensajes de error de ausencias", () => {
  it("traduce los códigos del servidor", () => {
    expect(absenceErrorMessage({ message: "absence_overlap", code: "23P01" })).toMatch(/traslapa/);
    expect(absenceErrorMessage({ message: "holiday_exists" })).toMatch(/festivo/);
    expect(absenceErrorMessage({ message: "forbidden", code: "42501" })).toMatch(/permiso/);
    expect(absenceErrorMessage({ message: "algo raro" })).toMatch(/No pudimos guardar/);
  });
});
