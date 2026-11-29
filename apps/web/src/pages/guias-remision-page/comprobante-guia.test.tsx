import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentoGuia, DocumentoOrigenGuia } from "../../services/ingresos.service";
import { ComprobanteGuia } from "./comprobante-guia";

const mocks = vi.hoisted(() => ({ buscar: vi.fn(), obtener: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { buscarDocumentosParaGuia: mocks.buscar, obtenerDocumentoParaGuia: mocks.obtener } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));

const origen: DocumentoOrigenGuia = { id: "doc-1", codigo: "F001-22", fecha: "2026-11-18T12:00:00Z", tipoComprobante: "FACTURA", estado: "EMITIDO", clienteNombre: "Ana Pérez", clienteNumeroDocumento: "12345678", total: "100.00" };
const documento: DocumentoGuia = { id: "doc-1", codigo: "F001-22", fecha: "2026-11-18T12:00:00Z", tipoComprobante: "FACTURA", clienteId: "c1", clienteNombreCompleto: "Ana Pérez", clienteTipoDocumento: "01", clienteNumeroDocumento: "12345678", clienteDireccion: "Av. Central 10", detalles: [{ id: "d1", tipo: "PRODUCTO", codigo: "P1", descripcion: "Filtro", unidad: "UND", cantidad: "2" }] };
const props = (actual: DocumentoGuia | null = null, cambiando = false) => ({ documento: actual, cambiando, alEditar: vi.fn(), alCambiar: vi.fn(), alCargar: vi.fn() });

describe("comprobante-guia", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.buscar.mockResolvedValue([origen]); mocks.obtener.mockResolvedValue(documento); });

  it("busca documentos recientes y carga origen y destinatario", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<ComprobanteGuia {...p} />);
    await user.click(await screen.findByRole("listitem"));
    await waitFor(() => expect(mocks.obtener).toHaveBeenCalledWith("doc-1"));
    expect(p.alCargar).toHaveBeenNthCalledWith(1, true);
    expect(p.alCargar).toHaveBeenLastCalledWith(false);
    expect(p.alCambiar).toHaveBeenCalledWith(documento);
    expect(p.alEditar).toHaveBeenCalledWith(false);
  });

  it("muestra errores de búsqueda y de carga del documento", async () => {
    const user = userEvent.setup();
    mocks.buscar.mockRejectedValueOnce(new Error("No se pudo buscar"));
    const p = props();
    render(<ComprobanteGuia {...p} />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo buscar");
    mocks.buscar.mockResolvedValueOnce([origen]);
    await user.type(screen.getByRole("searchbox", { name: "Buscar documento de venta" }), "F001");
    await user.click(await screen.findByRole("listitem"));
    expect(p.alCargar).toHaveBeenLastCalledWith(false);
    mocks.obtener.mockRejectedValueOnce(new Error("Documento cerrado"));
    await user.clear(screen.getByRole("searchbox", { name: "Buscar documento de venta" }));
    await user.click(await screen.findByRole("listitem"));
    expect((await screen.findByRole("alert")).textContent).toContain("Documento cerrado");
  });

  it("permite cambiar o conservar el origen seleccionado y normaliza destinatario vacío", async () => {
    const user = userEvent.setup();
    const p = props({ ...documento, clienteNombreCompleto: "  " }, true);
    render(<ComprobanteGuia {...p} />);
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByRole("note")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Conservar documento" }));
    expect(p.alEditar).toHaveBeenCalledWith(false);
  });

  it("valida consultas cortas, resultados vacíos y el límite de 30 recientes", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<ComprobanteGuia {...p} />);
    await screen.findByRole("listitem");
    mocks.buscar.mockResolvedValue([]);
    const campo = screen.getByRole("searchbox", { name: "Buscar documento de venta" });
    await user.type(campo, "x");
    expect(screen.getByText("Escribe al menos dos caracteres para buscar.")).toBeTruthy();
    const llamadasAntesDeConsultaCorta = mocks.buscar.mock.calls.length;
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    expect(mocks.buscar).toHaveBeenCalledTimes(llamadasAntesDeConsultaCorta);
    await user.clear(campo);
    await user.type(campo, "XY");
    await waitFor(() => expect(mocks.buscar).toHaveBeenLastCalledWith("XY", "", expect.any(AbortSignal)));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/No encontramos/));

    mocks.buscar.mockResolvedValue(Array.from({ length: 30 }, (_, index) => ({ ...origen, id: `doc-${index}`, clienteNombre: null })));
    await user.clear(campo);
    expect(await screen.findAllByRole("listitem")).toHaveLength(30);
    expect(screen.getByText(/Se muestran hasta 30 coincidencias/)).toBeTruthy();
    expect(screen.getAllByText(/Clientes varios/).length).toBeGreaterThan(0);
  });

  it("conserva el mismo documento sin cargarlo de nuevo y usa respaldos para errores no estándar", async () => {
    const user = userEvent.setup();
    mocks.buscar.mockRejectedValueOnce("fallo de búsqueda");
    const p = props(documento, true);
    render(<ComprobanteGuia {...p} />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo buscar el documento.");
    mocks.buscar.mockResolvedValueOnce([origen]);
    const campo = screen.getByRole("searchbox", { name: "Buscar documento de venta" });
    await user.type(campo, "FA");
    await user.click(await screen.findByRole("listitem"));
    expect(p.alEditar).toHaveBeenCalledWith(false);
    expect(p.alCargar).not.toHaveBeenCalled();
    expect(mocks.obtener).not.toHaveBeenCalled();
  });

  it("muestra las cargas reciente y de búsqueda, y evita enviar el formulario con Enter", async () => {
    let resolver!: (items: DocumentoOrigenGuia[]) => void;
    mocks.buscar.mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve; }));
    render(<ComprobanteGuia {...props()} />);
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledOnce());
    expect(screen.getByRole("status").textContent).toContain("Cargando documentos recientes");
    fireEvent.keyDown(screen.getByRole("searchbox", { name: "Buscar documento de venta" }), { key: "Enter" });
    expect(mocks.buscar).toHaveBeenCalledOnce();
    resolver([]);
    expect(await screen.findByText(/No hay documentos recientes/)).toBeTruthy();
  });

  it("muestra el identificador sin traducir y un error de carga no tipado", async () => {
    const user = userEvent.setup();
    const p = props({ ...documento, clienteTipoDocumento: "90" }, true);
    mocks.buscar.mockResolvedValueOnce([{ ...origen, id: "doc-2" }]);
    let rechazarCarga!: (problema: unknown) => void;
    mocks.obtener.mockImplementationOnce(() => new Promise((_resolve, reject) => { rechazarCarga = reject; }));
    render(<ComprobanteGuia {...p} />);
    expect(screen.getByText("90 12345678")).toBeTruthy();
    await user.click(await screen.findByRole("listitem"));
    expect(await screen.findByText("Cargando destinatario y bienes…")).toBeTruthy();
    rechazarCarga("sin detalle");
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo cargar el documento de venta.");
    expect(p.alCargar).toHaveBeenLastCalledWith(false);
  });

  it("muestra la carga de una búsqueda digitada y permite entrar al modo de cambio", async () => {
    const user = userEvent.setup();
    const resolvers: Array<(items: DocumentoOrigenGuia[]) => void> = [];
    mocks.buscar.mockImplementation(() => new Promise((resolve) => { resolvers.push(resolve); }));
    const p = props(documento);
    const view = render(<ComprobanteGuia {...p} />);
    expect(screen.getByRole("button", { name: "Cambiar documento" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cambiar documento" }));
    view.rerender(<ComprobanteGuia {...p} cambiando />);
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledOnce());
    const campo = screen.getByRole("searchbox", { name: "Buscar documento de venta" });
    await user.type(campo, "AB");
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("status").textContent).toContain("Buscando documentos de venta");
    expect(p.alEditar).toHaveBeenCalledWith(true);
    resolvers[1]([]);
    expect(await screen.findByText(/No encontramos/)).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "BOLETA");
    await waitFor(() => expect(mocks.buscar).toHaveBeenCalledTimes(3));
    expect(mocks.buscar).toHaveBeenLastCalledWith("AB", "BOLETA", expect.any(AbortSignal));
    resolvers[2]([]);
  });
});
