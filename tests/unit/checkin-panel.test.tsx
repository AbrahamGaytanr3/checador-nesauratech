import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckInPanel } from "@/components/checador/CheckInPanel";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const accepted = (key: string, code = "accepted") => ({
  ok: true,
  code,
  event_id: "9b2c1a3e-1d1f-4b7a-9e0e-7c6b5a4d3e2f",
  event_type: "check_in",
  server_timestamp: "2026-11-29T14:02:11Z",
  timezone: "America/Mexico_City",
  method: "gps",
  message: "Entrada registrada.",
  key,
});

const geoOk = {
  getCurrentPosition: (ok: PositionCallback) =>
    ok({ coords: { latitude: 21.12, longitude: -101.68, accuracy: 9 } } as GeolocationPosition),
} as unknown as Geolocation;

function jsonResponse(status: number, body: unknown) {
  return { status, json: async () => body } as unknown as Response;
}

function bodies(fetchFn: ReturnType<typeof vi.fn>) {
  return fetchFn.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string));
}

beforeEach(() => refresh.mockReset());

describe("CheckInPanel", () => {
  it("doble clic rápido envía UNA sola solicitud y confirma solo con ok:true", async () => {
    let release!: (r: Response) => void;
    const fetchFn = vi.fn(() => new Promise<Response>((r) => (release = r)));
    render(<CheckInPanel method="gps" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: geoOk }} />);
    const btn = screen.getByRole("button", { name: /registrar entrada/i });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    // Mientras no responde el servidor no hay confirmación.
    expect(screen.queryByText(/registrada/i)).not.toBeInTheDocument();
    release(jsonResponse(200, accepted("x")));
    expect(await screen.findByText("Entrada registrada")).toBeInTheDocument();
    expect(screen.getByText("08:02")).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();
    expect(bodies(fetchFn)[0]).toMatchObject({ eventType: "check_in", latitude: 21.12, accuracyM: 9 });
  });

  it("con error de red ofrece Reintentar y reutiliza la MISMA llave", async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse(200, accepted("x", "replayed")));
    render(<CheckInPanel method="gps" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: geoOk }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    expect(await screen.findByText("No se pudo confirmar el registro")).toBeInTheDocument();
    expect(screen.queryByText("Entrada registrada")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /reintentar/i }));
    expect(await screen.findByText("Entrada registrada")).toBeInTheDocument();
    expect(screen.getByText(/no se duplicó/i)).toBeInTheDocument();
    const [first, second] = bodies(fetchFn);
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
  });

  it("un rechazo muestra el message del servidor y la acción sugerida; el siguiente intento usa otra llave", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(422, { ok: false, code: "outside_geofence", message: "Estás a 350 m de tu sucursal." }),
      );
    render(<CheckInPanel method="gps" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: geoOk }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    expect(await screen.findByText("Estás a 350 m de tu sucursal.")).toBeInTheDocument();
    expect(screen.getByText("Fuera de la sucursal")).toBeInTheDocument();
    expect(screen.getByText(/acércate a tu sucursal/i)).toBeInTheDocument();
    expect(screen.queryByText("Entrada registrada")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    const [a, b] = bodies(fetchFn);
    expect(b.idempotencyKey).not.toBe(a.idempotencyKey);
  });

  it("sin permiso de ubicación no envía nada y explica cómo activarlo", async () => {
    const fetchFn = vi.fn();
    const denied = {
      getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) =>
        fail({ code: 1 } as GeolocationPositionError),
    } as unknown as Geolocation;
    render(<CheckInPanel method="gps" allowedActions={["check_in"]} deps={{ fetchFn, geolocation: denied }} />);
    fireEvent.click(screen.getByRole("button", { name: /registrar entrada/i }));
    expect(await screen.findByText(/no diste permiso/i)).toBeInTheDocument();
    expect(screen.getByText(/cómo activar la ubicación/i)).toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("muestra solo las acciones permitidas por el servidor", () => {
    render(
      <CheckInPanel method="gps" allowedActions={["break_start", "check_out"]} deps={{ fetchFn: vi.fn(), geolocation: geoOk }} />,
    );
    expect(screen.getByRole("button", { name: /iniciar descanso/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /registrar salida/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /registrar entrada/i })).not.toBeInTheDocument();
  });
});
