import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { KioskScreen } from "@/components/qr/KioskScreen";
import { QrDisplaysManager } from "@/components/qr/QrDisplaysManager";
import {
  handleCreateDisplay,
  handleDisplayIssue,
  handlePairDisplay,
  handleRevokeDisplay,
} from "@/lib/qr/display-handler";
import { displayState } from "@/lib/qr/displays";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async () => "data:image/png;base64,AAAA") } }));

const BRANCH = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const DISPLAY = "9b2c1a3e-1d1f-4b7a-9e0e-7c6b5a4d3e2f";
const QR = "7c1f4b7a-1d1f-4b7a-9e0e-9b2c1a3e5a4d";
const DEVICE = "cd".repeat(32);
const TOKEN = "ab".repeat(32);

function client(result: { data: unknown; error: unknown }, sub: string | null = "u1") {
  const rpc = vi.fn(async () => result);
  return {
    rpc,
    c: { auth: { getClaims: async () => ({ data: sub ? { claims: { sub } } : null, error: null }) }, rpc } as never,
  };
}
const allow = () => ({ allowed: true, remaining: 5, retryAfterMs: 0 });

describe("pantallas QR: manejadores del servidor", () => {
  it("crea: devuelve el código UNA vez y valida el cuerpo", async () => {
    const ok = client({ data: [{ display_id: DISPLAY, pairing_code: "ABCDE23456", code_expires_at: "2026-12-15T10:15:00Z" }], error: null });
    const r = await handleCreateDisplay(ok.c, { branchId: BRANCH, name: "  Recepción " });
    expect(ok.rpc).toHaveBeenCalledWith("fn_create_qr_display", { p_branch_id: BRANCH, p_name: "Recepción" });
    expect(r).toEqual({
      status: 200,
      body: { ok: true, code: "created", displayId: DISPLAY, pairingCode: "ABCDE23456", expiresAt: "2026-12-15T10:15:00Z" },
    });
    expect((await handleCreateDisplay(ok.c, { branchId: "x", name: "Recepción" })).status).toBe(400);
    expect((await handleCreateDisplay(ok.c, { branchId: BRANCH, name: "a" })).status).toBe(400);
    expect((await handleCreateDisplay(client({ data: null, error: null }, null).c, { branchId: BRANCH, name: "Recepción" })).status).toBe(401);
  });

  it("crea: traduce errores de la base (alcance, límite, nombre, caída, respuesta rara)", async () => {
    const run = (error: unknown) => handleCreateDisplay(client({ data: null, error }).c, { branchId: BRANCH, name: "Recepción" });
    expect((await run({ code: "42501", message: "forbidden" })).status).toBe(403);
    expect(await run({ code: "22023", message: "too_many_displays" })).toMatchObject({ status: 409, body: { code: "too_many_displays" } });
    expect((await run({ code: "22023", message: "invalid_name" })).status).toBe(400);
    expect((await run({ code: "XX000", message: "boom" })).status).toBe(503);
    const bad = client({ data: [{ display_id: DISPLAY, pairing_code: "corto", code_expires_at: "x" }], error: null });
    expect((await handleCreateDisplay(bad.c, { branchId: BRANCH, name: "Recepción" })).status).toBe(502);
  });

  it("revoca con alcance y exige sesión", async () => {
    const ok = client({ data: null, error: null });
    expect((await handleRevokeDisplay(ok.c, { displayId: DISPLAY })).status).toBe(200);
    expect(ok.rpc).toHaveBeenCalledWith("fn_revoke_qr_display", { p_display_id: DISPLAY });
    expect((await handleRevokeDisplay(client({ data: null, error: { code: "42501", message: "forbidden" } }).c, { displayId: DISPLAY })).status).toBe(403);
    expect((await handleRevokeDisplay(client({ data: null, error: null }, null).c, { displayId: DISPLAY })).status).toBe(401);
    expect((await handleRevokeDisplay(ok.c, { displayId: "x" })).status).toBe(400);
  });

  it("canje: la credencial va APARTE del cuerpo (nunca en la respuesta JSON)", async () => {
    const ok = client({ data: [{ device_token: DEVICE, branch_name: "Sucursal Centro", display_name: "Recepción" }], error: null });
    const r = await handlePairDisplay(ok.c, { code: "abcde-23456" }, { rateLimit: allow, ip: "1.1.1.1" });
    expect(ok.rpc).toHaveBeenCalledWith("fn_pair_qr_display", { p_code: "abcde-23456" });
    expect(r.status).toBe(200);
    expect(r.deviceToken).toBe(DEVICE);
    expect(JSON.stringify(r.body)).not.toContain(DEVICE);
    expect(r.body).toMatchObject({ ok: true, code: "paired", branchName: "Sucursal Centro", displayName: "Recepción" });
  });

  it("canje: código inválido → 400 sin credencial; límite de intentos → 429 sin llamar a la base; cuerpo inválido → 400", async () => {
    const bad = client({ data: null, error: { code: "22023", message: "invalid_code" } });
    const r = await handlePairDisplay(bad.c, { code: "ZZZZZZZZZZ" }, { rateLimit: allow, ip: "1.1.1.1" });
    expect(r.status).toBe(400);
    expect(r.deviceToken).toBeUndefined();
    const blocked = client({ data: null, error: null });
    const limited = await handlePairDisplay(blocked.c, { code: "ABCDE23456" }, {
      rateLimit: () => ({ allowed: false, remaining: 0, retryAfterMs: 120_000 }),
      ip: "1.1.1.1",
    });
    expect(limited.status).toBe(429);
    expect(limited.body.message).toContain("2 minutos");
    expect(blocked.rpc).not.toHaveBeenCalled();
    expect((await handlePairDisplay(blocked.c, {}, { rateLimit: allow, ip: "x" })).status).toBe(400);
    expect((await handlePairDisplay(client({ data: null, error: { code: "XX000", message: "boom" } }).c, { code: "ABCDE23456" }, { rateLimit: allow, ip: "x" })).status).toBe(503);
  });

  it("emisión: sin cookie → 401 not_paired; credencial desconocida/revocada → 401 + borrar cookie; sucursal apagada → 403", async () => {
    const none = client({ data: null, error: null });
    expect(await handleDisplayIssue(none.c, undefined)).toMatchObject({ status: 401, body: { code: "not_paired" } });
    expect(none.rpc).not.toHaveBeenCalled();
    const revoked = await handleDisplayIssue(client({ data: null, error: { code: "42501", message: "invalid_device" } }).c, DEVICE);
    expect(revoked).toMatchObject({ status: 401, body: { code: "device_revoked" }, clearCookie: true });
    const off = await handleDisplayIssue(client({ data: null, error: { code: "42501", message: "forbidden" } }).c, DEVICE);
    expect(off).toMatchObject({ status: 403, body: { code: "branch_inactive" } });
    expect(off.clearCookie).toBeUndefined();
    expect((await handleDisplayIssue(client({ data: null, error: { code: "XX000", message: "boom" } }).c, DEVICE)).status).toBe(503);
  });

  it("emisión: devuelve el QR con sucursal, nombre, zona horaria y hora del servidor", async () => {
    const ok = client({
      data: [{ qr_id: QR, token: TOKEN, expires_at: "2026-12-15T10:01:00Z", branch_name: "Centro", display_name: "Recepción", tz: "America/Mexico_City" }],
      error: null,
    });
    const r = await handleDisplayIssue(ok.c, DEVICE, () => new Date("2026-12-15T10:00:00Z"));
    expect(ok.rpc).toHaveBeenCalledWith("fn_display_issue_qr", { p_device_token: DEVICE });
    expect(r.body).toEqual({
      ok: true,
      code: "issued",
      qrId: QR,
      token: TOKEN,
      expiresAt: "2026-12-15T10:01:00Z",
      serverNow: "2026-12-15T10:00:00.000Z",
      branchName: "Centro",
      displayName: "Recepción",
      timezone: "America/Mexico_City",
    });
  });
});

