import { Alert } from "@/components/ui";
import type { FormState } from "@/lib/auth/actions";

/** Mensaje general del formulario (los errores por campo van junto a cada control). */
export function FormStatus({ state }: { state: FormState }) {
  if (!state.message) return null;
  return <Alert tone={state.status === "success" ? "success" : "danger"}>{state.message}</Alert>;
}

export const initialFormState: FormState = { status: "idle" };
