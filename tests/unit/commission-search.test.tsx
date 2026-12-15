import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CreateCommissionDialog } from "@/components/commissions/CommissionDialogs";

vi.mock("@/lib/commissions/actions", () => ({
  createCommissionAction: vi.fn(),
  cancelCommissionAction: vi.fn(),
  updateCommissionDatesAction: vi.fn(),
}));

beforeAll(() => {
  // jsdom no implementa <dialog>.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(() => vi.unstubAllGlobals());

function open() {
  render(<CreateCommissionDialog employees={[{ id: "e1", label: "Ana" }]} today="2026-12-15" defaultTimezone="America/Mexico_City" />);
  fireEvent.click(screen.getByRole("button", { name: "Nueva comisión" }));
}
const field = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const searchBox = () => screen.getByLabelText(/Buscar el destino/);

describe("Nueva comisión: buscar el destino", () => {
  it("llena latitud y longitud al pegar un enlace de Google Maps (sin llamar a la red)", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    open();
    fireEvent.change(searchBox(), { target: { value: "https://www.google.com/maps?q=32.5149,-117.0382" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(field("destLat").value).toBe("32.514900");
    expect(field("destLng").value).toBe("-117.038200");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("busca por dirección, muestra resultados y al elegir uno llena coordenadas y sugiere el nombre", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, code: "found", results: [{ label: "Torre Latinoamericana, Centro, CDMX", lat: "19.434000", lng: "-99.140000" }] })),
    );
    vi.stubGlobal("fetch", fetchMock);
    open();
    fireEvent.change(searchBox(), { target: { value: "Torre Latino CDMX" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    const hit = await screen.findByRole("button", { name: /Torre Latinoamericana/ });
    expect(fetchMock).toHaveBeenCalledWith("/api/geocode", expect.objectContaining({ method: "POST" }));
    fireEvent.click(hit);
    expect(field("destLat").value).toBe("19.434000");
    expect(field("destLng").value).toBe("-99.140000");
    expect(field("destinationName").value).toBe("Torre Latinoamericana");
  });

  it("no pisa el nombre que la persona ya escribió", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, results: [{ label: "Otro lugar, CDMX", lat: "19.4", lng: "-99.1" }] }))));
    open();
    fireEvent.change(field("destinationName"), { target: { value: "Obra Norte" } });
    fireEvent.change(searchBox(), { target: { value: "otro lugar cdmx" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    fireEvent.click(await screen.findByRole("button", { name: /Otro lugar/ }));
    expect(field("destinationName").value).toBe("Obra Norte");
  });

  it("muestra el mensaje del servidor si la búsqueda falla y avisa de los enlaces cortos", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, message: "El buscador de mapas no respondió." }), { status: 502 })));
    open();
    fireEvent.change(searchBox(), { target: { value: "Calle sin respuesta" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(screen.getByText("El buscador de mapas no respondió.")).toBeTruthy());

    fireEvent.change(searchBox(), { target: { value: "https://maps.app.goo.gl/AbC123" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(screen.getByText(/enlace corto/)).toBeTruthy();
  });
});
