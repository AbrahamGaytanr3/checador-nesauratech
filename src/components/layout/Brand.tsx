import { cn } from "@/components/ui";

/** Marca textual provisional (logotipo definitivo pendiente). */
export function Brand({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-9 place-items-center rounded-xl text-sm font-bold",
          inverted ? "text-primary-dark bg-white" : "bg-primary text-white",
        )}
      >
        NA
      </span>
      <span className="leading-tight">
        <span className="block">Checador Digital</span>
        <span
          className={cn("block text-xs font-normal", inverted ? "text-blue-100" : "text-ink-muted")}
        >
          NesAura Tech
        </span>
      </span>
    </span>
  );
}
