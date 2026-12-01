"use client";

import { useActionState, useState, type ReactNode } from "react";
import { FormStatus, initialFormState } from "@/components/auth/FormStatus";
import { Button, Dialog } from "@/components/ui";
import type { ButtonVariant } from "@/components/ui/Button";
import type { FormState } from "@/lib/auth/actions";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

type Props = {
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  triggerIcon?: ReactNode;
  title: string;
  description?: string;
  action: Action;
  hidden: Record<string, string>;
  submitLabel: string;
  submitVariant?: ButtonVariant;
  children: (state: FormState) => ReactNode;
};

/**
 * Botón que abre un modal con un formulario y muestra el resultado del servidor
 * dentro del mismo modal (nunca confirma antes de la respuesta).
 */
export function ActionDialog({ triggerLabel, triggerVariant = "outline", triggerIcon, title, description, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  // Cada apertura monta un formulario nuevo: estado y campos empiezan limpios.
  const [round, setRound] = useState(0);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={triggerVariant}
        icon={triggerIcon}
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        {triggerLabel}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description={description}>
        <DialogForm key={round} onCancel={() => setOpen(false)} {...rest} />
      </Dialog>
    </>
  );
}

function DialogForm({
  action,
  hidden,
  submitLabel,
  submitVariant = "primary",
  children,
  onCancel,
}: Pick<Props, "action" | "hidden" | "submitLabel" | "submitVariant" | "children"> & { onCancel: () => void }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const done = state.status === "success";
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {Object.entries(hidden).map(([k, val]) => (
        <input key={k} type="hidden" name={k} value={val} />
      ))}
      <FormStatus state={state} />
      {!done && children(state)}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {done ? "Cerrar" : "Cancelar"}
        </Button>
        {!done && (
          <Button type="submit" variant={submitVariant} loading={pending}>
            {submitLabel}
          </Button>
        )}
      </div>
    </form>
  );
}
