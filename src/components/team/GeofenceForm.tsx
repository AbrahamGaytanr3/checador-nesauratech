"use client";

import { ExternalLink, LocateFixed } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Alert, Button, Card, CardDescription, CardTitle, Field, Input } from "@/components/ui";
import { saveGeofenceAction } from "@/lib/team/actions";

type Geofence = { centerLat: string; centerLng: string; radiusM: string };

export function GeofenceForm({ branchId, geofence }: { branchId: string; geofence: Geofence | null }) {
  const [state, formAction, pending] = useActionState(saveGeofenceAction, initialFormState);
  const v = state.values ?? geofence ?? { centerLat: "", centerLng: "", radiusM: "100" };
  const latRef = useRef<HTMLInputElement>(null);
  const lngRef = useRef<HTMLInputElement>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [mapCoords, setMapCoords] = useState({ lat: v.centerLat, lng: v.centerLng });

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
        setMapCoords({ lat, lng });
        setGeoMessage(
          `Ubicación tomada (precisión aproximada: ${Math.round(pos.coords.accuracy)} m). Revisa y guarda.`,
        );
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
    mapCoords.lat && mapCoords.lng
      ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(mapCoords.lat)}&mlon=${encodeURIComponent(mapCoords.lng)}#map=18/${encodeURIComponent(mapCoords.lat)}/${encodeURIComponent(mapCoords.lng)}`
      : null;

  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Geocerca</CardTitle>
          <CardDescription>
            Área donde se permite registrar con GPS: un centro y un radio en metros.
          </CardDescription>
        </div>
        <input type="hidden" name="branchId" value={branchId} />
        <FormStatus state={state} />
        {!geofence && (
          <Alert tone="warning">
            Esta sucursal aún no tiene geocerca: los registros con GPS serán rechazados.
          </Alert>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Latitud del centro" error={state.errors?.centerLat}>
            {(p) => (
              <Input
                ref={latRef}
                name="centerLat"
                inputMode="decimal"
                required
                defaultValue={v.centerLat}
                onChange={(e) => setMapCoords((c) => ({ ...c, lat: e.target.value }))}
                {...p}
              />
            )}
          </Field>
          <Field label="Longitud del centro" error={state.errors?.centerLng}>
            {(p) => (
              <Input
                ref={lngRef}
                name="centerLng"
                inputMode="decimal"
                required
                defaultValue={v.centerLng}
                onChange={(e) => setMapCoords((c) => ({ ...c, lng: e.target.value }))}
                {...p}
              />
            )}
          </Field>
        </div>
        <Field label="Radio (metros)" hint="Entre 10 y 5000 m." error={state.errors?.radiusM}>
          {(p) => (
            <Input
              name="radiusM"
              type="number"
              min={10}
              max={5000}
              step={1}
              required
              defaultValue={v.radiusM}
              {...p}
            />
          )}
        </Field>
        {geoMessage && <Alert tone="info">{geoMessage}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={useCurrentLocation}
            loading={locating}
            icon={<LocateFixed aria-hidden="true" className="size-5" />}
          >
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
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : "Guardar geocerca"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
