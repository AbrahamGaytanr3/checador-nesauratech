import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { avisoPrivacidad } from "@/lib/legal/aviso-privacidad";

export const metadata: Metadata = { title: "Aviso de privacidad" };

export default function Page() {
  return <LegalDocument doc={avisoPrivacidad} />;
}
