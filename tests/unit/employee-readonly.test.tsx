import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmployeeReadOnlyCard } from "@/components/team/EmployeeReadOnlyCard";

const base = {
  employeeCode: "E001",
  fullName: "Ana López",
  email: null,
  branchName: "Matriz",
  role: "Colaborador",
  active: true,
  account: "Activa",
  curp: "LOPA900101MGTPRN09",
  jobTitle: "Cajera",
  workMode: "hybrid",
  remoteDays: [1, 5],
};

describe("EmployeeReadOnlyCard (supervisor)", () => {
  it("muestra CURP, puesto y días de teletrabajo", () => {
    render(<EmployeeReadOnlyCard {...base} />);
    expect(screen.getByText("LOPA900101MGTPRN09")).toBeTruthy();
    expect(screen.getByText("Cajera")).toBeTruthy();
    expect(screen.getByText("Lun, Vie")).toBeTruthy();
  });
  it("no ofrece ningún campo ni botón para editar", () => {
    const { container } = render(<EmployeeReadOnlyCard {...base} curp="" />);
    expect(container.querySelectorAll("input, select, textarea, button, form, a")).toHaveLength(0);
    expect(screen.getAllByText("Sin capturar").length).toBeGreaterThan(0);
  });
});
