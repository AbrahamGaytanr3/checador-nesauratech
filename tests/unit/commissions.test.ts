import { describe, expect, it } from "vitest";
import { commissionPhase, mapUrl, rangeText, shareMessage } from "@/components/commissions/CommissionBits";
import { parseMyAttendanceState, parseRegisterAttendanceResponse } from "@/lib/attendance";
import { commissionErrorMessage } from "@/lib/commissions/errors";
import { longitudeLooksMissingMinus } from "@/lib/commissions/geo";
import {
  cancelCommissionSchema,
  createCommissionSchema,
  updateCommissionDatesSchema,
} from "@/lib/validation/commissions";

const id = "11111111-1111-4111-8111-111111111111";
const ok = {
  employeeId: id,
  destinationName: "Obra Tijuana",
  destLat: "32.5149",
  destLng: "-117.0382",
  radiusM: "150",
  timezone: "America/Tijuana",
  startsOn: "2026-12-14",
  endsOn: "2026-12-18",
  notes: "",
};

describe("createCommissionSchema", () => {
  it("acepta una comisión válida y convierte números; notas vacías → null", () => {
    const r = createCommissionSchema.safeParse(ok);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.destLat).toBeCloseTo(32.5149);
      expect(r.data.radiusM).toBe(150);
      expect(r.data.notes).toBeNull();
    }
  });
  it("rechaza destino corto, coordenadas fuera de rango y radio fuera de 10–5000", () => {
    expect(createCommissionSchema.safeParse({ ...ok, destinationName: "ab" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, destLat: "95" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, destLng: "-181" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, radiusM: "5" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, radiusM: "5001" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, radiusM: "10.5" }).success).toBe(false);
  });
  it("rechaza zonas horarias que no son de la lista, fechas invertidas y rangos de más de 121 días", () => {
    expect(createCommissionSchema.safeParse({ ...ok, timezone: "Marte/Olimpo" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, endsOn: "2026-12-13" }).success).toBe(false);
    expect(createCommissionSchema.safeParse({ ...ok, endsOn: "2027-06-30" }).success).toBe(false);
  });
  it("acepta un solo día", () => {
    expect(createCommissionSchema.safeParse({ ...ok, endsOn: ok.startsOn }).success).toBe(true);
  });
});

describe("cancelCommissionSchema", () => {
  it("exige motivo de al menos 10 caracteres", () => {
    expect(cancelCommissionSchema.safeParse({ commissionId: id, reason: "corto" }).success).toBe(false);
    expect(cancelCommissionSchema.safeParse({ commissionId: id, reason: "Se canceló el trabajo" }).success).toBe(true);
    expect(cancelCommissionSchema.safeParse({ commissionId: "x", reason: "Se canceló el trabajo" }).success).toBe(false);
  });
});

describe("commissionErrorMessage", () => {
  it("traduce los errores del servidor", () => {
    expect(commissionErrorMessage({ message: "commission_overlap" })).toMatch(/se traslapa/);
    expect(commissionErrorMessage({ code: "23P01" })).toMatch(/se traslapa/);
    expect(commissionErrorMessage({ message: "forbidden", code: "42501" })).toMatch(/No tienes permiso/);
    expect(commissionErrorMessage({ message: "already_cancelled" })).toMatch(/ya estaba cancelada/);
    expect(commissionErrorMessage({ message: "algo raro" })).toMatch(/No pudimos guardar/);
  });
});

describe("commissionPhase / rangeText / shareMessage", () => {
  const c = { status: "active", starts_on: "2026-12-14", ends_on: "2026-12-18" };
  it("calcula la fase según hoy y el estado", () => {
    expect(commissionPhase(c, "2026-12-13")).toBe("scheduled");
    expect(commissionPhase(c, "2026-12-14")).toBe("in_progress");
    expect(commissionPhase(c, "2026-12-18")).toBe("in_progress");
    expect(commissionPhase(c, "2026-12-19")).toBe("finished");
    expect(commissionPhase({ ...c, status: "cancelled" }, "2026-12-15")).toBe("cancelled");
  });
  it("formatea el rango", () => {
    expect(rangeText("2026-12-14", "2026-12-14")).toBe("14/12/2026");
    expect(rangeText("2026-12-14", "2026-12-18")).toBe("14/12/2026 al 18/12/2026");
  });
  it("arma el mensaje para compartir", () => {
    const m = shareMessage({
      employeeName: "Ana Pérez",
      destinationName: "Obra Tijuana",
      startsOn: "2026-12-14",
      endsOn: "2026-12-18",
      lat: 32.5149,
      lng: -117.0382,
      appUrl: "https://checador.nesauratech.com",
    });
    expect(m).toContain("Ana Pérez");
    expect(m).toContain("Obra Tijuana");
    expect(m).toContain("14/12/2026 al 18/12/2026");
    expect(m).toContain("https://www.google.com/maps/search/?api=1&query=32.5149,-117.0382");
    expect(m).not.toContain("openstreetmap");
    expect(m).toContain("https://checador.nesauratech.com/inicio");
  });
});

