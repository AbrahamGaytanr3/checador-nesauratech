"use client";

import { Check, FilePenLine, MessageSquareWarning, X } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "@/components/ops/ActionDialog";
import { Field, Input, Select } from "@/components/ui";
import type { FormState } from "@/lib/auth/actions";
import {
  decideCorrectionAction,
  registerAlternativeAction,
  requestCorrectionAction,
} from "@/lib/jornada/corrections-actions";
import {
  ALT_REASON_LABELS,
  ALT_REASONS,
  CORRECTION_KIND_LABELS,
  CORRECTION_KINDS,
  CORRECTION_WINDOW_DAYS,
  type CorrectionKind,
} from "@/lib/validation/jornada";

const textareaClass =
  "border-line bg-surface text-ink aria-[invalid=true]:border-danger block w-full rounded-xl border px-3 py-2 text-base";

const EVENT_OPTIONS = [
  { value: "check_in", label: "Entrada" },
  { value: "break_start", label: "Inicio de descanso" },
  { value: "break_end", label: "Fin de descanso" },
  { value: "check_out", label: "Salida" },
] as const;

export type DayEventOption = { id: string; label: string };

function KindFields({ state, events }: { state: Pick<FormState, "errors" | "values">; events: DayEventOption[] }) {
  const [kind, setKind] = useState<CorrectionKind>((state.values?.kind as CorrectionKind) || "clarify");
  return (
    <>
      <Field label="¿Qué necesitas?" error={state.errors?.kind}>
        {(p) => (
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as CorrectionKind)} {...p}>
            {CORRECTION_KINDS.map((k) => (
              <option key={k} value={k}>
                {CORRECTION_KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {kind !== "add" && (
        <Field
          label={kind === "void" ? "Registro a anular" : "Registro relacionado (opcional)"}
          error={state.errors?.eventId}
        >
          {(p) => (
            <Select name="eventId" defaultValue={state.values?.eventId ?? ""} required={kind === "void"} {...p}>
              <option value="">{kind === "void" ? "Elige un registro" : "Ninguno en particular"}</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {kind === "add" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Movimiento que faltó" error={state.errors?.eventType}>
            {(p) => (
              <Select name="eventType" defaultValue={state.values?.eventType ?? ""} required {...p}>
                <option value="" disabled>
                  Elige uno
                </option>
                {EVENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Hora (de tu sucursal)" error={state.errors?.time}>
            {(p) => <Input type="time" name="time" required defaultValue={state.values?.time} {...p} />}
          </Field>
        </div>
      )}
      <Field label="Motivo" hint="Mínimo 10 caracteres. Tu supervisor lo verá." error={state.errors?.reason}>
        {(p) => <textarea name="reason" required minLength={10} maxLength={500} rows={3} defaultValue={state.values?.reason} className={textareaClass} {...p} />}
      </Field>
    </>
  );
}

/** Botón por día del historial: el colaborador pide una corrección (hasta 15 días después). */
export function RequestCorrectionDialog({ workDate, dayLabel, events }: { workDate: string; dayLabel: string; events: DayEventOption[] }) {
  return (
    <ActionDialog
      triggerLabel="Solicitar corrección"
      triggerVariant="ghost"
      triggerIcon={<MessageSquareWarning aria-hidden="true" className="size-4" />}
      title="Solicitar corrección"
      description={`${dayLabel}. Puedes pedirla hasta ${CORRECTION_WINDOW_DAYS} días después. Tu supervisor decide; nada cambia hasta que la apruebe.`}
      action={requestCorrectionAction}
      hidden={{ workDate }}
      submitLabel="Enviar solicitud"
    >
      {(state) => <KindFields state={state} events={events} />}
    </ActionDialog>
  );
}

/** Aprobar o rechazar una solicitud (admin, o supervisor de su sucursal). */
export function DecideCorrectionDialog({ requestId, approve, summary }: { requestId: string; approve: boolean; summary: string }) {
  return (
    <ActionDialog
      triggerLabel={approve ? "Aprobar" : "Rechazar"}
      triggerVariant={approve ? "primary" : "outline"}
      triggerIcon={approve ? <Check aria-hidden="true" className="size-4" /> : <X aria-hidden="true" className="size-4" />}
      title={approve ? "Aprobar solicitud" : "Rechazar solicitud"}
      description={`${summary}. ${approve ? "Se aplicará el cambio con su trazabilidad en la auditoría." : "El colaborador verá tu motivo."}`}
      action={decideCorrectionAction}
      hidden={{ requestId, approve: approve ? "1" : "0" }}
      submitLabel={approve ? "Aprobar" : "Rechazar"}
      submitVariant={approve ? "primary" : "danger"}
    >
      {(state) => (
        <Field
          label={approve ? "Nota (opcional)" : "Motivo del rechazo"}
          hint={approve ? undefined : "Mínimo 10 caracteres."}
          error={state.errors?.note}
        >
          {(p) => <textarea name="note" required={!approve} minLength={approve ? undefined : 10} maxLength={500} rows={3} defaultValue={state.values?.note} className={textareaClass} {...p} />}
        </Field>
      )}
    </ActionDialog>
  );
}

/** Registro alterno: movimiento que no se pudo registrar en el momento (sin red, sin energía o falla del dispositivo). */
export function RegisterAlternativeDialog({ employees, nowLocal }: { employees: { id: string; label: string }[]; nowLocal: string }) {
  return (
    <ActionDialog
      triggerLabel="Nuevo registro alterno"
      triggerVariant="primary"
      triggerIcon={<FilePenLine aria-hidden="true" className="size-4" />}
      title="Registro alterno"
      description="Para un movimiento que ocurrió pero no se pudo registrar por falla de red, de energía o del dispositivo. Se guarda con su hora original y queda marcado como alterno."
      action={registerAlternativeAction}
      hidden={{}}
      submitLabel="Guardar registro alterno"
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
          <div className="grid grid-cols-2 gap-3">
            <Field label="Movimiento" error={state.errors?.eventType}>
              {(p) => (
                <Select name="eventType" required defaultValue={state.values?.eventType ?? ""} {...p}>
                  <option value="" disabled>
                    Elige uno
                  </option>
                  {EVENT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Cuándo ocurrió (hora de la sucursal)" error={state.errors?.localDateTime}>
              {(p) => <Input type="datetime-local" name="localDateTime" required max={nowLocal} defaultValue={state.values?.localDateTime} {...p} />}
            </Field>
          </div>
          <Field label="Motivo del registro alterno" error={state.errors?.altReason}>
            {(p) => (
              <Select name="altReason" required defaultValue={state.values?.altReason ?? ""} {...p}>
                <option value="" disabled>
                  Elige el motivo
                </option>
                {ALT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {ALT_REASON_LABELS[r]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Nota" hint="Explica qué pasó (mínimo 10 caracteres). Máximo 31 días atrás." error={state.errors?.note}>
            {(p) => <textarea name="note" required minLength={10} maxLength={500} rows={3} defaultValue={state.values?.note} className={textareaClass} {...p} />}
          </Field>
        </>
      )}
    </ActionDialog>
  );
}
