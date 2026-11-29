"use client";

import { Ban, Maximize, Minimize, RefreshCw } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Field, Select } from "@/components/ui";
import { refreshDelayMs } from "@/lib/qr/handler";

type Issued = { qrId: string; token: string; expiresAt: string; serverNow: string };
type Branch = { id: string; name: string };

/**
 * Pantalla del QR dinámico de una sucursal. El contenido del QR es SOLO el token;
 * la vigencia, la sucursal y la revocación las valida la base de datos al registrar.
 */
export function QrDisplay({ branches, refreshSeconds }: { branches: Branch[]; refreshSeconds: number }) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [issued, setIssued] = useState<Issued | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [kiosk, setKiosk] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  /** Diferencia servidor − equipo, para la cuenta regresiva. */
  const skew = useRef(0);
  /** Siguiente emisión programada (ref para poder reprogramarse a sí misma). */
  const issueRef = useRef<(branch: string) => Promise<void>>(async () => undefined);
  const scheduleNext = (branch: string, ms: number) => {
    timer.current = window.setTimeout(() => void issueRef.current(branch), ms);
  };

  const issue = useCallback(async (forBranch: string) => {
    if (timer.current) window.clearTimeout(timer.current);
    try {
      const res = await fetch("/api/qr/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: forBranch }),
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        setError(body.message ?? "No se pudo generar el código.");
        setIssued(null);
        if (res.status >= 500) scheduleNext(forBranch, 10_000);
        return;
      }
      const data = body as Issued;
      skew.current = Date.parse(data.serverNow) - Date.now();
      setImage(
        await QRCode.toDataURL(data.token, { errorCorrectionLevel: "M", margin: 2, width: 640 }),
      );
      setIssued(data);
      setError(null);
      const ttl = Date.parse(data.expiresAt) - Date.parse(data.serverNow);
      scheduleNext(forBranch, refreshDelayMs(refreshSeconds, ttl));
    } catch {
      setError("Sin conexión. Reintentando en 10 s…");
      scheduleNext(forBranch, 10_000);
    }
  }, [refreshSeconds]);

  useEffect(() => {
    issueRef.current = issue;
  }, [issue]);

  useEffect(() => {
    if (!branchId) return;
    scheduleNext(branchId, 0);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [branchId, issue]);

  // Cuenta regresiva con la hora del servidor.
  useEffect(() => {
    if (!issued) return;
    const tick = () =>
      setRemaining(Math.max(0, Math.ceil((Date.parse(issued.expiresAt) - (Date.now() + skew.current)) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [issued]);

  // Modo kiosco: pantalla completa y evitar que la pantalla se apague (si el navegador lo permite).
  useEffect(() => {
    if (!kiosk) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
        if (cancelled) await lock?.release();
      } catch {
        // Sin Wake Lock: la pantalla puede apagarse según la configuración del equipo.
      }
    };
    void request();
    const onVisible = () => document.visibilityState === "visible" && void request();
    const onFullscreen = () => !document.fullscreenElement && setKiosk(false);
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      cancelled = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [kiosk]);

  async function toggleKiosk() {
    if (kiosk) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setKiosk(false);
      return;
    }
    await container.current?.requestFullscreen?.().catch(() => undefined);
    setKiosk(true);
  }

  async function revoke() {
    if (!issued) return;
    const res = await fetch("/api/qr/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qrId: issued.qrId }),
    }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !body?.ok) {
      setError(body?.message ?? "No se pudo revocar el código.");
      return;
    }
    setNotice("Código anterior revocado. Se generó uno nuevo.");
    await issue(branchId);
  }

  const branchName = branches.find((b) => b.id === branchId)?.name ?? "";

  if (branches.length === 0) {
    return <Alert tone="warning">No tienes sucursales activas a tu cargo.</Alert>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <Card className="flex flex-col gap-4">
        <Field label="Sucursal">
          {(p) => (
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} {...p}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button onClick={toggleKiosk} icon={<Maximize aria-hidden="true" className="size-5" />}>
          Modo pantalla completa
        </Button>
        <Button variant="outline" onClick={() => issue(branchId)} icon={<RefreshCw aria-hidden="true" className="size-5" />}>
          Generar código nuevo
        </Button>
        <Button variant="danger" onClick={revoke} disabled={!issued} icon={<Ban aria-hidden="true" className="size-5" />}>
          Revocar código actual
        </Button>
        {notice && <Alert tone="success">{notice}</Alert>}
      </Card>

      <div
        ref={container}
        className={
          kiosk
            ? "fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6"
            : "lg:col-span-2"
        }
      >
        <Card className={kiosk ? "flex flex-col items-center gap-4 border-0 shadow-none" : "flex flex-col items-center gap-4 py-8"}>
          <p className="text-ink text-center text-xl font-bold">{branchName}</p>
          {error && <Alert tone="danger">{error}</Alert>}
          {image && issued ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador (data URL)
            <img
              src={image}
              alt={`Código QR de asistencia de ${branchName}`}
              className={kiosk ? "aspect-square w-[min(80vh,90vw)]" : "aspect-square w-full max-w-sm"}
            />
          ) : (
            !error && <p className="text-ink-muted py-24">Generando código…</p>
          )}
          {issued && remaining !== null && (
            <p className="text-ink text-lg font-semibold tabular-nums" aria-live="off">
              Se renueva automáticamente · vence en {remaining} s
            </p>
          )}
          <p className="text-ink-muted text-center text-sm">
            Abre el checador en tu celular y escanea este código para registrar tu asistencia.
          </p>
          {kiosk && (
            <Button variant="ghost" onClick={toggleKiosk} icon={<Minimize aria-hidden="true" className="size-5" />}>
              Salir de pantalla completa
            </Button>
          )}
        </Card>
      </div>
    </div>
  );
}
