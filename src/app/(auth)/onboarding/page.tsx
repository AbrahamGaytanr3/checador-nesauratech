import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AuthLoading } from "@/components/auth/AuthLoading";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { logoutAction } from "@/lib/auth/actions";
import { destinationFor } from "@/lib/auth/context";
import { requireSession } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Registra tu empresa" };

const pendingCompanySchema = z
  .object({
    name: z.string().max(120).optional(),
    branch: z.string().max(120).optional(),
    timezone: z.string().max(64).optional(),
  })
  .catch({});

async function OnboardingGate() {
  const ctx = await requireSession();
  if (ctx.company) redirect(destinationFor(ctx));

  // Datos que el usuario escribió en /registro (antes de confirmar su correo).
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const pending = pendingCompanySchema.parse(data.user?.user_metadata?.pending_company ?? {});

  return (
    <>
      <OnboardingForm
        prefill={{
          companyName: pending.name,
          branchName: pending.branch,
          timezone: pending.timezone,
        }}
      />
      <form action={logoutAction} className="mt-6 text-center">
        <button type="submit" className="text-primary text-sm font-medium hover:underline">
          Cerrar sesión
        </button>
      </form>
    </>
  );
}

export default function OnboardingPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Registra tu empresa</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Último paso: crea tu empresa y su primera sucursal. Quedarás como administrador.
      </p>
      <Suspense fallback={<AuthLoading />}>
        <OnboardingGate />
      </Suspense>
    </>
  );
}
