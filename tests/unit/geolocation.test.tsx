import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  GEO_OPTIONS,
  stateFromError,
  stateFromPosition,
  useGeolocation,
} from "@/components/checador/useGeolocation";

type Success = (p: GeolocationPosition) => void;
type Failure = (e: GeolocationPositionError) => void;

function fakeGeo(behavior: (ok: Success, fail: Failure) => void) {
  const getCurrentPosition = vi.fn<(ok: Success, fail: Failure, opts?: PositionOptions) => void>(
    (ok, fail) => behavior(ok, fail),
  );
  return { geo: { getCurrentPosition } as unknown as Geolocation, getCurrentPosition };
}
const position = (accuracy: number) =>
  ({ coords: { latitude: 21.1234567, longitude: -101.6812345, accuracy } }) as GeolocationPosition;
const error = (code: number) => ({ code }) as GeolocationPositionError;

describe("estados de geolocalización", () => {
  it("traduce cada error del navegador", () => {
    expect(stateFromError({ code: 1 })).toEqual({ status: "denied" });
    expect(stateFromError({ code: 2 })).toEqual({ status: "unavailable" });
    expect(stateFromError({ code: 3 })).toEqual({ status: "timeout" });
  });
  it("redondea coordenadas a 6 decimales y conserva la precisión", () => {
    expect(stateFromPosition(position(14.257))).toEqual({
      status: "granted",
      position: { latitude: 21.123457, longitude: -101.681235, accuracyM: 14.26 },
    });
  });
});

describe("useGeolocation", () => {
  it("pide alta precisión, sin caché y con 15 s de límite", async () => {
    const { geo, getCurrentPosition } = fakeGeo((ok) => ok(position(8)));
    const { result } = renderHook(() => useGeolocation(geo));
    await act(async () => {
      await result.current.request();
    });
    expect(getCurrentPosition.mock.calls[0]?.[2]).toEqual(GEO_OPTIONS);
    expect(GEO_OPTIONS).toEqual({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
    expect(result.current.state).toMatchObject({ status: "granted", position: { accuracyM: 8 } });
  });

  it("pasa por 'requesting' mientras espera", async () => {
    let resolve!: Success;
    const { geo } = fakeGeo((ok) => (resolve = ok));
    const { result } = renderHook(() => useGeolocation(geo));
    let p!: Promise<unknown>;
    act(() => {
      p = result.current.request();
    });
    expect(result.current.state).toEqual({ status: "requesting" });
    await act(async () => {
      resolve(position(20));
      await p;
    });
    expect(result.current.state.status).toBe("granted");
  });

  it.each([
    [1, "denied"],
    [2, "unavailable"],
    [3, "timeout"],
  ])("error %i → %s", async (code, status) => {
    const { geo } = fakeGeo((_ok, fail) => fail(error(code)));
    const { result } = renderHook(() => useGeolocation(geo));
    await act(async () => {
      expect(await result.current.request()).toEqual({ status });
    });
    expect(result.current.state).toEqual({ status });
  });

  it("sin API de geolocalización → no disponible", async () => {
    const { result } = renderHook(() => useGeolocation(undefined));
    await act(async () => {
      await result.current.request();
    });
    expect(result.current.state).toEqual({ status: "unavailable" });
  });

  it("dos solicitudes simultáneas comparten una sola lectura", async () => {
    let resolve!: Success;
    const { geo, getCurrentPosition } = fakeGeo((ok) => (resolve = ok));
    const { result } = renderHook(() => useGeolocation(geo));
    await act(async () => {
      const a = result.current.request();
      const b = result.current.request();
      resolve(position(5));
      await Promise.all([a, b]);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });
});
