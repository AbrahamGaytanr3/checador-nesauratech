"use client";

import { Ban, Monitor, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { DisplayState } from "@/lib/qr/displays";
import { Alert, Badge, Button, Dialog, EmptyState, Field, Input, Select, Table, Td, Th } from "@/components/ui";

export type DisplayRow = {
  id: string;
  name: string;
  branchName: string;
  state: DisplayState;
  /** ISO: cuándo vence el código (pendiente) o cuándo se vio por última vez (vinculada). */
  at: string | null;
};
type Branch = { id: string; name: string };
type Created = { pairingCode: string; expiresAt: string; name: string };

const fmt = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "—";
const groupCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

const STATE_BADGE: Record<DisplayState, { tone: "success" | "warning" | "info" | "neutral"; label: string }> = {
  online: { tone: "success", label: "Vinculada · en línea" },
  stale: { tone: "warning", label: "Vinculada · sin señal reciente" },
  pending: { tone: "info", label: "Esperando el código" },
  pending_expired: { tone: "neutral", label: "Código vencido" },
};

/** Pantallas QR vinculadas de las sucursales a cargo: vincular con código de un solo uso y revocar. */
export function QrDisplaysManager({ branches, displays }: { branches: Branch[]; displays: DisplayRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [toRevoke, setToRevoke] = useState<DisplayRow | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setCreated(null);
    setError(null);
    router.refresh();
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/qr/displays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: form.get("branchId"), name: form.get("name") }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setError(body?.message ?? "No se pudo generar el código.");
        return;
      }
      setCreated({ pairingCode: body.pairingCode, expiresAt: body.expiresAt, name: String(form.get("name")) });
    } catch {
      setError("Sin conexión. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!toRevoke) return;
    setBusy(true);
    setRevokeError(null);
    try {
      const res = await fetch("/api/qr/displays/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayId: toRevoke.id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setRevokeError(body?.message ?? "No se pudo revocar.");
        return;
      }
      setToRevoke(null);
      router.refresh();
    } catch {
      setRevokeError("Sin conexión. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="pantallas-vinculadas" className="mt-8 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="pantallas-vinculadas" className="text-ink text-lg font-semibold">
            Pantallas vinculadas
          </h2>
          <p className="text-ink-muted text-sm">
            Tabletas de recepción que muestran el QR sin iniciar sesión. Cada una solo puede pedir el código de su sucursal.
          </p>
        </div>
        <Button onClick={() => setOpen(true)} icon={<Plus aria-hidden="true" className="size-5" />} disabled={branches.length === 0}>
          Vincular una pantalla
        </Button>
      </div>

      {displays.length === 0 ? (
        <EmptyState
          title="Aún no hay pantallas vinculadas"
          description="Vincula una tableta para que muestre el QR de la sucursal sin usar tu cuenta."
          icon={<Monitor aria-hidden="true" className="size-6" />}
        />
      ) : (
        <Table caption="Pantallas QR vinculadas">
          <thead>
            <tr>
              <Th>Pantalla</Th>
              <Th>Sucursal</Th>
              <Th>Estado</Th>
              <Th>Detalle</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {displays.map((d) => {
              const badge = STATE_BADGE[d.state];
              const pending = d.state === "pending" || d.state === "pending_expired";
              return (
                <tr key={d.id}>
                  <Td className="font-medium">{d.name}</Td>
                  <Td>{d.branchName}</Td>
                  <Td>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </Td>
                  <Td className="text-ink-muted" suppressHydrationWarning>
                    {pending ? (d.state === "pending" ? `El código vence ${fmt(d.at)}` : "Genera uno nuevo si aún la necesitas") : `Visto ${fmt(d.at)}`}
                  </Td>
                  <Td>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRevokeError(null);
                        setToRevoke(d);
                      }}
                      icon={<Ban aria-hidden="true" className="size-4" />}
                    >
                      {pending ? "Cancelar" : "Revocar"}
                    </Button>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      <Dialog
        open={open}
        onClose={close}
        title={created ? "Código de vinculación" : "Vincular una pantalla"}
        description={created ? undefined : "Genera un código de un solo uso y escríbelo en la tableta."}
      >
        {created ? (
          <div className="flex flex-col gap-4">
            <p className="text-ink-muted text-sm">
              Para <strong>{created.name}</strong>. Se muestra solo ahora: no se puede volver a ver.
            </p>
            <p className="bg-primary-light text-primary-dark rounded-xl py-4 text-center text-3xl font-bold tracking-widest tabular-nums" aria-label={`Código ${created.pairingCode.split("").join(" ")}`}>
              {groupCode(created.pairingCode)}
            </p>
            <ol className="text-ink flex list-decimal flex-col gap-1 pl-5 text-sm">
              <li>
                En la tableta abre <strong>{typeof window === "undefined" ? "" : window.location.origin}/pantalla-qr</strong>.
              </li>
              <li>Escribe el código. Vale hasta las {fmt(created.expiresAt)} y se usa una sola vez.</li>
              <li>Pulsa <strong>Pantalla completa</strong> y deja la tableta conectada a la corriente.</li>
            </ol>
            <Button onClick={close}>Listo</Button>
          </div>
        ) : (
          <form onSubmit={create} className="flex flex-col gap-4">
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Sucursal">
              {(p) => (
                <Select name="branchId" required defaultValue={branches[0]?.id} {...p}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Nombre de la pantalla" hint="Por ejemplo: Recepción o Tableta de la entrada.">
              {(p) => <Input name="name" required minLength={2} maxLength={60} autoComplete="off" {...p} />}
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={close}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Generando…" : "Generar código"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog
        open={toRevoke !== null}
        onClose={() => setToRevoke(null)}
        title={toRevoke && (toRevoke.state === "pending" || toRevoke.state === "pending_expired") ? "Cancelar vinculación" : "Revocar pantalla"}
        description={
          toRevoke && (toRevoke.state === "pending" || toRevoke.state === "pending_expired")
            ? "El código dejará de servir."
            : "La tableta dejará de mostrar el QR y los códigos vigentes que emitió se invalidan de inmediato."
        }
      >
        <div className="flex flex-col gap-4">
          {revokeError && <Alert tone="danger">{revokeError}</Alert>}
          <p className="text-ink text-sm">
            {toRevoke?.name} · {toRevoke?.branchName}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setToRevoke(null)}>
              Volver
            </Button>
            <Button variant="danger" onClick={revoke} disabled={busy}>
              {busy ? "Revocando…" : "Confirmar"}
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
