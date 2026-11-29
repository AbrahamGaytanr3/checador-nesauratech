"use client";

import { useCallback, useRef, useState } from "react";

export type GeoPosition = { latitude: number; longitude: number; accuracyM: number };

export type GeoState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "granted"; position: GeoPosition }
  | { status: "denied" }
  | { status: "unavailable" }
  | { status: "timeout" };

export const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 0,
};

/** Traduce el error del navegador a un estado (función pura, probada en unitarias). */
export function stateFromError(error: { code: number }): GeoState {
  switch (error.code) {
    case 1: // PERMISSION_DENIED
      return { status: "denied" };
    case 3: // TIMEOUT
      return { status: "timeout" };
    default: // POSITION_UNAVAILABLE u otro
      return { status: "unavailable" };
  }
}

export function stateFromPosition(pos: {
  coords: { latitude: number; longitude: number; accuracy: number };
}): GeoState {
  return {
    status: "granted",
    position: {
      latitude: Number(pos.coords.latitude.toFixed(6)),
      longitude: Number(pos.coords.longitude.toFixed(6)),
      accuracyM: Math.round(pos.coords.accuracy * 100) / 100,
    },
  };
}

/**
 * Pide una lectura fresca del GPS. `request()` resuelve con el estado final
 * (también queda en `state` para mostrarlo en la interfaz).
 */
export function useGeolocation(geo: Geolocation | undefined = globalThis.navigator?.geolocation) {
  const [state, setState] = useState<GeoState>({ status: "idle" });
  const pending = useRef<Promise<GeoState> | null>(null);

  const request = useCallback((): Promise<GeoState> => {
    if (pending.current) return pending.current;
    if (!geo) {
      const s: GeoState = { status: "unavailable" };
      setState(s);
      return Promise.resolve(s);
    }
    setState({ status: "requesting" });
    pending.current = new Promise<GeoState>((resolve) => {
      geo.getCurrentPosition(
        (pos) => resolve(stateFromPosition(pos)),
        (err) => resolve(stateFromError(err)),
        GEO_OPTIONS,
      );
    }).then((s) => {
      pending.current = null;
      setState(s);
      return s;
    });
    return pending.current;
  }, [geo]);

  return { state, request };
}

export const GEO_MESSAGES: Record<Exclude<GeoState["status"], "idle" | "granted">, string> = {
  requesting: "Obteniendo tu ubicación…",
  denied: "No diste permiso para usar tu ubicación.",
  unavailable: "Tu dispositivo no pudo obtener la ubicación. Activa el GPS e intenta de nuevo.",
  timeout: "La ubicación tardó demasiado. Sal a un lugar abierto o acércate a una ventana e intenta de nuevo.",
};
