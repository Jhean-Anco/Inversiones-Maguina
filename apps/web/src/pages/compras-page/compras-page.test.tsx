import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { EntradaStock } from "../../services/inventario/entradas-stock.service";
import { ComprasPage } from "./compras-page";

const mocks = vi.hoisted(() => {
  const modulo = {
    entradas: [] as never[], cargando: false, busqueda: "", filtroPago: "TODAS", setFiltroPago: vi.fn(), conteosPago: { todas: 0, pagadas: 0, pendientes: 0 }, setBusqueda: vi.fn(), cambiarPagina: vi.fn(),
    pagina: 1, porPagina: 10, total: 0, totalPaginas: 1, desde: 0, hasta: 0,
    cambiarPorPagina: vi.fn(), error: "", setError: vi.fn(), abrirNuevo: vi.fn(), abrirEdicion: vi.fn(), cerrarModal: vi.fn(),
    anularCompra: vi.fn(),
  };
  return { navegar: vi.fn(), consultar: vi.fn(), modulo, formularioCerrar: vi.fn(), confirmarAnulacion: vi.fn(), alertError: vi.fn(), alertMostrar: vi.fn() };
});
vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => mocks.navegar };
});
vi.mock("../../hooks/use-entradas-stock", () => ({ useEntradasStock: () => mocks.modulo }));
vi.mock("../../services/inventario/entradas-stock.service", () => ({ servicioEntradasStock: { consultar: mocks.consultar } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../components/ui/notificacion-flotante/notificacion-flotante")>();
  return { ...original, useAlertas: () => ({ error: mocks.alertError, mostrar: mocks.alertMostrar }) };
});
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, titulo, vacio }: { registros: EntradaStock[]; renderizarFila: (registro: EntradaStock) => React.ReactNode; titulo: string; vacio: React.ReactNode }) => <section aria-label={titulo}>{registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : vacio}</section> }));
vi.mock("./formulario-compra-repuestos", () => ({ FormularioCompraRepuestos: ({ compraEditada, alCerrar }: { compraEditada?: EntradaStock; alCerrar: () => void }) => <section aria-label="Formulario de compra">{compraEditada?.codigo ?? "Nueva compra"}<button onClick={alCerrar}>Cerrar formulario</button></section> }));
vi.mock("../../components/ui/confirmar-anulacion", () => ({ ConfirmarAnulacion: ({ titulo, onCancelar, onConfirmar }: { titulo: string; onCancelar: () => void; onConfirmar: (motivo: string) => void }) => <div role="dialog" aria-label={titulo}><button onClick={onCancelar}>Cancelar anulación</button><button onClick={() => { mocks.confirmarAnulacion(); void onConfirmar("Compra duplicada"); }}>Confirmar compra anulada</button></div> }));
const entrada: EntradaStock = {
  id: "entrada-1", codigo: "CP01-000001", fecha: "2026-11-27", tipoDocumento: "FACTURA", numeroDocumento: "F001-10", estado: "REGISTRADA",
  proveedor: "Proveedor Uno", proveedorTipoDocumento: "RUC", proveedorNumeroDocumento: "20123456789", proveedorDireccion: null,
  total: "100", totalDocumento: "100", montoPagado: "40", medioPago: "EFECTIVO", cantidadProductos: 2, detalles: [], observacion: null,
} as unknown as EntradaStock;

const renderPage = (props: { esNuevaCompra?: boolean; puedeEditar?: boolean; puedeAnular?: boolean } = {}) => render(
  <MemoryRouter initialEntries={["/egresos/compras"]}><AccionPrincipalProvider><AlertasProvider><ComprasPage {...props} /></AlertasProvider></AccionPrincipalProvider></MemoryRouter>,
);

describe("ComprasPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.modulo.entradas = [entrada] as never[];
    mocks.modulo.cargando = false;
    mocks.modulo.busqueda = "";
    mocks.modulo.error = "";
    mocks.consultar.mockResolvedValue(entrada);
    mocks.modulo.anularCompra.mockResolvedValue(undefined);
  });

  it("muestra la compra, filtra la lista y navega al alta", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("region", { name: "Compras de repuestos" })).toBeTruthy();
    expect(screen.getByText("CP01-000001")).toBeTruthy();
    expect(screen.getByText("Con saldo")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar compras" }), { target: { value: "Proveedor" } });
    expect(mocks.modulo.setBusqueda).toHaveBeenLastCalledWith("Proveedor");
    expect(mocks.modulo.cambiarPagina).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole("button", { name: "Crear compra de repuestos" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/egresos/compras/nueva");
  });

  it("abre una compra para editarla y reporta el error de lectura", async () => {
    const user = userEvent.setup();
    const page = renderPage({ puedeEditar: true });
    await user.click(screen.getByRole("button", { name: "Editar compra CP01-000001" }));
    const formulario = await screen.findByRole("region", { name: "Formulario de compra" });
    expect(formulario.textContent).toContain("CP01-000001");
    expect(mocks.consultar).toHaveBeenCalledWith("entrada-1");
    expect(mocks.modulo.abrirEdicion).toHaveBeenCalledWith(entrada);
    await user.click(screen.getByRole("button", { name: "Cerrar formulario" }));
    expect(mocks.modulo.cerrarModal).toHaveBeenCalledOnce();
    expect(mocks.navegar).not.toHaveBeenCalled();

    page.unmount();
    mocks.consultar.mockRejectedValueOnce(new Error("Compra no disponible"));
    renderPage({ puedeEditar: true });
    await user.click(screen.getByRole("button", { name: "Editar compra CP01-000001" }));
    await waitFor(() => expect(mocks.alertError).toHaveBeenCalledWith("Compra no disponible"));
  });

  it("abre el formulario de nueva compra cuando la ruta lo solicita", async () => {
    const user = userEvent.setup();
    renderPage({ esNuevaCompra: true });
    expect(screen.getByRole("region", { name: "Formulario de compra" })).toBeTruthy();
    await waitFor(() => expect(mocks.modulo.abrirNuevo).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("button", { name: "Cerrar formulario" }));
    expect(mocks.modulo.cerrarModal).toHaveBeenCalledOnce();
    expect(mocks.navegar).toHaveBeenCalledWith("/egresos/compras");
  });

  it("confirma la anulación y notifica al terminarla", async () => {
    const user = userEvent.setup();
    renderPage({ puedeAnular: true });
    await user.click(screen.getByRole("button", { name: "Anular compra CP01-000001" }));
    await user.click(screen.getByRole("button", { name: "Confirmar compra anulada" }));
    await waitFor(() => expect(mocks.modulo.anularCompra).toHaveBeenCalledWith("entrada-1", "Compra duplicada"));
    expect(mocks.confirmarAnulacion).toHaveBeenCalledOnce();
    expect(mocks.alertMostrar).toHaveBeenCalledWith({ tipo: "exito", mensaje: "Compra CP01-000001 anulada." });
  });
});
