"use client";

import { Moon } from "lucide-react";
import { useActionState, useState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Badge, Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { saveScheduleAction } from "@/lib/ops/actions";
import { crossesMidnight, DAY_LABELS } from "@/lib/validation/ops";

export type ScheduleFormValues = {
  id?: string;
  name: string;
  branchId: string;
  startTime: string;
  endTime: string;
  breakMinutes: string;
  toleranceMinutes: string;
  days: number[];
};

const EMPTY: ScheduleFormValues = {
  name: "",
  branchId: "",
  startTime: "09:00",
  endTime: "18:00",
  breakMinutes: "60",
  toleranceMinutes: "10",
  days: [1, 2, 3, 4, 5],
};

export function ScheduleForm({
  schedule,
  branches,
}: {
  schedule?: ScheduleFormValues;
  branches: Array<{ id: string; name: string }>;
}) {
  const [state, formAction, pending] = useActionState(saveScheduleAction, initialFormState);
  const base = schedule ?? EMPTY;
  const v: Partial<Record<keyof ScheduleFormValues, string>> = state.values
    ? { ...base, days: base.days.join(","), ...state.values }
    : { ...base, days: base.days.join(",") };
  const checkedDays = (v.days ?? "").split(",").filter(Boolean).map(Number);
  // Solo para la vista previa del aviso; el servidor recalcula crosses_midnight.
  const [start, setStart] = useState(base.startTime);
  const [end, setEnd] = useState(base.endTime);
  const night = /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && start !== end && crossesMidnight(start, end);

  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Datos del horario</CardTitle>
          <CardDescription>Entrada, salida, descanso, tolerancia y días laborales.</CardDescription>
        </div>
        {schedule?.id && <input type="hidden" name="id" value={schedule.id} />}
        <FormStatus state={state} />
        <Field label="Nombre" error={state.errors?.name}>
          {(p) => <Input name="name" required maxLength={80} defaultValue={v.name} {...p} />}
        </Field>
        <Field label="Sucursal" hint="Déjalo en “Todas” para usarlo en cualquier sucursal." error={state.errors?.branchId}>
          {(p) => (
            <Select name="branchId" defaultValue={v.branchId} {...p}>
              <option value="">Todas las sucursales</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Entrada" error={state.errors?.startTime}>
            {(p) => (
              <Input
                type="time"
                name="startTime"
                required
                defaultValue={v.startTime}
                onChange={(e) => setStart(e.target.value)}
                {...p}
              />
            )}
          </Field>
          <Field label="Salida" error={state.errors?.endTime}>
            {(p) => (
              <Input
                type="time"
                name="endTime"
                required
                defaultValue={v.endTime}
                onChange={(e) => setEnd(e.target.value)}
                {...p}
              />
            )}
          </Field>
        </div>
        {night && (
          <p>
            <Badge tone="info" icon={<Moon aria-hidden="true" className="size-3.5" />}>
              Cruza medianoche: la salida es al día siguiente
            </Badge>
          </p>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Descanso (minutos)" error={state.errors?.breakMinutes}>
            {(p) => (
              <Input type="number" name="breakMinutes" min={0} max={240} required defaultValue={v.breakMinutes} {...p} />
            )}
          </Field>
          <Field label="Tolerancia (minutos)" hint="Después de esto cuenta como retardo." error={state.errors?.toleranceMinutes}>
            {(p) => (
              <Input
                type="number"
                name="toleranceMinutes"
                min={0}
                max={120}
                required
                defaultValue={v.toleranceMinutes}
                {...p}
              />
            )}
          </Field>
        </div>
        <fieldset>
          <legend className="text-ink mb-1 block text-sm font-medium">Días laborales</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(DAY_LABELS).map(([num, label]) => (
              <label
                key={num}
                className="border-line has-checked:border-primary has-checked:bg-primary-light flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm"
              >
                <input type="checkbox" name="days" value={num} defaultChecked={checkedDays.includes(Number(num))} />
                {label}
              </label>
            ))}
          </div>
          {state.errors?.days && <p className="text-danger mt-1 text-xs font-medium">{state.errors.days}</p>}
        </fieldset>
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : schedule?.id ? "Guardar horario" : "Crear horario"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
