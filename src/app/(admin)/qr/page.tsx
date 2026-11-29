import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { QrDisplay } from "@/components/qr/QrDisplay";
import { Card, CardTitle, Spinner } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { getPublicEnv } from "@/lib/env";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pantalla QR" };

async function Qr() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("branches").select("id, name").eq("status", "active").order("name");
  // La BD (fn_issue_qr) vuelve a validar el alcance; aquí solo se listan las sucursales a cargo.
  const branches = inScope(data ?? [], ctx.branchScope);
  return <QrDisplay branches={branches} refreshSeconds={getPublicEnv().NEXT_PUBLIC_QR_REFRESH_SECONDS} />;
}

export default function QrPage() {
  return (
    <>
      <PageHeader
        title="Pantalla QR"
        description="Muestra el código dinámico en una tableta o PC de la sucursal."
      />
      <Suspense fallback={<Spinner label="Cargando sucursales" />}>
        <Qr />
      </Suspense>
      <Card className="mt-6">
        <CardTitle>Cómo instalar esta pantalla en recepción</CardTitle>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>Usa una tableta o PC fija en la entrada, conectada a internet y a la corriente.</li>
          <li>Inicia sesión con una cuenta de <strong>supervisor de esa sucursal</strong> (no con la del administrador principal).</li>
          <li>Abre esta página, elige la sucursal y pulsa <strong>Modo pantalla completa</strong>.</li>
          <li>
            En la configuración del equipo, desactiva el apagado automático de pantalla. El modo pantalla completa
            intenta mantenerla encendida, pero no todos los navegadores lo permiten.
          </li>
          <li>Colócala a la altura del pecho, sin reflejos; los colaboradores escanean desde su celular.</li>
          <li>Si sospechas que alguien fotografió el código para usarlo fuera, pulsa <strong>Revocar código actual</strong>.</li>
          <li>El código cambia solo; si el equipo pierde conexión, se reintenta automáticamente.</li>
        </ol>
      </Card>
    </>
  );
}
