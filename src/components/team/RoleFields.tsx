"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/validation/team";

export type BranchOption = { id: string; name: string };

/** Rol + alcance. El alcance por sucursal solo aplica a supervisores. */
export function RoleFields({
  branches,
  defaultRole = "collaborator",
  defaultScope = "",
  errors,
}: {
  branches: BranchOption[];
  defaultRole?: string;
  defaultScope?: string;
  errors?: Partial<Record<string, string>>;
}) {
  const [role, setRole] = useState(defaultRole);
  return (
    <>
      <Field
        label="Rol"
        hint="Colaborador: solo registra. Supervisor: ve a su equipo. Administrador: configura todo."
        error={errors?.role}
      >
        {(p) => (
          <Select name="role" value={role} onChange={(e) => setRole(e.target.value)} {...p}>
            {Object.entries(ROLE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {role === "supervisor" && (
        <Field label="Supervisa" error={errors?.scopeBranchId}>
          {(p) => (
            <Select name="scopeBranchId" defaultValue={defaultScope} {...p}>
              <option value="">Toda la empresa</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Solo {b.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
    </>
  );
}
