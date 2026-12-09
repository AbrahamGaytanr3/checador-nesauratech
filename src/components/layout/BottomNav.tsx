"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";
import { collaboratorNav, isActive, managerReturnItem } from "./nav";

export function BottomNav({ canManage = false }: { canManage?: boolean }) {
  const pathname = usePathname();
  const items = canManage ? [...collaboratorNav, managerReturnItem] : collaboratorNav;
  return (
    <nav
      aria-label="Navegación principal"
      className="border-line bg-surface fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)]"
    >
      <ul
        className={cn("mx-auto grid max-w-md", canManage ? "grid-cols-5" : "grid-cols-4")}
      >
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                  active ? "text-primary" : "text-ink-muted hover:text-primary",
                )}
              >
                <Icon aria-hidden="true" className="size-6" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
