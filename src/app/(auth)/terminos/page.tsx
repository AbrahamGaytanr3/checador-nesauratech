import type { Metadata } from "next";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Términos del servicio" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold">Términos del servicio</h1>
      <Alert tone="warning" title="PENDIENTE de revisión legal" className="mt-4">
        Este texto es provisional y no constituye el documento legal definitivo.
      </Alert>
      <p className="text-ink mt-4 text-sm leading-relaxed">
        Los términos y condiciones del servicio del Checador Digital de NesAura Tech se publicarán
        aquí: alcance del servicio, responsabilidades de la empresa cliente y de NesAura Tech,
        planes y pagos, disponibilidad y terminación.
      </p>
    </>
  );
}
