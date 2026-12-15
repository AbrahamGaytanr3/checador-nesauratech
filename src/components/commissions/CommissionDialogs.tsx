"use client";

import { Ban, CalendarDays, ExternalLink, LocateFixed, MessageCircle, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { TimezoneSelect } from "@/components/auth/TimezoneSelect";
import { ActionDialog } from "@/components/ops/ActionDialog";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import {
  cancelCommissionAction,
  createCommissionAction,
  updateCommissionDatesAction,
} from "@/lib/commissions/actions";
import type { FormState } from "@/lib/auth/actions";
import { shareMessage } from "./CommissionBits";

const textareaClass =
  "border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base";

/** Destino (nombre + punto + radio): mismo patrón que la geocerca de la sucursal. */
function DestinationFields({ state, defaultTimezone }: { state: Pick<FormState, "errors" | "values">; defaultTimezone: string }) {
  const latRef = useRef<HTMLInputElement>(null);
  const lngRef = useRef<HTMLInputElement>(null);
  const [coords, setCoords] = useState({ lat: state.values?.destLat ?? "", lng: state.values?.destLng ?? "" });
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  function useCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setGeoMessage("Tu navegador no permite obtener la ubicación.");
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        if (latRef.current) latRef.current.value = lat;
        if (lngRef.current) lngRef.current.value = lng;
        setCoords({ lat, lng });
        setGeoMessage(`Ubicación tomada (precisión aproximada: ${Math.round(pos.coords.accuracy)} m). Revísala antes de guardar.`);
        setLocating(false);
      },
      (err) => {
        setGeoMessage(
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso de ubicación. Actívalo en tu navegador o escribe las coordenadas."
            : "No pudimos obtener tu ubicación. Intenta de nuevo o escribe las coordenadas.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  const mapUrl =
    coords.lat && coords.lng
      ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(coords.lat)}&mlon=${encodeURIComponent(coords.lng)}#map=17/${encodeURIComponent(coords.lat)}/${encodeURIComponent(coords.lng)}`
      : null;

  return (
    <>
      <Field label="Nombre del destino" hint="Por ejemplo: Obra Tijuana, Cliente Querétaro." error={state.errors?.destinationName}>
        {(p) => <Input name="destinationName" required minLength={3} maxLength={80} defaultValue={state.values?.destinationName} {...p} />}
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Latitud" error={state.errors?.destLat}>
          {(p) => (
            <Input
              ref={latRef}
              name="destLat"
              inputMode="decimal"
              required
              defaultValue={state.values?.destLat}
              onChange={(e) => setCoords((c) => ({ ...c, lat: e.target.value }))}
              {...p}
            />
          )}
        </Field>
        <Field label="Longitud" error={state.errors?.destLng}>
          {(p) => (
            <Input
              ref={lngRef}
              name="destLng"
              inputMode="decimal"
              required
              defaultValue={state.values?.destLng}
              onChange={(e) => setCoords((c) => ({ ...c, lng: e.target.value }))}
              {...p}
            />
          )}
        </Field>
      </div>
      <Field label="Radio (metros)" hint="Entre 10 y 5000 m. Estar dentro de este radio permite registrar." error={state.errors?.radiusM}>
        {(p) => <Input name="radiusM" type="number" min={10} max={5000} step={1} required defaultValue={state.values?.radiusM ?? "150"} {...p} />}
      </Field>
      {geoMessage && <Alert tone="info">{geoMessage}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={useCurrentLocation} loading={locating} icon={<LocateFixed aria-hidden="true" className="size-4" />}>
          Usar mi ubicación actual
        </Button>
        {mapUrl && (
          <a
            href={mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary inline-flex min-h-11 items-center gap-1 px-2 font-semibold underline"
          >
            Ver en mapa <ExternalLink aria-hidden="true" className="size-4" />
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        )}
      </div>
      <Field label="Zona horaria del destino" hint="Define la hora que verá el colaborador y la de sus registros." error={state.errors?.timezone}>
        {(p) => <TimezoneSelect name="timezone" required defaultValue={state.values?.timezone ?? defaultTimezone} {...p} />}
      </Field>
    </>
  );
}

export function CreateCommissionDialog({
  employees,
  today,
  defaultTimezone,
}: {
  employees: { id: string; label: string }[];
  today: string;
  defaultTimezone: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Nueva comisión"
      triggerVariant="primary"
      triggerIcon={<Plus aria-hidden="true" className="size-4" />}
      title="Nueva comisión"
      description="Mientras dure, el colaborador registra solo en el destino (con GPS) y no en su sucursal."
      action={createCommissionAction}
      hidden={{}}
      submitLabel="Crear comisión"
    >
      {(state) => (
        <>
          <Field label="Colaborador" error={state.errors?.employeeId}>
            {(p) => (
              <Select name="employeeId" required defaultValue={state.values?.employeeId ?? ""} {...p}>
                <option value="" disabled>
                  Elige un colaborador
                </option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <DestinationFields state={state} defaultTimezone={defaultTimezone} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Del" error={state.errors?.startsOn}>
              {(p) => <Input type="date" name="startsOn" required defaultValue={state.values?.startsOn ?? today} {...p} />}
            </Field>
            <Field label="Al (incluido)" error={state.errors?.endsOn}>
              {(p) => <Input type="date" name="endsOn" required defaultValue={state.values?.endsOn ?? today} {...p} />}
            </Field>
          </div>
          <Field label="Notas (opcional)" error={state.errors?.notes}>
            {(p) => <textarea name="notes" maxLength={500} rows={2} defaultValue={state.values?.notes} className={textareaClass} {...p} />}
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function CancelCommissionDialog({ commissionId, summary }: { commissionId: string; summary: string }) {
  return (
    <ActionDialog
      triggerLabel="Cancelar"
      triggerVariant="ghost"
      triggerIcon={<Ban aria-hidden="true" className="size-4" />}
      title="Cancelar comisión"
      description={`${summary}. El colaborador vuelve a registrar en su sucursal; los registros ya hechos se conservan.`}
      action={cancelCommissionAction}
      hidden={{ commissionId }}
      submitLabel="Cancelar comisión"
      submitVariant="danger"
    >
      {(state) => (
        <Field label="Motivo" hint="Mínimo 10 caracteres. Queda en la auditoría." error={state.errors?.reason}>
          {(p) => <textarea name="reason" required minLength={10} maxLength={500} rows={3} defaultValue={state.values?.reason} className={textareaClass} {...p} />}
        </Field>
      )}
    </ActionDialog>
  );
}

/** Abre WhatsApp con el mensaje armado. Solo comparte texto: no envía nada por sí solo. */
export function EditCommissionDatesDialog({
  commissionId,
  summary,
  startsOn,
  endsOn,
  started,
}: {
  commissionId: string;
  summary: string;
  startsOn: string;
  endsOn: string;
  /** Si ya empezó, el inicio no se puede mover al pasado (el servidor lo valida). */
  started: boolean;
}) {
  return (
    <ActionDialog
      triggerLabel="Editar fechas"
      triggerVariant="outline"
      triggerIcon={<CalendarDays aria-hidden="true" className="size-4" />}
      title="Editar fechas de la comisión"
      description={`${summary}. Puedes extender o acortar los días. Los días que ya tienen registros no se pueden quitar.`}
      action={updateCommissionDatesAction}
      hidden={{ commissionId }}
      submitLabel="Guardar fechas"
    >
      {(state) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Del" error={state.errors?.startsOn} hint={started ? "Ya empezó: el inicio no puede ser anterior a hoy." : undefined}>
              {(p) => <Input type="date" name="startsOn" required defaultValue={state.values?.startsOn ?? startsOn} {...p} />}
            </Field>
            <Field label="Al (incluido)" error={state.errors?.endsOn}>
              {(p) => <Input type="date" name="endsOn" required defaultValue={state.values?.endsOn ?? endsOn} {...p} />}
            </Field>
          </div>
          <Field label="Motivo" hint="Mínimo 10 caracteres. Queda en la auditoría." error={state.errors?.reason}>
            {(p) => <textarea name="reason" required minLength={10} maxLength={500} rows={3} defaultValue={state.values?.reason} className={textareaClass} {...p} />}
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function ShareCommissionButton(props: {
  employeeName: string;
  destinationName: string;
  startsOn: string;
  endsOn: string;
  lat: number;
  lng: number;
}) {
  function share() {
    const text = shareMessage({ ...props, appUrl: window.location.origin });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }
  return (
    <Button type="button" size="sm" variant="ghost" onClick={share} icon={<MessageCircle aria-hidden="true" className="size-4" />}>
      Compartir por WhatsApp
    </Button>
  );
}
