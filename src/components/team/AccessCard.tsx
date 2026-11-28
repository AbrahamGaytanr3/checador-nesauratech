"use client";

import { Mail, Send } from "lucide-react";
import { useActionState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button } from "@/components/ui";
import { inviteAction, setRoleAction } from "@/lib/team/actions";
import { RoleFields, type BranchOption } from "./RoleFields";

/** Invitar (o reenviar) a quien aún no activa su cuenta. */
export function InviteForm({
  employeeId,
  branches,
  resend,
}: {
  employeeId: string;
  branches: BranchOption[];
  resend: boolean;
}) {
  const [state, formAction, pending] = useActionState(inviteAction, initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={employeeId} />
      <FormStatus state={state} />
      {!resend && (
        <RoleFields
          branches={branches}
          defaultRole={state.values?.role}
          defaultScope={state.values?.scopeBranchId}
          errors={state.errors}
        />
      )}
      {resend && <input type="hidden" name="role" value="collaborator" />}
      <div>
        <Button
          type="submit"
          loading={pending}
          variant={resend ? "outline" : "primary"}
          icon={
            resend ? (
              <Send aria-hidden="true" className="size-5" />
            ) : (
              <Mail aria-hidden="true" className="size-5" />
            )
          }
        >
          {resend ? "Reenviar invitación" : "Enviar invitación"}
        </Button>
      </div>
    </form>
  );
}

/** Cambio de rol de alguien con cuenta. El servidor impide dejar a la empresa sin administrador. */
export function RoleForm({
  employeeId,
  branches,
  role,
  scopeBranchId,
}: {
  employeeId: string;
  branches: BranchOption[];
  role: string;
  scopeBranchId: string;
}) {
  const [state, formAction, pending] = useActionState(setRoleAction, initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={employeeId} />
      <FormStatus state={state} />
      <RoleFields
        branches={branches}
        defaultRole={state.values?.role ?? role}
        defaultScope={state.values?.scopeBranchId ?? scopeBranchId}
        errors={state.errors}
      />
      <div>
        <Button type="submit" loading={pending}>
          {pending ? "Guardando…" : "Guardar rol"}
        </Button>
      </div>
    </form>
  );
}
