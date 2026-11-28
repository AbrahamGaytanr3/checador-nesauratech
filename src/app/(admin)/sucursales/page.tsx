import { MapPin, Plus, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  Badge,
  ButtonLink,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Spinner,
} from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { METHOD_LABELS } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Sucursales" };

async function BranchList() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  // RLS limita a la empresa (y a su sucursal, para supervisores de sucursal).
  const [branchesRes, geofencesRes, companyRes] = await Promise.all([
    supabase
      .from("branches")
      .select("id, name, address, timezone, registration_method, status")
      .order("status")
      .order("name"),
    supabase.from("geofences").select("branch_id, radius_m, active"),
    supabase.from("companies").select("registration_method").eq("id", ctx.company.id).single(),
  ]);
  if (branchesRes.error) throw new Error(`No se pudieron cargar las sucursales: ${branchesRes.error.message}`);
  // Los nombres de sucursales son visibles para toda la empresa (RLS); en el panel se muestran
  // solo las del alcance del supervisor. Los datos de personal sí los limita RLS.
  const branches = inScope(branchesRes.data ?? [], ctx.branchScope);
  const fence = new Map(
    (geofencesRes.data ?? []).filter((g) => g.active).map((g) => [g.branch_id, g.radius_m]),
  );
  const companyMethod = companyRes.data?.registration_method;

  return (
    <>
      <PageHeader
        title="Sucursales"
        description="Ubicaciones, áreas autorizadas (geocercas) y método de registro."
        actions={
          ctx.isAdmin && (
            <ButtonLink href="/sucursales/nueva">
              <Plus aria-hidden="true" className="size-5" />
              Nueva sucursal
            </ButtonLink>
          )
        }
      />
      {branches.length === 0 ? (
        <EmptyState
          icon={<Store aria-hidden="true" className="size-6" />}
          title="No hay sucursales visibles"
          description="Crea tu primera sucursal para asignar personal."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {branches.map((b) => {
            const method = b.registration_method ?? companyMethod;
            const radius = fence.get(b.id);
            return (
              <li key={b.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="min-w-0">
                      <CardTitle>
                        <Link href={`/sucursales/${b.id}`} className="hover:underline">
                          {b.name}
                        </Link>
                      </CardTitle>
                      <CardDescription>{b.address ?? "Sin dirección"}</CardDescription>
                    </div>
                    <Badge tone={b.status === "active" ? "success" : "neutral"}>
                      {b.status === "active" ? "Activa" : "Desactivada"}
                    </Badge>
                  </CardHeader>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-ink-muted">Método</dt>
                    <dd className="font-medium">
                      {method ? METHOD_LABELS[method] : "—"}
                      {!b.registration_method && " (empresa)"}
                    </dd>
                    <dt className="text-ink-muted">Geocerca</dt>
                    <dd className="flex items-center gap-1 font-medium">
                      <MapPin aria-hidden="true" className="text-primary size-4" />
                      {radius ? `${radius} m` : "Sin configurar"}
                    </dd>
                  </dl>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default function SucursalesPage() {
  return (
    <Suspense fallback={<Spinner label="Cargando sucursales" />}>
      <BranchList />
    </Suspense>
  );
}
