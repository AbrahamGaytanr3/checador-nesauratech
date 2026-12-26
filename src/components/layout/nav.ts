import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarOff,
  PartyPopper,
  ClipboardList,
  FilePenLine,
  Inbox,
  History,
  Home,
  LayoutDashboard,
  QrCode,
  ScrollText,
  Settings,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };

export const collaboratorNav: NavItem[] = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/historial", label: "Historial", icon: History },
  { href: "/permisos", label: "Ausencias", icon: CalendarOff },
  { href: "/perfil", label: "Perfil", icon: User },
];

/** Atajo para que admin/supervisor con registro de colaborador regresen al panel. */
export const managerReturnItem: NavItem = { href: "/panel", label: "Panel", icon: LayoutDashboard };

/** Atajos al área de colaborador para admin/supervisor que también registran asistencia. */
export const ownAttendanceNav: NavItem[] = [
  { href: "/inicio", label: "Mi checador", icon: Home },
  { href: "/permisos", label: "Mis ausencias", icon: CalendarOff },
];

export const adminNav: NavItem[] = [
  { href: "/panel", label: "Panel", icon: LayoutDashboard },
  { href: "/personal", label: "Personal", icon: Users },
  { href: "/sucursales", label: "Sucursales", icon: Building2 },
  { href: "/horarios", label: "Horarios", icon: CalendarClock },
  { href: "/incidencias", label: "Incidencias", icon: ClipboardList },
  { href: "/solicitudes", label: "Solicitudes", icon: Inbox },
  { href: "/registro-alterno", label: "Registro alterno", icon: FilePenLine },
  { href: "/ausencias", label: "Ausencias", icon: CalendarOff },
  { href: "/comisiones", label: "Comisiones", icon: Briefcase },
  { href: "/festivos", label: "Festivos", icon: PartyPopper },
  { href: "/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/qr", label: "Pantalla QR", icon: QrCode },
  { href: "/auditoria", label: "Auditoría", icon: ScrollText, adminOnly: true },
  { href: "/configuracion", label: "Configuración", icon: Settings, adminOnly: true },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
