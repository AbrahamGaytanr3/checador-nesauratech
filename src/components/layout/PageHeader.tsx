import type { ReactNode } from "react";
import { DEMO_NOTICE } from "@/lib/demo-data";
import { Badge } from "@/components/ui";

export function PageHeader({
  title,
  description,
  actions,
  demo = false,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  demo?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-ink text-2xl font-bold">{title}</h1>
        {description && <p className="text-ink-muted mt-1 text-sm">{description}</p>}
        {demo && (
          <Badge tone="warning" className="mt-2 whitespace-normal!">
            {DEMO_NOTICE}
          </Badge>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
