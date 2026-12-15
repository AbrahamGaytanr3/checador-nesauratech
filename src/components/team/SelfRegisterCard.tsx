"use client";

import { useActionState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Card, CardDescription, CardTitle, Field, Input, Select } from "@/components/ui";
import { registerSelfAction } from "@/lib/team/self";
import type { BranchOption } from "./RoleFields";

/** Para quien administra o supervisa y también registra su asistencia. */
export function SelfRegisterCard({ branches }: { branches: BranchOption[] }) {
  const [state, formAction, pending] = useActionState(registerSelfAction, initialFormState);
  const v = state.values ?? { employeeCode: "", branchId: "" };
  return (
    <form action={formAction} className="mb-6">
      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Registrar mi propia asistencia</CardTitle>
          <CardDescription>
            Tu cuenta aún no tiene registro de colaborador. Créalo para poder checar entrada y salida
            y solicitar ausencias. Tu rol no cambia.
          </CardDescription>
          <p className="text-ink-muted mt-2 text-sm">
            Para checar necesitas un celular con GPS (y la cámara si la sucursal pide QR). Desde una
            computadora no podrás registrar entrada ni salida. Si solo administras, no hace falta
            que te registres.
          </p>
        </div>
        <FormStatus state={state} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Mi número de empleado" error={state.errors?.employeeCode}>
            {(p) => <Input name="employeeCode" required maxLength={40} defaultValue={v.employeeCode} {...p} />}
          </Field>
          {branches.length > 1 && (
            <Field label="Mi sucursal" error={state.errors?.branchId}>
              {(p) => (
                <Select name="branchId" required defaultValue={v.branchId} {...p}>
                  <option value="">Elige una sucursal</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Registrando…" : "Registrarme como colaborador"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
