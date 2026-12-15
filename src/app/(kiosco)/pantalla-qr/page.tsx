import type { Metadata } from "next";
import { KioskScreen } from "@/components/qr/KioskScreen";
import { getPublicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Pantalla QR de recepción" };

export default function KioskPage() {
  return <KioskScreen refreshSeconds={getPublicEnv().NEXT_PUBLIC_QR_REFRESH_SECONDS} />;
}
