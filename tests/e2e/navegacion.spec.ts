import { expect, test } from "@playwright/test";

// Pantallas públicas (Doc 04 §2): ruta → título h1 esperado
const publicas: Array<[string, string | RegExp]> = [
  ["/login", "Iniciar sesión"],
  ["/registro", "Registro por invitación"],
  ["/recuperar", "Recuperar contraseña"],
  ["/privacidad", "Aviso de Privacidad Integral"],
  ["/terminos", "Términos y Condiciones de Uso"],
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
  "/comisiones",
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

test("registro: el alta es por invitación y no ofrece formulario de registro", async ({ page }) => {
  await page.goto("/registro");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Registro por invitación");
  await expect(page.getByRole("button", { name: "Crear cuenta" })).toHaveCount(0);
  await expect(page.getByLabel("Contraseña")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Inicia sesión" })).toBeVisible();
});

test("portada: una invitación que regresa a la raíz con la sesión se reenvía a /bienvenida", async ({
  page,
}) => {
  await page.goto("/#access_token=falso&refresh_token=falso&type=invite");
  await expect(page).toHaveURL(/\/bienvenida/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bienvenido al checador");
});

test("aviso de privacidad y términos están publicados, sin marcas de borrador", async ({
  page,
}) => {
  await page.goto("/privacidad");
  await expect(
    page.getByRole("heading", { level: 2, name: /Identidad y domicilio/ }),
  ).toBeVisible();
  await expect(page.getByText(/PENDIENTE/)).toHaveCount(0);
  await page.goto("/terminos");
  await expect(page.getByRole("heading", { level: 2, name: /Precio, suscripción/ })).toBeVisible();
  await expect(page.getByText(/PENDIENTE/)).toHaveCount(0);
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
