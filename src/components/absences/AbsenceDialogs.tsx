"use client";

import { Ban, CalendarPlus, Check, PartyPopper, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { ActionDialog } from "@/components/ops/ActionDialog";
import type { FormState } from "@/lib/auth/actions";
import {
  cancelAbsenceByManagerAction,
  cancelOwnAbsenceAction,
  decideAbsenceAction,
  registerAbsenceAction,
  removeHolidayAction,
  requestAbsenceAction,
  setHolidayAction,
} from "@/lib/absences/actions";
import {
  ABSENCE_TYPE_LABELS,
  ABSENCE_TYPES,
  REQUESTABLE_TYPES,
  type AbsenceType,
} from "@/lib/validation/absences";

const textareaClass =
  "border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base";

function ReasonField({ label = "Motivo", name = "reason", error, value, required = true }: {
  label?: string;
  name?: string;
  error?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} hint="Mínimo 5 caracteres." error={error}>
      {(p) => (
        <textarea name={name} required={required} minLength={required ? 5 : undefined} maxLength={500} rows={3} defaultValue={value} className={textareaClass} {...p} />
      )}
    </Field>
  );
}

/** Tipo + fechas + motivo (+ PDF si es incapacidad). Compartido por solicitud y registro directo. */
function AbsenceFields({
  types,
  state,
  today,
}: {
  types: readonly AbsenceType[];
  state: Pick<FormState, "errors" | "values">;
  today: string;
}) {
  const [type, setType] = useState<string>(state.values?.type ?? "");
  return (
    <>
      <Field label="Tipo" error={state.errors?.type}>
        {(p) => (
          <Select name="type" required value={type} onChange={(e) => setType(e.target.value)} {...p}>
            <option value="" disabled>
              Elige el tipo
            </option>
            {types.map((t) => (
              <option key={t} value={t}>
                {ABSENCE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Del" error={state.errors?.startDate}>
          {(p) => <Input type="date" name="startDate" required defaultValue={state.values?.startDate ?? today} {...p} />}
        </Field>
        <Field label="Al (incluido)" error={state.errors?.endDate}>
          {(p) => <Input type="date" name="endDate" required defaultValue={state.values?.endDate ?? today} {...p} />}
        </Field>
      </div>
      <ReasonField error={state.errors?.reason} value={state.values?.reason} />
      {type === "medical_leave" && (
        <Field label="Comprobante médico (PDF, opcional)" hint="Solo PDF, máximo 5 MB. Solo lo ven tú y tu supervisor." error={state.errors?.document}>
          {(p) => <Input type="file" name="document" accept="application/pdf,.pdf" {...p} />}
        </Field>
      )}
    </>
  );
}

export function RequestAbsenceDialog({ today }: { today: string }) {
  return (
    <ActionDialog
      triggerLabel="Solicitar ausencia"
      triggerVariant="primary"
      triggerIcon={<CalendarPlus aria-hidden="true" className="size-4" />}
      title="Solicitar ausencia"
      description="Tu supervisor la revisará. Hasta que la apruebe, el día cuenta como un día normal de trabajo."
      action={requestAbsenceAction}
      hidden={{}}
      submitLabel="Enviar solicitud"
    >
      {(state) => <AbsenceFields types={REQUESTABLE_TYPES} state={state} today={today} />}
    </ActionDialog>
  );
}

export function RegisterAbsenceDialog({
  employees,
  today,
}: {
  employees: { id: string; label: string }[];
  today: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Registrar ausencia"
      triggerVariant="primary"
      triggerIcon={<CalendarPlus aria-hidden="true" className="size-4" />}
      title="Registrar ausencia"
      description="Queda aprobada de inmediato y en la auditoría. Las faltas automáticas abiertas de esos días se descartan."
      action={registerAbsenceAction}
      hidden={{}}
      submitLabel="Registrar"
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
          <AbsenceFields types={ABSENCE_TYPES} state={state} today={today} />
        </>
      )}
    </ActionDialog>
  );
}

export function DecideAbsenceDialog({ absenceId, approve, summary }: { absenceId: string; approve: boolean; summary: string }) {
  return (
    <ActionDialog
      triggerLabel={approve ? "Aprobar" : "Rechazar"}
      triggerVariant={approve ? "primary" : "ghost"}
      triggerIcon={approve ? <Check aria-hidden="true" className="size-4" /> : <X aria-hidden="true" className="size-4" />}
      title={approve ? "Aprobar solicitud" : "Rechazar solicitud"}
      description={summary}
      action={decideAbsenceAction}
      hidden={{ absenceId, approve: String(approve) }}
      submitLabel={approve ? "Aprobar" : "Rechazar"}
      submitVariant={approve ? "primary" : "danger"}
    >
      {(state) => (
        <ReasonField
          label={approve ? "Nota (opcional)" : "Motivo del rechazo"}
          name="note"
          error={state.errors?.note}
          value={state.values?.note}
          required={!approve}
        />
      )}
    </ActionDialog>
  );
}

export function CancelAbsenceDialog({
  absenceId,
  summary,
  asManager,
}: {
  absenceId: string;
  summary: string;
  asManager: boolean;
}) {
  return (
    <ActionDialog
      triggerLabel="Cancelar"
      triggerVariant="ghost"
      triggerIcon={<Ban aria-hidden="true" className="size-4" />}
      title="Cancelar ausencia"
      description={`${summary}. Las fechas quedan libres de nuevo.`}
      action={asManager ? cancelAbsenceByManagerAction : cancelOwnAbsenceAction}
      hidden={{ absenceId }}
      submitLabel="Cancelar ausencia"
      submitVariant="danger"
    >
      {(state) =>
        asManager ? (
          <ReasonField name="reason" error={state.errors?.reason} value={state.values?.reason} />
        ) : (
          <p className="text-ink-muted text-sm">Se cancelará tu solicitud pendiente.</p>
        )
      }
    </ActionDialog>
  );
}

export function AddHolidayDialog({
  branches,
  canCompanyWide,
  defaultDate,
}: {
  branches: { id: string; name: string }[];
  canCompanyWide: boolean;
  defaultDate: string;
}) {
  return (
    <ActionDialog
      triggerLabel="Agregar festivo"
      triggerVariant="primary"
      triggerIcon={<PartyPopper aria-hidden="true" className="size-4" />}
      title="Agregar festivo propio"
      description="Para días que su contrato marca como descanso obligatorio. No se generarán faltas y los reportes lo marcan."
      action={setHolidayAction}
      hidden={{}}
      submitLabel="Agregar"
    >
      {(state) => (
        <>
          <Field label="Aplica a" error={state.errors?.branchId}>
            {(p) => (
              <Select name="branchId" required defaultValue={state.values?.branchId ?? (canCompanyWide ? "" : (branches[0]?.id ?? ""))} {...p}>
                {canCompanyWide && <option value="">Toda la empresa</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Sucursal: {b.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Fecha" error={state.errors?.date}>
            {(p) => <Input type="date" name="date" required defaultValue={state.values?.date ?? defaultDate} {...p} />}
          </Field>
          <Field label="Nombre" error={state.errors?.name}>
            {(p) => <Input name="name" required minLength={3} maxLength={80} defaultValue={state.values?.name} {...p} />}
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function RemoveHolidayDialog({ holidayId, summary }: { holidayId: string; summary: string }) {
  return (
    <ActionDialog
      triggerLabel="Quitar"
      triggerVariant="ghost"
      triggerIcon={<Trash2 aria-hidden="true" className="size-4" />}
      title="Quitar festivo"
      description={`${summary}. Los días de ese festivo volverán a contar como laborables.`}
      action={removeHolidayAction}
      hidden={{ holidayId }}
      submitLabel="Quitar festivo"
      submitVariant="danger"
    >
      {() => null}
    </ActionDialog>
  );
}