describe("mapUrl", () => {
  it("apunta al punto exacto en Google Maps", () => {
    expect(mapUrl(21.1155, -101.7306)).toBe("https://www.google.com/maps/search/?api=1&query=21.1155,-101.7306");
  });
});

describe("respuestas del servidor con comisión", () => {
  const base = {
    ok: true,
    employee_id: id,
    employee_name: "Ana Pérez",
    branch_id: id,
    branch_name: "Matriz",
    timezone: "America/Tijuana",
    method: "gps",
    state: "off",
    allowed_actions: ["check_in"],
    last_event: null,
    server_now: "2026-12-14T15:00:00+00:00",
  };
  it("el estado acepta commission null o ausente (sin comisión)", () => {
    expect(parseMyAttendanceState({ ...base, commission: null }).success).toBe(true);
    expect(parseMyAttendanceState(base).success).toBe(true);
  });
  it("el estado acepta una comisión vigente", () => {
    const r = parseMyAttendanceState({
      ...base,
      commission: {
        id, destination_name: "Obra Tijuana", dest_lat: 32.5149, dest_lng: -117.0382, radius_m: 150,
        timezone: "America/Tijuana", starts_on: "2026-12-14", ends_on: "2026-12-18", arrived: false,
      },
    });
    expect(r.success).toBe(true);
    if (r.success && r.data.ok) expect(r.data.commission?.destination_name).toBe("Obra Tijuana");
  });
  it("el estado rechaza una comisión mal formada", () => {
    expect(parseMyAttendanceState({ ...base, commission: { id } }).success).toBe(false);
  });
  it("el registro aceptado trae commission_id opcional", () => {
    const accepted = {
      ok: true, code: "accepted", event_id: id, event_type: "check_in",
      server_timestamp: "2026-12-14T15:00:00+00:00", timezone: "America/Tijuana", message: "Asistencia registrada a las 07:00:00.",
    };
    expect(parseRegisterAttendanceResponse({ ...accepted, commission_id: id }).success).toBe(true);
    expect(parseRegisterAttendanceResponse({ ...accepted, commission_id: null }).success).toBe(true);
    expect(parseRegisterAttendanceResponse(accepted).success).toBe(true);
  });
});

describe("updateCommissionDatesSchema", () => {
  const edit = { commissionId: id, startsOn: "2026-12-14", endsOn: "2026-12-20", reason: "El cliente pidió más días" };
  it("acepta fechas válidas con motivo", () => {
    expect(updateCommissionDatesSchema.safeParse(edit).success).toBe(true);
  });
  it("exige motivo de al menos 10 caracteres", () => {
    expect(updateCommissionDatesSchema.safeParse({ ...edit, reason: "corto" }).success).toBe(false);
  });
  it("rechaza fecha final anterior o más de 121 días", () => {
    expect(updateCommissionDatesSchema.safeParse({ ...edit, endsOn: "2026-12-13" }).success).toBe(false);
    expect(updateCommissionDatesSchema.safeParse({ ...edit, endsOn: "2027-06-01" }).success).toBe(false);
  });
});

describe("mensajes de edición de comisión", () => {
  it("traduce los códigos del servidor", () => {
    expect(commissionErrorMessage({ message: "dates_exclude_events" })).toContain("registros");
    expect(commissionErrorMessage({ message: "commission_cancelled" })).toContain("cancelada");
    expect(commissionErrorMessage({ message: "commission_finished" })).toContain("terminada");
    expect(commissionErrorMessage({ message: "no_changes" })).toContain("mismas");
    expect(commissionErrorMessage({ message: "commission_overlap" })).toContain("traslapa");
  });
});

