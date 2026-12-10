import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BotonAgregarServicio } from "./use-selector-servicio";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), crear: vi.fn() }));
vi.mock("../../services/inventario/servicios-catalogo.service", () => ({ servicioServiciosCatalogo: { listar: mocks.listar, crear: mocks.crear, actualizar: vi.fn() } }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_ref: unknown, cerrar: () => void) => ({ solicitarCancelacion: cerrar, dialogo: null }) }));

const cambioAceite = { id: "s1", codigo: "SRV-000001", nombre: "Cambio de aceite", descripcion: "Mano de obra", precio: "25.00", afectacionIgv: "GRAVADO", activo: true };
const afinado = { id: "s2", codigo: "SRV-000002", nombre: "Afinado de motor", descripcion: null, precio: "60.00", afectacionIgv: "EXONERADO", activo: true };

function renderBoton() {
  const alAgregar = vi.fn();
  render(<BotonAgregarServicio className="os-boton-servicio" alAgregar={alAgregar}>Agregar servicio</BotonAgregarServicio>);
  return alAgregar;
}

describe("BotonAgregarServicio", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listar.mockResolvedValue([cambioAceite, afinado]); });

  it("busca en el catálogo de servicios activos y agrega el elegido con su precio e IGV", async () => {
    const user = userEvent.setup();
    const alAgregar = renderBoton();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(mocks.listar).toHaveBeenCalledWith({ estado: "ACTIVOS" });
    await user.type(await screen.findByLabelText("Buscar servicio del catálogo"), "afinado");
    expect(screen.queryByText("Cambio de aceite")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Afinado de motor/ }));
    expect(alAgregar).toHaveBeenCalledWith({ descripcion: "Afinado de motor", precio: "60.00", afectacionIgv: "EXONERADO" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("elige con Enter cuando hay un solo resultado", async () => {
    const user = userEvent.setup();
    const alAgregar = renderBoton();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await screen.findByText("Cambio de aceite");
    await user.type(screen.getByLabelText("Buscar servicio del catálogo"), "aceite{Enter}");
    expect(alAgregar).toHaveBeenCalledWith(expect.objectContaining({ descripcion: "Cambio de aceite", precio: "25.00" }));
  });

  it("permite agregar un servicio libre, sin catálogo", async () => {
    const user = userEvent.setup();
    const alAgregar = renderBoton();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.click(screen.getByRole("button", { name: /Servicio sin catálogo/ }));
    expect(alAgregar).toHaveBeenCalledWith();
  });

  it("crea el servicio buscado cuando no existe y lo agrega al documento", async () => {
    const user = userEvent.setup();
    mocks.crear.mockResolvedValue({ ...afinado, id: "s3", codigo: "SRV-000003", nombre: "Soldadura de chasis", precio: "45.00", afectacionIgv: "GRAVADO" });
    const alAgregar = renderBoton();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await screen.findByText("Cambio de aceite");
    await user.type(screen.getByLabelText("Buscar servicio del catálogo"), "Soldadura de chasis");
    expect(screen.getByText("No encontramos «Soldadura de chasis» en el catálogo")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Crear servicio «Soldadura de chasis»" }));
    expect((screen.getByLabelText(/Nombre del servicio/) as HTMLInputElement).value).toBe("Soldadura de chasis");
    await user.type(screen.getByLabelText(/Precio sugerido/), "45");
    await user.click(screen.getByRole("button", { name: "Crear servicio" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith({ nombre: "Soldadura de chasis", descripcion: null, precio: "45.00", afectacionIgv: "EXONERADO" }));
    expect(alAgregar).toHaveBeenCalledWith({ descripcion: "Soldadura de chasis", precio: "45.00", afectacionIgv: "GRAVADO" });
  });

  it("muestra el error de carga y permite reintentar", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce(new Error("Sin conexión")).mockResolvedValueOnce([cambioAceite]);
    renderBoton();
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Sin conexión");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Cambio de aceite")).toBeTruthy();
  });
});