describe("estado de una pantalla", () => {
  const now = Date.parse("2026-12-15T10:00:00Z");
  it("vinculada: en línea si se vio hace ≤ 3 min; si no, sin señal", () => {
    expect(displayState({ paired_at: "2026-12-14T00:00:00Z", last_seen_at: "2026-12-15T09:58:00Z", pairing_expires_at: null }, now)).toBe("online");
    expect(displayState({ paired_at: "2026-12-14T00:00:00Z", last_seen_at: "2026-12-15T09:50:00Z", pairing_expires_at: null }, now)).toBe("stale");
    expect(displayState({ paired_at: "2026-12-14T00:00:00Z", last_seen_at: null, pairing_expires_at: null }, now)).toBe("stale");
  });
  it("pendiente: vigente o vencido", () => {
    expect(displayState({ paired_at: null, last_seen_at: null, pairing_expires_at: "2026-12-15T10:10:00Z" }, now)).toBe("pending");
    expect(displayState({ paired_at: null, last_seen_at: null, pairing_expires_at: "2026-12-15T09:59:00Z" }, now)).toBe("pending_expired");
  });
});

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const issuedBody = (extra: object = {}) => ({
  ok: true,
  code: "issued",
  qrId: QR,
  token: TOKEN,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  serverNow: new Date().toISOString(),
  branchName: "Sucursal Centro",
  displayName: "Recepción",
  timezone: "America/Mexico_City",
  ...extra,
});

