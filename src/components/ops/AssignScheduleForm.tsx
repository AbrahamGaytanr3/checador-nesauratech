"use client";

import { useActionState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Field, Input, Select } from "@/components/ui";
import { addAssignmentAction } from "@/lib/ops/actions";

export function AssignScheduleForm({
  employeeId,
  schedules,
  defaultFrom,
}: {
  employeeId: string;
  schedules: Array<{ id: string; label: string }>;
  defaultFrom: string;
}) {
  const [state, formAction, pending] = useActionState(addAssignmentAction, initialFormState);
  const v = state.status === "error" ? (state.values ?? {}) : {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="employeeId" value={employeeId} />
      <FormStatus state={state} />
      <Field label="Horario" error={state.errors?.scheduleId}>
        {(p) => (
          <Select name="scheduleId" required defaultValue={v.scheduleId ?? ""} {...p}>
            <option value="" disabled>
              Elige un horario
            </option>
            {schedules.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Desde" error={state.errors?.effectiveFrom}>
          {(p) => <Input type="date" name="effectiveFrom" required defaultValue={v.effectiveFrom ?? defaultFrom} {...p} />}
        </Field>
        <Field label="Hasta" hint="Vacío = sin fecha de fin." error={state.errors?.effectiveTo}>
          {(p) => <Input type="date" name="effectiveTo" defaultValue={v.effectiveTo ?? ""} {...p} />}
        </Field>
      </div>
      <div>
        <Button type="submit" variant="outline" loading={pending} disabled={schedules.length === 0}>
          Asignar horario
        </Button>
      </div>
    </form>
  );
}
