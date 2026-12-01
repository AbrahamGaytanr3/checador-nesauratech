"use client";

import { Ban, CalendarX, CheckCircle2, Plus } from "lucide-react";
import { Field, Input, Select } from "@/components/ui";
import {
  addManualEventAction,
  endAssignmentAction,
  resolveIncidentAction,
  voidEventAction,
} from "@/lib/ops/actions";
import { NOTE_MIN, REASON_MIN } from "@/lib/validation/ops";
import { ActionDialog } from "./ActionDialog";

const EVENT_OPTIONS = [
  ["check_in", "Entrada"],
  ["break_start", "Inicio de descanso"],
  ["break_end", "Fin de descanso"],
  ["check_out", "Salida"],
] as const;

function ReasonField({ error, value }: { error?: string; value?: string }) {
  return (
    <Field
      label="Motivo"
      hint={`Mínimo ${REASON_MIN} caracteres. Queda registrado en la auditoría.`}
      error={error}
    >
      {(p) => (
        <textarea
          name="reason"
          required
          minLength={REASON_MIN}
          maxLength={500}
          rows={3}
          defaultValue={value}
          className="border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base"
          {...p}
        />
      )}
    </Field>
  );
}

export function VoidEventDialog({ eventId, summary }: { eventId: string; summary: string }) {
  return (
    <ActionDialog
      triggerLabel="Anular"
      triggerVariant="ghost"
      triggerIcon={<Ban aria-hidden="true" className="size-4" />}
      title="Anular registro"
      description={`${summary}. El registro no se borra: queda marcado como anulado con tu motivo.`}
      action={voidEventAction}
      hidden={{ eventId }}
      submitLabel="Anular registro"
      submitVariant="danger"
    >
      {(state) => <ReasonField error={state.errors?.reason} value={state.values?.reason} />}
    </ActionDialog>
  );
}

export function ManualEventDialog({
  employeeId,
  timezone,
  defaultLocal,
}: {
  employeeId: string;
  timezone: string;
  defaultLocal: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Agregar registro manual"
      triggerIcon={<Plus aria-hidden="true" className="size-4" />}
      title="Agregar registro manual"
      description={`Escribe la hora local de la sucursal (${timezone}). No puede ser una hora futura.`}
      action={addManualEventAction}
      hidden={{ employeeId }}
      submitLabel="Agregar registro"
    >
      {(state) => (
        <>
          <Field label="Movimiento" error={state.errors?.eventType}>
            {(p) => (
              <Select name="eventType" required defaultValue={state.values?.eventType ?? ""} {...p}>
                <option value="" disabled>
                  Elige un movimiento
                </option>
                {EVENT_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Fecha y hora" error={state.errors?.localDateTime}>
            {(p) => (
              <Input
                type="datetime-local"
                name="localDateTime"
                required
                defaultValue={state.values?.localDateTime ?? defaultLocal}
                {...p}
              />
            )}
          </Field>
          <ReasonField error={state.errors?.reason} value={state.values?.reason} />
        </>
      )}
    </ActionDialog>
  );
}

export function ResolveIncidentDialog({ incidentId, summary }: { incidentId: string; summary: string }) {
  return (
    <ActionDialog
      triggerLabel="Atender"
      triggerVariant="ghost"
      triggerIcon={<CheckCircle2 aria-hidden="true" className="size-4" />}
      title="Atender incidencia"
      description={summary}
      action={resolveIncidentAction}
      hidden={{ id: incidentId }}
      submitLabel="Guardar"
    >
      {(state) => (
        <>
          <Field label="Resultado" error={state.errors?.status}>
            {(p) => (
              <Select name="status" required defaultValue={state.values?.status ?? "resolved"} {...p}>
                <option value="resolved">Resuelta</option>
                <option value="dismissed">Descartada (no procede)</option>
              </Select>
            )}
          </Field>
          <Field label="Nota" hint={`Mínimo ${NOTE_MIN} caracteres.`} error={state.errors?.note}>
            {(p) => (
              <textarea
                name="note"
                required
                minLength={NOTE_MIN}
                maxLength={500}
                rows={3}
                defaultValue={state.values?.note}
                className="border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base"
                {...p}
              />
            )}
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function EndAssignmentDialog({
  assignmentId,
  summary,
  defaultDate,
  minDate,
}: {
  assignmentId: string;
  summary: string;
  defaultDate: string;
  minDate: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Terminar vigencia"
      triggerVariant="ghost"
      triggerIcon={<CalendarX aria-hidden="true" className="size-4" />}
      title="Terminar vigencia"
      description={`${summary}. El último día en que aplica este horario.`}
      action={endAssignmentAction}
      hidden={{ id: assignmentId }}
      submitLabel="Guardar"
    >
      {() => (
        <Field label="Último día">
          {(p) => <Input type="date" name="effectiveTo" required min={minDate} defaultValue={defaultDate} {...p} />}
        </Field>
      )}
    </ActionDialog>
  );
}
