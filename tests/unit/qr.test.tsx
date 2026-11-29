import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CheckInPanel } from "@/components/checador/CheckInPanel";
import { cameraErrorFrom, QrScanner, type StartScanner } from "@/components/checador/QrScanner";
import { handleIssueQr, handleRevokeQr, refreshDelayMs } from "@/lib/qr/handler";
import { registrationRulesSchema } from "@/lib/validation/team";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const TOKEN = "ab".repeat(32);
const BRANCH = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const QR_ID = "9b2c1a3e-1d1f-4b7a-9e0e-7c6b5a4d3e2f";

function session(rpcResult: { data: unknown; error: unknown }, sub: string | null = "u1") {
  const rpc = vi.fn(async () => rpcResult);
  return {
    rpc,
    s: { auth: { getClaims: async () => ({ data: sub ? { claims: { sub } } : null, error: null }) }, rpc } as never,
  };
}

describe("emitir y revocar QR (route handlers)", () => {
  it("emite: devuelve token, vencimiento y hora del servidor", async () => {
    const { s, rpc } = session({ data: [{ qr_id: QR_ID, token: TOKEN, expires_at: "2026-11-29T22:10:00Z" }], error: null });
    const r = await handleIssueQr(s, { branchId: BRANCH }, () => new Date("2026-11-29T22:09:00Z"));
    expect(rpc).toHaveBeenCalledWith("fn_issue_qr", { p_branch_id: BRANCH });
    expect(r).toEqual({
      status: 200,
      body: { ok: true, code: "issued", qrId: QR_ID, token: TOKEN, expiresAt: "2026-11-29T22:10:00Z", serverNow: "2026-11-29T22:09:00.000Z" },
    });
  });
  it("sin alcance (42501 forbidden) → 403; sin sesión → 401; cuerpo inválido → 400", async () => {
    const f = session({ data: null, error: { code: "42501", message: "forbidden" } });
    expect((await handleIssueQr(f.s, { branchId: BRANCH })).status).toBe(403);
    const anon = session({ data: null, error: null }, null);
    expect((await handleIssueQr(anon.s, { branchId: BRANCH })).status).toBe(401);
    expect(anon.rpc).not.toHaveBeenCalled();
    expect((await handleIssueQr(f.s, { branchId: "x" })).status).toBe(400);
  });
  it("respuesta malformada → 502, error de BD → 503", async () => {
    expect((await handleIssueQr(session({ data: [{ qr_id: QR_ID, token: "corto", expires_at: "x" }], error: null }).s, { branchId: BRANCH })).status).toBe(502);
    expect((await handleIssueQr(session({ data: null, error: { code: "XX000", message: "boom" } }).s, { branchId: BRANCH })).status).toBe(503);
  });
  it("revoca con fn_revoke_qr y respeta el alcance", async () => {
    const ok = session({ data: null, error: null });
    expect((await handleRevokeQr(ok.s, { qrId: QR_ID })).status).toBe(200);
    expect(ok.rpc).toHaveBeenCalledWith("fn_revoke_qr", { p_qr_id: QR_ID });
    const no = session({ data: null, error: { code: "42501", message: "forbidden" } });
    expect((await handleRevokeQr(no.s, { qrId: QR_ID })).status).toBe(403);
  });
  it("renueva antes de que venza el código", () => {
    expect(refreshDelayMs(45, 60_000)).toBe(45_000);
    expect(refreshDelayMs(45, 30_000)).toBe(20_000); // vigencia corta: deja 10 s de margen
    expect(refreshDelayMs(45, 15_000)).toBe(5_000); // nunca menos de 5 s
    expect(refreshDelayMs(600, 3_600_000)).toBe(600_000);
  });
});

describe("reglas de registro", () => {
  it("acepta los límites y rechaza fuera de rango", () => {
    expect(registrationRulesSchema.safeParse({ registrationMethod: "gps_qr", qrTtlSeconds: "15", gpsMaxAccuracyM: "1000", gpsToleranceM: "0" }).success).toBe(true);
    const bad = registrationRulesSchema.safeParse({ registrationMethod: "wifi", qrTtlSeconds: "10", gpsMaxAccuracyM: "4", gpsToleranceM: "501" });
    expect(bad.error?.issues.map((i) => i.path[0]).sort()).toEqual(["gpsMaxAccuracyM", "gpsToleranceM", "qrTtlSeconds", "registrationMethod"]);
  });
});

/** Decodificador SIMULADO, solo para pruebas: entrega textos como si la cámara los leyera. */
function fakeScanner() {
  let emit: (text: string) => void = () => undefined;
  const stop = vi.fn();
  const start: StartScanner = vi.fn(async (_video, onText) => {
    emit = onText;
    return { stop };
  });
  return { start, stop, read: (t: string) => act(() => emit(t)) };
}

