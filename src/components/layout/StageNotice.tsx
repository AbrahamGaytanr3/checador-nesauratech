import { Alert } from "@/components/ui";

/** Aviso visible de funcionalidad aún no conectada. Se elimina al implementar la etapa indicada. */
export function StageNotice({ stage, what }: { stage: string; what: string }) {
  return (
    <Alert tone="warning" title={`Pendiente: ${what}`} className="mb-4">
      Se activa en la {stage}. Por ahora la pantalla solo muestra su estructura.
    </Alert>
  );
}
