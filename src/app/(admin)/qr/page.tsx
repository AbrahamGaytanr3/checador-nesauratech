import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { QrDisplay } from "@/components/qr/QrDisplay";
import { QrDisplaysManager, type DisplayRow } from "@/components/qr/QrDisplaysManager";
import { Card, CardTitle, Spinner } from "@/components/ui";
import { requireManager } from "@/lib/auth/guards";
import { getPublicEnv } from "@/lib/env";
import { displayState } from "@/lib/qr/displays";
import { inScope } from "@/lib/team/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pantalla QR" };

async function Qr() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("branches").select("id, name").eq("status", "active").order("name");
  // La BD (fn_issue_qr) vuelve a validar el alcance; aquí solo se listan las sucursales a cargo.
  const branches = inScope(data ?? [], ctx.branchScope);
  return (
    <>
      <Displays branches={branches} />
      <QrDisplay branches={branches} refreshSeconds={getPublicEnv().NEXT_PUBLIC_QR_REFRESH_SECONDS} />
    </>
  );
}

async function Displays({ branches }: { branches: { id: string; name: string }[] }) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("qr_displays")
    .select("id, name, branch_id, paired_at, last_seen_at, pairing_expires_at")
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  const names = new Map(branches.map((b) => [b.id, b.name]));
  const now = new Date().getTime();
  const rows: DisplayRow[] = (data ?? [])
    .filter((d) => names.has(d.branch_id))
    .map((d) => ({
      id: d.id,
      name: d.name,
      branchName: names.get(d.branch_id) ?? "",
      state: displayState(d, now),
      at: d.paired_at ? d.last_seen_at : d.pairing_expires_at,
    }));
  return <QrDisplaysManager branches={branches} displays={rows} />;
}

export default function QrPage() {
  return (
    <>
      <PageHeader
        title="Pantalla QR"
        description="Vincula la tableta de recepción o muestra el código dinámico desde aquí."
      />
      <Suspense fallback={<Spinner label="Cargando sucursales" />}>
        <Qr />
      </Suspense>
      <Card className="mt-6">
        <CardTitle>Cómo instalar la pantalla en recepción</CardTitle>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>Usa una tableta o PC fija en la entrada, conectada a internet y a la corriente.</li>
          <li>
            Aquí arriba pulsa <strong>Vincular una pantalla</strong>, elige la sucursal y escribe el código que aparece en la tableta, en{" "}
            <strong>/pantalla-qr</strong>. <strong>No inicies sesión en la tableta</strong>: así nadie puede ver datos del equipo desde ella.
          </li>
          <li>En la tableta pulsa <strong>Pantalla completa</strong>.</li>
          <li>
            En la configuración del equipo, desactiva el apagado automático de pantalla. El modo pantalla completa
            intenta mantenerla encendida, pero no todos los navegadores lo permiten.
          </li>
          <li>Colócala a la altura del pecho, sin reflejos; los colaboradores escanean desde su celular.</li>
          <li>Si se pierde la tableta, <strong>revoca la pantalla</strong> en la lista: deja de funcionar y sus códigos vigentes se invalidan. Si sospechas que alguien fotografió un código, también puedes usar <strong>Revocar código actual</strong> más abajo.</li>
          <li>El código cambia solo; si el equipo pierde conexión, se reintenta automáticamente.</li>
        </ol>
      </Card>
    </>
  );
}
