"use client";

import { Maximize, Minimize, WifiOff } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, Button, Input, Label } from "@/components/ui";
import { refreshDelayMs } from "@/lib/qr/handler";

type Issued = {
  qrId: string;
  token: string;
  expiresAt: string;
  serverNow: string;
  branchName: string;
  displayName: string;
  timezone: string;
};
type Mode = "loading" | "pair" | "running";

/**
 * Pantalla dedicada de recepción. No usa sesión de persona: la tableta se vincula una vez con un código
 * y su credencial vive en una cookie httpOnly que solo sirve para pedir el QR de su sucursal.
 */
export function KioskScreen({ refreshSeconds }: { refreshSeconds: number }) {
  const [mode, setMode] = useState<Mode>("loading");
  const [pairMessage, setPairMessage] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const timer = useRef<number | null>(null);
  const skew = useRef(0);
  const issueRef = useRef<() => Promise<void>>(async () => undefined);

  const schedule = (ms: number) => {
    timer.current = window.setTimeout(() => void issueRef.current(), ms);
  };

  const issue = useCallback(async () => {
    if (timer.current) window.clearTimeout(timer.current);
    try {
      const res = await fetch("/api/qr/display/issue", { method: "POST", cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (res.status === 401) {
        setIssued(null);
        setImage(null);
        setProblem(null);
        setPairMessage(body?.code === "device_revoked" ? body.message : null);
        setMode("pair");
        return;
      }
      if (!res.ok || !body?.ok) {
        setProblem(body?.message ?? "No se pudo generar el código. Reintentando…");
        setOffline(false);
        schedule(res.status === 403 ? 60_000 : 10_000);
        return;
      }
      const data = body as Issued;
      skew.current = Date.parse(data.serverNow) - Date.now();
      const dataUrl = await QRCode.toDataURL(data.token, { errorCorrectionLevel: "M", margin: 2, width: 800 });
      setImage(dataUrl);
      setIssued(data);
      setProblem(null);
      setOffline(false);
      setMode("running");
      const ttl = Date.parse(data.expiresAt) - Date.parse(data.serverNow);
      schedule(refreshDelayMs(refreshSeconds, ttl));
    } catch {
      setOffline(true);
      schedule(10_000);
    }
  }, [refreshSeconds]);

  useEffect(() => {
    issueRef.current = issue;
  }, [issue]);

  // Al abrir: intenta con la credencial guardada; si no hay, pide el código.
  useEffect(() => {
    void issueRef.current();
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  // Reloj con la hora del servidor (no la del equipo).
  useEffect(() => {
    const tick = () => setNow(Date.now() + skew.current);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Pantalla encendida mientras se muestra el QR (si el navegador lo permite).
  useEffect(() => {
    if (mode !== "running") return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
        if (cancelled) await lock?.release();
      } catch {
        // Sin Wake Lock: depende de la configuración de la tableta.
      }
    };
    void request();
    const onVisible = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [mode]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    else await document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  if (mode === "loading") {
    return <p className="text-ink-muted grid min-h-dvh place-items-center text-lg">Cargando…</p>;
  }
  if (mode === "pair") {
    return <PairForm message={pairMessage} onPaired={() => { setMode("loading"); void issueRef.current(); }} />;
  }

  const remaining = issued && now !== null ? Math.max(0, Math.ceil((Date.parse(issued.expiresAt) - now) / 1000)) : null;
  const expired = remaining === 0;
  const clock =
    now !== null && issued
      ? new Intl.DateTimeFormat("es-MX", { timeZone: issued.timezone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now)
      : "";
  const date =
    now !== null && issued
      ? new Intl.DateTimeFormat("es-MX", { timeZone: issued.timezone, weekday: "long", day: "numeric", month: "long" }).format(now)
      : "";

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-3xl font-bold sm:text-4xl">{issued?.branchName}</p>
      <p className="text-ink-muted text-lg capitalize" suppressHydrationWarning>
        {date} · <span className="text-ink font-semibold tabular-nums">{clock}</span>
      </p>

      {(offline || problem) && (
        <div role="status" className="border-danger text-danger flex items-center gap-2 rounded-xl border-2 px-4 py-2 text-base font-semibold">
          <WifiOff aria-hidden="true" className="size-5" />
          {offline ? "Sin conexión. Reintentando…" : problem}
        </div>
      )}

      {image && issued && !expired ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador (data URL)
        <img
          src={image}
          alt={`Código QR de asistencia de ${issued.branchName}`}
          className="aspect-square w-[min(62vh,88vw)]"
        />
      ) : (
        <p className="text-ink-muted grid aspect-square w-[min(62vh,88vw)] place-items-center text-xl">
          Actualizando código…
        </p>
      )}

      <p className="text-xl font-semibold">Escanea con el checador de tu celular</p>
      {remaining !== null && !expired && (
        <p className="text-ink-muted text-base tabular-nums" aria-live="off">
          El código cambia solo · vence en {remaining} s
        </p>
      )}

      <div className="mt-2">
        <Button
          variant="ghost"
          onClick={toggleFullscreen}
          icon={fullscreen ? <Minimize aria-hidden="true" className="size-5" /> : <Maximize aria-hidden="true" className="size-5" />}
        >
          {fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
        </Button>
      </div>
    </div>
  );
}

function PairForm({ message, onPaired }: { message: string | null; onPaired: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/qr/display/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setError(body?.message ?? "No se pudo vincular. Intenta de nuevo.");
        return;
      }
      onPaired();
    } catch {
      setError("Sin conexión. Revisa el internet de la tableta e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
      <h1 className="text-2xl font-bold">Vincular esta pantalla</h1>
      <p className="text-ink-muted text-base">
        En el panel del checador, entra a <strong>Pantalla QR</strong>, pulsa <strong>Vincular una pantalla</strong> y escribe aquí el código
        que te muestra. El código vale 15 minutos y se usa una sola vez.
      </p>
      {message && <Alert tone="warning">{message}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="codigo-vinculacion">Código de vinculación</Label>
          <Input
            id="codigo-vinculacion"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            maxLength={14}
            placeholder="XXXXX-XXXXX"
            className="text-center text-2xl font-semibold tracking-widest"
            required
          />
        </div>
        <Button type="submit" disabled={busy || code.replace(/[^0-9A-Za-z]/g, "").length < 10}>
          {busy ? "Vinculando…" : "Vincular"}
        </Button>
      </form>
    </div>
  );
}
