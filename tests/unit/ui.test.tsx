import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardTitle,
  Dialog,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  Table,
  Td,
  Th,
} from "@/components/ui";

// jsdom no implementa <dialog>.showModal/close
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

describe("Button", () => {
  it("es type=button por defecto y ejecuta onClick", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Guardar</Button>);
    const btn = screen.getByRole("button", { name: "Guardar" });
    expect(btn).toHaveAttribute("type", "button");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("en loading se deshabilita, marca aria-busy y anuncia el progreso", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Registrar
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /Registrar/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status", { name: "Procesando" })).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("ButtonLink renderiza un enlace con estilo de botón", () => {
    render(<ButtonLink href="/login">Entrar</ButtonLink>);
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  });
});

describe("Badge", () => {
  it("muestra texto e ícono (no solo color)", () => {
    const { container } = render(<Badge tone="success">A tiempo</Badge>);
    expect(screen.getByText("A tiempo")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("Field", () => {
  it("asocia etiqueta, ayuda y error al control", () => {
    render(
      <Field label="Correo" hint="Tu correo de trabajo" error="Correo inválido">
        {(p) => <Input type="email" {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText("Correo");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Tu correo de trabajo Correo inválido");
  });

  it("Select con etiqueta accesible", () => {
    render(
      <Field label="Sucursal">
        {(p) => (
          <Select {...p}>
            <option>Matriz</option>
          </Select>
        )}
      </Field>,
    );
    expect(screen.getByRole("combobox", { name: "Sucursal" })).toBeInTheDocument();
  });
});

describe("Table", () => {
  it("expone un título accesible y encabezados de columna", () => {
    render(
      <Table caption="Asistencia del día">
        <thead>
          <tr>
            <Th>Colaborador</Th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <Td>Ana</Td>
          </tr>
        </tbody>
      </Table>,
    );
    expect(screen.getByRole("table", { name: "Asistencia del día" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Colaborador" })).toHaveAttribute(
      "scope",
      "col",
    );
  });
});

describe("Table (celular)", () => {
  it("el contenedor es `relative` para que el texto sr-only no ensanche la página", () => {
    const { container } = render(
      <Table caption="Incidencias">
        <thead>
          <tr>
            <Th>
              <span className="sr-only">Acción</span>
            </Th>
          </tr>
        </thead>
      </Table>,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("relative");
    expect(wrapper.className).toContain("overflow-x-auto");
  });
});

describe("Dialog", () => {
  it("se abre con título accesible y cierra con el botón Cerrar", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} title="Confirmar baja" description="El historial se conserva">
        <p>Contenido</p>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Confirmar baja" });
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAccessibleDescription("El historial se conserva");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalled();
    rerender(
      <Dialog open={false} onClose={onClose} title="Confirmar baja">
        <p>Contenido</p>
      </Dialog>,
    );
    expect(dialog).not.toHaveAttribute("open");
  });
});

describe("Alert", () => {
  it("los errores usan role=alert", () => {
    render(<Alert tone="danger" title="No se pudo registrar" />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo registrar");
  });
  it("la información usa role=status con aria-live polite", () => {
    render(<Alert tone="success">Asistencia registrada</Alert>);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
});

describe("Otros componentes", () => {
  it("Card, EmptyState y Spinner se renderizan con texto accesible", () => {
    render(
      <>
        <Card>
          <CardTitle>Indicadores</CardTitle>
        </Card>
        <EmptyState title="Sin registros" description="Aún no hay movimientos" />
        <Spinner label="Cargando datos" />
      </>,
    );
    expect(screen.getByRole("heading", { name: "Indicadores" })).toBeInTheDocument();
    expect(screen.getByText("Sin registros")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Cargando datos" })).toBeInTheDocument();
  });
});
