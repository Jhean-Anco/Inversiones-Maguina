import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalisisModeloMototaxi, ModeloMototaxi, PrecioModeloMototaxi } from "../../services/mototaxis.service";
import { PreciosModelo } from "./precios-modelo";

const mocks = vi.hoisted(() => ({ actualizar: vi.fn(), corregir: vi.fn(), precios: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { actualizarPrecioVentaModelo: mocks.actualizar, corregirPrecioModelo: mocks.corregir, preciosModelo: mocks.precios } }));
vi.mock("../../components/inventario/dialogo-catalogo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../components/inventario/dialogo-catalogo")>();
  return { ...actual, DialogoCatalogo: ({ titulo, children, acciones }: { titulo: string; children: ReactNode; acciones: ReactNode }) => <section role="dialog" aria-label={titulo}>{children}<footer>{acciones}</footer></section> };
});
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/confirmar-edicion", () => ({ BotonEditarConfirmacion: ({ children, onConfirmar, etiquetaConfirmar }: { children: ReactNode; onConfirmar: () => void; etiquetaConfirmar: string }) => <div>{children}<button onClick={onConfirmar}>{etiquetaConfirmar}</button></div> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="status">{mensaje}</p> }));

const modelo: ModeloMototaxi = { id: "m1", codigo: "MOTO-1", marcaId: "bajaj", marca: "Bajaj", nombre: "RE 4S", version: null, precioVenta: "12000.00", stockDisponible: 1, precioProgramado: null, precioProgramadoDesde: null, categoriaVehicular: "L5", fabricante: null, paisFabricacion: null, marcaMotor: null, modeloMotor: null, tipoMototaxi: null, tipoMotor: null, tipoRefrigeracion: null, coloresDisponibles: [], cilindradaCc: null, combustible: null, transmision: null, carroceria: null, capacidadAsientos: null, capacidadCargaKg: null, especificacionesAdicionales: null, activo: true };
const compras: AnalisisModeloMototaxi["compras"] = { unidades: 2, operaciones: 1, ultimoPrecio: "9000", promedioPonderado: "8800", ultima: { precio: "9000", cantidad: 2, fecha: "2026-11-01", codigo: "C-1", documentoTipo: "FACTURA", documentoNumero: "F001-1", proveedor: "Proveedor" }, historialMensual: [] };
const comprasVacias: AnalisisModeloMototaxi["compras"] = { unidades: 0, operaciones: 0, ultimoPrecio: null, promedioPonderado: null, ultima: null, historialMensual: [] };
const vigente: PrecioModeloMototaxi = { id: "p1", precio: "12000", vigenteDesde: "2026-01-01", vigenteHasta: null, usuario: "Admin" };
const programado: PrecioModeloMototaxi = { id: "p2", precio: "13000", vigenteDesde: "2099-01-01", vigenteHasta: null, usuario: null };
const renderPrecios = (historial: PrecioModeloMototaxi[] = [vigente, programado], puedeEditar = true) => render(<PreciosModelo modelo={modelo} historial={historial} compras={compras} puedeEditar={puedeEditar} alCerrar={vi.fn()} alGuardar={vi.fn()} />);

describe("precios del modelo", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.precios.mockResolvedValue([vigente, programado]); mocks.actualizar.mockResolvedValue({ ...modelo, precioVenta: "12500" }); mocks.corregir.mockResolvedValue({ ...modelo, precioVenta: "12100" }); });

  it("muestra referencias e historial y registra un precio con vigencia", async () => {
    const user = userEvent.setup(); const alGuardar = vi.fn();
    render(<PreciosModelo modelo={modelo} historial={[vigente, programado]} compras={compras} puedeEditar alCerrar={vi.fn()} alGuardar={alGuardar} />);
    expect(screen.getByText(/9,000\.00/)).toBeTruthy();
    expect(screen.queryByText("Precio guardado.")).toBeNull();
    await user.type(screen.getByLabelText(/Precio de venta/), "12500");
    await user.type(screen.getByLabelText(/Vigente desde/), "2026-12-01");
    await user.type(screen.getByLabelText(/Fin de vigencia/), "2027-01-01");
    fireEvent.submit(screen.getByLabelText(/Precio de venta/).closest("form")!);
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("m1", { precioVenta: "12500", vigenteDesde: "2026-12-01", vigenteHasta: "2027-01-01" }));
    expect(alGuardar).toHaveBeenCalled();
    expect(await screen.findByText("Precio guardado.")).toBeTruthy();
    expect(mocks.precios).toHaveBeenCalledWith("m1");
  });

  it("confirma corrección, permite cancelarla y reporta error al actualizar", async () => {
    const user = userEvent.setup(); mocks.corregir.mockRejectedValueOnce(new Error("Vigencia traslapada"));
    renderPrecios([vigente]);
    await user.click(screen.getByRole("button", { name: "Sí, editar precio" }));
    expect(screen.getByRole("heading", { name: "Editar precio general" })).toBeTruthy();
    await user.clear(screen.getByLabelText(/Precio de venta/));
    await user.type(screen.getByLabelText(/Precio de venta/), "12100");
    fireEvent.submit(screen.getByLabelText(/Precio de venta/).closest("form")!);
    expect((await screen.findByRole("status")).textContent).toContain("Vigencia traslapada");
    await user.click(screen.getByRole("button", { name: "Cancelar edición" }));
    expect(screen.getByRole("heading", { name: "Registrar precio" })).toBeTruthy();
  });

  it("corrige el precio, conserva el precio actual y cubre historial vacío y modo consulta", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPrecios([vigente]);
    await user.click(screen.getByRole("button", { name: "Sí, editar precio" }));
    await user.clear(screen.getByLabelText(/Precio de venta/)); await user.type(screen.getByLabelText(/Precio de venta/), "12100");
    mocks.precios.mockRejectedValueOnce(new Error("fallo de recarga"));
    fireEvent.submit(screen.getByLabelText(/Precio de venta/).closest("form")!);
    await waitFor(() => expect(mocks.corregir).toHaveBeenCalledWith("m1", "p1", "12100", "12000"));
    expect(await screen.findByText("Precio guardado. Vuelve a abrir el modelo para actualizar el historial.")).toBeTruthy();
    unmount();
    render(<PreciosModelo modelo={{ ...modelo, precioVenta: null }} historial={[]} compras={comprasVacias} puedeEditar={false} alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Precios del modelo" })).toBeTruthy();
    expect(screen.getAllByText("Sin compras").length).toBe(2);
    expect(screen.getByText("Todavía no hay precios para este modelo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar precio" })).toBeNull();
  });
});
