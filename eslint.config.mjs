import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Los componentes de UI y del checador se ejecutan en el navegador:
    // no pueden tocar la service role key ni el cliente de servidor.
    files: ["src/components/**/*.{ts,tsx}", "src/lib/supabase/client.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/supabase/admin",
              message: "admin.ts usa la service role key: solo servidor.",
            },
            {
              name: "@/lib/supabase/server",
              message: "server.ts usa cookies del servidor: solo servidor.",
            },
            {
              name: "@/lib/env.server",
              message: "env.server.ts contiene secretos: solo servidor.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
