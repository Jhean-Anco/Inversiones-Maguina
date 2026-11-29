import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MototaxisPage } from "./mototaxis-page";

const mocks = vi.hoisted(() => ({
  navegar: vi.fn(), anularCompra: vi.fn(),
  datos: { marcas: [], modelos: [], proveedores: [], garantias: [], reclamos: [], compras: [], cargando: false, error: "", setError: vi.fn(), manejarError: vi.fn(), cargar: vi.fn(), setProveedores: vi.fn() },
  pago: null as null | { id: string; codigo: string; saldo: string }, setCompraPago: vi.fn(), abrirPago: vi.fn(), guardarPago: vi.fn(), setFormPago: vi.fn(),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navegar }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { anularCompra: mocks.anularCompra } }));
vi.mock("./use-datos-mototaxis", () => ({ useDatosMototaxis: () => mocks.datos }));
vi.mock("./use-pagos-compra-mototaxi", () => ({ usePagosCompraMototaxi: () => ({ compraPago: mocks.pago, setCompraPago: mocks.setCompraPago, pagosCompra: [{ id: "pago-1", fechaPago: "2026-11-10", medioPago: "EFECTIVO", importePagado: "40" }], formPago: { fechaPago: "2026-11-20", cuentaFinancieraId: "", medioPago: "EFECTIVO" }, setFormPago: mocks.setFormPago, abrirPago: mocks.abrirPago, guardarPago: mocks.guardarPago }) }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, subtitulo, children, pie }: { titulo: string; subtitulo: string; children: React.ReactNode; pie: React.ReactNode }) => <section role="dialog" aria-label={titulo}><p>{subtitulo}</p>{children}{pie}</section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="status">{mensaje}</p> }));
vi.mock("../../components/finanzas/selector-cuenta-financiera/selector-cuenta-financiera", () => ({ SelectorCuentaFinanciera: ({ onChange }: { onChange?: (id: string, medio: string) => void }) => <button onClick={() => onChange?.("cuenta-2", "YAPE")}>Cuenta seleccionada</button> }));
vi.mock("./compras-mototaxis-listado", () => ({ ComprasMototaxisListado: ({ compras, alCrear, alPagar, alAnular }: { compras: Array<{ id: string; codigo: string; saldo: string }>; alCrear: () => void; alPagar: (compra: never) => void; alAnular?: (compra: never) => void }) => <section><h1>Compras de mototaxis</h1><button onClick={alCrear}>Crear compra</button>{compras.map((compra) => <article key={compra.id}>{compra.codigo}<button onClick={() => alPagar(compra as never)}>Pagar {compra.codigo}</button>{alAnular && <button onClick={() => alAnular(compra as never)}>Anular {compra.codigo}</button>}</article>)}</section> }));
vi.mock("./formulario-compra-mototaxis", () => ({ FormularioCompraMototaxis: ({ alAgregarProveedor, alCambiarCatalogo, alCerrar }: { alAgregarProveedor: (proveedor: never) => void; alCambiarCatalogo: () => void; alCerrar: () => void }) => <section><h1>Nueva compra moto</h1><button onClick={() => alAgregarProveedor({ id: "prov-2", nombre: "Nuevo" } as never)}>Agregar proveedor</button><button onClick={alCambiarCatalogo}>Actualizar catálogo</button><button onClick={alCerrar}>Cerrar compra</button></section> }));
vi.mock("./garantias-mototaxis", () => ({ GarantiasMototaxis: ({ garantias, reclamos, puedeCrear }: { garantias: unknown[]; reclamos: unknown[]; puedeCrear: boolean }) => <p>Garantías {garantias.length} reclamos {reclamos.length} crear {String(puedeCrear)}</p> }));
vi.mock("./ajuste-inventario-mototaxis", () => ({ AjusteInventarioMototaxis: ({ puedeAjustar }: { puedeAjustar: boolean }) => <p>Ajustes {String(puedeAjustar)}</p> }));
vi.mock("../../components/ui/confirmar-anulacion", () => ({ ConfirmarAnulacion: ({ onConfirmar, onCancelar }: { onConfirmar: (motivo: string) => void; onCancelar: () => void }) => <section role="dialog" aria-label="Confirmar anulación"><button onClick={() => onConfirmar("Duplicada")}>Confirmar anulación</button><button onClick={onCancelar}>Cancelar anulación</button></section> }));

