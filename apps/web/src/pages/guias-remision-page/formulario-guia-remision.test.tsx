import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FormularioGuiaRemision } from "./formulario-guia-remision";

const mocks = vi.hoisted(() => ({ numeraciones: vi.fn(), emitir: vi.fn(), preparar: vi.fn(), imprimir: vi.fn(), alertasError: vi.fn(), alertasExito: vi.fn(), omitirDatos: false, cliente: "Ana Pérez" }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { numeraciones: mocks.numeraciones, emitirGuia: mocks.emitir } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p>, useAlertas: () => ({ error: mocks.alertasError, exito: mocks.alertasExito, mostrar: vi.fn() }) }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_form: unknown, _cancel: () => void, _nombre: string) => ({ solicitarCancelacion: vi.fn(), dialogo: null }) }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("../../impresion/use-impresion", () => ({ mensajeErrorImpresion: (e: unknown) => e instanceof Error ? e.message : "Error de impresión" }));
vi.mock("./documento-guia", () => ({ documentoDeGuia: (guia: unknown) => guia }));
vi.mock("./comprobante-guia", () => ({ ComprobanteGuia: ({ alCambiar }: { alCambiar: (documento: unknown) => void }) => <button type="button" onClick={() => alCambiar({ id: "doc-1", codigo: "B001-7", tipoComprobante: "BOLETA", clienteNombreCompleto: mocks.cliente, detalles: [{ id: "d1" }] })}>Elegir documento</button> }));
vi.mock("./campos-guia", () => ({ SeccionGuia: ({ titulo, children }: { titulo: string; children: ReactNode }) => <section><h2>{titulo}</h2>{children}</section> }));
vi.mock("./bienes-guia", () => ({ BienesGuia: ({ alCambiarCantidad }: { alCambiarCantidad: (id: string, cantidad: string | null) => void }) => <><button type="button" onClick={() => alCambiarCantidad("d1", "1")}>Añadir bien</button><button type="button" onClick={() => alCambiarCantidad("d1", null)}>Quitar bien</button></> }));
vi.mock("./ruta-guia", () => ({ RutaGuia: () => mocks.omitirDatos ? null : <><select aria-label="Distrito de partida"><option value="150101">Lima</option></select><select aria-label="Distrito de llegada"><option value="150102">Ancón</option></select></> }));
vi.mock("./transporte-guia", () => ({ DatosTrasladoGuia: () => mocks.omitirDatos ? null : <><select name="motivoTraslado"><option value="01">Venta</option></select><input name="pesoBrutoTotal" value="1" readOnly /><input name="numeroBultos" value="1" readOnly /></>, TransporteGuia: () => mocks.omitirDatos ? null : <><select name="tipoTransporte" defaultValue="01"><option value="01">Público</option><option value="02">Privado</option></select><select name="transportistaId" defaultValue=""><option value="">Seleccione</option><option value="t1">Transporte Uno</option></select><select name="conductorId" defaultValue="c1"><option value="c1">Chofer Uno</option></select><input name="placa" defaultValue="ABC123" /></> }));

const numeraciones = { GUIA_REMITENTE: { codigo: "T001-99" } };
function fijarViewport(ancho: number, alto: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: ancho });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: alto });
}

