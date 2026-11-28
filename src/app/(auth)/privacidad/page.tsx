import type { Metadata } from "next";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Aviso de privacidad" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold">Aviso de privacidad</h1>
      <Alert tone="warning" title="PENDIENTE de revisión legal" className="mt-4">
        Este texto es provisional y no constituye el documento legal definitivo.
      </Alert>
      <p className="text-ink mt-4 text-sm leading-relaxed">
        El aviso de privacidad del Checador Digital de NesAura Tech se publicará aquí. Describirá
        qué datos personales se tratan (nombre, correo, registros de asistencia, ubicación GPS al
        momento del registro), con qué finalidad, cuánto tiempo se conservan y cómo ejercer los
        derechos ARCO conforme a la LFPDPPP.
      </p>
    </>
  );
}
