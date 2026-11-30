import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductoParaAjuste } from "../../services/inventario/movimientos-stock.service";
import type { ModuloMovimientosStock } from "../../hooks/use-movimientos-stock";
import { AlertasProvider, NotificacionesGlobales } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { FormularioAjusteRepuestos } from "./formulario-ajuste-repuestos";

const producto: ProductoParaAjuste = { id: "p1", codigo: "FIL-1", nombre: "Filtro de aceite", marca: "Marca Uno", unidadCodigo: "NIU", unidad: "unidad", cantidadActual: "5" };
const reciente = { id: "p1", codigo: "FIL-1", nombre: "Filtro de aceite", detalle: "Marca Uno" };
const makeModulo = (extra: Partial<ModuloMovimientosStock> = {}) => ({
  cerrarModal: vi.fn(), guardando: false, error: "", setError: vi.fn(), guardar: vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault()),
  productoBusqueda: "", setProductoBusqueda: vi.fn(), productosEncontrados: [], buscandoProductos: false, productoElegido: null,
  elegirProducto: vi.fn(), productosRecientes: [reciente], elegirProductoReciente: vi.fn(), limpiarProducto: vi.fn(),
  sentido: "CONTEO", setSentido: vi.fn(), cantidad: "", setCantidad: vi.fn(), motivo: "INVENTARIO_FISICO", setMotivo: vi.fn(),
  observacion: "", setObservacion: vi.fn(), cantidadProyectada: 0,
  ...extra,
} as unknown as ModuloMovimientosStock);
const renderForm = (modulo: ModuloMovimientosStock) => render(<AlertasProvider><FormularioAjusteRepuestos modulo={modulo} /><NotificacionesGlobales /></AlertasProvider>);

describe("formulario de ajuste de repuestos", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
  });

  it("en celular separa datos y resumen antes de registrar", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const modulo = makeModulo({ productoElegido: producto, sentido: "INGRESO", cantidad: "2", cantidadProyectada: 7 });
    const { container } = renderForm(modulo);
    expect(screen.queryByRole("button", { name: "Registrar ajuste" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.queryByText("Detalle del ajuste")).toBeNull();
    expect(screen.getByText("7 unidad")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver a los datos" }));
    expect(screen.getByText("Detalle del ajuste")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    fireEvent.submit(container.querySelector("form")!);
    expect(modulo.guardar).toHaveBeenCalledOnce();
  });

  it("muestra recientes, evita el envío con Enter y delega el cierre y alta del ajuste", () => {
    const modulo = makeModulo();
    const { container } = renderForm(modulo);
    expect(screen.getByRole("button", { name: "Volver a elegir Filtro de aceite" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Registrar ajuste" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Volver a elegir Filtro de aceite" }));
    expect(modulo.elegirProductoReciente).toHaveBeenCalledWith(reciente);
    const search = screen.getByRole("searchbox", { name: "Buscar repuesto para ajustar" });
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    search.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    fireEvent.change(search, { target: { value: "aceite" } });
    expect(modulo.setError).toHaveBeenCalledWith("");
    expect(modulo.setProductoBusqueda).toHaveBeenCalledWith("aceite");
    fireEvent.submit(container.querySelector("form")!);
    expect(modulo.guardar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(modulo.cerrarModal).toHaveBeenCalledOnce();
  });

  it("representa mínimo de búsqueda, espera, resultados y estado vacío del catálogo", () => {
    const modulo = makeModulo({ productoBusqueda: "ace", productosRecientes: [], cantidadProyectada: 0 });
    const { rerender } = renderForm(modulo);
    expect(screen.getByText(/al menos cuatro caracteres/)).toBeTruthy();
    rerender(<AlertasProvider><FormularioAjusteRepuestos modulo={makeModulo({ productoBusqueda: "filtro", buscandoProductos: true })} /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getByText(/Buscando en inventario/)).toBeTruthy();
    const elegirProducto = vi.fn();
    rerender(<AlertasProvider><FormularioAjusteRepuestos modulo={makeModulo({ productoBusqueda: "filtro", productosEncontrados: [producto], elegirProducto })} /><NotificacionesGlobales /></AlertasProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Filtro de aceite/ }));
    expect(elegirProducto).toHaveBeenCalledWith(producto);
    rerender(<AlertasProvider><FormularioAjusteRepuestos modulo={makeModulo({ productoBusqueda: "inexistente", productosEncontrados: [] })} /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getByText(/No encontramos/)).toBeTruthy();
  });

  it("presenta cantidades y saldo calculado para conteo, ingreso y retiro de inventario", () => {
    const modulo = makeModulo({ productoElegido: producto, sentido: "CONTEO", cantidad: "7.5", cantidadProyectada: 7.5 });
    const { rerender } = renderForm(modulo);
    expect(screen.getByLabelText(/Cantidad contada/)).toBeTruthy();
    expect(screen.getByText("+2.5")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));
    expect(modulo.limpiarProducto).toHaveBeenCalledOnce();
    rerender(<AlertasProvider><FormularioAjusteRepuestos modulo={makeModulo({ productoElegido: producto, sentido: "INGRESO", cantidad: "2", cantidadProyectada: 7 })} /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getByLabelText(/Cantidad a ajustar/)).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
    rerender(<AlertasProvider><FormularioAjusteRepuestos modulo={makeModulo({ productoElegido: producto, sentido: "RETIRO", cantidad: "6", cantidadProyectada: -1 })} /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getByText("−6")).toBeTruthy();
    expect(screen.getByText("-1 unidad")).toBeTruthy();
  });

  it("refleja errores, progreso de guardado y observación escrita por el usuario", async () => {
    const modulo = makeModulo({ error: "La cantidad supera el stock disponible.", productoElegido: producto, sentido: "RETIRO", cantidad: "2", cantidadProyectada: 3, observacion: "Reconteo de hoy", guardando: true });
    renderForm(modulo);
    expect((await screen.findByRole("alert")).textContent).toContain("La cantidad supera el stock disponible.");
    expect(screen.getByText("15/1000")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Registrando ajuste/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar notificación" }));
    await waitFor(() => expect(modulo.setError).toHaveBeenCalledWith(""));
  });
});
