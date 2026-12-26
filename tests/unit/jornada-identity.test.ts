import { describe, expect, it } from "vitest";
import { companyLegalSchema } from "@/lib/validation/auth";
import { employeeSchema, remoteDaysSchema } from "@/lib/validation/team";

const base = { employeeCode: "E1", fullName: "Ana López", email: "", branchId: "11111111-1111-4111-8111-111111111111" };

describe("employeeSchema: identificación laboral", () => {
  it("los datos nuevos son opcionales y la modalidad por defecto es presencial", () => {
    const r = employeeSchema.parse(base);
    expect(r).toMatchObject({ curp: null, jobTitle: null, workMode: "onsite" });
  });
  it("normaliza la CURP a mayúsculas y la valida", () => {
    expect(employeeSchema.parse({ ...base, curp: " lopa900101mgtprn09 " }).curp).toBe("LOPA900101MGTPRN09");
    expect(employeeSchema.safeParse({ ...base, curp: "ABC123" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...base, curp: "LOPA901301MGTPRN09" }).success).toBe(false); // mes 13
  });
  it("puesto: mínimo 2 caracteres y vacío = sin capturar", () => {
    expect(employeeSchema.parse({ ...base, jobTitle: "  " }).jobTitle).toBeNull();
    expect(employeeSchema.safeParse({ ...base, jobTitle: "A" }).success).toBe(false);
  });
  it("rechaza una modalidad desconocida", () => {
    expect(employeeSchema.safeParse({ ...base, workMode: "teletrabajo" }).success).toBe(false);
    expect(employeeSchema.parse({ ...base, workMode: "hybrid" }).workMode).toBe("hybrid");
  });
});

describe("remoteDaysSchema", () => {
  it("convierte, quita repetidos y ordena", () => {
    expect(remoteDaysSchema.parse(["5", "1", "5", "3"])).toEqual([1, 3, 5]);
  });
  it("rechaza días fuera de 1–7", () => {
    expect(remoteDaysSchema.safeParse(["0"]).success).toBe(false);
    expect(remoteDaysSchema.safeParse(["8"]).success).toBe(false);
  });
});

describe("companyLegalSchema", () => {
  it("acepta vacíos como sin capturar", () => {
    expect(companyLegalSchema.parse({ taxId: "", employerRegistration: "" })).toEqual({ taxId: null, employerRegistration: null });
  });
  it("RFC en mayúsculas, persona moral y física", () => {
    expect(companyLegalSchema.parse({ taxId: "xaxx010101000", employerRegistration: "" }).taxId).toBe("XAXX010101000");
    expect(companyLegalSchema.parse({ taxId: "NAT010101AB1", employerRegistration: "" }).taxId).toBe("NAT010101AB1");
    expect(companyLegalSchema.safeParse({ taxId: "123", employerRegistration: "" }).success).toBe(false);
  });
  it("registro patronal de 5 a 40 caracteres", () => {
    expect(companyLegalSchema.safeParse({ taxId: "", employerRegistration: "abc" }).success).toBe(false);
    expect(companyLegalSchema.safeParse({ taxId: "", employerRegistration: "Y1234567890" }).success).toBe(true);
  });
});
