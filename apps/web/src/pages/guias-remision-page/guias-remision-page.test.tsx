import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GuiasRemisionPage } from "./guias-remision-page";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), consultar: vi.fn(), mostrar: vi.fn(), error: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { listarGuias: mocks.listar, consultarGuia: mocks.consultar } }));
vi.mock("../../services/api-cliente", () => ({ urlApi: (path: string) => `https://api.test${path}` }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ useAlertas: () => ({ mostrar: mocks.mostrar, error: mocks.error }) }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta, obtener }: { etiqueta: string; obtener: () => unknown }) => <button onClick={obtener}>{etiqueta}</button> }));
vi.mock("./formulario-guia-remision", () => ({ FormularioGuiaRemision: ({ alCancelar, alEmitir }: { alCancelar: () => void; alEmitir: (guia: typeof emitida) => void }) => <div><button onClick={() => alEmitir({ ...emitida, estado: "RECHAZADO_SUNAT", mensaje: null })}>Emitir rechazo de prueba</button><button onClick={() => alEmitir({ ...emitida, estado: "EMITIDO", mensaje: null })}>Emitir aceptación de prueba</button><button onClick={() => alEmitir({ ...emitida, estado: "PENDIENTE_SUNAT", mensaje: "En proceso" } as typeof emitida)}>Emitir pendiente con mensaje</button><button onClick={alCancelar}>Volver al listado</button></div> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick, href, disabled }: { etiqueta: string; onClick?: () => void; href?: string; disabled?: boolean }) => href ? <a href={href}>{etiqueta}</a> : <button disabled={disabled} onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, encabezadoTabla, renderizarFila, cargando, error, vacio }: { registros: { id: string }[]; encabezadoTabla: ReactNode; renderizarFila: (item: { id: string }) => ReactNode; cargando: boolean; error?: string; vacio: ReactNode }) => <section>{cargando ? <p>cargando</p> : error ? <p role="alert">{error}</p> : registros.length ? <table><thead>{encabezadoTabla}</thead><tbody>{registros.map(renderizarFila)}</tbody></table> : <div>{vacio}</div>}</section> }));

const emitida = { id: "g1", tipo: "REMITENTE" as const, fecha: "2026-11-20", codigo: "T001-12", estado: "EMITIDO", detalle: null, enlacePdf: "https://docs.test/guia.pdf", enlaceXml: "/guia.xml", enlaceCdr: "/cdr.xml", comprobanteOrigen: { codigo: "B001-9", tipo: "BOLETA" }, clienteNombre: "Ana Pérez", mensaje: null as string | null };
const pendiente = { ...emitida, id: "g2", tipo: "TRANSPORTISTA" as const, codigo: "T001-13", estado: "PENDIENTE_SUNAT", enlacePdf: null, enlaceCdr: null, comprobanteOrigen: null, clienteNombre: "  " };
const rechazada = { ...emitida, id: "g3", codigo: "T001-14", estado: "RECHAZADO_SUNAT", enlacePdf: null, enlaceXml: null, enlaceCdr: null, comprobanteOrigen: { codigo: "NV-4", tipo: "NOTA_VENTA" } };
const errorNubeFact = { ...rechazada, id: "g4", codigo: "T001-15", estado: "ERROR_NUBEFACT" };

