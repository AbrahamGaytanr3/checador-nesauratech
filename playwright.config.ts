import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "es-MX",
    timezoneId: "America/Mexico_City",
    trace: "retain-on-failure",
    // Opcional: usar un Chrome ya instalado (p. ej. en CI o equipos sin acceso a la descarga de Playwright).
    launchOptions: process.env.E2E_CHROME_PATH
      ? { executablePath: process.env.E2E_CHROME_PATH }
      : undefined,
  },
  projects: [
    { name: "escritorio-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "android-pixel-7", use: { ...devices["Pixel 7"] } },
    // Perfil iPhone emulado con Chromium (WebKit real se prueba en dispositivo; ver checklist).
    { name: "iphone-14", use: { ...devices["iPhone 14"], browserName: "chromium" } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
      },
});