const compra = { id: "compra-1", codigo: "CM-001", saldo: "60" };

describe("MototaxisPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.navegar.mockReset();
    mocks.pago = null;
    Object.assign(mocks.datos, { marcas: [], modelos: [], proveedores: [{ id: "prov-1" }], garantias: [{ id: "g1" }], reclamos: [{ id: "r1" }], compras: [compra], cargando: false, error: "" });
    mocks.anularCompra.mockResolvedValue(undefined);
    mocks.datos.cargar.mockResolvedValue(undefined);
  });

  it("renderiza el formulario de compra y conecta alta de proveedor, recarga y cierre", async () => {
    const user = userEvent.setup();
    render(<MototaxisPage esNuevaCompra />);
    expect(screen.getByRole("heading", { name: "Nueva compra moto" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar proveedor" }));
    const agregar = mocks.datos.setProveedores.mock.calls[0][0] as (actuales: unknown[]) => unknown[];
    expect(agregar([])).toEqual([{ id: "prov-2", nombre: "Nuevo" }]);
    await user.click(screen.getByRole("button", { name: "Actualizar catálogo" }));
    expect(mocks.datos.cargar).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cerrar compra" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/mototaxis/compras");
  });

  it("navega a una compra nueva, permite pagar y gestiona la anulación", async () => {
    const user = userEvent.setup();
    render(<MototaxisPage puedeAnularCompra />);
    expect(screen.getByText("CM-001")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Crear compra" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/mototaxis/compras/nueva");
    await user.click(screen.getByRole("button", { name: "Pagar CM-001" }));
    expect(mocks.abrirPago).toHaveBeenCalledWith(compra);
    await user.click(screen.getByRole("button", { name: "Anular CM-001" }));
    await user.click(screen.getByRole("button", { name: "Confirmar anulación" }));
    await waitFor(() => expect(mocks.anularCompra).toHaveBeenCalledWith("compra-1", "Duplicada"));
    expect(mocks.datos.cargar).toHaveBeenCalled();
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("renderiza garantías y ajustes respetando las capacidades recibidas", () => {
    const { rerender } = render(<MototaxisPage seccion="garantias" puedeCrearReclamo />);
    expect(screen.getByText("Garantías 1 reclamos 1 crear true")).toBeTruthy();
    rerender(<MototaxisPage seccion="movimientos" puedeAjustarInventario />);
    expect(screen.getByText("Ajustes true")).toBeTruthy();
  });

  it("cierra el diálogo de pago con Escape y restaura el scroll del documento", async () => {
    mocks.pago = compra;
    document.body.style.overflow = "auto";
    const { unmount } = render(<MototaxisPage />);
    expect(screen.getByRole("dialog", { name: "Cancelar saldo pendiente" })).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(mocks.setCompraPago).toHaveBeenCalledWith(null);
    unmount();
    await waitFor(() => expect(document.body.style.overflow).toBe("auto"));
  });

  it("actualiza los datos de pago, envÃ­a el formulario y cancela el diÃ¡logo", async () => {
    const user = userEvent.setup();
    mocks.pago = compra;
    render(<MototaxisPage />);

    const formulario = screen.getByRole("dialog", { name: "Cancelar saldo pendiente" }).querySelector("form")!;
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-11-19" } });
    expect(mocks.setFormPago).toHaveBeenCalledWith(expect.any(Function));

    await user.click(screen.getByRole("button", { name: "Cuenta seleccionada" }));
    expect(mocks.setFormPago).toHaveBeenCalledTimes(2);

    fireEvent.submit(formulario);
    expect(mocks.guardarPago).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(mocks.setCompraPago).toHaveBeenCalledWith(null);
  });
});