describe("KioskScreen", () => {
  it("sin vincular: pide el código y, al canjearlo, muestra el QR de la sucursal", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { ok: false, code: "not_paired", message: "Esta pantalla aún no está vinculada." }))
      .mockResolvedValueOnce(json(200, { ok: true, code: "paired", branchName: "Sucursal Centro", displayName: "Recepción" }))
      .mockResolvedValue(json(200, issuedBody()));
    vi.stubGlobal("fetch", fetchMock);
    render(<KioskScreen refreshSeconds={45} />);
    const input = await screen.findByLabelText("Código de vinculación");
    expect(screen.getByRole("button", { name: "Vincular" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(input, { target: { value: "abcde-23456" } });
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    await screen.findByText("Sucursal Centro");
    expect(screen.getByAltText(/Código QR de asistencia de Sucursal Centro/)).toBeTruthy();
    const calls = fetchMock.mock.calls.map((c) => c[0]);
    expect(calls).toEqual(["/api/qr/display/issue", "/api/qr/display/pair", "/api/qr/display/issue"]);
    // El cuerpo del canje lleva solo el código; la credencial nunca pasa por la página.
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ code: "ABCDE-23456" });
  });

  it("credencial revocada: vuelve a pedir el código con un aviso", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(401, { ok: false, code: "device_revoked", message: "Esta pantalla ya no está vinculada. Pide un código nuevo en el panel." })));
    render(<KioskScreen refreshSeconds={45} />);
    await screen.findByText(/ya no está vinculada/);
    expect(screen.getByLabelText("Código de vinculación")).toBeTruthy();
  });

  it("código inválido: muestra el mensaje del servidor y no avanza", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json(401, { ok: false, code: "not_paired", message: "x" }))
        .mockResolvedValueOnce(json(400, { ok: false, code: "invalid_code", message: "El código no es válido, ya se usó o venció." })),
    );
    render(<KioskScreen refreshSeconds={45} />);
    fireEvent.change(await screen.findByLabelText("Código de vinculación"), { target: { value: "ZZZZZ-ZZZZZ" } });
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    await screen.findByText(/no es válido, ya se usó o venció/);
    expect(screen.getByLabelText("Código de vinculación")).toBeTruthy();
  });

  it("sin conexión al abrir: avisa y reintenta, sin mostrar la pantalla de vinculación", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("net")).mockResolvedValue(json(200, issuedBody()));
    vi.stubGlobal("fetch", fetchMock);
    render(<KioskScreen refreshSeconds={45} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Código de vinculación")).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    await screen.findByText("Sucursal Centro");
    vi.useRealTimers();
  });
});

describe("QrDisplaysManager", () => {
  const branches = [{ id: BRANCH, name: "Sucursal Centro" }];

  it("lista las pantallas con estado en texto y permite revocar con confirmación", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { ok: true, code: "revoked" }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QrDisplaysManager
        branches={branches}
        displays={[
          { id: DISPLAY, name: "Recepción", branchName: "Sucursal Centro", state: "online", at: "2026-12-15T10:00:00Z" },
          { id: QR, name: "Bodega", branchName: "Sucursal Centro", state: "pending_expired", at: "2026-12-15T09:00:00Z" },
        ]}
      />,
    );
    expect(screen.getByText("Vinculada · en línea")).toBeTruthy();
    expect(screen.getByText("Código vencido")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Revocar" }));
    expect(screen.getByText(/dejará de mostrar el QR/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/qr/displays/revoke", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ displayId: DISPLAY });
  });

  it("vincular: muestra el código agrupado UNA vez y la dirección de la tableta", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { ok: true, code: "created", displayId: DISPLAY, pairingCode: "ABCDE23456", expiresAt: "2026-12-15T10:15:00Z" })));
    render(<QrDisplaysManager branches={branches} displays={[]} />);
    expect(screen.getByText("Aún no hay pantallas vinculadas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Vincular una pantalla" }));
    fireEvent.change(screen.getByLabelText("Nombre de la pantalla"), { target: { value: "Recepción" } });
    fireEvent.click(screen.getByRole("button", { name: "Generar código" }));
    await screen.findByText("ABCDE-23456");
    expect(screen.getByText(/\/pantalla-qr/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("vincular: muestra el error del servidor y no muestra código", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, { ok: false, code: "too_many_displays", message: "Esta sucursal ya tiene 10 pantallas." })));
    render(<QrDisplaysManager branches={branches} displays={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Vincular una pantalla" }));
    fireEvent.change(screen.getByLabelText("Nombre de la pantalla"), { target: { value: "Recepción" } });
    fireEvent.click(screen.getByRole("button", { name: "Generar código" }));
    await screen.findByText("Esta sucursal ya tiene 10 pantallas.");
    expect(screen.queryByText(/ABCDE/)).toBeNull();
  });
});
