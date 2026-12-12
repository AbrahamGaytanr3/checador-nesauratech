"use client";

import { useEffect } from "react";
import { inviteHashRedirect } from "@/lib/auth/invite-hash";

/** Reenvía a /bienvenida las invitaciones que regresan a la portada con la sesión en el fragmento. */
export function InviteHashRedirect() {
  useEffect(() => {
    const target = inviteHashRedirect(window.location.hash);
    if (target) window.location.replace(target);
  }, []);
  return null;
}
