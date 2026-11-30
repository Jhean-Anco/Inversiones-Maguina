import type { FormEvent, ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NuevoIngresoPage } from "./nuevo-ingreso-page";
import type { IngresoCreado, MedioPagoDisponible } from "../../services/ingresos.service";
import type { ParteCobro } from "./cobro-venta";
import { fechaHoyPeru } from "./nuevo-ingreso-formatters";

const mocks = vi.hoisted(() => ({
  navegar: vi.fn(), location: { state: null as unknown }, venta: null as unknown,
  numeraciones: vi.fn(), mediosPagoDisponibles: vi.fn(), registrarCobroDividido: vi.fn(), actualizarCliente: vi.fn(),
  preparar: vi.fn(), imprimir: vi.fn(), buscarProductoConEnter: vi.fn(), abrirAlta: vi.fn(),
  validarCobro: vi.fn(), clienteFormulario: null as unknown, transferencia: null as unknown,
}));

vi.mock("react-router-dom", async (importOriginal) => ({ ...await importOriginal<typeof import("react-router-dom")>(), useNavigate: () => mocks.navegar, useLocation: () => mocks.location }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: {
  numeraciones: mocks.numeraciones, mediosPagoDisponibles: mocks.mediosPagoDisponibles,
  registrarCobroDividido: mocks.registrarCobroDividido, actualizarCliente: mocks.actualizarCliente,
} }));
vi.mock("../../hooks/use-nuevo-ingreso", () => ({ useNuevoIngreso: () => mocks.venta }));
vi.mock("../../pages/nuevo-ingreso-page/use-nuevo-ingreso-cliente-form", () => ({ useNuevoIngresoClienteForm: () => ({
  setTipoDocumentoBusqueda: vi.fn(), busquedaSinResultados: false, mostrarNotificacionSinCliente: false,
  tipoDocumentoBusqueda: "01", setMostrarNotificacionSinCliente: vi.fn(), abrirRegistroCliente: vi.fn(), limpiarFormularioCliente: vi.fn(),
  ...(mocks.clienteFormulario as object | null),
}) }));
vi.mock("../../hooks/use-nuevo-ingreso-transferencia", () => ({ useNuevoIngresoTransferencia: () => ({
  cargandoOS: false, vinculandoOS: false, ordenVinculadaOS: false, saldoOrdenServicio: 0, medioAdelantoOrden: "Sin adelanto",
  ...(mocks.transferencia as object | null),
}) }));
vi.mock("./use-nuevo-ingreso-catalogo", () => ({ useNuevoIngresoCatalogo: () => ({ buscarProductoConEnter: mocks.buscarProductoConEnter }) }));
vi.mock("../../components/productos/use-alta-rapida-repuesto", () => ({ useAltaRapidaRepuesto: ({ alCrear }: { alCrear: (producto: unknown) => void }) => ({ abrir: () => { mocks.abrirAlta(); alCrear({ id: "producto-rapido" }); }, dialogo: null }) }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("../../impresion/servicio-impresion", () => ({ documentoDeIngreso: vi.fn((origen) => origen) }));
vi.mock("../../impresion/use-impresion", () => ({ mensajeErrorImpresion: (error: unknown) => error instanceof Error ? error.message : "Error de impresión" }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({
  useAlertas: () => ({ error: vi.fn(), exito: vi.fn() }),
  NotificacionFlotante: ({ mensaje, accion, onCerrar }: { mensaje?: string; accion?: { etiqueta: string; ejecutar: () => void }; onCerrar?: () => void }) => <div role="alert">{mensaje}<button onClick={accion?.ejecutar}>{accion?.etiqueta}</button><button onClick={onCerrar}>Cerrar alerta</button></div>,
}));
vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: () => <span>Menú de impresión</span> }));
vi.mock("../../components/finanzas/selector-cuenta-financiera/selector-cuenta-financiera", () => ({ SelectorCuentaFinanciera: ({ onChange }: { onChange: (id: string, medio: string) => void }) => <div><span>Selector de cuenta de saldo</span><button onClick={() => onChange("saldo-1", "YAPE")}>Asignar cuenta de saldo</button></div> }));
vi.mock("../../components/ingresos/pago-ingreso-dialog/pago-ingreso-dialog", () => ({ PagoIngresoDialog: ({ onClose, onPaymentRecorded, contadoPendiente, importeInicialObligatorio }: { onClose: () => void; onPaymentRecorded: () => void; contadoPendiente: boolean; importeInicialObligatorio: boolean }) => <div role="dialog" aria-label="Registrar cobranza"><span>{contadoPendiente ? "Contado pendiente" : "Cobranza de crédito"}</span><span>{importeInicialObligatorio ? "Inicial obligatoria" : "Inicial opcional"}</span><button onClick={onPaymentRecorded}>Pago registrado</button><button onClick={onClose}>Cerrar cobranza</button></div> }));
vi.mock("../../components/ui/confirmar-descarte-formulario", () => ({ ConfirmarDescarteFormulario: ({ onSeguirEditando, onDescartar }: { onSeguirEditando: () => void; onDescartar: () => void }) => <div role="dialog" aria-label="Descartar venta"><button onClick={onSeguirEditando}>Seguir editando</button><button onClick={onDescartar}>Descartar y volver al listado</button></div> }));
vi.mock("./cliente-detalle-dialog", () => ({ ClienteDetalleDialog: ({ onClose, onSave }: { onClose: () => void; onSave: (datos: Record<string, unknown>) => Promise<void> }) => <div role="dialog" aria-label="Ficha de cliente"><button onClick={() => void onSave({ telefono: "999111222" })}>Guardar cliente</button><button onClick={onClose}>Cerrar ficha</button></div> }));
vi.mock("./selector-cliente-venta", () => ({ SelectorClienteVenta: ({ esFactura, intentoIdentificacion, onVerDetalle }: { esFactura: boolean; intentoIdentificacion: boolean; onVerDetalle: (cliente: { id: string }) => void }) => <div><span>{esFactura ? "Selector factura" : "Selector boleta"}{intentoIdentificacion ? " · identificación pendiente" : ""}</span><button onClick={() => onVerDetalle({ id: "cliente-1" })}>Ver cliente</button></div> }));
vi.mock("./catalogo-venta", () => ({ CatalogoVenta: ({ onCrearRepuesto, onKeyDownBusquedaRepuesto }: { onCrearRepuesto?: () => void; onKeyDownBusquedaRepuesto: (event: React.KeyboardEvent<HTMLInputElement>) => void }) => <div><button onClick={onCrearRepuesto}>Alta rápida de repuesto</button><input aria-label="Buscar repuesto" onKeyDown={onKeyDownBusquedaRepuesto} /></div> }));
vi.mock("./cobro-venta", () => ({ parteCobroVacia: () => ({ clave: 1, cuentaId: "", medioPago: "", monto: "", recibido: "" }), importesCobro: (partes: ParteCobro[], total: number) => partes.map(() => total), validarCobro: mocks.validarCobro, CobroVenta: ({ onChange }: { onChange: (partes: ParteCobro[]) => void }) => <div><button onClick={() => onChange([{ clave: 1, cuentaId: "cash-1", medioPago: "EFECTIVO", monto: "100.00", recibido: "100.00" }])}>Completar cobro</button><button onClick={() => onChange([{ clave: 2, cuentaId: "wallet-1", medioPago: "YAPE", monto: "100.00", recibido: "" }])}>Cobrar con billetera</button><button onClick={() => onChange([])}>Vaciar cobro</button></div> }));
vi.mock("./nueva-venta-editor", () => ({ NuevaVentaEditor: ({ numero, etiquetaGuardar, guardarDeshabilitado, tituloGuardar, selectorCliente, catalogo, resumen, avisos, onSubmit, onCancelar, onTipoComprobanteChange, onFechaChange }: {
  numero: string; etiquetaGuardar: string; guardarDeshabilitado: boolean; tituloGuardar?: string; selectorCliente: ReactNode; catalogo: ReactNode; resumen: ReactNode; avisos: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancelar: () => void; onTipoComprobanteChange: (tipo: "BOLETA" | "FACTURA" | "NOTA_VENTA") => void; onFechaChange: (fecha: string) => void;
}) => <section><span>{numero}</span>{selectorCliente}{catalogo}{resumen}{avisos}<form aria-label="Nueva venta" onSubmit={onSubmit}><button type="submit" title={tituloGuardar} disabled={guardarDeshabilitado}>{etiquetaGuardar}</button></form><button onClick={onCancelar}>Cancelar venta</button><button onClick={() => onTipoComprobanteChange("FACTURA")}>Cambiar a factura</button><button onClick={() => onTipoComprobanteChange("BOLETA")}>Cambiar a boleta</button><button onClick={() => onTipoComprobanteChange("NOTA_VENTA")}>Cambiar a nota</button><button onClick={() => onFechaChange("2026-11-25")}>Cambiar fecha</button></section> }));

