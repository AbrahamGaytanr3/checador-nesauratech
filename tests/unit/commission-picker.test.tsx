import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmployeePicker } from "@/components/commissions/EmployeePicker";

const people = [
  { id: "a", name: "Ana López", code: "E1", branch: "Matriz" },
  { id: "b", name: "Beto Ruiz", code: "E2", branch: "Matriz" },
  { id: "c", name: "Carla Sosa", code: "E3", branch: "Norte" },
];
const sent = () => [...document.querySelectorAll<HTMLInputElement>('input[name="employeeIds"]')].map((i) => i.value).sort();

describe("EmployeePicker", () => {
  it("envía los colaboradores marcados y cuenta la selección", () => {
    render(<EmployeePicker employees={people} defaultSelected={[]} max={100} />);
    expect(sent()).toEqual([]);
    fireEvent.click(screen.getByLabelText(/Ana López/));
    fireEvent.click(screen.getByLabelText(/Carla Sosa/));
    expect(sent()).toEqual(["a", "c"]);
    expect(screen.getByText(/2 elegidos/)).toBeTruthy();
  });

  it("elige solo los visibles al filtrar por sucursal", () => {
    render(<EmployeePicker employees={people} defaultSelected={[]} max={100} />);
    fireEvent.change(screen.getByLabelText("Filtrar por sucursal"), { target: { value: "Matriz" } });
    fireEvent.click(screen.getByRole("button", { name: /Elegir los 2 visibles/ }));
    expect(sent()).toEqual(["a", "b"]);
  });

  it("los elegidos que el buscador oculta siguen enviándose", () => {
    render(<EmployeePicker employees={people} defaultSelected={["c"]} max={100} />);
    fireEvent.change(screen.getByLabelText("Buscar colaborador"), { target: { value: "ana" } });
    expect(sent()).toEqual(["c"]);
  });

  it("conserva la selección previa tras un error del servidor", () => {
    render(<EmployeePicker employees={people} defaultSelected={["a", "b"]} max={100} error="Elige al menos un colaborador." />);
    expect(sent()).toEqual(["a", "b"]);
    expect(screen.getByRole("alert").textContent).toContain("al menos un colaborador");
  });
});
