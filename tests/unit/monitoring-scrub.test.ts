import { describe, expect, it } from "vitest";
import { baseSentryOptions } from "@/lib/monitoring/options";
import { redactText, scrubBreadcrumb, scrubEvent, scrubUrl } from "@/lib/monitoring/scrub";

describe("scrubUrl", () => {
  it("quita el fragmento con la sesión de una invitación", () => {
    expect(
      scrubUrl("https://checador.nesauratech.com/bienvenida#access_token=abc&refresh_token=def&type=invite"),
    ).toBe("https://checador.nesauratech.com/bienvenida");
  });

  it("quita la consulta y conserva solo origen y ruta", () => {
    expect(scrubUrl("https://checador.nesauratech.com/confirmar?token_hash=xyz&type=recovery")).toBe(
      "https://checador.nesauratech.com/confirmar",
    );
  });

  it("recorta URLs relativas o inválidas en el primer ? o #", () => {
    expect(scrubUrl("/inicio?x=1#y")).toBe("/inicio");
  });
});

describe("redactText", () => {
  it("oculta correos", () => {
    expect(redactText("No existe ana.perez@empresa.com.mx en la sucursal")).toBe(
      "No existe [correo] en la sucursal",
    );
  });

  it("oculta tokens JWT y parámetros de token", () => {
    // Se arma en tiempo de ejecución para que el escáner de secretos no lo confunda con una clave real.
    const jwt = ["eyJhbGciOiJIUzI1NiJ9", "cGF5bG9hZC1kZS1wcnVlYmE", "firmaDePrueba1234"].join(".");
    expect(redactText(`falló con ${jwt}`)).toBe("falló con [token]");
    expect(redactText("https://x/auth?token_hash=abc123&type=invite")).toBe(
      "https://x/auth?token_hash=[token]&type=invite",
    );
  });

  it("oculta pares de coordenadas", () => {
    expect(redactText("posición 21.12345, -101.68123 fuera de la geocerca")).toBe(
      "posición [coordenadas] fuera de la geocerca",
    );
  });

  it("no cambia un texto técnico sin datos personales", () => {
    expect(redactText("Cannot read properties of undefined (reading 'map')")).toBe(
      "Cannot read properties of undefined (reading 'map')",
    );
  });
});

describe("scrubBreadcrumb", () => {
  it("descarta clics y consola", () => {
    expect(scrubBreadcrumb({ category: "ui.click", message: "button.Registrar" })).toBeNull();
    expect(scrubBreadcrumb({ category: "console", message: "hola" })).toBeNull();
  });

  it("limpia la URL de una petición y descarta otros datos", () => {
    const result = scrubBreadcrumb({
      category: "fetch",
      data: {
        url: "https://abc.supabase.co/rest/v1/employees?select=full_name&email=eq.ana@x.com",
        method: "GET",
        status_code: 200,
        body: "secreto",
      },
    });
    expect(result?.data).toEqual({
      url: "https://abc.supabase.co/rest/v1/employees",
      method: "GET",
      status_code: 200,
    });
  });
});

describe("scrubEvent", () => {
  it("elimina usuario, servidor, encabezados, cookies y datos extra", () => {
    const event = scrubEvent({
      message: "falló para ana@empresa.com",
      server_name: "ip-10-0-0-1",
      user: { id: "1", email: "ana@empresa.com", ip_address: "1.2.3.4" },
      extra: { lat: 21.1, lng: -101.6 },
      request: {
        url: "https://checador.nesauratech.com/inicio?x=1#y",
        headers: { cookie: "sb=secreto" },
        cookies: { sb: "secreto" },
        query_string: "x=1",
        data: { password: "no" },
      },
      exception: { values: [{ value: "No existe ana@empresa.com" }] },
      contexts: { browser: { name: "Chrome" }, geolocation: { lat: 1 }, culture: { locale: "es-MX" } },
    });

    expect(event.user).toBeUndefined();
    expect(event.server_name).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.message).toBe("falló para [correo]");
    expect(event.exception?.values?.[0]?.value).toBe("No existe [correo]");
    expect(event.request).toEqual({ url: "https://checador.nesauratech.com/inicio" });
    expect(Object.keys(event.contexts ?? {})).toEqual(["browser"]);
  });

  it("filtra las migas de pan del evento", () => {
    const event = scrubEvent({
      breadcrumbs: [
        { category: "ui.click", message: "button" },
        { category: "navigation", data: { from: "/a?x=1", to: "/b#z" } },
      ],
    });
    expect(event.breadcrumbs).toHaveLength(1);
    expect(event.breadcrumbs?.[0]?.data).toEqual({ from: "/a", to: "/b" });
  });
});

describe("baseSentryOptions", () => {
  it("queda apagado sin DSN", () => {
    expect(baseSentryOptions(undefined).enabled).toBe(false);
    expect(baseSentryOptions("").enabled).toBe(false);
  });

  it("se enciende solo con DSN y sin rastreo", () => {
    const options = baseSentryOptions("https://clave@o1.ingest.sentry.io/2");
    expect(options.enabled).toBe(true);
    expect(options.tracesSampleRate).toBe(0);
  });

  it("no recolecta datos personales", () => {
    const { dataCollection } = baseSentryOptions("https://clave@o1.ingest.sentry.io/2");
    expect(dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
  });
});