function crearVenta(overrides: Record<string, unknown> = {}) {
  return {
    lineas: [], resultados: [], totales: { total: 0 }, tipoComprobante: "BOLETA", fecha: fechaHoyPeru(), fechaMinimaComprobante: "2026-11-22", observacion: "",
    condicionPago: "CONTADO", medioPago: "EFECTIVO", importePagoInicial: "", cuotasNubefact: [], camposNubefact: { fecha_de_emision: fechaHoyPeru(), cliente_tipo_de_documento: "0", cliente_numero_de_documento: "", cliente_denominacion: "", cliente_direccion: "" },
    estadoNubefact: { emisionFacturaHabilitada: true }, busqueda: "", busquedaMototaxi: "", busquedaCliente: "", clienteSeleccionado: null,
    guardando: false, error: "", exito: null, actualizarCampoNubefact: vi.fn(), setError: vi.fn(), setFecha: vi.fn(), setMedioPago: vi.fn(),
    setTipoComprobante: vi.fn(), setBusqueda: vi.fn(), setObservacion: vi.fn(), quitarLinea: vi.fn(), quitarCliente: vi.fn(), reiniciarIdempotencia: vi.fn(), setCondicionPago: vi.fn(), setImportePagoInicial: vi.fn(), repartirCuotasCredito: vi.fn(), actualizarCuotaCredito: vi.fn(), agregarProducto: vi.fn(),
    setExito: vi.fn(), actualizarClienteEnResultados: vi.fn(), guardar: vi.fn(),
    ...overrides,
  };
}

