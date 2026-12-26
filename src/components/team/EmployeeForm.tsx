"use client";

import { useActionState, useState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { saveEmployeeAction } from "@/lib/team/actions";
import { WEEKDAY_LABELS, WORK_MODE_LABELS, WORK_MODES } from "@/lib/validation/team";
import { RoleFields, type BranchOption } from "./RoleFields";

export type EmployeeFormValues = {
  id?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  branchId: string;
  curp?: string;
  jobTitle?: string;
  workMode?: "onsite" | "hybrid" | "remote";
  remoteDays?: number[];
};

export function EmployeeForm({
  employee,
  branches,
  emailLocked = false,
}: {
  employee?: EmployeeFormValues;
  branches: BranchOption[];
  /** La persona ya tiene cuenta: su correo es el de inicio de sesión. */
  emailLocked?: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveEmployeeAction, initialFormState);
  const isNew = !employee?.id;
  const v = state.values ?? employee ?? { employeeCode: "", fullName: "", email: "", branchId: "" };
  const [workMode, setWorkMode] = useState<string>(employee?.workMode ?? "onsite");
  const [invite, setInvite] = useState(state.values ? state.values.invite === "on" : true);
  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>{isNew ? "Nuevo colaborador" : "Datos del colaborador"}</CardTitle>
          <CardDescription>
            El número de empleado es único dentro de tu empresa.
          </CardDescription>
        </div>
        {employee?.id && <input type="hidden" name="id" value={employee.id} />}
        <FormStatus state={state} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Número de empleado" error={state.errors?.employeeCode}>
            {(p) => (
              <Input name="employeeCode" required maxLength={40} defaultValue={v.employeeCode} {...p} />
            )}
          </Field>
          <Field label="Nombre completo" error={state.errors?.fullName}>
            {(p) => (
              <Input
                name="fullName"
                required
                maxLength={160}
                autoComplete="off"
                defaultValue={v.fullName}
                {...p}
              />
            )}
          </Field>
        </div>
        <Field
          label="Correo"
          hint={
            emailLocked
              ? "Ya tiene cuenta; este es su correo de acceso y no se cambia aquí."
              : "Necesario para enviarle la invitación."
          }
          error={state.errors?.email}
        >
          {(p) => (
            <Input
              name="email"
              type="email"
              autoComplete="off"
              defaultValue={v.email}
              readOnly={emailLocked}
              {...p}
            />
          )}
        </Field>
        <Field label="Sucursal" error={state.errors?.branchId}>
          {(p) => (
            <Select name="branchId" required defaultValue={v.branchId} {...p}>
              <option value="" disabled>
                Elige una sucursal
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <fieldset className="border-line flex flex-col gap-4 rounded-xl border p-4">
          <legend className="px-1 text-sm font-semibold">Identificación laboral</legend>
          <p className="text-ink-muted text-sm">
            Se usan en el registro de jornada para la autoridad. El supervisor de esta persona puede verlos, pero no cambiarlos.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="CURP" error={state.errors?.curp}>
              {(p) => (
                <Input name="curp" maxLength={18} autoComplete="off" className="uppercase" defaultValue={employee?.curp ?? (state.values?.curp as string | undefined) ?? ""} {...p} />
              )}
            </Field>
            <Field label="Puesto" error={state.errors?.jobTitle}>
              {(p) => <Input name="jobTitle" maxLength={120} defaultValue={employee?.jobTitle ?? (state.values?.jobTitle as string | undefined) ?? ""} {...p} />}
            </Field>
          </div>
          <Field label="Modalidad de trabajo" error={state.errors?.workMode}>
            {(p) => (
              <Select name="workMode" value={workMode} onChange={(e) => setWorkMode(e.target.value)} {...p}>
                {WORK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {WORK_MODE_LABELS[m]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {workMode === "hybrid" && (
            <div>
              <p className="mb-1 text-sm font-medium">Días de teletrabajo</p>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_LABELS.map((label, i) => (
                  <label key={label} className="border-line flex min-h-11 items-center gap-2 rounded-lg border px-3">
                    <input type="checkbox" name="remoteDays" value={i + 1} defaultChecked={employee?.remoteDays?.includes(i + 1)} className="size-5" />
                    {label}
                  </label>
                ))}
              </div>
              {state.errors?.remoteDays && <p role="alert" className="text-danger mt-1 text-sm">{state.errors.remoteDays}</p>}
            </div>
          )}
        </fieldset>
        {isNew && (
          <fieldset className="border-line flex flex-col gap-4 rounded-xl border p-4">
            <legend className="px-1 text-sm font-semibold">Acceso</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="invite"
                checked={invite}
                onChange={(e) => setInvite(e.target.checked)}
                className="size-5"
              />
              <span>Enviar invitación por correo ahora</span>
            </label>
            {invite && (
              <RoleFields
                branches={branches}
                defaultRole={state.values?.role}
                defaultScope={state.values?.scopeBranchId}
                errors={state.errors}
              />
            )}
          </fieldset>
        )}
        <div>
          <Button type="submit" loading={pending}>
            {pending ? "Guardando…" : isNew ? "Dar de alta" : "Guardar cambios"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
