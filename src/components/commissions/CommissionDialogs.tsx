"use client";

import { Ban, CalendarDays, Clock, ExternalLink, LocateFixed, MapPin, MessageCircle, Plus, RotateCcw, Search } from "lucide-react";
import { useRef, useState } from "react";
import { TimezoneSelect } from "@/components/auth/TimezoneSelect";
import { ActionDialog } from "@/components/ops/ActionDialog";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import {
  cancelCommissionAction,
  cancelCommissionGroupAction,
  clearCommissionShiftAction,
  createCommissionAction,
  setCommissionShiftAction,
  updateCommissionDatesAction,
} from "@/lib/commissions/actions";
import { MAX_COMMISSION_BATCH, SHIFT_DEFAULTS } from "@/lib/validation/commissions";
import { DAY_LABELS } from "@/lib/validation/ops";
import type { FormState } from "@/lib/auth/actions";
import { longitudeLooksMissingMinus, parseCoordinates, suggestDestinationName } from "@/lib/commissions/geo";
import { shareMessage } from "./CommissionBits";
import { EmployeePicker, type PickerEmployee } from "./EmployeePicker";

type Hit = { label: string; lat: string; lng: string };

const textareaClass =
  "border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base";

/** Destino (nombre + punto + radio): mismo patrón que la geocerca de la sucursal. */
function DestinationFields({ state, defaultTimezone }: { state: Pick<FormState, "errors" | "values">; defaultTimezone: string }) {
  const latRef = useRef<HTMLInputElement>(null);
  const lngRef = useRef<HTMLInputElement>(null);
  const [coords, setCoords] = useState({ lat: state.values?.destLat ?? "", lng: state.values?.destLng ?? "" });
  const [timezone, setTimezone] = useState(state.values?.timezone ?? defaultTimezone);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[]>([]);

  function applyPoint(lat: string, lng: string, label?: string) {
    if (latRef.current) latRef.current.value = lat;
    if (lngRef.current) lngRef.current.value = lng;
    setCoords({ lat, lng });
    setHits([]);
    // Solo sugiere el nombre si la persona aún no escribió uno.
    if (label && nameRef.current && !nameRef.current.value.trim()) {
      const suggested = suggestDestinationName(label);
      if (suggested.length >= 3) nameRef.current.value = suggested;
    }
  }

  async function searchPlace() {
    setSearchMessage(null);
    setHits([]);
    const text = query.trim();
    if (text.length < 3) {
      setSearchMessage("Escribe una dirección, un lugar, un enlace de Google Maps o las coordenadas.");
      return;
    }
    // Enlaces y coordenadas se leen aquí mismo, sin red.
    const parsed = parseCoordinates(text);
    if (parsed.kind === "point") {
      applyPoint(parsed.point.lat, parsed.point.lng);
      setSearchMessage("Ubicación tomada del enlace o las coordenadas. Revísala en el mapa antes de guardar.");
      return;
    }
    setSearching(true);
    try {
      const res = await fetch("/api/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        results?: Hit[];
        approximate?: boolean;
        level?: "exact" | "street" | "zone";
      } | null;
      if (!res.ok || !data?.ok) {
        setSearchMessage(data?.message ?? "No se pudo buscar la dirección. Intenta de nuevo o pega las coordenadas.");
      } else if (!data.results?.length) {
        setSearchMessage(
          "No encontramos esa dirección en el mapa. En Google Maps toca y mantén el punto, copia las coordenadas (o comparte el enlace) y pégalas aquí.",
        );
      } else {
        setHits(data.results);
        if (data.level === "zone") {
          setSearchMessage(
            "No encontramos la calle: estos resultados son de la zona o ciudad. Elige uno y ajusta con las coordenadas o el enlace de Google Maps.",
          );
        } else if (data.approximate) {
          setSearchMessage(
            "Resultado aproximado: el mapa no tiene el número exacto, así que el punto es de la calle o la zona. Revísalo con «Ver en mapa» o pega las coordenadas de Google Maps.",
          );
        } else {
          setSearchMessage(
            data.results.length === 1 ? "Encontramos 1 resultado. Tócalo para usarlo." : "Elige el resultado correcto.",
          );
        }
      }
    } catch {
      setSearchMessage("Sin conexión. Revisa tu internet o pega las coordenadas.");
    } finally {
      setSearching(false);
    }
  }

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
      <div className="border-line bg-canvas space-y-2 rounded-xl border p-3">
        <Field
          label="Buscar el destino"
          hint="Escribe la dirección o el lugar, o pega un enlace de Google Maps (también los cortos) o las coordenadas. Con enlace o coordenadas el punto es exacto."
        >
          {(p) => (
            <Input
              {...p}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void searchPlace();
                }
              }}
              placeholder="Ej. Av. Insurgentes Sur 1602, CDMX"
              maxLength={300}
              autoComplete="off"
            />
          )}
        </Field>
        <Button type="button" size="sm" onClick={() => void searchPlace()} loading={searching} icon={<Search aria-hidden="true" className="size-4" />}>
          Buscar
        </Button>
        {searchMessage && (
          <p role="status" className="text-ink-muted text-sm">
            {searchMessage}
          </p>
        )}
        {hits.length > 0 && (
          <ul className="space-y-1.5">
            {hits.map((h) => (
              <li key={`${h.lat},${h.lng}`}>
                <button
                  type="button"
                  onClick={() => {
                    applyPoint(h.lat, h.lng, h.label);
                    setSearchMessage(`Ubicación elegida: ${h.label}. Revísala en el mapa antes de guardar.`);
                  }}
                  className="border-line bg-surface hover:bg-primary-light flex min-h-11 w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm"
                >
                  <MapPin aria-hidden="true" className="text-primary mt-0.5 size-4 shrink-0" />
                  <span>{h.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-ink-muted text-xs">Búsqueda con datos de © OpenStreetMap contributors.</p>
      </div>
      <Field label="Nombre del destino" hint="Por ejemplo: Obra Tijuana, Cliente Querétaro." error={state.errors?.destinationName}>
        {(p) => <Input ref={nameRef} name="destinationName" required minLength={3} maxLength={80} defaultValue={state.values?.destinationName} {...p} />}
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
      {longitudeLooksMissingMinus(timezone, coords.lng) && (
        <Alert tone="warning">
          La longitud es positiva. En México y América suele ser negativa (por ejemplo, -101.73). ¿Faltó el signo menos? Revisa el punto con «Ver en mapa» antes de guardar.
        </Alert>
      )}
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
        {(p) => <TimezoneSelect name="timezone" required defaultValue={state.values?.timezone ?? defaultTimezone} onChange={(e) => setTimezone(e.target.value)} {...p} />}
      </Field>
    </>
  );
}

export type ShiftValues = {
  startTime: string;
  endTime: string;
  breakMinutes: string;
  toleranceMinutes: string;
  days: number[];
};

/** Entrada/salida, descanso, tolerancia y días del turno especial (mismos campos que un horario). */
function ShiftFields({ state, current }: { state: Pick<FormState, "errors" | "values">; current?: ShiftValues }) {
  const base: ShiftValues = current ?? { ...SHIFT_DEFAULTS, days: [...SHIFT_DEFAULTS.days] };
  const v = state.values;
  const checked = v?.days !== undefined ? v.days.split(",").filter(Boolean).map(Number) : base.days;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Entrada" error={state.errors?.startTime}>
          {(p) => <Input type="time" name="startTime" required defaultValue={v?.startTime ?? base.startTime} {...p} />}
        </Field>
        <Field label="Salida" hint="Si es antes que la entrada, termina al día siguiente." error={state.errors?.endTime}>
          {(p) => <Input type="time" name="endTime" required defaultValue={v?.endTime ?? base.endTime} {...p} />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Descanso (min)" error={state.errors?.breakMinutes}>
          {(p) => <Input type="number" name="breakMinutes" min={0} max={240} required defaultValue={v?.breakMinutes ?? base.breakMinutes} {...p} />}
        </Field>
        <Field label="Tolerancia (min)" hint="Después cuenta como retardo." error={state.errors?.toleranceMinutes}>
          {(p) => <Input type="number" name="toleranceMinutes" min={0} max={120} required defaultValue={v?.toleranceMinutes ?? base.toleranceMinutes} {...p} />}
        </Field>
      </div>
      <fieldset>
        <legend className="text-ink mb-1 block text-sm font-medium">Días que trabaja en la comisión</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(DAY_LABELS).map(([num, label]) => (
            <label
              key={num}
              className="border-line has-checked:border-primary has-checked:bg-primary-light flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm"
            >
              <input type="checkbox" name="days" value={num} defaultChecked={checked.includes(Number(num))} />
              {label}
            </label>
          ))}
        </div>
        {state.errors?.days && <p className="text-danger mt-1 text-xs font-medium">{state.errors.days}</p>}
      </fieldset>
    </div>
  );
}

/** Casilla «Turno especial» del formulario de nueva comisión: muestra los campos solo si se marca. */
function ShiftSection({ state }: { state: Pick<FormState, "errors" | "values"> }) {
  const [on, setOn] = useState(state.values?.useShift === "on");
  return (
    <div className="border-line space-y-3 rounded-xl border p-3">
      <label className="flex min-h-11 cursor-pointer items-start gap-2 text-sm font-medium">
        <input type="checkbox" name="useShift" className="mt-1" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>
          Usar un turno especial durante la comisión
          <span className="text-ink-muted block text-xs font-normal">
            Si no lo marcas, conserva su horario normal. Al terminar la comisión vuelve a su horario de siempre.
          </span>
        </span>
      </label>
      {on && <ShiftFields state={state} />}
    </div>
  );
}

export function EditCommissionShiftDialog({
  commissionId,
  summary,
  current,
}: {
  commissionId: string;
  summary: string;
  current: ShiftValues | null;
}) {
  return (
    <ActionDialog
      triggerLabel={current ? "Cambiar turno" : "Turno especial"}
      triggerVariant="outline"
      triggerIcon={<Clock aria-hidden="true" className="size-4" />}
      title={current ? "Cambiar el turno especial" : "Turno especial de la comisión"}
      description={`${summary}. Rige durante las fechas de la comisión y después el colaborador vuelve a su horario normal. Si la comisión ya empezó, aplica desde hoy: los días pasados conservan el horario que tenían.`}
      action={setCommissionShiftAction}
      hidden={{ commissionId }}
      submitLabel="Guardar turno"
    >
      {(state) => <ShiftFields state={state} current={current ?? undefined} />}
    </ActionDialog>
  );
}

export function ClearCommissionShiftDialog({ commissionId, summary }: { commissionId: string; summary: string }) {
  return (
    <ActionDialog
      triggerLabel="Quitar turno"
      triggerVariant="ghost"
      triggerIcon={<RotateCcw aria-hidden="true" className="size-4" />}
      title="Quitar el turno especial"
      description={`${summary}. El colaborador vuelve a su horario normal durante toda la comisión.`}
      action={clearCommissionShiftAction}
      hidden={{ commissionId }}
      submitLabel="Quitar turno"
      submitVariant="danger"
    >
      {() => <p className="text-ink-muted text-sm">Las asistencias ya registradas no cambian.</p>}
    </ActionDialog>
  );
}

export function CreateCommissionDialog({
  employees,
  today,
  defaultTimezone,
}: {
  employees: PickerEmployee[];
  today: string;
  defaultTimezone: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Nueva comisión"
      triggerVariant="primary"
      triggerIcon={<Plus aria-hidden="true" className="size-4" />}
      title="Nueva comisión"
      description="Elige a uno o varios colaboradores. Mientras dure, cada uno registra solo en el destino (con GPS) y no en su sucursal."
      action={createCommissionAction}
      hidden={{}}
      submitLabel="Crear comisión"
    >
      {(state) => (
        <>
          <EmployeePicker
            employees={employees}
            defaultSelected={(state.values?.employeeIds ?? "").split(",").filter(Boolean)}
            error={state.errors?.employeeIds}
            max={MAX_COMMISSION_BATCH}
          />
          <DestinationFields state={state} defaultTimezone={defaultTimezone} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Del" error={state.errors?.startsOn}>
              {(p) => <Input type="date" name="startsOn" required defaultValue={state.values?.startsOn ?? today} {...p} />}
            </Field>
            <Field label="Al (incluido)" error={state.errors?.endsOn}>
              {(p) => <Input type="date" name="endsOn" required defaultValue={state.values?.endsOn ?? today} {...p} />}
            </Field>
          </div>
          <ShiftSection state={state} />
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

export function CancelCommissionGroupDialog({ groupId, count, summary }: { groupId: string; count: number; summary: string }) {
  return (
    <ActionDialog
      triggerLabel={`Cancelar las ${count} del grupo`}
      triggerVariant="ghost"
      triggerIcon={<Ban aria-hidden="true" className="size-4" />}
      title="Cancelar todo el grupo"
      description={`${summary}. Se cancelan las ${count} comisiones vigentes de este grupo; los colaboradores vuelven a registrar en su sucursal y los registros ya hechos se conservan.`}
      action={cancelCommissionGroupAction}
      hidden={{ groupId }}
      submitLabel="Cancelar el grupo"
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
