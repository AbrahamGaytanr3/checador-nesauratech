"use client";

import { CheckCircle2, Coffee, Fingerprint, LogIn, LogOut, MapPin, RotateCw, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { startAttempt, type Attempt } from "@/lib/attendance/attempt";
import { attendanceCodeHint, attendanceCodeUi } from "@/lib/attendance/codes";
import { formatTime } from "@/lib/attendance/format";
import type { AttendanceEventType, RegistrationMethod } from "@/lib/attendance/schemas";
import { submitAttendance, type SubmitOutcome } from "@/lib/attendance/submit";
import { GEO_MESSAGES, useGeolocation } from "./useGeolocation";

const METHOD_LABEL = { gps: "GPS", qr: "QR", gps_qr: "GPS + QR", manual: "Manual" } as const;

const actionIcon: Record<AttendanceEventType, typeof LogIn> = {
  check_in: LogIn,
  break_start: Coffee,
  break_end: Coffee,
  check_out: LogOut,
};

const confirmedLabel: Record<AttendanceEventType, string> = {
  check_in: "Entrada registrada",
  break_start: "Inicio de descanso registrado",
  break_end: "Fin de descanso registrado",
  check_out: "Salida registrada",
};

const actionVerb: Record<AttendanceEventType, string> = {
  check_in: "Registrar entrada",
  break_start: "Iniciar descanso",
  break_end: "Terminar descanso",
  check_out: "Registrar salida",
};

type Phase =
  | { name: "idle" }
  | { name: "locating"; eventType: AttendanceEventType }
  | { name: "sending"; eventType: AttendanceEventType }
  | { name: "confirmed"; data: Extract<SubmitOutcome, { kind: "ok" }>["data"] }
  | { name: "rejected"; eventType: AttendanceEventType; code: string; message: string }
  | { name: "network_error"; eventType: AttendanceEventType; message: string }
  | { name: "geo_error"; eventType: AttendanceEventType; status: "denied" | "unavailable" | "timeout" };

export type CheckInPanelProps = {
  method: RegistrationMethod;
  allowedActions: AttendanceEventType[];
  /** Para pruebas: permite inyectar fetch y geolocalización. */
  deps?: { fetchFn?: typeof fetch; geolocation?: Geolocation; onConfirmed?: () => void };
};

/**
 * Botón de registro. Nunca muestra un movimiento como registrado sin `ok: true` del servidor.
 */
export function CheckInPanel({ method, allowedActions, deps }: CheckInPanelProps) {
  const router = useRouter();
  const geo = useGeolocation(deps?.geolocation ?? globalThis.navigator?.geolocation);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const attempt = useRef<Attempt | null>(null);
  const busy = useRef(false);
  const usesGps = method === "gps" || method === "gps_qr";
  const usesQr = method === "qr" || method === "gps_qr";

  async function register(eventType: AttendanceEventType) {
    if (busy.current) return; // doble clic: un solo intento en curso
    busy.current = true;
    attempt.current = startAttempt(attempt.current, eventType);
    const { idempotencyKey } = attempt.current;
    try {
      let coords: { latitude: number; longitude: number; accuracyM: number } | undefined;
      if (usesGps) {
        setPhase({ name: "locating", eventType });
        const g = await geo.request();
        if (g.status !== "granted") {
          setPhase({
            name: "geo_error",
            eventType,
            status: g.status === "denied" ? "denied" : g.status === "timeout" ? "timeout" : "unavailable",
          });
          return; // el intento sigue abierto: el reintento usa la misma llave
        }
        coords = g.position;
      }
      setPhase({ name: "sending", eventType });
      const outcome = await submitAttendance(
        { eventType, idempotencyKey, ...coords },
        { fetchFn: deps?.fetchFn },
      );
      if (outcome.kind === "network_error") {
        setPhase({ name: "network_error", eventType, message: outcome.message });
        return;
      }
      attempt.current = null; // respuesta definitiva del servidor
      if (outcome.kind === "ok") {
        setPhase({ name: "confirmed", data: outcome.data });
        navigator.vibrate?.(80);
        router.refresh();
        deps?.onConfirmed?.();
      } else {
        setPhase({ name: "rejected", eventType, code: outcome.code, message: outcome.message });
        if (outcome.code === "invalid_sequence" || outcome.code === "duplicate_event") router.refresh();
      }
    } finally {
      busy.current = false;
    }
  }

  if (phase.name === "confirmed") {
    const d = phase.data;
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status" aria-live="assertive">
        <div className="bg-success-light text-success grid size-24 place-items-center rounded-full">
          <CheckCircle2 aria-hidden="true" className="size-14" />
        </div>
        <div>
          <p className="text-ink text-xl font-bold">{confirmedLabel[d.event_type]}</p>
          <p className="text-ink mt-1 text-4xl font-bold tabular-nums">
            {formatTime(d.server_timestamp, d.timezone)}
          </p>
          <p className="text-ink-muted mt-1 text-sm">
            Hora oficial del servidor{d.method ? ` · ${METHOD_LABEL[d.method]}` : ""}
          </p>
          {d.code === "replayed" && (
            <p className="text-ink-muted mt-1 text-xs">Ya estaba guardado; no se duplicó.</p>
          )}
        </div>
        <Button variant="outline" onClick={() => setPhase({ name: "idle" })}>
          Listo
        </Button>
      </div>
    );
  }

  const [primary, ...secondary] = allowedActions;
  const working = phase.name === "locating" || phase.name === "sending";
  const PrimaryIcon = primary ? actionIcon[primary] : Fingerprint;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {usesQr && (
        <Alert tone="warning" className="w-full text-left">
          Tu sucursal pide código QR. El lector de QR todavía no está disponible en esta versión.
        </Alert>
      )}
      {primary && (
        <button
          type="button"
          onClick={() => register(primary)}
          disabled={working}
          aria-busy={working}
          className="border-primary-light bg-primary hover:bg-primary-hover focus-visible:ring-primary-dark grid size-48 place-items-center rounded-full border-8 text-white shadow-lg focus-visible:ring-4 focus-visible:outline-none disabled:opacity-80"
        >
          <span className="flex flex-col items-center gap-2">
            {working ? (
              <span className="size-14 animate-spin rounded-full border-4 border-white/40 border-t-white" aria-hidden="true" />
            ) : (
              <PrimaryIcon aria-hidden="true" className="size-14" />
            )}
            <span className="px-6 text-base leading-tight font-semibold">
              {phase.name === "locating"
                ? "Obteniendo ubicación…"
                : phase.name === "sending"
                  ? "Registrando…"
                  : actionVerb[primary]}
            </span>
          </span>
        </button>
      )}
      {secondary.map((a) => {
        const Icon = actionIcon[a];
        return (
          <Button
            key={a}
            variant="outline"
            onClick={() => register(a)}
            disabled={working}
            icon={<Icon aria-hidden="true" className="size-5" />}
          >
            {actionVerb[a]}
          </Button>
        );
      })}

      {usesGps && geo.state.status === "granted" && phase.name !== "geo_error" && (
        <p className="text-ink-muted flex items-center gap-1 text-xs">
          <MapPin aria-hidden="true" className="size-3.5" />
          Precisión de tu ubicación: ±{Math.round(geo.state.position.accuracyM)} m
        </p>
      )}

      <div className="w-full text-left" aria-live="polite">
        {phase.name === "rejected" && (
          <Alert tone={attendanceCodeUi[phase.code as keyof typeof attendanceCodeUi]?.tone ?? "danger"}
            title={attendanceCodeUi[phase.code as keyof typeof attendanceCodeUi]?.title ?? "No se registró"}>
            {phase.message}
            {attendanceCodeHint[phase.code] && <span className="mt-1 block font-medium">{attendanceCodeHint[phase.code]}</span>}
          </Alert>
        )}
        {phase.name === "network_error" && (
          <Alert tone="danger" title="No se pudo confirmar el registro">
            {phase.message}
            <RetryButton onClick={() => register(phase.eventType)} />
          </Alert>
        )}
        {phase.name === "geo_error" && (
          <Alert tone="warning" title="Necesitamos tu ubicación">
            {GEO_MESSAGES[phase.status]}
            {phase.status === "denied" && <PermissionHelp />}
            <RetryButton onClick={() => register(phase.eventType)} />
          </Alert>
        )}
      </div>
    </div>
  );
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <span className="mt-2 block">
      <Button size="sm" variant="outline" onClick={onClick} icon={<RotateCw aria-hidden="true" className="size-4" />}>
        Reintentar
      </Button>
    </span>
  );
}

function PermissionHelp() {
  return (
    <details className="mt-2">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold">
        <Smartphone aria-hidden="true" className="size-4" /> Cómo activar la ubicación
      </summary>
      <ul className="mt-1 list-disc pl-5">
        <li>
          <strong>Android (Chrome):</strong> toca el candado junto a la dirección → Permisos → Ubicación →
          Permitir. Revisa también que la ubicación del teléfono esté encendida.
        </li>
        <li>
          <strong>iPhone (Safari):</strong> Ajustes → Privacidad y seguridad → Localización → Safari (o la app
          instalada) → “Mientras se usa”, y activa “Ubicación exacta”.
        </li>
      </ul>
    </details>
  );
}
