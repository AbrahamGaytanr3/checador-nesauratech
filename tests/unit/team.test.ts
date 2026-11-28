import { describe, expect, it } from "vitest";
import { dbErrorMessage } from "@/lib/team/errors";
import { inScope, sanitizeSearch, staffHref } from "@/lib/team/staff";
import {
  branchSchema,
  employeeSchema,
  geofenceSchema,
  invitationRequestSchema,
  roleSchema,
  staffFiltersSchema,
} from "@/lib/validation/team";

const UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("branchSchema", () => {
  it("convierte vacíos en null (hereda de la empresa)", () => {
    const r = branchSchema.parse({ name: " Centro ", address: "", timezone: "", registrationMethod: "" });
    expect(r).toEqual({ name: "Centro", address: null, timezone: null, registrationMethod: null });
  });
  it("rechaza método desconocido y nombre corto", () => {
    expect(branchSchema.safeParse({ name: "A", registrationMethod: "wifi" }).success).toBe(false);
  });
  it("acepta método y zona propios", () => {
    const r = branchSchema.parse({ name: "Norte", timezone: "America/Tijuana", registrationMethod: "gps_qr" });
    expect(r.registrationMethod).toBe("gps_qr");
  });
});

describe("geofenceSchema", () => {
  it("acepta valores válidos como texto de formulario", () => {
    expect(geofenceSchema.parse({ centerLat: "21.1236", centerLng: "-101.6820", radiusM: "150" })).toEqual({
      centerLat: 21.1236,
      centerLng: -101.682,
      radiusM: 150,
    });
  });
  it.each([
    [{ centerLat: "91", centerLng: "0", radiusM: "100" }, "centerLat"],
    [{ centerLat: "0", centerLng: "-181", radiusM: "100" }, "centerLng"],
    [{ centerLat: "0", centerLng: "0", radiusM: "9" }, "radiusM"],
    [{ centerLat: "0", centerLng: "0", radiusM: "5001" }, "radiusM"],
    [{ centerLat: "0", centerLng: "0", radiusM: "10.5" }, "radiusM"],
  ])("rechaza %o en %s", (input, field) => {
    const r = geofenceSchema.safeParse(input);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual([field]);
  });
  it("acepta los límites 10 y 5000", () => {
    expect(geofenceSchema.safeParse({ centerLat: 0, centerLng: 0, radiusM: 10 }).success).toBe(true);
    expect(geofenceSchema.safeParse({ centerLat: 0, centerLng: 0, radiusM: 5000 }).success).toBe(true);
  });
});

describe("employeeSchema", () => {
  it("normaliza el correo y permite omitirlo", () => {
    expect(employeeSchema.parse({ employeeCode: "7", fullName: "Ana Ruiz", email: " ANA@X.MX ", branchId: UUID }).email).toBe(
      "ana@x.mx",
    );
    expect(employeeSchema.parse({ employeeCode: "7", fullName: "Ana Ruiz", email: "", branchId: UUID }).email).toBeNull();
  });
  it("exige sucursal válida", () => {
    expect(employeeSchema.safeParse({ employeeCode: "7", fullName: "Ana", branchId: "x" }).success).toBe(false);
  });
});

describe("roleSchema / invitationRequestSchema", () => {
  it("solo el supervisor puede tener alcance de sucursal", () => {
    expect(roleSchema.safeParse({ role: "supervisor", scopeBranchId: UUID }).success).toBe(true);
    expect(roleSchema.safeParse({ role: "admin", scopeBranchId: UUID }).success).toBe(false);
    expect(roleSchema.parse({ role: "admin", scopeBranchId: "" }).scopeBranchId).toBeNull();
  });
  it("la invitación exige colaborador", () => {
    expect(invitationRequestSchema.safeParse({ role: "collaborator" }).success).toBe(false);
    expect(invitationRequestSchema.safeParse({ employeeId: UUID, role: "collaborator" }).success).toBe(true);
  });
});

describe("filtros de /personal", () => {
  it("valores inválidos caen en los predeterminados", () => {
    expect(staffFiltersSchema.parse({ estado: "x", pagina: "-3", sucursal: "no-uuid" })).toEqual({
      q: "",
      sucursal: undefined,
      estado: "activos",
      pagina: 1,
    });
  });
  it("sanitizeSearch quita caracteres de filtros de PostgREST", () => {
    expect(sanitizeSearch("ana,(id.eq.1)*%")).toBe("ana id.eq.1");
  });
  it("staffHref conserva filtros y omite predeterminados", () => {
    expect(staffHref({ q: "", estado: "activos" }, 1)).toBe("/personal");
    expect(staffHref({ q: "ana", sucursal: UUID, estado: "baja" }, 2)).toBe(
      `/personal?q=ana&sucursal=${UUID}&estado=baja&pagina=2`,
    );
  });
});

describe("dbErrorMessage", () => {
  it("traduce el bloqueo del último administrador", () => {
    expect(dbErrorMessage({ code: "P0001", message: "last_admin" })).toMatch(/al menos un administrador/);
  });
  it("traduce permisos y duplicados sin exponer detalles", () => {
    expect(dbErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/permiso/);
    expect(dbErrorMessage({ code: "23505", message: "dup" })).toMatch(/Ya existe/);
    expect(dbErrorMessage({ code: "XX000", message: "boom" })).toMatch(/No pudimos guardar/);
  });
});

describe("inScope", () => {
  const list = [{ id: "a1" }, { id: "a2" }];
  it("filtra por alcance del supervisor", () => {
    expect(inScope(list, "all")).toEqual(list);
    expect(inScope(list, ["a1"])).toEqual([{ id: "a1" }]);
    expect(inScope(list, null)).toEqual([]);
  });
});
