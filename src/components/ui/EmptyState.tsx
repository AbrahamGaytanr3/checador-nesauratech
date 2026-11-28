import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="border-line bg-surface flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
      <span className="bg-primary-light text-primary grid size-12 place-items-center rounded-full">
        {icon ?? <Inbox aria-hidden="true" className="size-6" />}
      </span>
      <p className="text-ink font-semibold">{title}</p>
      {description && <p className="text-ink-muted max-w-sm text-sm">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
