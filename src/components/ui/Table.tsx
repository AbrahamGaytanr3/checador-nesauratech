import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/** Tabla con desplazamiento horizontal en pantallas pequeñas y título accesible. */
export function Table({
  caption,
  className,
  children,
}: {
  caption: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "border-line bg-surface max-w-full min-w-0 overflow-x-auto rounded-2xl border",
        className,
      )}
    >
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-line text-ink-muted border-b bg-slate-50 px-4 py-3 font-semibold",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-line border-b px-4 py-3 align-middle", className)} {...props} />;
}
