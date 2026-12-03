import { cn } from "@/components/ui";

/** Marca: reloj con palomita (opción A aprobada). */
export function Brand({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold", className)}>
      <svg aria-hidden="true" viewBox="0 0 100 100" className="size-9 shrink-0">
        <rect width="100" height="100" rx="22" fill={inverted ? "#FFFFFF" : "#1565C0"} />
        <circle cx="50" cy="52" r="27" fill="none" stroke={inverted ? "#1565C0" : "#FFFFFF"} strokeWidth="7" />
        <path
          d="M38 53l9 9 17-19"
          fill="none"
          stroke={inverted ? "#1565C0" : "#FFFFFF"}
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="15" r="4.5" fill="#8FD0FF" />
      </svg>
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
