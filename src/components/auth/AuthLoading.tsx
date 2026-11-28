import { Spinner } from "@/components/ui";

/** Pantalla de espera mientras se valida la sesión. */
export function AuthLoading({ label = "Cargando tu cuenta…" }: { label?: string }) {
  return (
    <div className="text-ink-muted flex min-h-dvh items-center justify-center gap-2 text-sm">
      <Spinner label={label} />
      <span aria-hidden="true">{label}</span>
    </div>
  );
}
