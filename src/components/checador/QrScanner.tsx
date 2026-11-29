"use client";

import { CameraOff, Flashlight, FlashlightOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";

export type ScannerControls = { stop: () => void; setTorch?: (on: boolean) => Promise<void> };
/** Arranca la cámara trasera sobre `video` y llama `onText` con cada lectura. */
export type StartScanner = (video: HTMLVideoElement, onText: (text: string) => void) => Promise<ScannerControls>;

export const QR_TOKEN_PATTERN = /^[0-9a-f]{64}$/i;

type CameraError = "denied" | "no_camera" | "unsupported" | "failed";

export function cameraErrorFrom(error: unknown): CameraError {
  const name = (error as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "no_camera";
  if (name === "NotSupportedError" || name === "TypeError") return "unsupported";
  return "failed";
}

const CAMERA_MESSAGES: Record<CameraError, string> = {
  denied:
    "No diste permiso para usar la cámara. Actívalo en tu navegador: Android (Chrome) → candado junto a la dirección → Permisos → Cámara; iPhone → Ajustes → Safari → Cámara → Permitir.",
  no_camera: "No encontramos una cámara en este dispositivo. Usa un celular con cámara para escanear.",
  unsupported: "Tu navegador no permite usar la cámara aquí. Abre el checador en Chrome (Android) o Safari (iPhone) con https.",
  failed: "No pudimos encender la cámara. Cierra otras apps que la estén usando e intenta de nuevo.",
};

/** Implementación real con @zxing/browser (se carga solo al abrir el lector). */
export const zxingScanner: StartScanner = async (video, onText) => {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error("sin getUserMedia"), { name: "NotSupportedError" });
  }
  const { BrowserQRCodeReader } = await import("@zxing/browser");
  const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
  const controls = await reader.decodeFromConstraints(
    { video: { facingMode: { ideal: "environment" } }, audio: false },
    video,
    (result) => {
      if (result) onText(result.getText());
    },
  );
  const capabilities = controls.streamVideoCapabilitiesGet?.((t) => [t]) as
    | (MediaTrackCapabilities & { torch?: boolean })
    | undefined;
  return {
    stop: () => controls.stop(),
    setTorch: capabilities?.torch && controls.switchTorch ? (on) => controls.switchTorch!(on) : undefined,
  };
};

/**
 * Lector de QR con la cámara trasera. Al leer un token válido detiene la cámara y llama `onToken`.
 * El token solo se valida en forma aquí; la vigencia y la sucursal las decide el servidor.
 */
export function QrScanner({
  onToken,
  onCancel,
  start = zxingScanner,
}: {
  onToken: (token: string) => void;
  onCancel: () => void;
  start?: StartScanner;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<ScannerControls | null>(null);
  const done = useRef(false);
  const [error, setError] = useState<CameraError | null>(null);
  const [foreign, setForeign] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!video.current) return;
    let cancelled = false;
    done.current = false;
    start(video.current, (text) => {
      if (done.current) return;
      const token = text.trim();
      if (!QR_TOKEN_PATTERN.test(token)) {
        setForeign(true);
        return;
      }
      done.current = true;
      controls.current?.stop();
      onTokenRef.current(token.toLowerCase());
    })
      .then((c) => {
        if (cancelled || done.current) {
          c.stop();
          return;
        }
        controls.current = c;
        if (c.setTorch) setTorch(false);
      })
      .catch((e) => !cancelled && setError(cameraErrorFrom(e)));
    return () => {
      cancelled = true;
      controls.current?.stop();
      controls.current = null;
    };
  }, [start, attempt]);

  async function toggleTorch() {
    const c = controls.current;
    if (!c?.setTorch || torch === null) return;
    await c.setTorch(!torch).then(() => setTorch(!torch)).catch(() => setTorch(null));
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {error ? (
        <Alert tone="warning" title="Cámara no disponible" className="w-full text-left">
          {CAMERA_MESSAGES[error]}
          {error !== "no_camera" && error !== "unsupported" && (
            <span className="mt-2 block">
              <Button size="sm" variant="outline" onClick={() => (setError(null), setAttempt((n) => n + 1))}>
                Intentar de nuevo
              </Button>
            </span>
          )}
        </Alert>
      ) : (
        <div className="relative aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-slate-900">
          <video ref={video} className="size-full object-cover" muted playsInline aria-label="Vista de la cámara" />
          {/* Guía de encuadre */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="size-2/3 rounded-2xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
          </div>
        </div>
      )}
      {!error && (
        <p className="text-ink text-sm font-medium" role="status">
          Apunta al código QR de la pantalla de tu sucursal.
        </p>
      )}
      {foreign && !error && (
        <p className="text-warning text-sm font-medium" role="status">
          Ese código no es del checador. Escanea el QR que muestra la pantalla de tu sucursal.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {torch !== null && (
          <Button
            variant="outline"
            onClick={toggleTorch}
            icon={
              torch ? (
                <FlashlightOff aria-hidden="true" className="size-5" />
              ) : (
                <Flashlight aria-hidden="true" className="size-5" />
              )
            }
          >
            {torch ? "Apagar linterna" : "Encender linterna"}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel} icon={error ? <CameraOff aria-hidden="true" className="size-5" /> : <X aria-hidden="true" className="size-5" />}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
