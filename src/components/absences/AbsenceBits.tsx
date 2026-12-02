import { FileText } from "lucide-react";
import { Badge, type Tone } from "@/components/ui";
import { formatDateKey } from "@/lib/reports/tables";
import { ABSENCE_STATUS_LABELS, type AbsenceStatus } from "@/lib/validation/absences";

const TONES: Record<AbsenceStatus, Tone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
};

export function AbsenceStatusBadge({ status }: { status: AbsenceStatus }) {
  return <Badge tone={TONES[status]}>{ABSENCE_STATUS_LABELS[status]}</Badge>;
}

/** "10/12/2026" o "10/12/2026 al 14/12/2026". */
export function dateRangeText(start: string, end: string): string {
  return start === end ? formatDateKey(start) : `${formatDateKey(start)} al ${formatDateKey(end)}`;
}

/** Enlace al comprobante: pasa por la API, que valida la sesión y el alcance. */
export function DocumentLink({ absenceId }: { absenceId: string }) {
  return (
    <a
      href={`/api/ausencias/${absenceId}/comprobante`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-medium hover:underline"
    >
      <FileText aria-hidden="true" className="size-4" />
      Ver comprobante (PDF)
    </a>
  );
}