describe("turno especial de la comisión", () => {
  const base = { commissionId: id, startTime: "08:00", endTime: "17:00", breakMinutes: "30", toleranceMinutes: "10", days: ["1", "2", "3"] };

  it("acepta un turno válido, ordena y quita días repetidos", async () => {
    const { commissionShiftSchema } = await import("@/lib/validation/commissions");
    const r = commissionShiftSchema.safeParse({ ...base, days: ["3", "1", "3"] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.days).toEqual([1, 3]);
      expect(r.data.breakMinutes).toBe(30);
    }
  });

  it("rechaza entrada = salida, formatos y rangos inválidos y días vacíos", async () => {
    const { commissionShiftSchema } = await import("@/lib/validation/commissions");
    expect(commissionShiftSchema.safeParse({ ...base, endTime: "08:00" }).success).toBe(false);
    expect(commissionShiftSchema.safeParse({ ...base, startTime: "8:00" }).success).toBe(false);
    expect(commissionShiftSchema.safeParse({ ...base, breakMinutes: "241" }).success).toBe(false);
    expect(commissionShiftSchema.safeParse({ ...base, toleranceMinutes: "121" }).success).toBe(false);
    expect(commissionShiftSchema.safeParse({ ...base, days: [] }).success).toBe(false);
    expect(commissionShiftSchema.safeParse({ ...base, days: ["8"] }).success).toBe(false);
  });

  it("acepta turnos nocturnos (salida antes que la entrada)", async () => {
    const { commissionShiftSchema } = await import("@/lib/validation/commissions");
    expect(commissionShiftSchema.safeParse({ ...base, startTime: "22:00", endTime: "06:00" }).success).toBe(true);
  });

  it("traduce los errores del servidor al español", () => {
    for (const code of ["invalid_shift", "no_shift", "original_schedule_inactive", "shift_conflict"]) {
      const msg = commissionErrorMessage({ message: code });
      expect(msg).not.toMatch(/No pudimos guardar/);
      expect(msg).not.toContain(code);
    }
  });
});

describe("longitudeLooksMissingMinus", () => {
  it("avisa solo con longitud positiva en zonas de América", () => {
    expect(longitudeLooksMissingMinus("America/Mexico_City", "101.73")).toBe(true);
    expect(longitudeLooksMissingMinus("America/Tijuana", "101,73")).toBe(true);
    expect(longitudeLooksMissingMinus("America/Mexico_City", "-101.73")).toBe(false);
    expect(longitudeLooksMissingMinus("America/Mexico_City", "")).toBe(false);
    expect(longitudeLooksMissingMinus("America/Mexico_City", "abc")).toBe(false);
    expect(longitudeLooksMissingMinus("Asia/Tokyo", "139.69")).toBe(false);
  });
});

import { createCommissionBatchSchema } from "@/lib/validation/commissions";

describe("createCommissionBatchSchema", () => {
  const base = {
    destinationName: "Planta Norte",
    destLat: "21.12",
    destLng: "-101.68",
    radiusM: "150",
    timezone: "America/Mexico_City",
    startsOn: "2026-12-23",
    endsOn: "2026-12-24",
  };
  const id1 = "5b9c3a52-6b1c-4c0e-9a55-0d3a0b2d9e11";
  const id2 = "8e2b6a10-1f7c-4a29-8f55-6c1d7e0f3a22";

  it("acepta varios colaboradores y quita repetidos", () => {
    const r = createCommissionBatchSchema.safeParse({ ...base, employeeIds: `${id1},${id2},${id1}` });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.employeeIds).toEqual([id1, id2]);
  });
  it("exige al menos uno y ids válidos", () => {
    expect(createCommissionBatchSchema.safeParse({ ...base, employeeIds: "" }).success).toBe(false);
    expect(createCommissionBatchSchema.safeParse({ ...base, employeeIds: "no-es-uuid" }).success).toBe(false);
  });
  it("rechaza más de 100", () => {
    const many = Array.from({ length: 101 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`).join(",");
    expect(createCommissionBatchSchema.safeParse({ ...base, employeeIds: many }).success).toBe(false);
  });
  it("valida fechas como la comisión individual", () => {
    const r = createCommissionBatchSchema.safeParse({ ...base, employeeIds: id1, endsOn: "2026-12-01" });
    expect(r.success).toBe(false);
  });
});
