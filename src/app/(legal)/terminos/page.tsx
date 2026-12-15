import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { terminosServicio } from "@/lib/legal/terminos-servicio";

export const metadata: Metadata = { title: "Términos y condiciones" };

export default function Page() {
  return <LegalDocument doc={terminosServicio} />;
}
