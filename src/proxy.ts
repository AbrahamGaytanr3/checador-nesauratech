import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Todo excepto archivos estáticos, íconos, manifest, service worker y la página sin conexión.
    "/((?!_next/static|_next/image|icons/|favicon.ico|apple-icon.png|manifest.webmanifest|sw.js|offline|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
