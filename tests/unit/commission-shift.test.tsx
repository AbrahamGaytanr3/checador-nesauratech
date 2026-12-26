import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  ClearCommissionShiftDialog,
  CreateCommissionDialog,
  EditCommissionShiftDialog,
} from "@/components/commissions/CommissionDialogs";

vi.mock("@/lib/commissions/actions", () => ({
  createCommissionAction: vi.fn(),
  cancelCommissionAction: vi.fn(),
  updateCommissionDatesAction: vi.fn(),
  setCommissionShiftAction: vi.fn(),
  clearCommissionShiftAction: vi.fn(),
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

const field = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
const days = () => [...document.querySelectorAll<HTMLInputElement>('input[name="days"]')];

describe("Turno especial en la interfaz", () => {
  it("Nueva comisión: los campos del turno solo aparecen al marcar la casilla (Lun–Vie por defecto)", () => {
    render(<CreateCommissionDialog employees={[{ id: "e1", name: "Ana", code: "E1", branch: "Matriz" }]} today="2026-12-15" defaultTimezone="America/Mexico_City" />);
    fireEvent.click(screen.getByRole("button", { name: "Nueva comisión" }));
    expect(field("startTime")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Usar un turno especial/));
    expect(field("startTime")!.value).toBe("09:00");
    expect(field("endTime")!.value).toBe("18:00");
    expect(days().filter((d) => d.checked).map((d) => d.value)).toEqual(["1", "2", "3", "4", "5"]);
    fireEvent.click(screen.getByLabelText(/Usar un turno especial/));
    expect(field("startTime")).toBeNull();
  });

  it("Editar turno: muestra el turno actual y «Turno especial» si no hay uno", () => {
    render(
      <EditCommissionShiftDialog
        commissionId="c1"
        summary="Obra Tijuana"
        current={{ startTime: "22:00", endTime: "06:00", breakMinutes: "0", toleranceMinutes: "15", days: [1, 2, 6] }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cambiar turno" }));
    expect(field("startTime")!.value).toBe("22:00");
    expect(field("toleranceMinutes")!.value).toBe("15");
    expect(days().filter((d) => d.checked).map((d) => d.value)).toEqual(["1", "2", "6"]);
  });

  it("sin turno el botón dice «Turno especial»; «Quitar turno» pide confirmar", () => {
    render(
      <>
        <EditCommissionShiftDialog commissionId="c1" summary="Obra" current={null} />
        <ClearCommissionShiftDialog commissionId="c1" summary="Obra" />
      </>,
    );
    expect(screen.getByRole("button", { name: "Turno especial" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar turno" }));
    expect(screen.getByText(/asistencias ya registradas no cambian/i)).toBeTruthy();
  });
});
