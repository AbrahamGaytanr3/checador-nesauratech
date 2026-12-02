import { expect, test } from "@playwright/test";

// Pantallas públicas (Doc 04 §2): ruta → título h1 esperado
const publicas: Array<[string, string | RegExp]> = [
  ["/login", "Iniciar sesión"],
  ["/registro", "Registrar mi empresa"],
  ["/recuperar", "Recuperar contraseña"],
  ["/privacidad", "Aviso de privacidad"],
  ["/terminos", "Términos del servicio"],
  ["/offline", "Sin conexión"],
  ["/bienvenida", "Bienvenido al checador"],
];

// Un enlace de invitación sin token (o vencido) no inicia sesión y lo explica.
test("/bienvenida sin token muestra el error del enlace", async ({ page }) => {
  await page.goto("/bienvenida");
  await expect(page.getByText("No se pudo aceptar la invitación")).toBeVisible();
});

for (const [ruta, titulo] of publicas) {
  test(`${ruta} responde 200 y muestra «${titulo}»`, async ({ page }) => {
    const res = await page.goto(ruta);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
    await expect(page).toHaveTitle(/Checador Digital/);
  });
}

// Sin sesión, toda ruta protegida manda a /login conservando el destino.
const protegidas = [
  "/inicio",
  "/historial",
  "/perfil",
  "/panel",
  "/personal",
  "/sucursales",
  "/sucursales/nueva",
  "/sucursales/00000000-0000-4000-8000-000000000000",
  "/personal/nuevo",
  "/personal/00000000-0000-4000-8000-000000000000",
  "/horarios",
  "/horarios/nuevo",
  "/horarios/00000000-0000-4000-8000-000000000000",
  "/auditoria",
  "/configuracion",
  "/incidencias",
  "/ausencias",
  "/festivos",
  "/permisos",
  "/reportes",
  "/qr",
  "/onboarding",
];

for (const ruta of protegidas) {
  test(`${ruta} sin sesión redirige a /login`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(ruta)}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Iniciar sesión");
  });
}

test("login: valida en el servidor y muestra errores por campo", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Escribe un correo válido.")).toBeVisible();
  await expect(page.getByText("Escribe tu contraseña.")).toBeVisible();
  await expect(page.getByLabel("Correo electrónico")).toHaveAttribute("aria-invalid", "true");
});

test("login: explica por qué se cerró la sesión de una cuenta desactivada", async ({ page }) => {
  await page.goto("/login?motivo=desactivada");
  await expect(page.getByText(/Tu cuenta está desactivada/)).toBeVisible();
});

test("registro: exige contraseña de 10 caracteres y aceptar el aviso", async ({ page }) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre completo").fill("Ana Martínez");
  await page.getByLabel("Correo electrónico").fill("ana@ejemplo.mx");
  await page.getByLabel("Contraseña").fill("corta");
  await page.getByLabel("Nombre de la empresa").fill("Panadería Sol");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("La contraseña debe tener al menos 10 caracteres.")).toBeVisible();
  await expect(page.getByText(/Debes aceptar el aviso de privacidad/)).toBeVisible();
  // Conserva lo escrito (excepto la contraseña).
  await expect(page.getByLabel("Nombre de la empresa")).toHaveValue("Panadería Sol");
  await expect(page.getByLabel("Contraseña")).toHaveValue("");
});

test("aviso de privacidad y términos están marcados como pendientes de revisión legal", async ({
  page,
}) => {
  await page.goto("/privacidad");
  await expect(page.getByText("PENDIENTE de revisión legal")).toBeVisible();
});

test("ninguna pantalla pública es más ancha que el celular", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Solo aplica a perfiles móviles");
  for (const ruta of ["/", "/login", "/registro", "/recuperar", "/privacidad", "/offline"]) {
    await page.goto(ruta);
    // En móvil el navegador agranda innerWidth si la página se desborda; se compara con el ancho del dispositivo.
    const ancho = page.viewportSize()!.width;
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll, `${ruta} se desborda a lo ancho`).toBeLessThanOrEqual(ancho);
  }
});
