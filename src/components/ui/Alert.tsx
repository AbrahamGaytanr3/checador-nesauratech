import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

type AlertTone = "info" | "success" | "warning" | "danger";

const styles: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: {
    box: "border-primary/30 bg-primary-light text-primary-dark",
    icon: <Info aria-hidden="true" className="size-5 shrink-0" />,
  },
  success: {
    box: "border-success/30 bg-success-light text-success",
    icon: <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />,
  },
  warning: {
    box: "border-warning/30 bg-warning-light text-warning",
    icon: <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />,
  },
  danger: {
    box: "border-danger/30 bg-danger-light text-danger",
    icon: <XCircle aria-hidden="true" className="size-5 shrink-0" />,
  },
};

/**
 * Mensaje de estado. Los errores usan role="alert" (se anuncian de inmediato);
 * el resto role="status" con aria-live="polite".
 */
export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const isError = tone === "danger";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={cn("flex gap-3 rounded-xl border p-4 text-sm", styles[tone].box, className)}
    >
      {styles[tone].icon}
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "mt-0.5" : undefined}>{children}</div>}
      </div>
    </div>
  );
}