describe("formulario-guia-remision", () => {
  beforeEach(() => {
    fijarViewport(1366, 768);
    vi.clearAllMocks();
    mocks.omitirDatos = false;
    mocks.cliente = "Ana Pérez";
    mocks.numeraciones.mockResolvedValue(numeraciones);
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
    mocks.emitir.mockResolvedValue({ id: "g1", tipo: "REMITENTE", codigo: "T001-99", estado: "PENDIENTE_SUNAT", mensaje: "En cola" });
  });

  it("habilita la emisión tras elegir origen y bienes, notifica resultado pendiente y devuelve al listado", async () => {
    const user = userEvent.setup();
    const alEmitir = vi.fn();
    const alCancelar = vi.fn();
    const { container } = render(<FormularioGuiaRemision alCancelar={alCancelar} alEmitir={alEmitir} />);
    expect(await screen.findByText("T001-99")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Imprimir guía" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    await user.selectOptions(container.querySelector('select[name="transportistaId"]')!, "t1");
    expect(screen.getByLabelText("Resumen de la guía").querySelector('[aria-live="polite"]')?.textContent).toBe("1");
    await user.click(screen.getByRole("button", { name: "Imprimir guía" }));
    await waitFor(() => expect(mocks.emitir).toHaveBeenCalledWith(expect.objectContaining({ tipo: "REMITENTE", ingresoId: "doc-1", items: [{ detalleId: "d1", cantidad: "1" }] })));
    expect(alEmitir).toHaveBeenCalledWith(expect.objectContaining({ estado: "PENDIENTE_SUNAT" }));
    expect(mocks.imprimir).not.toHaveBeenCalled();
    expect(await screen.findByRole("status")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(alCancelar).toHaveBeenCalledOnce();
  });

  it("muestra la confirmación aceptada por SUNAT", async () => {
    const user = userEvent.setup();
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    const form = container.querySelector("form")!;
    await user.selectOptions(form.querySelector('select[name="tipoTransporte"]')!, "01");
    const transportista = form.querySelector('select[name="transportistaId"]')!;
    await user.selectOptions(transportista, "t1");
    mocks.emitir.mockResolvedValueOnce({ id: "g1", tipo: "REMITENTE", codigo: "T001-99", estado: "EMITIDO", mensaje: "Aceptada" });
    await user.click(screen.getByRole("button", { name: "Imprimir guía" }));
    await waitFor(() => expect(mocks.emitir).toHaveBeenCalledOnce());
    expect(await screen.findByText("Guía T001-99 aceptada por SUNAT")).toBeTruthy();
  });

  it("muestra error de serie y error no estándar de emisión", async () => {
    mocks.numeraciones.mockRejectedValueOnce(new Error("Serie sin permiso"));
    mocks.preparar.mockRejectedValueOnce("sin impresora");
    render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo consultar la serie");
    expect((screen.getByRole("button", { name: "Imprimir guía" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("en celular separa datos y resumen, y emite sin imprimir", async () => {
    fijarViewport(390, 800);
    const user = userEvent.setup();
    mocks.emitir.mockResolvedValueOnce({ id: "g1", tipo: "REMITENTE", codigo: "T001-99", estado: "EMITIDO", mensaje: "Aceptada" });
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    expect(screen.queryByLabelText("Resumen de la guía")).toBeNull();
    expect((screen.getByRole("button", { name: "Continuar al resumen" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    await user.selectOptions(container.querySelector('select[name="transportistaId"]')!, "t1");
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.getByLabelText("Resumen de la guía")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a los datos" }));
    expect(screen.queryByLabelText("Resumen de la guía")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await user.click(screen.getByRole("button", { name: "Emitir guía" }));
    await waitFor(() => expect(mocks.emitir).toHaveBeenCalledWith(expect.objectContaining({ transportistaId: "t1", items: [{ detalleId: "d1", cantidad: "1" }] })));
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.imprimir).not.toHaveBeenCalled();
    expect(mocks.alertasExito).toHaveBeenCalledWith("Guía T001-99 emitida. Puedes imprimirla desde el listado.");
    expect(screen.queryByRole("button", { name: /Reimprimir/ })).toBeNull();
  });
});

describe("formulario de guías: requisitos de traslado e impresión", () => {
  beforeEach(() => {
    fijarViewport(1366, 768);
    vi.resetAllMocks();
    mocks.omitirDatos = false;
    mocks.cliente = "Ana Pérez";
    mocks.numeraciones.mockResolvedValue(numeraciones);
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
    mocks.emitir.mockResolvedValue({ id: "g1", tipo: "REMITENTE", codigo: "T001-99", estado: "PENDIENTE_SUNAT", mensaje: "En cola" });
  });

  it("shows missing guide series and removes a selected line", async () => {
    const user = userEvent.setup();
    mocks.numeraciones.mockResolvedValueOnce({ GUIA_REMITENTE: { codigo: null } });
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Configura una serie activa");
    expect(await screen.findByText("Serie sin configurar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    const emitir = screen.getByRole("button", { name: "Imprimir guía" }) as HTMLButtonElement;
    expect(emitir.disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Quitar bien" }));
    expect(screen.getByLabelText("Resumen de la guía").querySelector('[aria-live="polite"]')?.textContent).toBe("0");
    expect(emitir.disabled).toBe(true);
    expect(container.querySelector("form")?.getAttribute("aria-busy")).toBe("false");
  });

  it.each([
    [new Error("NubeFact no responde"), "NubeFact no responde"],
    ["fallo del proveedor", "No se pudo enviar la guía a NubeFact."],
  ])("explains emission failures", async (problem, message) => {
    const user = userEvent.setup();
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    await user.selectOptions(container.querySelector('select[name="transportistaId"]')!, "t1");
    mocks.emitir.mockRejectedValueOnce(problem);
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(mocks.alertasError).toHaveBeenCalledWith(message));
    expect((screen.getByRole("button", { name: "Imprimir guía" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("pide transportista en público y conductor en privado", async () => {
    const user = userEvent.setup();
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    await user.click(screen.getByRole("button", { name: /Elegir documento/ }));
    await user.click(screen.getByRole("button", { name: /A.*adir bien/ }));
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.alertasError).toHaveBeenCalledWith(expect.stringContaining("transportista")));
    expect(mocks.emitir).not.toHaveBeenCalled();

    await user.selectOptions(form.querySelector('select[name="tipoTransporte"]')!, "02");
    fireEvent.change(form.querySelector('select[name="conductorId"]')!, { target: { value: "" } });
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.alertasError).toHaveBeenLastCalledWith(expect.stringContaining("conductor")));
    expect(mocks.emitir).not.toHaveBeenCalled();
  });

  it("completa valores opcionales del resumen cuando faltan datos", async () => {
    mocks.omitirDatos = true;
    mocks.cliente = "   ";
    const user = userEvent.setup();
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    expect(screen.getByLabelText("Resumen de la guía").textContent).toContain("Clientes varios");
    fireEvent.change(container.querySelector('textarea[name="observaciones"]')!, { target: { value: "con cambio" } });
    expect(screen.getByLabelText("Resumen de la guía").textContent).toContain("Pendiente");
    expect(screen.getByLabelText("Resumen de la guía").textContent).toContain("Público");
  });

  it("ignora la respuesta de serie si el formulario ya se desmontó", async () => {
    let resolver!: (value: typeof numeraciones) => void;
    mocks.numeraciones.mockReturnValueOnce(new Promise<typeof numeraciones>((resolve) => { resolver = resolve; }));
    const { unmount } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    unmount();
    resolver(numeraciones);
    await Promise.resolve();
  });

  it("ignora el error tardío de serie tras desmontar el formulario", async () => {
    let rechazar!: (problema: Error) => void;
    mocks.numeraciones.mockReturnValueOnce(new Promise<typeof numeraciones>((_resolve, reject) => { rechazar = reject; }));
    const { unmount } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    unmount();
    rechazar(new Error("red cerrada"));
    await Promise.resolve();
  });

  it("ignora un submit inválido y usa los mensajes pendientes predeterminados", async () => {
    const user = userEvent.setup();
    const { container } = render(<FormularioGuiaRemision alCancelar={vi.fn()} alEmitir={vi.fn()} />);
    await screen.findByText("T001-99");
    fireEvent.submit(container.querySelector("form")!);
    expect(mocks.preparar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Elegir documento" }));
    await user.click(screen.getByRole("button", { name: "Añadir bien" }));
    await user.selectOptions(container.querySelector('select[name="transportistaId"]')!, "t1");
    mocks.emitir.mockResolvedValueOnce({ id: "g2", tipo: "REMITENTE", codigo: "T001-100", estado: "PENDIENTE_SUNAT" });
    await user.click(screen.getByRole("button", { name: "Imprimir guía" }));
    expect(await screen.findByText("Falta la confirmación de SUNAT. Consúltala desde el listado para imprimirla.")).toBeTruthy();
  });
});
