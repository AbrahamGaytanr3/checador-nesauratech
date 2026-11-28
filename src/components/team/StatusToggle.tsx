"use client";

import { useActionState, useState } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Dialog } from "@/components/ui";
import type { FormState } from "@/lib/auth/actions";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Activar / desactivar con confirmación. La baja es lógica: nunca se borran registros.
 */
export function StatusToggle({
  id,
  active,
  action,
  deactivateLabel,
  activateLabel,
  confirmTitle,
  confirmDescription,
}: {
  id: string;
  active: boolean;
  action: Action;
  deactivateLabel: string;
  activateLabel: string;
  confirmTitle: string;
  confirmDescription: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const [open, setOpen] = useState(false);

  const form = (
    <form
      action={(fd) => {
        setOpen(false);
        formAction(fd);
      }}
      className="flex flex-wrap justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={active ? "inactive" : "active"} />
      {active && (
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      )}
      <Button type="submit" variant={active ? "danger" : "outline"} loading={pending}>
        {active ? deactivateLabel : activateLabel}
      </Button>
    </form>
  );

  return (
    <div className="flex flex-col gap-3">
      <FormStatus state={state} />
      {active ? (
        <>
          <div>
            <Button type="button" variant="danger" onClick={() => setOpen(true)}>
              {deactivateLabel}
            </Button>
          </div>
          <Dialog
            open={open}
            onClose={() => setOpen(false)}
            title={confirmTitle}
            description={confirmDescription}
          >
            {form}
          </Dialog>
        </>
      ) : (
        <div>{form}</div>
      )}
    </div>
  );
}