const renderPage = (permisos: string[] = []) => render(<NuevoIngresoPage permisos={permisos} />);

describe("NuevoIngresoPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(window, { innerWidth: 1366, innerHeight: 768 });
    mocks.location = { state: null };
    mocks.venta = crearVenta();
    mocks.numeraciones.mockResolvedValue({ BOLETA: { codigo: "B001-000001" }, FACTURA: { codigo: "F001-000001" }, NOTA_VENTA: { codigo: "NV01-000001" } });
    mocks.mediosPagoDisponibles.mockResolvedValue([{ codigo: "EFECTIVO", nombre: "Caja" } satisfies MedioPagoDisponible]);
    mocks.registrarCobroDividido.mockResolvedValue(undefined);
    mocks.validarCobro.mockReturnValue("");
    mocks.clienteFormulario = null;
    mocks.transferencia = null;
    mocks.actualizarCliente.mockResolvedValue({ id: "cliente-1", nombres: "Ana", tipoDocumento: "01", numeroDocumento: "12345678" });
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
  });

  it("carga correlativos y medios de pago, y cancela una venta limpia sin pedir confirmación", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText("B001-000001")).toBeTruthy();
    expect(mocks.numeraciones).toHaveBeenCalled();
    expect(mocks.mediosPagoDisponibles).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/repuestos");
    expect(screen.queryByRole("dialog", { name: "Descartar venta" })).toBeNull();
  });

  it("permite cerrar un error que el estado de la venta ya trae", async () => {
    const user = userEvent.setup();
    const venta = crearVenta({ error: "No se pudo buscar el producto." });
    mocks.venta = venta;
    renderPage();
    expect(screen.getByText("No se pudo buscar el producto.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar alerta" }));
    expect(venta.setError).toHaveBeenCalledWith("");
  });

  it("pide confirmar al cancelar datos ingresados y permite seguir o descartar", async () => {
    const user = userEvent.setup();
    mocks.venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    renderPage();
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    expect(screen.getByRole("dialog", { name: "Descartar venta" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Seguir editando" }));
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    await user.click(screen.getByRole("button", { name: "Descartar y volver al listado" }));
    const venta = mocks.venta as ReturnType<typeof crearVenta>;
    expect(venta.quitarLinea).toHaveBeenCalledWith("l1");
    expect(venta.reiniciarIdempotencia).toHaveBeenCalled();
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/repuestos");
  });

  it("detecta cada tipo de dato que impide cancelar una venta silenciosamente", async () => {
    const user = userEvent.setup();
    const campos = crearVenta().camposNubefact;
    const cambios: Record<string, unknown>[] = [
      { clienteSeleccionado: { id: "cliente-1" } }, { busqueda: "filtro" }, { busquedaMototaxi: "modelo" }, { busquedaCliente: "12345678" },
      { observacion: "revisar" }, { fecha: "2026-01-01" }, { tipoComprobante: "FACTURA" }, { condicionPago: "CREDITO" },
      { medioPago: "YAPE" }, { importePagoInicial: "20" }, { cuotasNubefact: [{ importe: "10" }] },
      { camposNubefact: { ...campos, cliente_numero_de_documento: "12345678" } },
      { camposNubefact: { ...campos, cliente_denominacion: "Ana" } },
      { camposNubefact: { ...campos, cliente_direccion: "Lima" } },
    ];
    for (const cambio of cambios) {
      mocks.venta = crearVenta(cambio);
      const vista = renderPage();
      await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
      expect(screen.getByRole("dialog", { name: "Descartar venta" })).toBeTruthy();
      vista.unmount();
    }
  });

  it("deshabilita el envío sin líneas y exige identificar al comprador de una factura", async () => {
    const user = userEvent.setup();
    const primeraVista = renderPage();
    expect(screen.getByRole("button", { name: "Imprimir boleta" })).toHaveProperty("disabled", true);
    primeraVista.unmount();

    mocks.venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], tipoComprobante: "FACTURA" });
    const { unmount } = renderPage();
    await user.click(screen.getByRole("button", { name: "Cambiar a factura" }));
    await user.click(screen.getByRole("button", { name: "Imprimir factura" }));
    expect((mocks.venta as ReturnType<typeof crearVenta>).setError).not.toHaveBeenCalled();
    expect(screen.getByText(/identificación pendiente/)).toBeTruthy();
    unmount();
  });

  it("retiene los datos de un cliente que ya tiene identificación de factura", async () => {
    const user = userEvent.setup();
    const venta = crearVenta({ camposNubefact: { ...crearVenta().camposNubefact, cliente_tipo_de_documento: "6" } });
    mocks.venta = venta;
    renderPage();
    await user.click(screen.getByRole("button", { name: "Cambiar a factura" }));
    expect(venta.quitarCliente).not.toHaveBeenCalled();
  });

  it("muestra etiquetas de espera para factura y nota mientras se procesan", () => {
    for (const [tipoComprobante, etiqueta] of [["FACTURA", "Emitiendo factura"], ["NOTA_VENTA", "Registrando nota de venta"]] as const) {
      mocks.venta = crearVenta({ tipoComprobante, guardando: true });
      const vista = renderPage();
      expect(screen.getByRole("button", { name: new RegExp(etiqueta) })).toBeTruthy();
      vista.unmount();
    }
  });

  it("permite registrar desde el aviso cuando la búsqueda de cliente no encuentra resultados", async () => {
    const user = userEvent.setup();
    mocks.venta = crearVenta({ busquedaCliente: "12345678" });
    const abrirRegistroCliente = vi.fn();
    const setMostrarNotificacionSinCliente = vi.fn();
    mocks.clienteFormulario = { busquedaSinResultados: true, mostrarNotificacionSinCliente: true, tipoDocumentoBusqueda: "01", abrirRegistroCliente, setMostrarNotificacionSinCliente };
    renderPage();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText(/12345678/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    expect(abrirRegistroCliente).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Cerrar alerta" }));
    expect(setMostrarNotificacionSinCliente).toHaveBeenCalledWith(false);
  });

  it("usa el tipo de documento RUC en el aviso de una búsqueda fallida", () => {
    mocks.venta = crearVenta({ busquedaCliente: "20123456789" });
    mocks.clienteFormulario = { busquedaSinResultados: true, mostrarNotificacionSinCliente: true, tipoDocumentoBusqueda: "06" };
    renderPage();
    expect(screen.getByText(/RUC 20123456789/)).toBeTruthy();
  });

  it("informa cuando la serie de boletas aún no tiene correlativo configurado", async () => {
    mocks.numeraciones.mockResolvedValueOnce({ BOLETA: { codigo: "" } });
    renderPage();
    expect(await screen.findByText("FALTA CONFIGURAR SERIE")).toBeTruthy();
  });

  it("bloquea el envío hasta cargar Tesorería y muestra el error del servicio", async () => {
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    mocks.mediosPagoDisponibles.mockRejectedValueOnce(new Error("Tesorería no disponible"));
    renderPage();
    await waitFor(() => expect(mocks.mediosPagoDisponibles).toHaveBeenCalled());
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.setError).toHaveBeenCalledWith("No se pudieron cargar los medios de pago de Tesorería."));
  });

  it("pide configurar una cuenta si Tesorería responde sin medios de pago", async () => {
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    mocks.mediosPagoDisponibles.mockResolvedValueOnce([]);
    renderPage();
    await waitFor(() => expect(mocks.mediosPagoDisponibles).toHaveBeenCalled());
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.setError).toHaveBeenCalledWith(expect.stringContaining("Configura una caja o cuenta")));
  });

  it("en celular emite sin imprimir", async () => {
    Object.assign(window, { innerWidth: 390, innerHeight: 800 });
    const ingreso = { id: "ingreso-movil", codigo: "B001-000002", tipoComprobante: "NOTA_VENTA", total: "100.00" };
    const venta = crearVenta({ tipoComprobante: "NOTA_VENTA", clienteSeleccionado: { id: "cliente-1" }, lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], guardar: vi.fn(async () => ingreso) });
    mocks.venta = venta;
    renderPage();
    await screen.findByText("NV01-000001");
    expect(screen.getByRole("button", { name: /Emitir nota de venta/ })).toBeTruthy();
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.guardar).toHaveBeenCalled());
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.imprimir).not.toHaveBeenCalled();
  });

  it("atiende errores de impresión y respeta la validación nativa del formulario", async () => {
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    mocks.preparar.mockRejectedValueOnce(new Error("Impresora no disponible"));
    renderPage();
    await screen.findByText("B001-000001");
    vi.spyOn(HTMLFormElement.prototype, "reportValidity").mockReturnValueOnce(false);
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(mocks.preparar).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.setError).toHaveBeenCalledWith("Impresora no disponible"));
    expect(venta.guardar).not.toHaveBeenCalled();
  });

  it("no vuelve a emitir una venta terminada ni una que ya está procesándose", async () => {
    for (const estado of [{ guardando: true }, { exito: { id: "ingreso-existente", codigo: "B001-000009", tipoComprobante: "BOLETA" } }]) {
      const venta = crearVenta({ ...estado, lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
      mocks.venta = venta;
      const vista = renderPage();
      await screen.findByRole("form", { name: "Nueva venta" });
      fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
      expect(mocks.preparar).not.toHaveBeenCalled();
      expect(venta.guardar).not.toHaveBeenCalled();
      vista.unmount();
    }
  });

  it("no empieza a emitir hasta que terminen de cargar los medios de pago", async () => {
    let liberarMedios: (medios: MedioPagoDisponible[]) => void = () => undefined;
    mocks.mediosPagoDisponibles.mockReturnValueOnce(new Promise<MedioPagoDisponible[]>((resolve) => { liberarMedios = resolve; }));
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    const vista = renderPage();
    await waitFor(() => expect(mocks.mediosPagoDisponibles).toHaveBeenCalled());
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(venta.setError).toHaveBeenCalledWith("Espera a que se carguen las cuentas de pago de Tesorería.");
    vista.unmount();
    liberarMedios([{ codigo: "EFECTIVO", nombre: "Caja" }]);
  });

  it("distingue la falta de líneas para ventas de mototaxis", async () => {
    const venta = crearVenta();
    mocks.venta = venta;
    render(<NuevoIngresoPage tipoVenta="MOTOTAXIS" />);
    await screen.findByText("B001-000001");
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(venta.setError).toHaveBeenCalledWith("Agrega al menos una mototaxi para continuar.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Cancelar venta" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/mototaxis");
  });

  it("valida líneas para repuestos y reserva el saldo de una orden sin adelanto", async () => {
    const sinLineas = crearVenta();
    mocks.venta = sinLineas;
    const vacia = renderPage();
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(sinLineas.setError).toHaveBeenCalledWith("Agrega al menos un repuesto o servicio para continuar.");
    vacia.unmount();

    const conLineas = crearVenta({
      lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }],
      totales: { total: 100 },
    });
    mocks.venta = conLineas;
    mocks.location = { state: { ordenServicio: { id: "os-sin-adelanto", codigo: "OS01-000003", adelanto: "0" } } };
    mocks.transferencia = { ordenVinculadaOS: true, saldoOrdenServicio: 100, medioAdelantoOrden: "Sin adelanto" };
    renderPage();
    const emitir = await screen.findByRole("button", { name: "Imprimir boleta" });
    expect(emitir).toHaveProperty("disabled", true);
    expect(screen.getByText(/Adelanto:/).textContent).toContain("Sin adelanto");
  });

  it("muestra una nota interna emitida sin archivo ni incidencias de archivo", () => {
    mocks.venta = crearVenta({ tipoComprobante: "NOTA_VENTA", exito: {
      id: "nota-sin-archivo", codigo: "NV01-000003", tipoComprobante: "NOTA_VENTA", total: "25.00", igv: "0.00", subtotal: "25.00", estado: "EMITIDO",
      archivos: { guardados: [], errores: [] }, nubefact: null,
    } });
    renderPage();
    expect(screen.getByText(/Salida de inventario registrada/)).toBeTruthy();
    expect(screen.queryByText(/No se pudo archivar la nota/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Abrir nota" })).toBeNull();
  });

  it("exige asignar una cuenta y revisar el cobro antes de emitir", async () => {
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    mocks.validarCobro.mockReturnValueOnce("El monto del cobro no coincide con el total.");
    renderPage();
    await screen.findByText("B001-000001");
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.setError).toHaveBeenCalledWith("El monto del cobro no coincide con el total."));
    expect(mocks.preparar).not.toHaveBeenCalled();
  });

  it("requiere cliente para una nota de venta interna y no pide emisión electrónica", async () => {
    const venta = crearVenta({ tipoComprobante: "NOTA_VENTA", lineas: [{ clave: "l1", tipo: "PRODUCTO", descripcion: "Filtro", cantidad: "1", precio: "25", descuento: "0", afectacionIgv: "INAFECTO" }] });
    mocks.venta = venta;
    renderPage();
    await screen.findByText("NV01-000001");
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(venta.setError).toHaveBeenCalledWith("Selecciona al cliente que recibe los artículos para registrar la nota de venta.");
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(screen.getByText("Selector boleta")).toBeTruthy();
  });

  it("permite dejar el cobro vacío mientras se edita y conserva el medio inicial", async () => {
    const user = userEvent.setup();
    const venta = crearVenta();
    mocks.venta = venta;
    renderPage();
    await user.click(screen.getByRole("button", { name: "Vaciar cobro" }));
    expect(venta.setMedioPago).not.toHaveBeenCalled();
  });

  it("registra una venta pagada con billetera sin enviar vuelto en efectivo", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-yape", codigo: "B001-000006", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "YAPE",
      importePagoInicial: "100", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 6, codigo: "B001-000006" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 } });
    venta.guardar.mockImplementation(async () => { mocks.venta = { ...venta, exito: ingreso }; return ingreso; });
    mocks.venta = venta;
    renderPage();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Cobrar con billetera" }));
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(mocks.registrarCobroDividido).toHaveBeenCalled());
    expect(mocks.registrarCobroDividido).toHaveBeenCalledWith("ingreso-yape", expect.objectContaining({
      partes: [expect.objectContaining({ medioPago: "YAPE", cuentaFinancieraId: "wallet-1", importeRecibido: undefined })],
    }));
  });

  it("no registra ni imprime si la respuesta deja la emisión electrónica pendiente", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-pending", codigo: "B001-000007", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "EFECTIVO",
      importePagoInicial: "100", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMISION_PENDIENTE",
      nubefact: { estado: "PENDIENTE", serie: "B001", numero: 7, codigo: "B001-000007" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 } });
    venta.guardar.mockResolvedValue(ingreso);
    mocks.venta = venta;
    renderPage();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Completar cobro" }));
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.guardar).toHaveBeenCalled());
    expect(mocks.imprimir).not.toHaveBeenCalled();
    expect(mocks.registrarCobroDividido).not.toHaveBeenCalled();
  });

  it("ejecuta acciones de cuenta, fecha, cliente, catálogo y cambio de comprobante", async () => {
    const user = userEvent.setup();
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "PRODUCTO", descripcion: "Filtro", cantidad: "1", precio: "25", descuento: "0", afectacionIgv: "GRAVADO" }] });
    mocks.venta = venta;
    mocks.location = { state: { ordenServicio: { id: "os-1", codigo: "OS01-000001", adelanto: "0" } } };
    renderPage(["INVENTARIO.CREAR", "INGRESOS.SERVICIO_PRECIO_MANUAL", "PERSONAS.EDITAR"]);
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Asignar cuenta de saldo" }));
    await user.click(screen.getByRole("button", { name: "Cambiar fecha" }));
    await user.click(screen.getByRole("button", { name: "Cambiar a factura" }));
    await user.click(screen.getByRole("button", { name: "Cambiar a boleta" }));
    await user.click(screen.getByRole("button", { name: "Cambiar a nota" }));
    await user.type(screen.getByRole("textbox", { name: "Buscar repuesto" }), "Aceite{Enter}");
    await user.click(screen.getByRole("button", { name: "Alta rápida de repuesto" }));
    await user.click(screen.getByRole("button", { name: "Ver cliente" }));
    await user.click(screen.getByRole("button", { name: "Cerrar ficha" }));
    await user.click(screen.getByRole("button", { name: "Ver cliente" }));
    await user.click(screen.getByRole("button", { name: "Guardar cliente" }));
    await waitFor(() => expect(mocks.actualizarCliente).toHaveBeenCalledWith("cliente-1", { telefono: "999111222" }));
    expect(venta.setFecha).toHaveBeenCalledWith("2026-11-25");
    expect(venta.setTipoComprobante).toHaveBeenCalledWith("FACTURA");
    expect(venta.setTipoComprobante).toHaveBeenCalledWith("NOTA_VENTA");
    expect(mocks.buscarProductoConEnter).toHaveBeenCalled();
    expect(mocks.abrirAlta).toHaveBeenCalled();
    expect(venta.agregarProducto).toHaveBeenCalledWith({ id: "producto-rapido" });
    expect(venta.setBusqueda).toHaveBeenCalledWith("");
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    await waitFor(() => expect(venta.guardar).toHaveBeenCalled());
    expect(mocks.validarCobro).not.toHaveBeenCalled();
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
  });

  it("descarta una venta de mototaxi hacia su listado", async () => {
    const user = userEvent.setup();
    mocks.venta = crearVenta({ busquedaMototaxi: "BOXER" });
    render(<NuevoIngresoPage tipoVenta="MOTOTAXIS" />);
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    await user.click(screen.getByRole("button", { name: "Descartar y volver al listado" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/mototaxis");
  });

  it("prepara impresión, registra una venta emitida y aplica su cobro dividido", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-1", codigo: "B001-000001", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "EFECTIVO",
      importePagoInicial: "0", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 1, codigo: "B001-000001" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 } });
    venta.guardar.mockImplementation(async () => { mocks.venta = { ...venta, exito: ingreso }; return ingreso; });
    mocks.venta = venta;
    renderPage();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Completar cobro" }));
    await user.click(screen.getByRole("button", { name: "Imprimir boleta" }));
    await waitFor(() => expect(venta.guardar).toHaveBeenCalled());
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
    expect(mocks.imprimir).toHaveBeenCalled();
    expect(mocks.registrarCobroDividido).toHaveBeenCalledWith("ingreso-1", expect.objectContaining({
      fechaPago: fechaHoyPeru(), partes: [expect.objectContaining({ medioPago: "EFECTIVO", cuentaFinancieraId: "cash-1", importeAplicado: "100.00" })],
    }));
  });

  it("permite registrar la cobranza de un comprobante emitido y luego iniciar otra venta", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-2", codigo: "B001-000002", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "EFECTIVO",
      importePagoInicial: "100", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 2, codigo: "B001-000002", enlacePdf: "/comprobantes/boleta.pdf" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 }, exito: ingreso });
    mocks.venta = venta;
    renderPage();
    expect(await screen.findByRole("link", { name: "Abrir comprobante" })).toBeTruthy();
    const accionesDePago = screen.getAllByRole("button", { name: "Completar pago" });
    expect(accionesDePago).toHaveLength(2);
    await user.click(accionesDePago[1]);
    let cobranza = screen.getByRole("dialog", { name: "Registrar cobranza" });
    await user.click(within(cobranza).getByRole("button", { name: "Cerrar cobranza" }));
    await user.click(screen.getAllByRole("button", { name: "Completar pago" })[0]);
    cobranza = screen.getByRole("dialog", { name: "Registrar cobranza" });
    await user.click(within(cobranza).getByRole("button", { name: "Pago registrado" }));
    expect(screen.getByRole("button", { name: "Registrar / ver pagos" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Nueva venta" }));
    expect(venta.quitarLinea).toHaveBeenCalledWith("l1");
    expect(venta.quitarCliente).toHaveBeenCalled();
    expect(venta.reiniciarIdempotencia).toHaveBeenCalled();
    expect(venta.setTipoComprobante).toHaveBeenCalledWith("BOLETA");
    expect(mocks.numeraciones).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/repuestos");
  });

  it("vuelve al listado de mototaxis desde el estado de venta registrada", async () => {
    const user = userEvent.setup();
    const venta = crearVenta({ exito: {
      id: "ingreso-moto", codigo: "B001-000011", tipoComprobante: "BOLETA", condicionPago: "CONTADO", total: "80.00", importePagoInicial: "80.00",
      igv: "12.20", subtotal: "67.80", estado: "EMITIDO", nubefact: { estado: "EMITIDO", serie: "B001", numero: 11, codigo: "B001-000011" }, archivos: { guardados: [], errores: [] },
    } });
    mocks.venta = venta;
    render(<NuevoIngresoPage tipoVenta="MOTOTAXIS" />);
    await user.click(screen.getByRole("button", { name: "Cancelar venta" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/ventas/mototaxis");
  });

  it("exige cobrar la inicial de una venta a crédito", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-credito", codigo: "B001-000005", tipoComprobante: "BOLETA", condicionPago: "CREDITO", medioPago: "EFECTIVO",
      importePagoInicial: "20.00", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 5, codigo: "B001-000005" }, archivos: { guardados: [], errores: [] },
    };
    mocks.venta = crearVenta({ tipoComprobante: "BOLETA", exito: ingreso });
    renderPage();
    const acciones = screen.getAllByRole("button", { name: "Completar pago" });
    await user.click(acciones[0]);
    const cobranza = screen.getByRole("dialog", { name: "Registrar cobranza" });
    expect(within(cobranza).getByText("Inicial obligatoria")).toBeTruthy();
    expect(within(cobranza).getByText("Cobranza de crédito")).toBeTruthy();
  });

  it("muestra el estado de una venta guardada cuando NubeFact no confirma la emisión", async () => {
    const venta = crearVenta({ exito: {
      id: "ingreso-pendiente", codigo: "B001-000003", tipoComprobante: "BOLETA", condicionPago: "CONTADO", total: "80.00", importePagoInicial: "80.00",
      estado: "EMISION_PENDIENTE", nubefact: { estado: "PENDIENTE", mensaje: "Respuesta pendiente" }, archivos: { guardados: [], errores: [] },
    } });
    mocks.venta = venta;
    renderPage();
    expect(await screen.findByText(/NubeFact no confirmó la emisión: Respuesta pendiente/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir comprobante" })).toBeNull();
  });

  it("usa la URL directa o secundaria de NubeFact y tolera comprobantes sin enlaces", async () => {
    const base: IngresoCreado = {
      id: "ingreso-links", codigo: "B001-000008", tipoComprobante: "BOLETA", condicionPago: "CREDITO", total: "80.00", importePagoInicial: "0",
      igv: "12.20", subtotal: "67.80", estado: "EMITIDO", nubefact: { estado: "EMITIDO", serie: "B001", numero: 8, codigo: "B001-000008" }, archivos: { guardados: [], errores: [] },
    };
    const casos = [
      { dato: { enlacePdf: "https://docs.example/boleta.pdf" }, nombre: "Abrir comprobante", href: "https://docs.example/boleta.pdf" },
      { dato: { enlace: "https://docs.example/ver/B001-000008" }, nombre: "Ver comprobante", href: "https://docs.example/ver/B001-000008" },
      { dato: {}, nombre: null, href: null },
    ];
    for (const caso of casos) {
      mocks.venta = crearVenta({ exito: { ...base, nubefact: { ...base.nubefact!, ...caso.dato } } });
      const vista = renderPage();
      if (caso.nombre) expect((await screen.findByRole("link", { name: caso.nombre })).getAttribute("href")).toBe(caso.href);
      else expect(screen.queryByRole("link", { name: "Abrir comprobante" })).toBeNull();
      vista.unmount();
    }
  });

  it("muestra un cobro inicial vinculado a la orden de servicio", async () => {
    const ingreso: IngresoCreado = {
      id: "ingreso-os", codigo: "B001-000010", tipoComprobante: "BOLETA", condicionPago: "CONTADO", total: "120.00", importePagoInicial: "20.00",
      igv: "18.30", subtotal: "101.70", estado: "EMITIDO", nubefact: { estado: "EMITIDO", serie: "B001", numero: 10, codigo: "B001-000010" }, archivos: { guardados: [], errores: [] },
    };
    mocks.venta = crearVenta({ exito: ingreso, totales: { total: 120 } });
    mocks.location = { state: { ordenServicio: { id: "os-2", codigo: "OS01-000002", adelanto: "20.00" } } };
    mocks.transferencia = { ordenVinculadaOS: true, saldoOrdenServicio: 100, medioAdelantoOrden: "EFECTIVO" };
    renderPage();
    expect(await screen.findByText(/Orden de servicio OS01-000002 vinculada/)).toBeTruthy();
    expect(screen.getByText(/Adelanto:/).textContent).toContain("20.00");
  });

  it("presenta las salidas de una nota interna y el resultado de su archivo", async () => {
    const venta = crearVenta({ tipoComprobante: "NOTA_VENTA", exito: {
      id: "nota-1", codigo: "NV01-000001", tipoComprobante: "NOTA_VENTA", total: "25.00", igv: "0.00", subtotal: "25.00", estado: "EMITIDO",
      archivos: { guardados: [], errores: [{ tipo: "HTML", mensaje: "Drive no disponible" }] }, nubefact: null,
    } });
    mocks.venta = venta;
    renderPage();
    expect(await screen.findByText(/No se pudo archivar la nota: Drive no disponible/)).toBeTruthy();
    expect(screen.getByText(/Salida de inventario registrada/)).toBeTruthy();
    expect(screen.getByText(/impresi/)).toBeTruthy();
  });

  it("expone la ruta del archivo HTML de una nota de venta", async () => {
    const venta = crearVenta({ tipoComprobante: "NOTA_VENTA", exito: {
      id: "nota-2", codigo: "NV01-000002", tipoComprobante: "NOTA_VENTA", total: "25.00", igv: "0.00", subtotal: "25.00", estado: "EMITIDO",
      archivos: { guardados: [{ id: "archivo-1", tipo: "HTML", ruta: "/archivos/notas/nota.html" }], errores: [] }, nubefact: null,
    } });
    mocks.venta = venta;
    renderPage();
    expect(await screen.findByRole("link", { name: "Abrir nota" })).toBeTruthy();
  });

  it("indica que la factura requiere configuración de NubeFact", async () => {
    const venta = crearVenta({ tipoComprobante: "FACTURA", estadoNubefact: { emisionFacturaHabilitada: false } });
    mocks.venta = venta;
    renderPage();
    const imprimir = await screen.findByRole("button", { name: "Imprimir factura" });
    expect(imprimir.getAttribute("title")).toMatch(/Configura la conexión de NubeFact/);
    expect(imprimir).toHaveProperty("disabled", true);
  });

  it("abre la cobranza si el comprobante se emitió pero falla el registro del pago", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-3", codigo: "B001-000004", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "EFECTIVO",
      importePagoInicial: "100", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 4, codigo: "B001-000004" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 } });
    venta.guardar.mockImplementation(async () => { mocks.venta = { ...venta, exito: ingreso }; return ingreso; });
    mocks.venta = venta;
    mocks.registrarCobroDividido.mockRejectedValueOnce("Error de almacenamiento");
    renderPage();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Completar cobro" }));
    await user.click(screen.getByRole("button", { name: "Imprimir boleta" }));
    expect(await screen.findByText("No se pudo registrar el cobro.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Registrar cobranza" })).toBeTruthy();
    expect(mocks.registrarCobroDividido).toHaveBeenCalledWith("ingreso-3", expect.any(Object));
    const alertaCobro = screen.getAllByRole("alert").find((alerta) => alerta.textContent?.includes("No se pudo registrar el cobro."));
    await user.click(within(alertaCobro!).getByRole("button", { name: "Cerrar alerta" }));
  });

  it("conserva el mensaje de error de una excepción al registrar la cobranza", async () => {
    const user = userEvent.setup();
    const ingreso: IngresoCreado = {
      id: "ingreso-4", codigo: "B001-000012", tipoComprobante: "BOLETA", condicionPago: "CONTADO", medioPago: "EFECTIVO",
      importePagoInicial: "100", total: "100.00", igv: "15.25", subtotal: "84.75", estado: "EMITIDO",
      nubefact: { estado: "EMITIDO", serie: "B001", numero: 12, codigo: "B001-000012" }, archivos: { guardados: [], errores: [] },
    };
    const venta = crearVenta({ lineas: [{ clave: "l1", tipo: "SERVICIO", descripcion: "Cambio", cantidad: "1", precio: "100", descuento: "0", afectacionIgv: "GRAVADO" }], totales: { total: 100 } });
    venta.guardar.mockImplementation(async () => { mocks.venta = { ...venta, exito: ingreso }; return ingreso; });
    mocks.venta = venta;
    mocks.registrarCobroDividido.mockRejectedValueOnce(new Error("No se guardó el movimiento en caja"));
    renderPage();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Completar cobro" }));
    fireEvent.submit(screen.getByRole("form", { name: "Nueva venta" }));
    expect(await screen.findByText("No se guardó el movimiento en caja")).toBeTruthy();
  });
  it("limpia la identificación incompatible al cambiar a factura y admite fecha de emisión ausente", async () => {
    const user = userEvent.setup();
    const venta = crearVenta({
      fecha: "2026-11-20",
      clienteSeleccionado: { id: "cliente-1" },
      camposNubefact: { ...crearVenta().camposNubefact, cliente_tipo_de_documento: "1", fecha_de_emision: null },
    });
    mocks.venta = venta;
    renderPage();
    await user.click(screen.getByRole("button", { name: "Cambiar a factura" }));
    expect(venta.quitarCliente).toHaveBeenCalledOnce();
    expect(screen.getByText("B001-000001")).toBeTruthy();
  });

  it("usa el código local cuando NubeFact emitió sin devolver su código", () => {
    mocks.venta = crearVenta({ exito: {
      id: "ingreso-sin-codigo-remoto", codigo: "B001-000013", tipoComprobante: "BOLETA", condicionPago: "CONTADO", total: "10.00", importePagoInicial: "10.00",
      estado: "EMITIDO", nubefact: { estado: "EMITIDO", serie: "B001", numero: 13 }, archivos: { guardados: [], errores: [] },
    } });
    renderPage();
    expect(screen.getByText("Comprobante B001-000013 emitido.")).toBeTruthy();
  });
});
