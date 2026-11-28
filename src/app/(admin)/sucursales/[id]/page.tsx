import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { BranchForm } from "@/components/team/BranchForm";
import { GeofenceForm } from "@/components/team/GeofenceForm";
import { StatusToggle } from "@/components/team/StatusToggle";
import { Alert, Card, CardDescription, CardTitle, Spinner } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { setBranchStatusAction } from "@/lib/team/actions";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { METHOD_LABELS } from "@/lib/validation/team";
import { z } from "zod";

export const metadata: Metadata = { title: "Sucursal" };

async function BranchDetail({ id, aviso }: { id: string; aviso?: string }) {
  const ctx = await requireManager();
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createSupabaseServerClient();
  const [branchRes, fenceRes, companyRes] = await Promise.all([
    supabase
      .from("branches")
      .select("id, name, address, timezone, registration_method, status")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("geofences")
      .select("center_lat, center_lng, radius_m")
      .eq("branch_id", id)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
    supabase.from("companies").select("registration_method").eq("id", ctx.company.id).single(),
  ]);
  const branch = branchRes.data;
  // RLS: si no es de tu empresa (o fuera de tu alcance) no existe para ti.
  if (!branch || inScope([branch], ctx.branchScope).length === 0) notFound();
  const fence = fenceRes.data;
  const companyMethodLabel = companyRes.data ? METHOD_LABELS[companyRes.data.registration_method] : "—";
  const active = branch.status === "active";

  return (
    <>
      <PageHeader
        title={branch.name}
        description={active ? "Sucursal activa." : "Sucursal desactivada: no se puede registrar asistencia en ella."}
      />
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        {aviso === "creada" && (
          <Alert tone="success">Sucursal creada. Configura su geocerca para permitir registros con GPS.</Alert>
        )}
        {ctx.isAdmin ? (
          <>
            <BranchForm
              companyMethodLabel={companyMethodLabel}
              branch={{
                id: branch.id,
                name: branch.name,
                address: branch.address ?? "",
                timezone: branch.timezone ?? "",
                registrationMethod: branch.registration_method ?? "",
              }}
            />
            <GeofenceForm
              branchId={branch.id}
              geofence={
                fence
                  ? {
                      centerLat: String(fence.center_lat),
                      centerLng: String(fence.center_lng),
                      radiusM: String(fence.radius_m),
                    }
                  : null
              }
            />
            <Card className="flex flex-col gap-4">
              <div>
                <CardTitle>{active ? "Desactivar sucursal" : "Reactivar sucursal"}</CardTitle>
                <CardDescription>
                  Desactivar no borra nada: el personal y el historial se conservan.
                </CardDescription>
              </div>
              <StatusToggle
                id={branch.id}
                active={active}
                action={setBranchStatusAction}
                deactivateLabel="Desactivar sucursal"
                activateLabel="Reactivar sucursal"
                confirmTitle={`¿Desactivar ${branch.name}?`}
                confirmDescription="Nadie podrá registrar asistencia en esta sucursal mientras esté desactivada. El historial se conserva."
              />
            </Card>
          </>
        ) : (
          <Card>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-ink-muted">Dirección</dt>
              <dd>{branch.address ?? "—"}</dd>
              <dt className="text-ink-muted">Método</dt>
              <dd>
                {branch.registration_method
                  ? METHOD_LABELS[branch.registration_method]
                  : `${companyMethodLabel} (empresa)`}
              </dd>
              <dt className="text-ink-muted">Geocerca</dt>
              <dd>{fence ? `${fence.radius_m} m` : "Sin configurar"}</dd>
            </dl>
            <p className="text-ink-muted mt-4 text-sm">Solo un administrador puede editar sucursales.</p>
          </Card>
        )}
      </div>
    </>
  );
}

export default function SucursalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<Spinner label="Cargando sucursal" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <BranchDetail id={id} aviso={typeof sp.aviso === "string" ? sp.aviso : undefined} />
      ))}
    </Suspense>
  );
}
