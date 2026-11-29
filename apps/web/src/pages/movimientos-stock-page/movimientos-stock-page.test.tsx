import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MovimientoStock } from "../../services/inventario/movimientos-stock.service";
import { MovimientosStockPage } from "./movimientos-stock-page";

const mocks = vi.hoisted(() => ({
  modulo: {
    mensaje: "", setMensaje: vi.fn(), modalAbierto: false, abrirNuevo: vi.fn(), error: "", setError: vi.fn(), cargando: false,
    busqueda: "", setBusqueda: vi.fn(), cambiarPagina: vi.fn(), movimientos: [] as MovimientoStock[], total: 0, totalPaginas: 1,
    pagina: 1, porPagina: 10, desde: 0, hasta: 0, cambiarPorPagina: vi.fn(),
  },
}));

vi.mock("../../hooks/use-movimientos-stock", () => ({
  useMovimientosStock: () => mocks.modulo,
  motivoVisible: (codigo: string | null) => ({ INVENTARIO_FISICO: "Conteo de inventario" } as Record<string, string>)[codigo ?? ""] ?? codigo ?? "—",
}));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <div role="alert">{mensaje}<button onClick={onCerrar}>Cerrar aviso</button></div> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, vacio, renderizarFila, cargando }: { registros: MovimientoStock[]; vacio: ReactNode; renderizarFila: (movimiento: MovimientoStock) => ReactNode; cargando: boolean }) => <div>{cargando ? <p>Cargando lista</p> : registros.length ? <table><tbody>{registros.map((registro) => renderizarFila(registro))}</tbody></table> : vacio}</div> }));
vi.mock("./formulario-ajuste-repuestos", () => ({ FormularioAjusteRepuestos: ({ modulo }: { modulo: { modalAbierto: boolean } }) => <div>Formulario ajuste: {String(modulo.modalAbierto)}</div> }));

const movimiento: MovimientoStock = {
  id: "mov-1", tipo: "AJUSTE", sentido: "INGRESO", motivo: "INVENTARIO_FISICO", observacion: "Regularización física",
  origenTipo: "AJUSTE", origenId: "ajuste-1", cantidadBase: "2.5", costoUnitarioBase: "10.00", creadoEn: "2026-11-28T15:00:00Z",
  productoId: "producto-1", saldoAnterior: "3", saldoFinal: "5.5", usuario: "Ana Torres", producto: "Filtro de aceite",
  codigo: "REP-001", unidad: "NIU", unidadCodigo: "NIU", documentoOrigen: null,
};

describe("MovimientosStockPage", () => {
  beforeEach(() => {
    Object.assign(mocks.modulo, {
      mensaje: "", modalAbierto: false, error: "", cargando: false, busqueda: "", movimientos: [], total: 0,
      totalPaginas: 1, pagina: 1, porPagina: 10, desde: 0, hasta: 0,
    });
    vi.clearAllMocks();
  });

  it("muestra ajustes con saldos, motivo, observación y acciones autorizadas", async () => {
    const user = userEvent.setup();
    Object.assign(mocks.modulo, { mensaje: "Ajuste guardado", error: "Error antiguo", movimientos: [movimiento], total: 1, desde: 1, hasta: 1 });
    render(<MovimientosStockPage puedeAjustar />);
    expect(screen.getByRole("button", { name: "Nuevo ajuste de repuestos" })).toBeTruthy();
    expect(screen.getByText("Conteo de inventario")).toBeTruthy();
    expect(screen.getByText("Regularización física")).toBeTruthy();
    expect(screen.getByText("+2.5 NIU")).toBeTruthy();
    expect(screen.getByText("5.5")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Cerrar aviso" })[0]);
    expect(mocks.modulo.setMensaje).toHaveBeenCalledWith("");
    await user.type(screen.getByRole("searchbox", { name: "Buscar ajustes de inventario" }), "filtro");
    expect(mocks.modulo.setBusqueda).toHaveBeenCalled();
    expect(mocks.modulo.cambiarPagina).toHaveBeenCalledWith(1);
  });

  it("oculta el alta sin permiso, conserva vacíos y permite cerrar errores", async () => {
    const user = userEvent.setup();
    Object.assign(mocks.modulo, { error: "No se pudo actualizar" });
    render(<MovimientosStockPage puedeAjustar={false} />);
    expect(screen.queryByRole("button", { name: "Nuevo ajuste de repuestos" })).toBeNull();
    expect(screen.getByText("No hay ajustes para mostrar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(mocks.modulo.setError).toHaveBeenCalledWith("");
  });

  it("muestra una instrucción distinta cuando la búsqueda no encuentra movimientos", () => {
    Object.assign(mocks.modulo, { busqueda: "filtro" });
    render(<MovimientosStockPage puedeAjustar={false} />);
    expect(screen.getByText("Prueba con otra búsqueda.")).toBeTruthy();
  });

  it("abre el formulario a pantalla completa y muestra un motivo de origen desconocido", () => {
    Object.assign(mocks.modulo, { modalAbierto: true, movimientos: [{ ...movimiento, sentido: "RETIRO", motivo: "MOTIVO_LEGACY", observacion: null, saldoAnterior: null, saldoFinal: null }] });
    render(<MovimientosStockPage puedeAjustar={false} />);
    expect(screen.getByText("Formulario ajuste: true")).toBeTruthy();
    expect(screen.queryByRole("searchbox", { name: "Buscar ajustes de inventario" })).toBeNull();
  });

  it("conserva los saldos vacíos y el motivo vacío en un ajuste sin datos históricos", () => {
    Object.assign(mocks.modulo, { movimientos: [
      { ...movimiento, id: "motivo-desconocido", sentido: null, motivo: "MOTIVO_LEGACY", observacion: null, saldoAnterior: null, saldoFinal: null },
      { ...movimiento, id: "motivo-vacio", sentido: null, motivo: null, observacion: null, saldoAnterior: null, saldoFinal: null },
    ] });
    render(<MovimientosStockPage puedeAjustar={false} />);
    expect(screen.getAllByText("—").length).toBe(5);
    expect(screen.getByText("MOTIVO_LEGACY")).toBeTruthy();
    expect(screen.getAllByText("−2.5 NIU").length).toBe(2);
  });
});
