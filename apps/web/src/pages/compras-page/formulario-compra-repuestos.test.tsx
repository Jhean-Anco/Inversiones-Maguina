import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { useEntradasStock } from "../../hooks/use-entradas-stock";
import { FormularioCompraRepuestos } from "./formulario-compra-repuestos";

const mocks = vi.hoisted(() => ({
  error: vi.fn(), preparar: vi.fn(), imprimir: vi.fn(), consultar: vi.fn(), buscarProductos: vi.fn(),
  cerrarCancelacion: vi.fn(), abrirAlta: vi.fn(), crearRapido: vi.fn(), guardar: vi.fn(),
}));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <p role="alert" onClick={onCerrar}>{mensaje}</p>, useAlertas: () => ({ error: mocks.error }) }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("../../impresion/use-impresion", () => ({ mensajeErrorImpresion: (problema: unknown) => problema instanceof Error ? problema.message : "Impresora no disponible" }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: () => ({ solicitarCancelacion: mocks.cerrarCancelacion, dialogo: null }) }));
vi.mock("../../components/productos/use-alta-rapida-repuesto", () => ({ useAltaRapidaRepuesto: ({ alCrear }: { alCrear: (producto: { codigo: string }) => void }) => { mocks.crearRapido.mockImplementation(alCrear); return { abrir: mocks.abrirAlta, dialogo: null }; } }));
vi.mock("../../services/inventario/entradas-stock.service", () => ({ servicioEntradasStock: { consultar: mocks.consultar, buscarProductos: mocks.buscarProductos } }));
vi.mock("../../components/inventario/entrada-stock-detalle/documento-compra", () => ({ documentoDeCompra: (compra: unknown) => ({ compra }) }));
vi.mock("../nuevo-ingreso-page/cobro-venta", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../nuevo-ingreso-page/cobro-venta")>();
  return { ...actual, CobroVenta: ({ total, onChange }: { total: number; onChange: (partes: Array<{ clave: number; cuentaId: string; medioPago: string; monto: string; recibido: string }>) => void }) => <><button type="button" onClick={() => onChange([{ clave: 1, cuentaId: "caja-1", medioPago: "EFECTIVO", monto: total.toFixed(2), recibido: "" }])}>Pagar total</button><button type="button" onClick={() => onChange([{ clave: 1, cuentaId: "", medioPago: "EFECTIVO", monto: total.toFixed(2), recibido: "" }])}>Pago sin cuenta</button></> };
});
vi.mock("./proveedor-compra", () => ({ ProveedorCompra: ({ modulo }: { modulo: { proveedor: string } }) => <div>Proveedor: {modulo.proveedor}</div> }));
vi.mock("./repuestos-compra", () => ({ RepuestosCompra: ({ onCrearRepuesto }: { onCrearRepuesto: () => void }) => <section><button type="button" onClick={onCrearRepuesto}>Crear repuesto rápido</button><button type="button" onClick={() => mocks.crearRapido({ codigo: "REP-NEW" })}>Integrar repuesto creado</button></section> }));

const detalle = { clave: "d1", codigo: "REP-1", nombre: "Filtro", presentacion: "Unidad", unidad: "NIU", cantidad: "2", factor: 1, costoUnitario: "10", importeTotal: "20" };
function crearModulo(overrides: Record<string, unknown> = {}) {
  return {
    guardando: false, error: "", setError: vi.fn(), fecha: "2026-11-20", setFecha: vi.fn(), tipoDocumento: "FACTURA", setTipoDocumento: vi.fn(), numeroDocumento: "F001-1", setNumeroDocumento: vi.fn(),
    proveedor: "Proveedor Uno", setProveedorTipoDocumento: vi.fn(), observacion: "", setObservacion: vi.fn(), detalles: [detalle], totalBorrador: 20, guardar: mocks.guardar,
    productoBusqueda: "filtro", seleccionarProductoCompra: vi.fn(), limpiarProductoElegido: vi.fn(), limpiarProveedor: vi.fn(), ...overrides,
  } as unknown as ReturnType<typeof useEntradasStock>;
}

