import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileNameForm } from "@/components/auth/ProfileNameForm";
import { CompanyLegalForm } from "@/components/auth/CompanyLegalForm";
import { CompanySettingsForm } from "@/components/auth/CompanySettingsForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { RulesForm } from "@/components/team/RulesForm";
import { Card } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Configuración" };

async function Settings() {
  const ctx = await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("companies")
    .select("registration_method, qr_ttl_seconds, gps_max_accuracy_m, gps_tolerance_m, tax_id, employer_registration")
    .eq("id", ctx.company.id)
    .single();
  return (
    <>
      <ProfileNameForm fullName={ctx.fullName ?? ""} />
      <CompanySettingsForm
        company={{
          name: ctx.company.name,
          legalName: ctx.company.legalName,
          timezone: ctx.company.timezone,
        }}
      />
      {data && (
        <CompanyLegalForm
          company={{
            taxId: data.tax_id ?? "",
            employerRegistration: data.employer_registration ?? "",
          }}
        />
      )}
      {data ? (
        <RulesForm
          rules={{
            registrationMethod: data.registration_method,
            qrTtlSeconds: String(data.qr_ttl_seconds),
            gpsMaxAccuracyM: String(data.gps_max_accuracy_m),
            gpsToleranceM: String(data.gps_tolerance_m),
          }}
        />
      ) : (
        <Card>No se pudieron cargar las reglas de registro.</Card>
      )}
    </>
  );
}

export default function ConfiguracionPage() {
  return (
    <>
      <PageHeader title="Configuración" description="Datos de la empresa y reglas de registro." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Suspense fallback={<Card>Cargando…</Card>}>
          <Settings />
        </Suspense>
      </div>
    </>
  );
}
