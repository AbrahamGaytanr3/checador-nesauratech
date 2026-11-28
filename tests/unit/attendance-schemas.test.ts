import { describe, expect, it } from "vitest";
import {
  attendanceCodeUi,
  parseMyAttendanceState,
  parseRegisterAttendanceResponse,
  rejectionCodeSchema,
} from "@/lib/attendance";

const EVENT_ID = "6f1c1d1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";
const BRANCH_ID = "0b6c2a4e-1d2f-4a3b-9c8d-7e6f5a4b3c2d";

describe("parseRegisterAttendanceResponse", () => {
  it("acepta un registro aceptado del servidor", () => {
    const result = parseRegisterAttendanceResponse({
      ok: true,
      code: "accepted",
      event_id: EVENT_ID,
      event_type: "check_in",
      server_timestamp: "2026-11-28T14:02:11.123+00:00",
      timezone: "America/Mexico_City",
      local_time: "08:02:11",
      method: "gps",
      message: "Asistencia registrada a las 08:02:11.",
    });
    expect(result.success).toBe(true);
    if (result.success && result.data.ok) {
      expect(result.data.code).toBe("accepted");
      expect(result.data.message).toContain("08:02:11");
    }
  });

  it("acepta un reintento (replayed) sin local_time ni method", () => {
    const result = parseRegisterAttendanceResponse({
      ok: true,
      code: "replayed",
      event_id: EVENT_ID,
      event_type: "check_out",
      server_timestamp: "2026-11-28T23:00:00+00:00",
      timezone: "America/Mexico_City",
      message: "Asistencia registrada.",
    });
    expect(result.success).toBe(true);
  });

  it("acepta un rechazo y conserva el mensaje del servidor", () => {
    const result = parseRegisterAttendanceResponse({
      ok: false,
      code: "outside_geofence",
      message: "Estás a 350 m de la sucursal.",
      method: "gps",
    });
    expect(result.success).toBe(true);
    if (result.success && !result.data.ok) {
      expect(result.data.code).toBe("outside_geofence");
      expect(result.data.message).toBe("Estás a 350 m de la sucursal.");
    }
  });

  it("rechaza ok:true con un código de rechazo (no puede confirmar un registro inválido)", () => {
    const result = parseRegisterAttendanceResponse({
      ok: true,
      code: "outside_geofence",
      event_id: EVENT_ID,
      event_type: "check_in",
      server_timestamp: "2026-11-28T14:00:00Z",
      timezone: "America/Mexico_City",
      message: "x",
    });
    expect(result.success).toBe(false);
  });

  it.each([
    ["null", null],
    ["texto", "ok"],
    ["sin ok", { code: "accepted", message: "x" }],
    ["código desconocido", { ok: false, code: "hackeado", message: "x" }],
    ["sin mensaje", { ok: false, code: "qr_expired" }],
    [
      "event_id no UUID",
      {
        ok: true,
        code: "accepted",
        event_id: "1",
        event_type: "check_in",
        server_timestamp: "t",
        timezone: "UTC",
        message: "x",
      },
    ],
  ])("devuelve error legible ante respuesta malformada (%s)", (_label, raw) => {
    const result = parseRegisterAttendanceResponse(raw);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toMatch(/Respuesta inesperada/);
  });
});

describe("parseMyAttendanceState", () => {
  it("acepta el estado de un colaborador trabajando", () => {
    const result = parseMyAttendanceState({
      ok: true,
      employee_id: EVENT_ID,
      employee_name: "Ana López",
      branch_id: BRANCH_ID,
      branch_name: "Matriz León",
      timezone: "America/Mexico_City",
      method: "gps_qr",
      state: "working",
      allowed_actions: ["break_start", "check_out"],
      last_event: { event_type: "check_in", server_timestamp: "2026-11-28T14:00:00+00:00" },
      server_now: "2026-11-28T16:00:00+00:00",
    });
    expect(result.success).toBe(true);
  });

  it("acepta el caso sin colaborador vinculado", () => {
    expect(parseMyAttendanceState({ ok: false, code: "no_employee" }).success).toBe(true);
  });

  it("rechaza un estado desconocido", () => {
    const result = parseMyAttendanceState({
      ok: true,
      employee_id: EVENT_ID,
      employee_name: "Ana",
      branch_id: BRANCH_ID,
      branch_name: "Matriz",
      timezone: "America/Mexico_City",
      method: "gps",
      state: "vacaciones",
      allowed_actions: [],
      last_event: null,
      server_now: "2026-11-28T16:00:00+00:00",
    });
    expect(result.success).toBe(false);
  });
});

describe("attendanceCodeUi", () => {
  it("tiene título y tono para cada código de rechazo", () => {
    for (const code of rejectionCodeSchema.options) {
      expect(attendanceCodeUi[code].title.length).toBeGreaterThan(0);
      expect(["warning", "danger"]).toContain(attendanceCodeUi[code].tone);
    }
  });

  it("los códigos de aceptación usan tono de éxito", () => {
    expect(attendanceCodeUi.accepted.tone).toBe("success");
    expect(attendanceCodeUi.replayed.tone).toBe("success");
  });
});