describe("FormularioCompraRepuestos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
    mocks.preparar.mockResolvedValue({ id: "ticket" });
    mocks.imprimir.mockResolvedValue(undefined);
    mocks.consultar.mockResolvedValue({ id: "stock-1" });
    mocks.buscarProductos.mockResolvedValue([{ codigoInterno: "REP-1" }]);
    mocks.guardar.mockResolvedValue({ id: "stock-1", codigo: "C-001" });
  });

  it("valida y registra la compra dividiendo el total en pagos y manda el ticket a imprimir", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(modulo.guardar).toHaveBeenCalledWith(expect.any(Object), [{ cuentaFinancieraId: "caja-1", medioPago: "EFECTIVO", importePagado: "20.00" }]));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
    expect(mocks.imprimir).toHaveBeenCalledWith(expect.any(Function), { id: "ticket" });
    expect(screen.getByText("C-001")).toBeTruthy();
  });

  it("en celular separa datos y resumen y registra sin imprimir", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    expect(screen.queryByRole("complementary", { name: "Resumen de la compra" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.queryByText("Datos de la compra")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Volver a los datos" }));
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Registrar compra" }));
    expect(await screen.findByText(/Puedes imprimirla desde el listado/)).toBeTruthy();
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.imprimir).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Reimprimir/ })).toBeNull();
  });

  it("rechaza pago incompleto, presenta error de impresión y conserva la compra", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    mocks.preparar.mockRejectedValueOnce(new Error("No hay impresora"));
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("No hay impresora"));
    expect(modulo.guardar).not.toHaveBeenCalled();
  });

  it("al cambiar a sin documento oculta proveedor y número y permite cancelar", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ tipoDocumento: "SIN_DOCUMENTO", numeroDocumento: "" });
    const cerrar = vi.fn();
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={cerrar} />);
    expect(screen.queryByText(/Proveedor: /)).toBeNull();
    expect(screen.queryByLabelText(/N.º del documento/)).toBeNull();
    expect((screen.getByRole("combobox", { name: /Tipo de documento/ }) as HTMLSelectElement).value).toBe("SIN_DOCUMENTO");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(mocks.cerrarCancelacion).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Crear repuesto rápido" }));
    expect(mocks.abrirAlta).toHaveBeenCalled();
  });

  it("limpia proveedor al seleccionar sin documento y permite disparar submit sin líneas para exponer validación", () => {
    const modulo = crearModulo({ detalles: [], totalBorrador: 0, tipoDocumento: "FACTURA" });
    const { container } = render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox", { name: /Tipo de documento/ }), { target: { value: "SIN_DOCUMENTO" } });
    expect(modulo.limpiarProveedor).toHaveBeenCalledOnce();
    expect(modulo.setNumeroDocumento).toHaveBeenCalledWith("");
    const formulario = container.querySelector("form");
    expect(formulario).toBeTruthy();
    fireEvent.submit(formulario!);
    expect(modulo.setError).toHaveBeenCalledWith("Agrega al menos un repuesto a la compra.");
  });

  it("rechaza un pago sin cuenta antes de preparar el ticket", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Pago sin cuenta" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect(modulo.setError).toHaveBeenCalledWith(expect.stringMatching(/cuenta/i));
    expect(mocks.preparar).not.toHaveBeenCalled();
  });

  it("acepta una boleta y no registra si guardar retorna null", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    mocks.guardar.mockResolvedValueOnce(null);
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    await user.selectOptions(screen.getByRole("combobox", { name: /Tipo de documento/ }), "FACTURA");
    expect(modulo.setProveedorTipoDocumento).toHaveBeenCalledWith("RUC");
    await user.selectOptions(screen.getByRole("combobox", { name: /Tipo de documento/ }), "BOLETA");
    expect(modulo.setTipoDocumento).toHaveBeenCalledWith("BOLETA");
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(modulo.guardar).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("permite volver al listado y muestra error al reintentar impresión", async () => {
    const user = userEvent.setup();
    const cerrar = vi.fn();
    mocks.imprimir.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Impresora desconectada"));
    render(<FormularioCompraRepuestos modulo={crearModulo()} alCerrar={cerrar} />);
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await screen.findByRole("status");
    await user.click(screen.getByRole("button", { name: "Reimprimir" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Impresora desconectada"));
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it("integra por coincidencia exacta o resultado único el repuesto recién creado", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo();
    mocks.buscarProductos.mockResolvedValueOnce([{ codigoInterno: "REP-NEW" }]);
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Integrar repuesto creado" }));
    await waitFor(() => expect(modulo.seleccionarProductoCompra).toHaveBeenCalledWith({ codigoInterno: "REP-NEW" }));
    expect(modulo.limpiarProductoElegido).toHaveBeenCalledOnce();
    mocks.buscarProductos.mockResolvedValueOnce([{ codigoInterno: "OTRO" }]);
    await user.click(screen.getByRole("button", { name: "Integrar repuesto creado" }));
    await waitFor(() => expect(modulo.seleccionarProductoCompra).toHaveBeenCalledWith({ codigoInterno: "OTRO" }));
  });

  it("avisa si no encuentra el repuesto creado o falla la búsqueda posterior", async () => {
    const user = userEvent.setup();
    mocks.buscarProductos.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("sin conexión"));
    render(<FormularioCompraRepuestos modulo={crearModulo()} alCerrar={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Integrar repuesto creado" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Integrar repuesto creado" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledTimes(2));
  });

  it("usa los pagos de la compra editada al iniciar el formulario", () => {
    const compraEditada = { codigo: "C-EDIT", pagos: [
      { cuentaFinancieraId: "caja-1", medioPago: "EFECTIVO", importePagado: "8.50" },
      { cuentaFinancieraId: null, medioPago: "YAPE", importePagado: "3.00" },
      { cuentaFinancieraId: "banco-1", medioPago: "TRANSFERENCIA", importePagado: "11.50" },
    ] } as unknown as Parameters<typeof FormularioCompraRepuestos>[0]["compraEditada"];
    render(<FormularioCompraRepuestos modulo={crearModulo()} alCerrar={vi.fn()} compraEditada={compraEditada} />);
    expect(screen.getByText("Editando compra")).toBeTruthy();
    expect(screen.getByText("C-EDIT")).toBeTruthy();
  });

  it("actualiza una compra existente y muestra la confirmación de edición", async () => {
    const user = userEvent.setup();
    const cerrar = vi.fn();
    const compraEditada = { id: "stock-edit", codigo: "C-EDIT", pagos: [
      { cuentaFinancieraId: "caja-1", medioPago: "EFECTIVO", importePagado: "8.50" },
      { cuentaFinancieraId: "banco-1", medioPago: "TRANSFERENCIA", importePagado: "11.50" },
    ] } as unknown as Parameters<typeof FormularioCompraRepuestos>[0]["compraEditada"];
    render(<FormularioCompraRepuestos modulo={crearModulo()} alCerrar={cerrar} compraEditada={compraEditada} />);
    expect(screen.getByText("Editando compra")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Pagar total" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.guardar).toHaveBeenCalled());
    expect(await screen.findByText("Compra C-001 actualizada")).toBeTruthy();
    expect(screen.getByText("El stock y los pagos se ajustaron y se envió a la impresora.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it("muestra el error externo y permite descartarlo desde el aviso", async () => {
    const user = userEvent.setup();
    const modulo = crearModulo({ error: "No se puede guardar sin proveedor" });
    render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toBe("No se puede guardar sin proveedor");
    await user.click(screen.getByRole("alert"));
    expect(modulo.setError).toHaveBeenCalledWith("");
  });

  it("mantiene deshabilitada la edición mientras se guarda y acepta un tipo de documento futuro", () => {
    const modulo = crearModulo({ guardando: true, tipoDocumento: "DOC_FUTURO", proveedor: "", detalles: [{ ...detalle, importeTotal: "0" }], totalBorrador: 0 });
    const compraEditada = { id: "stock-edit", codigo: "C-EDIT", pagos: [] } as unknown as Parameters<typeof FormularioCompraRepuestos>[0]["compraEditada"];
    const { unmount } = render(<FormularioCompraRepuestos modulo={modulo} alCerrar={vi.fn()} compraEditada={compraEditada} />);
    expect(screen.getByLabelText("Resumen de la compra").textContent).toContain("DOC_FUTURO");
    expect(screen.getByLabelText("Resumen de la compra").textContent).toContain("0/1");
    expect(screen.getByLabelText("Resumen de la compra").textContent).toContain("Pendiente");
    expect(screen.queryByRole("button", { name: "Pagar total" })).toBeNull();
    expect((screen.getByRole("button", { name: "Guardando cambios…" }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    render(<FormularioCompraRepuestos modulo={crearModulo({ guardando: true })} alCerrar={vi.fn()} />);
    expect((screen.getByRole("button", { name: "Registrando compra…" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
