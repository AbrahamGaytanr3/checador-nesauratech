"use client";

import { useActionState, useState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { saveEmployeeAction } from "@/lib/team/actions";
import { RoleFields, type BranchOption } from "./RoleFields";

export type EmployeeFormValues = {
  id?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  branchId: string;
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