describe("guias-remision-page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue({ items: [emitida, pendiente, rechazada, errorNubeFact], total: 4, totalPaginas: 1 });
    mocks.consultar.mockResolvedValue({ codigo: "T001-13", estado: "PENDIENTE_SUNAT", detalle: null });
  });

  it("lista estados, comprobantes, enlaces y clientes con valores alternativos", async () => {
    render(<GuiasRemisionPage />);
    expect(await screen.findByText("T001-12")).toBeTruthy();
    expect(screen.getByText("Emitida")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
    expect(screen.getAllByText("Rechazada")).toHaveLength(2);
    expect(screen.getByText("Sin vínculo")).toBeTruthy();
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir PDF de T001-12" }).getAttribute("href")).toBe("https://docs.test/guia.pdf");
    expect(screen.getByRole("link", { name: "Ver constancia SUNAT de T001-12" }).getAttribute("href")).toBe("https://api.test/cdr.xml");
    expect(screen.getByRole("link", { name: "Descargar XML de T001-12" }).getAttribute("href")).toBe("https://api.test/guia.xml");
    expect(screen.queryByRole("button", { name: "Imprimir guía T001-14" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Imprimir guía T001-15" })).toBeNull();
    expect(mocks.listar).toHaveBeenCalledWith(1, expect.any(Number), "TODAS", "");
  });

  it("consulta el estado, notifica y vuelve a cargar el listado", async () => {
    const user = userEvent.setup();
    render(<GuiasRemisionPage />);
    await user.click(await screen.findByRole("button", { name: "Consultar estado SUNAT de T001-13" }));
    await waitFor(() => expect(mocks.consultar).toHaveBeenCalledWith("g2"));
    expect(mocks.mostrar).toHaveBeenCalledWith(expect.objectContaining({ tipo: "advertencia", mensaje: "T001-13: Pendiente de confirmación de SUNAT." }));
    await waitFor(() => expect(mocks.listar).toHaveBeenCalledTimes(2));
  });

  it("muestra el aviso de aceptación al consultar una guía emitida", async () => {
    const user = userEvent.setup();
    mocks.consultar.mockResolvedValueOnce({ codigo: "T001-13", estado: "EMITIDO", detalle: null });
    render(<GuiasRemisionPage />);
    await user.click(await screen.findByRole("button", { name: "Consultar estado SUNAT de T001-13" }));
    await waitFor(() => expect(mocks.mostrar).toHaveBeenCalledWith({ tipo: "exito", mensaje: "T001-13: aceptada por SUNAT." }));
  });

  it("muestra el detalle de rechazo que devuelve SUNAT", async () => {
    const user = userEvent.setup();
    mocks.consultar.mockResolvedValueOnce({ codigo: "T001-13", estado: "ERROR_SUNAT", detalle: "RUC no habilitado" });
    render(<GuiasRemisionPage />);
    await user.click(await screen.findByRole("button", { name: "Consultar estado SUNAT de T001-13" }));
    await waitFor(() => expect(mocks.mostrar).toHaveBeenCalledWith({ tipo: "error", mensaje: "RUC no habilitado" }));
  });

  it("filtra por texto y presenta el estado de error del servicio", async () => {
    const user = userEvent.setup();
    render(<GuiasRemisionPage />);
    await screen.findByText("T001-12");
    await user.type(screen.getByRole("searchbox", { name: "Buscar guías de remisión" }), "cliente");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, expect.any(Number), "TODAS", "cliente"));
    mocks.listar.mockRejectedValueOnce(new Error("Servicio no disponible"));
    await user.clear(screen.getByRole("searchbox", { name: "Buscar guías de remisión" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Servicio no disponible");
  });

  it("aplica avisos según el resultado emitido, recarga y regresa al listado", async () => {
    const user = userEvent.setup();
    render(<GuiasRemisionPage puedeCrear />);
    await screen.findByText("T001-12");
    await user.click(screen.getByRole("button", { name: /Crear guía de remisión/ }));
    await user.click(screen.getByRole("button", { name: "Emitir rechazo de prueba" }));
    expect(mocks.mostrar).toHaveBeenCalledWith(expect.objectContaining({ tipo: "error", mensaje: expect.stringContaining("No se pudo enviar") }));
    await user.click(screen.getByRole("button", { name: "Emitir aceptación de prueba" }));
    expect(mocks.mostrar).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Emitir pendiente con mensaje" }));
    expect(mocks.mostrar).toHaveBeenLastCalledWith({ tipo: "advertencia", mensaje: "T001-12: En proceso" });
    await waitFor(() => expect(mocks.listar).toHaveBeenCalledTimes(4));
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(await screen.findByText("T001-12")).toBeTruthy();
  });

  it("convierte errores no estándar al consultar estado remoto", async () => {
    const user = userEvent.setup();
    mocks.consultar.mockRejectedValueOnce("sin conexión");
    render(<GuiasRemisionPage />);
    await user.click(await screen.findByRole("button", { name: "Consultar estado SUNAT de T001-13" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
    expect(mocks.error.mock.calls[0]?.[0]).toContain("No se pudo consultar");
  });
});

