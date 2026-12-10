import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CatalogoReciente } from "../../components/catalogo/use-catalogo-recientes";
import type { ModeloMototaxi } from "../../services/mototaxis.service";
import { fichaInicial } from "../../domain/mototaxis/ficha-unidad";
import { ModelosCompraMototaxi, type LineaCompraMototaxi } from "./modelos-compra-mototaxi";

const modelo: ModeloMototaxi = {
  id: "modelo-1", codigo: "MT-001", marcaId: "marca-1", marca: "Honda", nombre: "Cargo", version: "200",
  precioVenta: "12000", stockDisponible: 3, precioProgramado: null, precioProgramadoDesde: null,
  categoriaVehicular: "L5", fabricante: null, paisFabricacion: null, marcaMotor: null, modeloMotor: null,
  tipoMototaxi: null, tipoMotor: null, tipoRefrigeracion: null, coloresDisponibles: [], cilindradaCc: null,
  combustible: null, transmision: null, carroceria: null, capacidadAsientos: null, capacidadCargaKg: null,
  especificacionesAdicionales: null, activo: true,
};
const modeloSinVersion: ModeloMototaxi = { ...modelo, id: "modelo-2", codigo: "Y-NULL", marca: "Yamaha", nombre: "Cargo", version: null };
const linea: LineaCompraMototaxi = { clave: "linea-1", modeloId: modelo.id, cantidad: "2", costoUnitario: "3500", porcentajeGarantia: "70", mesesGarantia: "12", unidades: [fichaInicial(), fichaInicial()] };
const nombreModelo = (id: string) => id === modelo.id ? "Honda Cargo 200" : `Modelo ${id}`;
const renderModelos = (overrides: Partial<ComponentProps<typeof ModelosCompraMototaxi>> = {}) => {
  const props = {
    modelos: [modelo, modeloSinVersion], busqueda: "", alBuscar: vi.fn(), alElegir: vi.fn(), recientes: [], alElegirReciente: vi.fn(),
    alCrearModelo: vi.fn(), nombreModelo, lineas: [], alCambiar: vi.fn(), alQuitar: vi.fn(), conGarantia: false, ...overrides,
  };
  return { ...render(<ModelosCompraMototaxi {...props} />), props };
};

describe("ModelosCompraMototaxi", () => {
  it("muestra recientes vacíos y pide dos letras antes de buscar", async () => {
    const { props, rerender } = renderModelos();
    expect(screen.getByText("Aún no has seleccionado modelos.")).toBeTruthy();
    expect(screen.getByText("Agrega el primer modelo")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar modelos para comprar" }), { target: { value: "H" } });
    expect(props.alBuscar).toHaveBeenLastCalledWith("H");
    rerender(<ModelosCompraMototaxi {...props} busqueda="H" />);
    expect(screen.getByText("Escribe al menos dos letras para buscar en el catálogo.")).toBeTruthy();
  });

  it("filtra modelos, evita enviar el formulario con Enter y permite elegir uno", async () => {
    const user = userEvent.setup();
    const { props } = renderModelos({ busqueda: "Honda" });
    const input = screen.getByRole("searchbox", { name: "Buscar modelos para comprar" });
    const submit = vi.fn();
    input.closest("form")?.addEventListener("submit", submit);
    await user.click(input);
    fireEvent.keyDown(input, { key: "a" });
    await user.keyboard("{Enter}");
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByText("Honda Cargo 200")).toBeTruthy();
    expect(screen.getByText("L5")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Honda Cargo 200/ }));
    expect(props.alElegir).toHaveBeenCalledWith(modelo);
  });

  it("ofrece crear un modelo cuando no hay coincidencias y abre un reciente", async () => {
    const user = userEvent.setup();
    const reciente: CatalogoReciente = { id: "modelo-1", codigo: "MT-001", nombre: "Honda Cargo 200", detalle: "L5" };
    const { props, rerender } = renderModelos({ busqueda: "Suzuki", recientes: [reciente] });
    expect(screen.getByText("No hay modelos para mostrar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Crear modelo/ }));
    expect(props.alCrearModelo).toHaveBeenCalledOnce();
    rerender(<ModelosCompraMototaxi {...props} busqueda="" />);
    await user.click(screen.getByRole("button", { name: "Volver a agregar Honda Cargo 200" }));
    expect(props.alElegirReciente).toHaveBeenCalledWith(reciente);
  });

  it("edita unidades y costo y calcula total sin exigir cobertura de garantía", () => {
    const { props } = renderModelos({ lineas: [linea] });
    expect(screen.getByText("S/ 7,000.00")).toBeTruthy();
    expect(screen.queryByLabelText("Cobertura de garantía de Honda Cargo 200")).toBeNull();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Cantidad de Honda Cargo 200" }), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Costo unitario de Honda Cargo 200" }), { target: { value: "4000" } });
    expect(props.alCambiar).toHaveBeenNthCalledWith(1, "linea-1", { cantidad: "3" });
    expect(props.alCambiar).toHaveBeenNthCalledWith(2, "linea-1", { costoUnitario: "4000" });
    fireEvent.change(screen.getByLabelText("Serie de Honda Cargo 200 · unidad 2 de 2"), { target: { value: "mcg1" } });
    expect(props.alCambiar).toHaveBeenNthCalledWith(3, "linea-1", { unidades: [fichaInicial(), { ...fichaInicial(), vin: "MCG1" }] });
    fireEvent.click(screen.getByRole("button", { name: "Quitar Honda Cargo 200" }));
    expect(props.alQuitar).toHaveBeenCalledWith("linea-1");
  });

  it("permite ajustar cobertura y plazo cuando la compra incluye garantía del proveedor", () => {
    const { props } = renderModelos({ lineas: [linea], conGarantia: true });
    fireEvent.change(screen.getByRole("combobox", { name: "Cobertura de garantía de Honda Cargo 200" }), { target: { value: "80" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Meses de garantía de Honda Cargo 200" }), { target: { value: "24" } });
    expect(props.alCambiar).toHaveBeenNthCalledWith(1, "linea-1", { porcentajeGarantia: "80" });
    expect(props.alCambiar).toHaveBeenNthCalledWith(2, "linea-1", { mesesGarantia: "24" });
  });

  it("acepta coincidencia por código sin versión, presenta ayuda de garantía y total cero para importes no numéricos", () => {
    const { props, rerender } = renderModelos({ busqueda: "Y-NULL" });
    expect(screen.getByText("Modelo modelo-2")).toBeTruthy();
    rerender(<ModelosCompraMototaxi {...props} busqueda="" conGarantia lineas={[]} />);
    expect(screen.getByText(/y la garantía del proveedor/)).toBeTruthy();
    rerender(<ModelosCompraMototaxi {...props} busqueda="" conGarantia={false} lineas={[{ ...linea, cantidad: "no-numérico", costoUnitario: "" }]} />);
    expect(screen.getByText("S/ 0.00")).toBeTruthy();
  });
});
