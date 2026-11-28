import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Garantiza que ningún archivo marcado con "use client" importe módulos
 * que contienen secretos o solo pueden correr en el servidor.
 * (El import de "server-only" ya rompe el build; esta prueba lo detecta antes.)
 */
const SRC = join(process.cwd(), "src");
const SERVER_ONLY_MODULES = [
  "@/lib/supabase/admin",
  "@/lib/supabase/server",
  "@/lib/env.server",
  "@/lib/auth/session",
  "@/lib/auth/guards",
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

const clientFiles = walk(SRC).filter((file) =>
  /^\s*(["'])use client\1/m.test(readFileSync(file, "utf8").slice(0, 200)),
);

describe("frontera cliente/servidor", () => {
  it("encuentra componentes cliente para revisar", () => {
    expect(clientFiles.length).toBeGreaterThan(0);
  });

  it.each(clientFiles.map((f) => [relative(SRC, f), f]))(
    "%s no importa módulos de servidor",
    (_name, file) => {
      const source = readFileSync(file, "utf8");
      for (const mod of SERVER_ONLY_MODULES) {
        expect(source).not.toMatch(new RegExp(`from\\s+["']${mod}["']`));
      }
      expect(source).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    },
  );

  it("los módulos de servidor importan server-only", () => {
    for (const file of [
      "lib/supabase/admin.ts",
      "lib/supabase/server.ts",
      "lib/env.server.ts",
      "lib/auth/session.ts",
      "lib/auth/guards.ts",
    ]) {
      expect(readFileSync(join(SRC, file), "utf8")).toMatch(/^import "server-only";/m);
    }
  });

  it("las acciones de autenticación son Server Functions", () => {
    expect(readFileSync(join(SRC, "lib/auth/actions.ts"), "utf8")).toMatch(/^"use server";/);
  });

  it("las acciones de equipo son Server Functions", () => {
    expect(readFileSync(join(SRC, "lib/team/actions.ts"), "utf8")).toMatch(/^"use server";/);
  });
});
