"use client";

import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cn, Select } from "@/components/ui";
import { logoutAction } from "@/lib/auth/actions";
import { Brand } from "./Brand";
import { adminNav, isActive, ownAttendanceNav } from "./nav";

function SidebarLinks({
  pathname,
  isAdmin,
  hasEmployee,
  onNavigate,
}: {
  pathname: string;
  isAdmin: boolean;
  hasEmployee: boolean;
  onNavigate?: () => void;
}) {
  const items = [
    ...adminNav.filter((item) => isAdmin || !item.adminOnly),
    ...(hasEmployee ? ownAttendanceNav : []),
  ];
  return (
    <ul className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                active
                  ? "bg-white/15 text-white"
                  : "text-blue-100 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export type AdminShellProps = {
  children: ReactNode;
  companyName: string;
  userName: string;
  roleLabel: string;
  branches: Array<{ id: string; name: string }>;
  /** Tiene registro de colaborador: muestra "Ir a mi checador". */
  hasEmployee: boolean;
  /** Muestra Auditoría y Configuración (también protegidas en el servidor). */
  isAdmin: boolean;
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function AdminShell({
  children,
  companyName,
  userName,
  roleLabel,
  branches,
  hasEmployee,
  isAdmin,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedBranch = searchParams.get("sucursal") ?? "todas";

  // El filtro viaja en la URL (?sucursal=); cada página lo vuelve a validar con RLS.
  function onBranchChange(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "todas") params.delete("sucursal");
    else params.set("sucursal", value);
    params.delete("pagina");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh lg:flex">
      {/* Sidebar escritorio */}
      <aside
        aria-label="Menú de administración"
        className="bg-primary-dark hidden w-64 shrink-0 flex-col gap-6 p-4 text-white lg:flex"
      >
        <Brand inverted />
        <nav aria-label="Secciones">
          <SidebarLinks pathname={pathname} isAdmin={isAdmin} hasEmployee={hasEmployee} />
        </nav>
      </aside>

      {/* Menú móvil */}
      {menuOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          {/* Fondo: clic para cerrar (el teclado usa Escape o el botón Cerrar menú) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            id="menu-movil"
            aria-label="Menú de administración"
            className="bg-primary-dark relative flex h-full w-72 flex-col gap-6 p-4 text-white"
          >
            <div className="flex items-center justify-between">
              <Brand inverted />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Cerrar menú"
                className="grid size-11 place-items-center rounded-xl hover:bg-white/10"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <nav aria-label="Secciones">
              <SidebarLinks
                pathname={pathname}
                isAdmin={isAdmin}
                hasEmployee={hasEmployee}
                onNavigate={() => setMenuOpen(false)}
              />
            </nav>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-line bg-surface sticky top-0 z-10 flex items-center gap-3 border-b px-4 py-3">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menú"
            aria-expanded={menuOpen}
            aria-controls="menu-movil"
            className="text-ink grid size-11 place-items-center rounded-xl hover:bg-slate-100 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-6" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-ink truncate text-sm font-semibold">{companyName}</p>
          </div>
          <label className="sr-only" htmlFor="selector-sucursal">
            Sucursal
          </label>
          <div className="hidden w-56 shrink-0 sm:block">
            <Select
              id="selector-sucursal"
              value={selectedBranch}
              onChange={(e) => onBranchChange(e.target.value)}
            >
              <option value="todas">Todas las sucursales</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl px-2 text-sm font-medium hover:bg-slate-100">
              <span
                aria-hidden="true"
                className="bg-primary-light text-primary grid size-8 place-items-center rounded-full text-xs font-bold"
              >
                {initialsOf(userName)}
              </span>
              <span className="sr-only">Menú de usuario</span>
              <ChevronDown aria-hidden="true" className="size-4" />
            </summary>
            <div className="border-line bg-surface absolute right-0 mt-2 w-56 rounded-xl border p-2 shadow-lg">
              <p className="text-ink truncate px-2 pt-1 text-sm font-medium">{userName}</p>
              <p className="text-ink-muted px-2 pb-1 text-xs">{roleLabel}</p>
              {hasEmployee && (
                <Link
                  href="/inicio"
                  className="block rounded-lg px-2 py-2 text-sm hover:bg-slate-100"
                >
                  Ir a mi checador
                </Link>
              )}
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="text-ink flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100"
                >
                  <LogOut aria-hidden="true" className="size-4" /> Cerrar sesión
                </button>
              </form>
            </div>
          </details>
        </header>
        <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
