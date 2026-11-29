import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import type { ReporteInventario } from "../../services/reportes.service";
import { ReportesPage } from "./reportes-page";

const mocks = vi.hoisted(() => ({ inventario: vi.fn(), error: vi.fn(), descargar: vi.fn() }));
vi.mock("../../services/reportes.service", () => ({ servicioReportes: { inventario: mocks.inventario } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ useAlertas: () => ({ error: mocks.error }) }));
vi.mock("./inventario-pdf", () => ({ descargarReporteInventarioPdf: mocks.descargar }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({
  ListadoMaestro: ({ registros, encabezadoTabla, renderizarFila, vacio }: {
    registros: Array<{ id: string }>;
    encabezadoTabla: React.ReactNode;
    renderizarFila: (registro: never) => React.ReactNode;
    vacio: React.ReactNode;
  }) => <table><thead>{encabezadoTabla}</thead><tbody>{registros.length ? registros.map((registro) => renderizarFila(registro as never)) : <tr><td>{vacio}</td></tr>}</tbody></table>,
}));

const reporte: ReporteInventario = {
  rango: { desde: "2026-11-01", hasta: "2026-11-27" },
  resumen: { productos: 2, productosConStock: 1, sinStock: 1, productosConMovimiento: 1 },
  items: [
    { id: "p1", codigo: "REP-1", nombre: "Filtro", marca: "Bosch", categoria: "Motor", unidad: "Caja", stockActual: "12", entradasPeriodo: "12", salidasPeriodo: "0", precioPromedioCompra: "10", cantidadCompraTotal: "12", precioPromedioVenta: "15" },
    { id: "p2", codigo: "REP-2", nombre: "Bujía", marca: "NGK", categoria: null, unidad: "Unidad", stockActual: "0", entradasPeriodo: "1", salidasPeriodo: "1", precioPromedioCompra: "0", cantidadCompraTotal: "0", precioPromedioVenta: "0" },
  ],
  mototaxis: {
    resumen: { modelos: 1, unidades: 4, modelosConStock: 1, sinStock: 0, modelosConMovimiento: 1 },
    items: [{ id: "m1", codigo: "MOT-1", nombre: "Mototaxi 200", marca: "TVS", stockActual: 4, entradasPeriodo: 4, salidasPeriodo: 0, precioPromedioCompra: "8000", cantidadCompraTotal: "4", precioPromedioVenta: "10000", cantidadVendidaTotal: "2", precioVentaActual: "11000" }],
  },
};

describe("ReportesPage", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.inventario.mockResolvedValue(reporte); mocks.descargar.mockResolvedValue(undefined); });

  it("muestra el reporte de repuestos y filtra por texto y existencias", async () => {
    const user = userEvent.setup();
    render(<ReportesPage />);
    expect(await screen.findByText("Filtro")).toBeTruthy();
    expect(screen.getByText("Sin categoría")).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "Buscar producto" }), "ngk");
    expect(screen.getByText("Bujía")).toBeTruthy();
    expect(screen.queryByText("Filtro")).toBeNull();
    await user.clear(screen.getByRole("searchbox", { name: "Buscar producto" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Existencias" }), "sin-stock");
    expect(screen.getByText("Bujía")).toBeTruthy();
    expect(screen.queryByText("Filtro")).toBeNull();
  });

  it("cambia a mototaxis, filtra y exporta solo tras confirmar", async () => {
    const user = userEvent.setup();
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<ReportesPage />);
    await screen.findByText("Filtro");
    await user.selectOptions(screen.getByRole("combobox", { name: "Inventario" }), "mototaxis");
    expect(screen.getByText("Mototaxi 200")).toBeTruthy();
    expect(screen.getAllByText(/11,000\.00/)).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Descargar PDF" }));
    expect(confirmar).toHaveBeenCalled();
    expect(mocks.descargar).not.toHaveBeenCalled();
    confirmar.mockReturnValue(true);
    mocks.descargar.mockRejectedValueOnce(new Error("PDF no disponible"));
    await user.click(screen.getByRole("button", { name: "Descargar PDF" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("PDF no disponible"));
    expect(mocks.descargar).toHaveBeenCalledWith(reporte, expect.objectContaining({ desde: expect.any(String), hasta: expect.any(String) }), "mototaxis");
    confirmar.mockRestore();
  });

  it("maneja modelos sin stock ni precios y representa los filtros sin coincidencias", async () => {
    const user = userEvent.setup();
    mocks.inventario.mockResolvedValueOnce({ ...reporte, mototaxis: {
      resumen: { modelos: 1, unidades: 0, modelosConStock: 0, sinStock: 1, modelosConMovimiento: 0 },
      items: [{ id: "m2", codigo: "MOT-2", nombre: "Modelo sin precio", marca: "TVS", stockActual: 0, entradasPeriodo: 0, salidasPeriodo: 0, precioPromedioCompra: null, cantidadCompraTotal: null, precioPromedioVenta: null, cantidadVendidaTotal: null, precioVentaActual: null }],
    } });
    render(<ReportesPage />);
    await screen.findByText("Filtro");
    await user.selectOptions(screen.getByRole("combobox", { name: "Inventario" }), "mototaxis");
    expect(screen.getByText("Sin precio")).toBeTruthy();
    expect(screen.getByText("0 unidades")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Existencias" }), "con-stock");
    expect(screen.getByText("No hay productos para mostrar")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Existencias" }), "todas");
    await user.type(screen.getByRole("searchbox", { name: "Buscar producto" }), "sin coincidencias");
    expect(screen.getByText("No hay productos para mostrar")).toBeTruthy();
  });

  it("usa un mensaje de respaldo si falla la descarga con un valor no estándar", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mocks.descargar.mockRejectedValueOnce("fallo sin detalle");
    render(<ReportesPage />);
    await screen.findByText("Filtro");
    await user.click(screen.getByRole("button", { name: "Descargar PDF" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("No se pudo exportar el reporte."));
  });

  it.each([
    [new ErrorApi("Denegado", 403), "Tu usuario no tiene permiso para consultar este reporte."],
    [new Error("API no disponible"), "API no disponible"],
    ["fallo", "No se pudo cargar el reporte."],
  ])("presenta el mensaje cuando falla la consulta", async (problema, mensaje) => {
    mocks.inventario.mockRejectedValueOnce(problema);
    render(<ReportesPage />);
    expect((await screen.findByRole("alert")).textContent).toContain(mensaje as string);
  });
});