describe("QrScanner (decodificador simulado)", () => {
  it("ignora códigos ajenos y entrega el token válido deteniendo la cámara", async () => {
    const cam = fakeScanner();
    const onToken = vi.fn();
    render(<QrScanner onToken={onToken} onCancel={vi.fn()} start={cam.start} />);
    await waitFor(() => expect(cam.start).toHaveBeenCalled());
    cam.read("https://otro-sitio.example");
    expect(await screen.findByText(/no es del checador/i)).toBeInTheDocument();
    expect(onToken).not.toHaveBeenCalled();
    cam.read(TOKEN.toUpperCase());
    cam.read(TOKEN); // lecturas repetidas después de la primera se ignoran
    expect(onToken).toHaveBeenCalledTimes(1);
    expect(onToken).toHaveBeenCalledWith(TOKEN);
    expect(cam.stop).toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", /no diste permiso para usar la cámara/i],
    ["NotFoundError", /no encontramos una cámara/i],
    ["NotSupportedError", /no permite usar la cámara/i],
  ])("%s muestra cómo resolverlo", async (name, text) => {
    const start: StartScanner = async () => {
      throw Object.assign(new Error("x"), { name });
    };
    render(<QrScanner onToken={vi.fn()} onCancel={vi.fn()} start={start} />);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("muestra la linterna solo si el dispositivo la permite", async () => {
    const setTorch = vi.fn(async () => undefined);
    render(<QrScanner onToken={vi.fn()} onCancel={vi.fn()} start={async () => ({ stop: vi.fn(), setTorch })} />);
    fireEvent.click(await screen.findByRole("button", { name: /encender linterna/i }));
    await waitFor(() => expect(setTorch).toHaveBeenCalledWith(true));
    expect(await screen.findByRole("button", { name: /apagar linterna/i })).toBeInTheDocument();
  });

  it("clasifica errores de cámara", () => {
    expect(cameraErrorFrom({ name: "SecurityError" })).toBe("denied");
    expect(cameraErrorFrom({ name: "OverconstrainedError" })).toBe("no_camera");
    expect(cameraErrorFrom(new Error("x"))).toBe("failed");
  });
});

const accepted = {
  ok: true, code: "accepted", event_id: QR_ID, event_type: "check_in",
  server_timestamp: "2026-11-29T14:02:11Z", timezone: "America/Mexico_City", method: "gps_qr", message: "ok",
};
function bodies(f: { mock: { calls: unknown[][] } }) {
  return f.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string));
}
const json = (status: number, body: unknown) => ({ status, json: async () => body }) as unknown as Response;
const geoOk = {
  getCurrentPosition: (ok: PositionCallback) =>
    ok({ coords: { latitude: 21.12, longitude: -101.68, accuracy: 9 } } as GeolocationPosition),
} as unknown as Geolocation;

describe("CheckInPanel con QR", () => {
  it("método QR: abre la cámara y envía solo el token (sin pedir ubicación)", async () => {
    const cam = fakeScanner();
    const fetchFn = vi.fn(async () => json(200, { ...accepted, method: "qr" }));
    const geolocation = { getCurrentPosition: vi.fn() } as unknown as Geolocation;
    render(<CheckInPanel method="qr" allowedActions={["check_in"]} deps={{ fetchFn, geolocation, startScanner: cam.start }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    await waitFor(() => expect(cam.start).toHaveBeenCalled());
    expect(fetchFn).not.toHaveBeenCalled();
    cam.read(TOKEN);
    expect(await screen.findByText("Entrada registrada")).toBeInTheDocument();
    const body = bodies(fetchFn)[0];
    expect(body).toMatchObject({ eventType: "check_in", qrToken: TOKEN });
    expect(body.latitude).toBeUndefined();
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
  });

  it("GPS + QR: paso 1 ubicación ✔, paso 2 QR, y UNA sola solicitud con ambos", async () => {
    const cam = fakeScanner();
    const fetchFn = vi.fn(async () => json(200, accepted));
    render(<CheckInPanel method="gps_qr" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: geoOk, startScanner: cam.start }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    expect(await screen.findByText(/1\. Ubicación verificada/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Escanea el QR/)).toBeInTheDocument();
    cam.read(TOKEN);
    expect(await screen.findByText("Entrada registrada")).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(bodies(fetchFn)[0]).toMatchObject({
      latitude: 21.12, longitude: -101.68, accuracyM: 9, qrToken: TOKEN,
    });
  });

  it("GPS + QR con QR vencido: muestra el rechazo y no confirma", async () => {
    const cam = fakeScanner();
    const fetchFn = vi.fn(async () => json(422, { ok: false, code: "qr_expired", method: "gps_qr", message: "El código QR expiró." }));
    render(<CheckInPanel method="gps_qr" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: geoOk, startScanner: cam.start }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    await waitFor(() => expect(cam.start).toHaveBeenCalled());
    cam.read(TOKEN);
    expect(await screen.findByText("El código QR expiró.")).toBeInTheDocument();
    expect(screen.getByText(/escanea el código vigente/i)).toBeInTheDocument();
    expect(screen.queryByText("Entrada registrada")).not.toBeInTheDocument();
  });

  it("GPS + QR sin permiso de ubicación: no abre la cámara ni envía nada", async () => {
    const cam = fakeScanner();
    const fetchFn = vi.fn();
    const denied = {
      getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError),
    } as unknown as Geolocation;
    render(<CheckInPanel method="gps_qr" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: denied, startScanner: cam.start }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    expect(await screen.findByText(/no diste permiso/i)).toBeInTheDocument();
    expect(cam.start).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("error de red tras escanear: Reintentar reenvía el mismo token y la misma llave sin reabrir la cámara", async () => {
    const cam = fakeScanner();
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(json(200, { ...accepted, code: "replayed" }));
    render(<CheckInPanel method="qr" allowedActions={["check_in"]} deps={{ fetchFn, startScanner: cam.start }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    await waitFor(() => expect(cam.start).toHaveBeenCalledTimes(1));
    cam.read(TOKEN);
    fireEvent.click(await screen.findByRole("button", { name: /reintentar/i }));
    expect(await screen.findByText("Entrada registrada")).toBeInTheDocument();
    expect(cam.start).toHaveBeenCalledTimes(1);
    const [a, b] = bodies(fetchFn);
    expect(b).toEqual(a);
  });
});
