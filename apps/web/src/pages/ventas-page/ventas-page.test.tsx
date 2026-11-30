import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import { ErrorApi } from "../../services/api-cliente";
import type { FuenteNota, NotaRelacionada, VentaListado } from "../../services/ingresos.service";
import type { DocumentoAnulacion } from "./ventas-types";
import { VentasPage } from "./ventas-page";

const mocks = vi.hoisted(() => ({
  navegar: vi.fn(),
  listarVentas: vi.fn(),
  listarNotas: vi.fn(),
  fuenteNota: vi.fn(),
  consultarEstado: vi.fn(), reintentarEmision: vi.fn(), emitirNota: vi.fn(),
  anularIngreso: vi.fn(), anularNota: vi.fn(), anularNotaVenta: vi.fn(),
  consultarAnulacionIngreso: vi.fn(), consultarAnulacionNota: vi.fn(),
  preparar: vi.fn(), imprimir: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => mocks.navegar };
});
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../components/ui/notificacion-flotante/notificacion-flotante")>();
  return { ...original, NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje?: string | null; onCerrar?: () => void }) => <span data-testid="mensaje-error">{mensaje}{onCerrar && <button type="button" onClick={onCerrar}>Cerrar aviso</button>}</span> };
});
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: {
  listarVentas: mocks.listarVentas,
  listarNotas: mocks.listarNotas,
  fuenteNota: mocks.fuenteNota,
  consultarEstadoComprobante: mocks.consultarEstado, reintentarEmision: mocks.reintentarEmision, emitirNota: mocks.emitirNota,
  anularIngreso: mocks.anularIngreso, anularNota: mocks.anularNota, anularNotaVenta: mocks.anularNotaVenta,
  consultarAnulacionIngreso: mocks.consultarAnulacionIngreso, consultarAnulacionNota: mocks.consultarAnulacionNota,
} }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("./venta-row", () => ({ VentaRow: ({ venta, onEmitirNota, onConsultarEstado, onAnular, onAplicarGarantia, onEditarNota }: {
  venta: VentaListado;
  onEmitirNota: (venta: VentaListado, tipo: "NOTA_CREDITO" | "NOTA_DEBITO") => void;
  onConsultarEstado: (venta: VentaListado) => void;
  onAnular?: (documento: DocumentoAnulacion) => void;
  onAplicarGarantia?: (venta: VentaListado) => void;
  onEditarNota?: (venta: VentaListado) => void;
}) => <tr><td>{venta.codigoComprobante}</td><td>
  <button onClick={() => onEmitirNota(venta, "NOTA_CREDITO")}>Iniciar nota</button>
  <button onClick={() => onEmitirNota(venta, "NOTA_DEBITO")}>Iniciar nota de débito</button>
  <button onClick={() => onConsultarEstado(venta)}>Consultar comprobante</button>
  <button onClick={() => onAnular?.({ ingresoId: venta.id, documentoId: "doc-1", codigo: venta.codigoComprobante, tipo: venta.tipoComprobante, esNota: false, pendiente: false, interna: false })}>Anular venta</button>
  <button onClick={() => onAnular?.({ ingresoId: venta.id, documentoId: "nota-1", codigo: venta.codigoComprobante, tipo: "NOTA_CREDITO", esNota: true, pendiente: false, interna: false })}>Anular nota</button>
  <button onClick={() => onAnular?.({ ingresoId: venta.id, documentoId: "nota-interna-1", codigo: venta.codigoComprobante, tipo: "NOTA_VENTA", esNota: true, pendiente: false, interna: true })}>Anular nota interna</button>
  <button onClick={() => onAplicarGarantia?.(venta)}>Aplicar garantía</button>
  <button onClick={() => onEditarNota?.(venta)}>Editar nota</button>
</td><td><button onClick={() => onAnular?.({ ingresoId: venta.id, documentoId: "doc-pendiente", codigo: venta.codigoComprobante, tipo: venta.tipoComprobante, esNota: false, pendiente: true, interna: false })}>Consultar baja pendiente</button></td></tr> }));
vi.mock("./dialogo-inicio-nota", () => ({ DialogoInicioNota: ({ onContinuar, onCancelar }: { onContinuar: () => void; onCancelar: () => void }) => <div role="dialog" aria-label="Confirmar nota"><button onClick={onContinuar}>Continuar</button><button onClick={onCancelar}>Cancelar inicio</button></div> }));
vi.mock("./nota-ajuste-formulario", () => ({ NotaAjusteFormulario: ({ venta, error, emitida, onAmount, onAccount, onObservation, onSubmit, onRecargar, onCancelar }: {
  venta: VentaListado; error: string; emitida: string; onAmount: (id: string, monto: string) => void; onAccount: (id: string, medio: string) => void; onObservation: (value: string) => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; onRecargar: () => void; onCancelar: () => void;
}) => <section role="region" aria-label="Formulario de nota"><span>{venta.codigoComprobante}</span><div role="alert">{error}</div><p>{emitida}</p><button onClick={() => onAmount("detalle-1", "25")}>Agregar importe</button><button onClick={() => onAmount("detalle-1", "0")}>Agregar importe no positivo</button><button onClick={() => onAccount("cuenta-1", "EFECTIVO")}>Elegir cuenta</button><button onClick={() => onObservation("Ajuste de prueba")}>Agregar observación</button><button onClick={onRecargar}>Recargar fuente</button><form onSubmit={onSubmit}><button type="submit">Emitir nota</button></form><button onClick={onCancelar}>Cancelar nota</button></section> }));
vi.mock("./dialogo-rechazo", () => ({ DialogoRechazo: ({ venta, error, puedeCrear, onClose, onConsultar, onReintentar }: { venta: VentaListado; error: string; puedeCrear: boolean; onClose: () => void; onConsultar: () => void; onReintentar: () => void }) => <div role="dialog" aria-label="Estado del comprobante">{venta.codigoComprobante}<p role="alert">{error}</p><button onClick={onConsultar}>Actualizar estado</button>{puedeCrear && <button onClick={onReintentar}>Reintentar emisión</button>}<button onClick={onClose}>Cerrar estado</button></div> }));
vi.mock("./dialogo-anulacion", () => ({ DialogoAnulacion: ({ documento, motivo, error, confirmado, onClose, onMotivo, onConfirmar, onSubmit }: { documento: DocumentoAnulacion; motivo: string; error: string; confirmado: boolean; onClose: () => void; onMotivo: (value: string) => void; onConfirmar: (value: boolean) => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) => <div role="dialog" aria-label="Anular documento"><p>{documento.ingresoId}</p><p role="alert">{error}</p><input aria-label="Motivo de anulación" value={motivo} onChange={(event) => onMotivo(event.target.value)} /><label><input type="checkbox" checked={confirmado} onChange={(event) => onConfirmar(event.target.checked)} />Confirmar entrega no realizada</label><form onSubmit={onSubmit}><button type="submit">{documento.pendiente ? "Consultar anulación" : "Enviar anulación"}</button></form><button onClick={onClose}>Cerrar anulación</button></div> }));
vi.mock("./aplicar-garantia-venta-dialog", () => ({ AplicarGarantiaVentaDialog: ({ venta, onClose, onApplied }: { venta: VentaListado; onClose: () => void; onApplied: () => void }) => <div role="dialog" aria-label="Aplicar garantía">{venta.codigoComprobante}<button onClick={onApplied}>Confirmar garantía</button><button onClick={onClose}>Cerrar garantía</button></div> }));
vi.mock("./editor-nota-venta", () => ({ EditorNotaVenta: ({ ingresoId, onCerrar, onGuardada }: { ingresoId: string; onCerrar: () => void; onGuardada: (mensaje: string) => void }) => <div role="region" aria-label="Editor de nota">{ingresoId}<button onClick={() => onGuardada("Nota guardada")}>Guardar nota editada</button><button onClick={onCerrar}>Cerrar editor</button></div> }));

const venta: VentaListado = {
  id: "ingreso-1", codigoVenta: "V-1", codigoComprobante: "B001-000001", fecha: "2026-11-27",
  tipoComprobante: "BOLETA", clienteNombre: "Ana", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO",
  condicionPago: "CONTADO", subtotal: "100", igv: "18", total: "118", estado: "EMITIDO",
  estadoProveedor: "ACEPTADO_SUNAT", estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: null,
  enlacePdf: null, enlaceXml: null, enlaceCdr: null,
};

function pagina(items: VentaListado[] = [venta]) {
  return { items, pagina: 1, porPagina: 10, total: items.length, totalPaginas: 1 };
}

const renderPagina = (props: Partial<Parameters<typeof VentasPage>[0]> = {}) => render(
  <AccionPrincipalProvider><AlertasProvider><VentasPage tipoVenta="REPUESTOS" puedeCrear {...props} /></AlertasProvider></AccionPrincipalProvider>,
);

describe("historial de ventas", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
  });

  it("consulta y filtra el historial, y abre el flujo de una nota de crédito", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockResolvedValue({ id: "ingreso-1", codigo: "B001-000001", tipoComprobante: "BOLETA", fecha: "2026-11-27", clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [] });
    renderPagina({ puedeEmitirNotas: true });

    expect(await screen.findByText("B001-000001")).toBeTruthy();
    expect(mocks.listarVentas).toHaveBeenCalledWith("REPUESTOS", 1, 10, "", "", "", "TODAS", false);
    await user.type(screen.getByRole("searchbox", { name: "Buscar ventas" }), "Ana");
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenLastCalledWith("REPUESTOS", 1, 10, "Ana", "", "", "TODAS", false), { timeout: 1000 });
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "BOLETA");
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenLastCalledWith("REPUESTOS", 1, 10, "Ana", "BOLETA", "", "TODAS", false));

    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    expect(await screen.findByRole("region", { name: "Formulario de nota" })).toBeTruthy();
    await waitFor(() => {
      expect(mocks.listarNotas).toHaveBeenCalledWith("ingreso-1");
      expect(mocks.fuenteNota).toHaveBeenCalledWith("ingreso-1");
    });
  });

  it("rechaza importes cero y solicita la cuenta antes de emitir una nota", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockResolvedValue({ id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha, clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [] });
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    await waitFor(() => expect(mocks.fuenteNota).toHaveBeenCalled());
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe no positivo" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(within(formulario).getByRole("alert").textContent).toContain("Ingresa el importe de al menos una línea");
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(within(formulario).getByRole("alert").textContent).toContain("Selecciona la cuenta de donde saldrá la devolución");
  });

  it("no prepara la impresión si se envía la nota mientras la fuente aún carga", async () => {
    const user = userEvent.setup();
    let resolverFuente!: (fuente: FuenteNota) => void;
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockReturnValueOnce(new Promise((resolve) => { resolverFuente = resolve; }));
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    fireEvent.submit(formulario.querySelector("form")!);
    expect(mocks.preparar).not.toHaveBeenCalled();
    await user.click(within(formulario).getByRole("button", { name: "Cancelar nota" }));
    resolverFuente({ id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha, clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [] });
  });

  it.each([
    [new ErrorApi("Sin permiso", 403), "Tu usuario no tiene permiso para consultar las ventas."],
    [new Error("API no disponible"), "API no disponible"],
  ])("muestra el error de carga correspondiente", async (problema, mensaje) => {
    mocks.listarVentas.mockRejectedValue(problema);
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(screen.getByTestId("mensaje-error").textContent).toBe(mensaje));
  });

  it("redirige a iniciar sesión cuando la API devuelve 401", async () => {
    mocks.listarVentas.mockRejectedValue(new ErrorApi("Sesión vencida", 401));
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true }));
  });
  it("muestra el mensaje específico cuando el usuario no tiene permiso para consultar ventas", async () => {
    mocks.listarVentas.mockRejectedValue(new ErrorApi("Sin permiso", 403));
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(screen.getByTestId("mensaje-error").textContent).toBe("Tu usuario no tiene permiso para consultar las ventas."));
  });

  it("resume una o varias ventas pendientes de confirmación de SUNAT", async () => {
    const unaPendiente = { ...venta, estado: "ANULACION_PENDIENTE", estadoProveedor: "ANULACION_PENDIENTE" } as VentaListado;
    const dosPendientes = { ...unaPendiente, id: "ingreso-2", codigoComprobante: "B001-000002" };
    mocks.listarVentas.mockResolvedValueOnce(pagina([unaPendiente]));
    const vista = renderPagina({ puedeCrear: false });
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("1 documento pendiente de confirmación"));

    mocks.listarVentas.mockResolvedValueOnce(pagina([unaPendiente, dosPendientes]));
    vista.rerender(<AccionPrincipalProvider><AlertasProvider><VentasPage tipoVenta="MOTOTAXIS" puedeCrear={false} /></AlertasProvider></AccionPrincipalProvider>);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 documentos pendientes de confirmación"));
  });

  it("emite una nota tras validar importe y cuenta, y vuelve a consultar la fuente", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([] as NotaRelacionada[]);
    mocks.fuenteNota.mockResolvedValue({ id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha, clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [{ detalleId: "detalle-1", descripcion: "Filtro", cantidad: "1", precioUnitario: "100", subtotal: "100" }] } as unknown as FuenteNota);
    mocks.emitirNota.mockResolvedValue({ id: "nota-1", codigoComprobante: "NC01-000001", estado: "PENDIENTE" });
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(within(formulario).getByRole("alert").textContent).toMatch(/importe de al menos una línea/);
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(within(formulario).getByRole("alert").textContent).toMatch(/Selecciona la cuenta/);
    await user.click(within(formulario).getByRole("button", { name: "Elegir cuenta" }));
    await user.click(within(formulario).getByRole("button", { name: "Agregar observación" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    await waitFor(() => expect(mocks.emitirNota).toHaveBeenCalledWith("ingreso-1", { tipo: "NOTA_CREDITO", motivo: "DESCUENTO", lineas: [{ detalleId: "detalle-1", monto: "25" }], cuentaFinancieraId: "cuenta-1", medioPago: "EFECTIVO", observacion: "Ajuste de prueba" }));
    expect(await within(formulario).findByText("NC01-000001")).toBeTruthy();
    await waitFor(() => expect(mocks.fuenteNota).toHaveBeenCalledTimes(2));
  });

  it("consulta el estado de SUNAT y deja visible el error de red", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "ACEPTADO_SUNAT" });
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText(/fue aceptado por SUNAT/)).toBeTruthy();
    expect(mocks.consultarEstado).toHaveBeenCalledWith("ingreso-1");
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarEstado.mockRejectedValueOnce(new Error("NubeFact no disponible"));
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText("NubeFact no disponible")).toBeTruthy();
  });

  it("cierra el diálogo y confirma cuando la consulta encuentra una aceptación de SUNAT", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "ACEPTADO_SUNAT" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText(/confirmó que B001-000001 fue aceptado por SUNAT/)).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Estado del comprobante" })).toBeNull();
  });

  it("conserva una venta que sigue pendiente cuando NubeFact reporta un error", async () => {
    const user = userEvent.setup();
    const pendiente = { ...venta, estadoProveedor: "PENDIENTE_CONFIRMACION" } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([pendiente]));
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "ERROR_NUBEFACT", detalleProveedor: "NubeFact no confirmó el documento" });
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText("NubeFact no confirmó el documento")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Estado del comprobante" })).toBeTruthy();
  });

  it("usa un mensaje de respaldo cuando el estado sigue pendiente sin detalle del proveedor", async () => {
    const user = userEvent.setup();
    const pendienteSinDetalle = { ...venta, estadoProveedor: "EN_PROCESO", detalleProveedor: null } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([pendienteSinDetalle]));
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "ERROR_EMISION" });
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText("NubeFact no pudo confirmar el estado del comprobante.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Estado del comprobante" })).toBeTruthy();
  });

  it("informa cuando la consulta no confirma un estado final", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "EN_PROCESO" });
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText(/El estado previo se conserva/)).toBeTruthy();
  });

  it("conserva el diálogo si SUNAT devuelve un estado pendiente sin error", async () => {
    const user = userEvent.setup();
    const pendiente = { ...venta, estadoProveedor: "PENDIENTE_CONFIRMACION", detalleProveedor: null } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([pendiente]));
    mocks.consultarEstado.mockResolvedValue({ estadoProveedor: "PENDIENTE_CONFIRMACION", detalleProveedor: null });
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    const dialogo = screen.getByRole("dialog", { name: "Estado del comprobante" });
    await user.click(within(dialogo).getByRole("button", { name: "Actualizar estado" }));
    await waitFor(() => expect(mocks.consultarEstado).toHaveBeenCalledWith("ingreso-1"));
    expect(screen.getByRole("dialog", { name: "Estado del comprobante" })).toBeTruthy();
    expect(within(screen.getByRole("dialog", { name: "Estado del comprobante" })).getByRole("alert").textContent).toBe("");
  });

  it("reintenta la emisión y comunica que sigue pendiente de confirmación", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.reintentarEmision.mockResolvedValue({ estado: "PENDIENTE" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    await waitFor(() => expect(mocks.reintentarEmision).toHaveBeenCalledWith("ingreso-1"));
    expect(await screen.findByText(/quedó pendiente de confirmación/)).toBeTruthy();
  });

  it("confirma un reintento que devuelve un comprobante aceptado", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.reintentarEmision.mockResolvedValue({ estado: "EMITIDO", codigo: "B001-000002" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText(/nuevo comprobante B001-000002 fue aceptado por SUNAT/)).toBeTruthy();
  });

  it("muestra el rechazo actualizado y el error si falla un reintento", async () => {
    const user = userEvent.setup();
    const rechazada = { ...venta, estadoProveedor: "RECHAZADO_SUNAT", detalleProveedor: "Observación SUNAT" } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([rechazada]));
    mocks.reintentarEmision.mockResolvedValue({ estado: "EMITIDO", codigo: "B001-000002" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText("Observación SUNAT")).toBeTruthy();
    expect(mocks.reintentarEmision).toHaveBeenCalledWith("ingreso-1");
    await user.click(screen.getByRole("button", { name: "Cerrar estado" }));
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.reintentarEmision.mockRejectedValueOnce("error sin detalle");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText("No se pudo reintentar la emisión.")).toBeTruthy();
  });

  it("mantiene el mensaje del reintento cuando la fila actualizada no trae detalle", async () => {
    const user = userEvent.setup();
    const rechazadaSinDetalle = { ...venta, estadoProveedor: "RECHAZADO_SUNAT", detalleProveedor: null } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([rechazadaSinDetalle]));
    mocks.reintentarEmision.mockResolvedValue({ estado: "ERROR", mensaje: "SUNAT rechazó el comprobante por inconsistencia." });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText("SUNAT rechazó el comprobante por inconsistencia.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Estado del comprobante" })).toBeTruthy();
  });

  it("usa el mensaje de rechazo predeterminado cuando el reintento no devuelve detalle", async () => {
    const user = userEvent.setup();
    const rechazadaSinDetalle = { ...venta, estadoProveedor: "RECHAZADO_SUNAT", detalleProveedor: null } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina()).mockResolvedValueOnce(pagina([rechazadaSinDetalle]));
    mocks.reintentarEmision.mockResolvedValue({ estado: "ERROR" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText("SUNAT volvió a rechazar el comprobante. Revisa el motivo antes de otro intento.")).toBeTruthy();
  });

  it("anula una venta con motivo y confirmación de entrega no realizada", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.anularIngreso.mockResolvedValue({ estado: "ANULADO" });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Anular venta" }));
    const dialogo = screen.getByRole("dialog", { name: "Anular documento" });
    await user.type(within(dialogo).getByRole("textbox", { name: "Motivo de anulación" }), "Venta duplicada");
    await user.click(within(dialogo).getByRole("checkbox"));
    await user.click(within(dialogo).getByRole("button", { name: "Enviar anulación" }));
    await waitFor(() => expect(mocks.anularIngreso).toHaveBeenCalledWith("ingreso-1", "Venta duplicada", true));
    expect(await screen.findByText("La baja fue aceptada por SUNAT.")).toBeTruthy();
  });

  it("anula una nota de crédito y consulta luego una comunicación pendiente", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.anularNota.mockResolvedValue({ estado: "ANULACION_PENDIENTE", mensaje: "SUNAT aún no responde" });
    mocks.consultarAnulacionNota.mockResolvedValue({ estado: "ANULADO" });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Anular nota" }));
    let dialogo = screen.getByRole("dialog", { name: "Anular documento" });
    await user.type(within(dialogo).getByRole("textbox", { name: "Motivo de anulación" }), "Ajuste incorrecto");
    await user.click(within(dialogo).getByRole("button", { name: "Enviar anulación" }));
    expect(await screen.findByText("SUNAT aún no responde")).toBeTruthy();
    expect(mocks.anularNota).toHaveBeenCalledWith("ingreso-1", "nota-1", "Ajuste incorrecto", false);
    await user.click(within(dialogo).getByRole("button", { name: "Consultar anulación" }));
    expect(mocks.consultarAnulacionNota).toHaveBeenCalledWith("ingreso-1", "nota-1");
    expect(await screen.findByText("La baja fue aceptada por SUNAT.")).toBeTruthy();
  });

  it("anula una nota de venta interna sin consultar SUNAT", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.anularNotaVenta.mockResolvedValue({ estado: "ANULADO" });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Anular nota interna" }));
    const dialogo = screen.getByRole("dialog", { name: "Anular documento" });
    await user.type(within(dialogo).getByRole("textbox", { name: "Motivo de anulación" }), "Duplicada");
    await user.click(within(dialogo).getByRole("button", { name: "Enviar anulación" }));
    expect(mocks.anularNotaVenta).toHaveBeenCalledWith("ingreso-1", "Duplicada");
    expect(mocks.anularNota).not.toHaveBeenCalled();
  });

  it("explica el rechazo de NubeFact al solicitar una baja", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.anularIngreso.mockResolvedValue({ estado: "RECHAZADO", detalle: null });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Anular venta" }));
    const dialogo = screen.getByRole("dialog", { name: "Anular documento" });
    await user.click(within(dialogo).getByRole("button", { name: "Enviar anulación" }));
    expect(await within(dialogo).findByText("NubeFact rechazó la comunicación de baja.")).toBeTruthy();
  });

  it("aplica una garantía y guarda la edición de una nota de venta", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    renderPagina({ tipoVenta: "MOTOTAXIS", puedeAplicarGarantia: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Aplicar garantía" }));
    await user.click(withinDialog("Aplicar garantía", "Confirmar garantía"));
    expect(await screen.findByText(/Garantía aplicada a B001-000001/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar nota" }));
    const editor = screen.getByRole("region", { name: "Editor de nota" });
    expect(within(editor).getByText("ingreso-1")).toBeTruthy();
    await user.click(within(editor).getByRole("button", { name: "Guardar nota editada" }));
    expect(await screen.findByText("Nota guardada")).toBeTruthy();
  });

  it("maneja el error al cargar la fuente de nota y permite recargarla", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockRejectedValueOnce("fallo sin detalle").mockResolvedValue({
      id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha,
      clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [],
    });
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    expect(await within(formulario).findByText("No se pudo cargar el comprobante y sus notas.")).toBeTruthy();
    await user.click(within(formulario).getByRole("button", { name: "Recargar fuente" }));
    await waitFor(() => expect(mocks.fuenteNota).toHaveBeenCalledTimes(2));
  });

  it("comunica el fallo de preparación de impresión y no emite la nota", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockResolvedValue({
      id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha,
      clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [],
    });
    mocks.preparar.mockRejectedValueOnce(new Error("Impresora ocupada"));
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe" }));
    await user.click(within(formulario).getByRole("button", { name: "Elegir cuenta" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(await within(formulario).findByText(/Impresora ocupada/)).toBeTruthy();
    expect(mocks.emitirNota).not.toHaveBeenCalled();
  });

  it("permite iniciar una nota de débito y conserva el error no estándar de emisión", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockResolvedValue({
      id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha,
      clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN",
      lineas: [{ detalleId: "detalle-1", descripcion: "Filtro", cantidad: "1", precioUnitario: "100", subtotal: "100" }],
    } as unknown as FuenteNota);
    mocks.emitirNota.mockRejectedValueOnce("fallo remoto");
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota de débito" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe" }));
    await user.click(within(formulario).getByRole("button", { name: "Elegir cuenta" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(await within(formulario).findByText("No se pudo emitir la nota.")).toBeTruthy();
    expect(mocks.emitirNota).toHaveBeenCalledWith("ingreso-1", expect.objectContaining({ tipo: "NOTA_DEBITO" }));
  });
  it("cancela el inicio de una nota y navega al alta de mototaxis", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    renderPagina({ tipoVenta: "MOTOTAXIS", puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Cancelar inicio"));
    expect(screen.queryByRole("dialog", { name: "Confirmar nota" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Formulario de nota" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear venta de mototaxi" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/ingresos/nuevo/mototaxis");
  });

  it("imprime una nota emitida y comunica un fallo no estándar al anular", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockResolvedValue({
      id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha,
      clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN",
      lineas: [{ detalleId: "detalle-1", descripcion: "Filtro", cantidad: "1", precioUnitario: "100", subtotal: "100" }],
    } as unknown as FuenteNota);
    mocks.emitirNota.mockResolvedValue({ id: "nota-emitida", codigoComprobante: "NC01-000009", estado: "EMITIDO" });
    renderPagina({ puedeEmitirNotas: true, puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    const formulario = await screen.findByRole("region", { name: "Formulario de nota" });
    await user.click(within(formulario).getByRole("button", { name: "Agregar importe" }));
    await user.click(within(formulario).getByRole("button", { name: "Elegir cuenta" }));
    await user.click(within(formulario).getByRole("button", { name: "Emitir nota" }));
    expect(await within(formulario).findByText("NC01-000009")).toBeTruthy();
    await waitFor(() => expect(mocks.imprimir).toHaveBeenCalled());

    await user.click(within(formulario).getByRole("button", { name: "Cancelar nota" }));
    await user.click(screen.getByRole("button", { name: "Anular nota" }));
    const dialogo = screen.getByRole("dialog", { name: "Anular documento" });
    await user.type(within(dialogo).getByRole("textbox", { name: /Motivo de anulaci.n/ }), "Error de registro");
    mocks.anularNota.mockRejectedValueOnce("sin detalle");
    await user.click(within(dialogo).getByRole("button", { name: /Enviar anulaci.n/ }));
    expect(await within(dialogo).findByText("No se pudo comunicar la baja del documento.")).toBeTruthy();
  });

  it("ignora el resultado de una consulta anterior cuando cambia el filtro", async () => {
    const user = userEvent.setup();
    let resolverInicial: ((resultado: ReturnType<typeof pagina>) => void) | undefined;
    const ventaFiltrada = { ...venta, codigoComprobante: "F001-000010" };
    mocks.listarVentas.mockImplementationOnce(() => new Promise((resolve) => { resolverInicial = resolve; }))
      .mockResolvedValueOnce(pagina([ventaFiltrada]));
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole("searchbox", { name: "Buscar ventas" }), "Ana");
    resolverInicial?.(pagina());
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("F001-000010")).toBeTruthy();
    expect(screen.queryByText("B001-000001")).toBeNull();
  });

  it("usa mensajes de respaldo para fallos que no son instancias de Error", async () => {
    mocks.listarVentas.mockRejectedValue("fallo de transporte");
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(screen.getByTestId("mensaje-error").textContent).toBe("No se pudo cargar el listado de ventas."));
  });

  it("muestra el error genérico si falla la consulta de estado con un valor no estándar", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarEstado.mockRejectedValue("fallo de transporte");
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Actualizar estado"));
    expect(await screen.findByText("No se pudo consultar el comprobante en NubeFact.")).toBeTruthy();
  });

  it("muestra el mensaje de respaldo cuando el reintento no queda aceptado ni pendiente", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.reintentarEmision.mockResolvedValue({ estado: "RECHAZADO" });
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(withinDialog("Estado del comprobante", "Reintentar emisión"));
    expect(await screen.findByText(/La emisión no se confirmó/)).toBeTruthy();
  });
});

describe("respuestas tardías del historial de ventas", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
  });

  it("ignora un fallo de una búsqueda anterior después de cambiar el filtro", async () => {
    const user = userEvent.setup();
    let rechazarAnterior: ((error: Error) => void) | undefined;
    mocks.listarVentas.mockImplementationOnce(() => new Promise((_resolve, reject) => { rechazarAnterior = reject; }))
      .mockResolvedValueOnce(pagina([{ ...venta, codigoComprobante: "F001-000010" }]));
    renderPagina({ puedeCrear: false });
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole("searchbox", { name: "Buscar ventas" }), "Ana");
    rechazarAnterior?.(new Error("respuesta antigua"));
    expect(await screen.findByText("F001-000010")).toBeTruthy();
    expect(screen.queryByText("respuesta antigua")).toBeNull();
  });

  it("ignora el rechazo de la fuente de nota cuando se cierra su formulario", async () => {
    const user = userEvent.setup();
    let rechazarFuente: ((error: Error) => void) | undefined;
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockImplementationOnce(() => new Promise((_resolve, reject) => { rechazarFuente = reject; }));
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    expect(await screen.findByRole("region", { name: "Formulario de nota" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar nota" }));
    rechazarFuente?.(new Error("fuente cerrada"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Formulario de nota" })).toBeNull());
    expect(screen.queryByText("fuente cerrada")).toBeNull();
  });

  it("muestra el mensaje de una excepción al cargar una fuente de nota", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockRejectedValueOnce(new Error("No se pudo consultar la venta"));
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    expect(await screen.findByText("No se pudo consultar la venta")).toBeTruthy();
  });

  it("ignora la fuente resuelta después de cerrar el formulario de nota", async () => {
    const user = userEvent.setup();
    let resolverFuente: ((fuente: FuenteNota) => void) | undefined;
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.listarNotas.mockResolvedValue([]);
    mocks.fuenteNota.mockImplementationOnce(() => new Promise((resolve) => { resolverFuente = resolve; }));
    renderPagina({ puedeEmitirNotas: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Iniciar nota" }));
    await user.click(withinDialog("Confirmar nota", "Continuar"));
    await screen.findByRole("region", { name: "Formulario de nota" });
    await user.click(screen.getByRole("button", { name: "Cancelar nota" }));
    resolverFuente?.({
      id: "ingreso-1", codigo: venta.codigoComprobante, tipoComprobante: "BOLETA", fecha: venta.fecha,
      clienteNombre: "Ana", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [],
    });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Formulario de nota" })).toBeNull());
    expect(screen.queryByText("No se pudo consultar la venta")).toBeNull();
  });

  it("aplica la actualización en segundo plano cuando vuelve a ser visible la pestaña", async () => {
    const pendiente = { ...venta, estadoProveedor: "PENDIENTE_CONFIRMACION" } as VentaListado;
    mocks.listarVentas.mockResolvedValueOnce(pagina([pendiente])).mockResolvedValueOnce(pagina());
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("documento pendiente"));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
  });

  it("limpia los mensajes de reintento y permite cerrar el diálogo de anulación", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.reintentarEmision.mockResolvedValue({ estado: "PENDIENTE" });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar comprobante" }));
    await user.click(within(screen.getByRole("dialog", { name: "Estado del comprobante" })).getByRole("button", { name: /Reintentar emisi/ }));
    expect(await screen.findByText(/qued.*pendiente de confirmaci/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText(/qued.*pendiente de confirmaci/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Anular venta" }));
    await user.click(screen.getByRole("button", { name: /Cerrar anulaci/ }));
    expect(screen.queryByRole("dialog", { name: "Anular documento" })).toBeNull();
    expect(mocks.anularIngreso).not.toHaveBeenCalled();
  });

  it("actualiza el tamaño remoto de la tabla al pasar a móvil", async () => {
    const anchoOriginal = Object.getOwnPropertyDescriptor(window, "innerWidth");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    mocks.listarVentas.mockResolvedValue(pagina());
    renderPagina({ puedeCrear: false });
    await screen.findByText("B001-000001");
    window.dispatchEvent(new Event("resize"));
    await waitFor(() => expect(mocks.listarVentas).toHaveBeenLastCalledWith("REPUESTOS", 1, 8, "", "", "", "TODAS", false));
    if (anchoOriginal) Object.defineProperty(window, "innerWidth", anchoOriginal);
  });

  it("cierra el editor y limpia el aviso después de guardar la nota", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    renderPagina();
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Editar nota" }));
    await user.click(screen.getByRole("button", { name: "Cerrar editor" }));
    expect(await screen.findByText("B001-000001")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar nota" }));
    await user.click(screen.getByRole("button", { name: "Guardar nota editada" }));
    expect(await screen.findByText("Nota guardada")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText("Nota guardada")).toBeNull();
  });

  it("limpia el aviso y cierra el diálogo de garantía", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    renderPagina({ tipoVenta: "MOTOTAXIS", puedeAplicarGarantia: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Aplicar garantía" }));
    await user.click(screen.getByRole("button", { name: "Confirmar garantía" }));
    expect(await screen.findByText("Garantía aplicada a B001-000001.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    await user.click(screen.getByRole("button", { name: "Cerrar garantía" }));
    expect(screen.queryByRole("dialog", { name: "Aplicar garantía" })).toBeNull();
    expect(screen.queryByText("Garantía aplicada a B001-000001.")).toBeNull();
  });
  it("checks pending external cancellations and reports pending and rejected responses", async () => {
    const user = userEvent.setup();
    mocks.listarVentas.mockResolvedValue(pagina());
    mocks.consultarAnulacionIngreso
      .mockResolvedValueOnce({ estado: "ANULACION_PENDIENTE", mensaje: null })
      .mockResolvedValueOnce({ estado: "RECHAZADO", detalle: "Provider rejected cancellation" });
    renderPagina({ puedeAnular: true });
    await screen.findByText("B001-000001");
    await user.click(screen.getByRole("button", { name: "Consultar baja pendiente" }));
    const dialog = screen.getByRole("dialog", { name: "Anular documento" });
    await user.click(within(dialog).getByRole("button", { name: /Consultar anulaci.n/ }));
    expect(await within(dialog).findByText(/sigue pendiente de respuesta/)).toBeTruthy();
    expect(mocks.consultarAnulacionIngreso).toHaveBeenCalledWith("ingreso-1");
    await user.click(within(dialog).getByRole("button", { name: /Consultar anulaci.n/ }));
    expect(await within(dialog).findByText("Provider rejected cancellation")).toBeTruthy();
  });
});

function withinDialog(label: string, button: string) {
  const dialog = screen.getByRole("dialog", { name: label });
  return within(dialog).getByRole("button", { name: button });
}
