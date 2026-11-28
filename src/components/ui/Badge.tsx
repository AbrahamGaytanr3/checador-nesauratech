import { AlertTriangle, CheckCircle2, Info, XCircle, Circle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700",
  info: "bg-primary-light text-primary-dark",
  success: "bg-success-light text-success",
  warning: "bg-warning-light text-warning",
  danger: "bg-danger-light text-danger",
};

const toneIcons: Record<Tone, ReactNode> = {
  neutral: <Circle aria-hidden="true" className="size-3.5" />,
  info: <Info aria-hidden="true" className="size-3.5" />,
  success: <CheckCircle2 aria-hidden="true" className="size-3.5" />,
  warning: <AlertTriangle aria-hidden="true" className="size-3.5" />,
  danger: <XCircle aria-hidden="true" className="size-3.5" />,
};

/** Estado con ícono + texto: nunca se comunica solo con color (Doc 04 §6). */
export function Badge({
  tone = "neutral",
  icon,
  className,
  children,
}: {
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        toneClasses[tone],
        className,
      )}
    >
      {icon ?? toneIcons[tone]}
      {children}
    </span>
  );
}
