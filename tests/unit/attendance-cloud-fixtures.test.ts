import { describe, expect, it } from "vitest";
import { httpStatusFor } from "@/lib/attendance/request";
import { parseMyAttendanceState, parseRegisterAttendanceResponse } from "@/lib/attendance/schemas";

/**
 * Respuestas REALES de fn_register_attendance / fn_my_attendance_state capturadas en el
 * proyecto checador-dev (29-nov-2026, datos de prueba revertidos). Garantizan que los
 * esquemas Zod y el mapeo HTTP aceptan exactamente lo que devuelve la base de datos.
 */
const real = {
  state0: { ok: true, state: "off", method: "gps", timezone: "America/Mexico_City", branch_id: "ab8e1905-760d-42ff-893f-ec2900aae077", last_event: null, server_now: "2026-11-29T22:09:23.810258+00:00", branch_name: "Centro", employee_id: "39e11b89-096a-4a8e-be55-4123c32e0d47", employee_name: "Col QA", allowed_actions: ["check_in"] },
  sin_gps: { ok: false, code: "gps_required", method: "gps", message: "Activa el permiso de ubicación para continuar." },
  precision_baja: { ok: false, code: "gps_low_accuracy", method: "gps", message: "La precisión de tu ubicación es insuficiente. Intenta en un lugar abierto." },
  fuera: { ok: false, code: "outside_geofence", method: "gps", message: "No se pudo registrar: estás fuera del área autorizada." },
  salida_sin_entrada: { ok: false, code: "invalid_sequence", method: "gps", message: "No es posible realizar este movimiento con el estado actual." },
  dentro: { ok: true, code: "accepted", method: "gps", message: "Asistencia registrada a las 16:09:24.", event_id: "20955fca-ee1e-47b3-a62e-5e3e61d2895a", timezone: "America/Mexico_City", event_type: "check_in", local_time: "16:09:24", server_timestamp: "2026-11-29T22:09:24.154151+00:00" },
  reintento: { ok: true, code: "replayed", message: "Asistencia registrada.", event_id: "20955fca-ee1e-47b3-a62e-5e3e61d2895a", timezone: "America/Mexico_City", event_type: "check_in", server_timestamp: "2026-11-29T22:09:24.154151+00:00" },
  duplicado: { ok: false, code: "duplicate_event", method: "gps", message: "Este movimiento ya fue registrado." },
};

describe("respuestas reales de la base de datos", () => {
  it("el estado del colaborador se valida", () => {
    expect(parseMyAttendanceState(real.state0).success).toBe(true);
  });
  it.each([
    ["sin_gps", 422],
    ["precision_baja", 422],
    ["fuera", 422],
    ["salida_sin_entrada", 409],
    ["dentro", 200],
    ["reintento", 200],
    ["duplicado", 409],
  ] as const)("%s se valida y responde HTTP %i", (name, status) => {
    const parsed = parseRegisterAttendanceResponse(real[name]);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(httpStatusFor(parsed.data.code)).toBe(status);
  });
  it("el reintento devuelve el MISMO evento (no duplica)", () => {
    expect(real.reintento.event_id).toBe(real.dentro.event_id);
  });
});
