import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLoading } from "@/components/auth/AuthLoading";
import { ConfirmLink } from "@/components/auth/ConfirmLink";

export const metadata: Metadata = {
  title: "Confirmar enlace",
  robots: { index: false },
};

export default function ConfirmarPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <ConfirmLink />
    </Suspense>
  );
}
