import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AjusteInventarioMototaxis } from "./ajuste-inventario-mototaxis";

const mocks = vi.hoisted(() => ({ modelos: vi.fn(), ajustes: vi.fn(), crearLote: vi.fn(), registrarReciente: vi.fn(), recientes: [] as { id: string; nombre: string; codigo: string; detalle: string }[] }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: {
  modelos: mocks.modelos, ajustesInventario: mocks.ajustes, crearAjustesInventarioLote: mocks.crearLote,
} }));
vi.mock("../../components/catalogo/use-catalogo-recientes", () => ({ MAX_RESULTADOS_CATALOGO: 8, useCatalogoRecientes: () => ({ recientes: mocks.recientes, registrar: mocks.registrarReciente }) }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: () => ({ solicitarCancelacion: vi.fn(), dialogo: null }) }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar?: () => void }) => <div role="alert">{mensaje}{onCerrar && <button onClick={onCerrar}>Cerrar aviso</button>}</div> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, cargando, renderizarFila }: { registros: { codigo: string }[]; cargando: boolean; renderizarFila: (item: unknown) => React.ReactNode }) => <div>{cargando ? "Cargando" : <table><tbody>{registros.map((item) => renderizarFila(item))}</tbody></table>}</div> }));

const modelo = { id: "m1", marca: "Bajaj", nombre: "RE", version: "2026", codigo: "BAJ-1", categoriaVehicular: "L5", stockDisponible: 4 };
const otro = { id: "m2", marca: "TVS", nombre: "King", version: null, codigo: "TVS-1", categoriaVehicular: "L5", stockDisponible: 10 };
const ajuste = { id: "a1", codigo: "AJ-1", marca: "Bajaj", modelo: "RE", version: "2026", cantidadSistema: 4, cantidadContada: 5, aplicado: true,
  motivo: "Conteo físico", observacion: "Revisión", usuario: "Ana", creadoEn: "2026-11-26T12:00:00.000Z" };

async function abrirFormulario(user: ReturnType<typeof userEvent.setup>) {
  render(<AjusteInventarioMototaxis puedeAjustar />);
  await screen.findByText("AJ-1");
  await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
}
async function agregar(user: ReturnType<typeof userEvent.setup>, texto: string, nombre: RegExp) {
  await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), texto);
  await user.click(screen.getByRole("button", { name: nombre }));
}

describe("ajuste de inventario de mototaxis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
    mocks.recientes = [];
    mocks.modelos.mockResolvedValue([modelo, otro]); mocks.ajustes.mockResolvedValue([ajuste]);
    mocks.crearLote.mockResolvedValue({ ajustes: [{ codigo: "AJ-2", cantidadContada: 6 }] });
  });

  it("aumenta un modelo sin contar todo y registra el ajuste", async () => {
    const user = userEvent.setup();
    await abrirFormulario(user);
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    expect(screen.getByText(/Stock actual: 4 und\./)).toBeTruthy();
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "2");
    await user.type(screen.getByLabelText(/Observaci.n del ajuste/), "Recepción encontrada");
    expect(screen.getByText("6")).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(mocks.crearLote).toHaveBeenCalledWith({ lineas: [{ modeloId: "m1", cantidadSistema: 4, cantidadContada: 6 }], motivo: "Conteo de inventario", observacion: "Recepción encontrada" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ajuste AJ-2 aplicado");
    expect(mocks.ajustes).toHaveBeenCalledTimes(2);
  });

  it("ajusta varios modelos a la vez con tipos distintos y permite quitar líneas", async () => {
    mocks.crearLote.mockResolvedValueOnce({ ajustes: [{ codigo: "A" }, { codigo: "B" }] });
    const user = userEvent.setup();
    await abrirFormulario(user);
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await agregar(user, "king", /^TVS King/);
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste de TVS King"), "RETIRO");
    await user.type(screen.getByLabelText("Cantidad de TVS King"), "3");
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste de Bajaj RE 2026"), "CONTEO");
    await user.clear(screen.getByLabelText("Total contado de Bajaj RE 2026"));
    await user.type(screen.getByLabelText("Total contado de Bajaj RE 2026"), "1");
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(mocks.crearLote).toHaveBeenCalledWith(expect.objectContaining({ lineas: [
      { modeloId: "m1", cantidadSistema: 4, cantidadContada: 1 }, { modeloId: "m2", cantidadSistema: 10, cantidadContada: 7 },
    ] })));
    expect((await screen.findByRole("alert")).textContent).toContain("2 modelos");
  });

  it("quita una línea del ajuste", async () => {
    const user = userEvent.setup();
    await abrirFormulario(user);
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await user.click(screen.getByRole("button", { name: "Quitar Bajaj RE 2026" }));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect((screen.getByRole("button", { name: "Registrar ajuste" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("en celular separa datos y resumen antes de registrar", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const user = userEvent.setup();
    await abrirFormulario(user);
    expect(screen.queryByRole("button", { name: "Registrar ajuste" })).toBeNull();
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "2");
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.queryByText("Motivo del ajuste")).toBeNull();
    expect(screen.getByText("1/1")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(mocks.crearLote).toHaveBeenCalledWith(expect.objectContaining({ lineas: [expect.objectContaining({ modeloId: "m1", cantidadContada: 6 })] })));
  });

  it("valida retiros que exceden el saldo y permite filtrar el historial", async () => {
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.type(screen.getByRole("searchbox", { name: "Buscar ajustes de inventario de mototaxis" }), "no-existe");
    expect(screen.queryByText("AJ-1")).toBeNull();
    await user.clear(screen.getByRole("searchbox", { name: "Buscar ajustes de inventario de mototaxis" }));
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste de Bajaj RE 2026"), "RETIRO");
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "5");
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/no se puede disminuir m.s stock/);
    expect(mocks.crearLote).not.toHaveBeenCalled();
  });

  it("respeta el permiso y comunica errores de carga", async () => {
    const pagina = render(<AjusteInventarioMototaxis puedeAjustar={false} />);
    await screen.findByText("AJ-1");
    expect(screen.queryByRole("button", { name: "Nuevo ajuste de mototaxis" })).toBeNull();
    pagina.unmount();
    mocks.modelos.mockRejectedValueOnce(new Error("Inventario no disponible"));
    mocks.ajustes.mockRejectedValueOnce(new Error("Inventario no disponible"));
    render(<AjusteInventarioMototaxis puedeAjustar={false} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Inventario no disponible");
  });

  it("valida selección, enteros y cantidades según el tipo de ajuste", async () => {
    const user = userEvent.setup();
    await abrirFormulario(user);
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Agrega al menos un producto");
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "0");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("debe ser mayor que cero");
    await user.clear(screen.getByLabelText("Cantidad de Bajaj RE 2026"));
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "1.5");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("cantidad entera");
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste de Bajaj RE 2026"), "CONTEO");
    await user.clear(screen.getByLabelText("Total contado de Bajaj RE 2026"));
    await user.type(screen.getByLabelText("Total contado de Bajaj RE 2026"), "2147483648");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("demasiado grande");
    expect(mocks.crearLote).not.toHaveBeenCalled();
  });

  it("recupera fallos no estándar al registrar", async () => {
    const user = userEvent.setup();
    await abrirFormulario(user);
    await agregar(user, "bajaj", /^Bajaj RE 2026/);
    await user.type(screen.getByLabelText("Cantidad de Bajaj RE 2026"), "1");
    mocks.crearLote.mockRejectedValueOnce("fallo no estándar");
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo registrar el ajuste");
    expect(mocks.crearLote).toHaveBeenCalledTimes(1);
  });

  it("representa variaciones positivas, negativas, sin cambio e históricas", async () => {
    mocks.ajustes.mockResolvedValueOnce([
      ajuste,
      { ...ajuste, id: "a2", codigo: "AJ-2", cantidadSistema: 5, cantidadContada: 3, aplicado: true, observacion: "" },
      { ...ajuste, id: "a3", codigo: "AJ-3", cantidadSistema: 3, cantidadContada: 3, aplicado: true, observacion: null },
      { ...ajuste, id: "a4", codigo: "AJ-4", cantidadSistema: 2, cantidadContada: 9, aplicado: false, observacion: null },
    ]);
    render(<AjusteInventarioMototaxis puedeAjustar={false} />);
    expect(await screen.findByText("AJ-4")).toBeTruthy();
    expect(screen.getByText("+1 und.")).toBeTruthy();
    expect(screen.getByText(/2 und\./)).toBeTruthy();
    expect(screen.getByText("0 und.")).toBeTruthy();
    const historico = screen.getByText("Histórico");
    expect(historico.getAttribute("title")).toContain("no modificó existencias");
  });

  it("reutiliza un modelo reciente y permite cerrar la búsqueda y los avisos", async () => {
    const user = userEvent.setup();
    mocks.recientes = [{ id: modelo.id, nombre: "Bajaj RE 2026", codigo: modelo.codigo, detalle: modelo.categoriaVehicular }];
    await abrirFormulario(user);
    const buscar = screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" });
    await user.type(buscar, "modelo inexistente");
    expect(await screen.findByText("No hay modelos para mostrar")).toBeTruthy();
    fireEvent.keyDown(buscar, { key: "Enter" });
    await user.clear(buscar);
    await user.click(screen.getByRole("button", { name: "Volver a elegir Bajaj RE 2026" }));
    expect(mocks.registrarReciente).toHaveBeenCalledWith({ id: "m1", nombre: "Bajaj RE 2026", codigo: "BAJ-1", detalle: "L5" });
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste de Bajaj RE 2026"), "CONTEO");
    await user.type(screen.getByLabelText("Total contado de Bajaj RE 2026"), "0");
    expect(screen.getByText("−4").classList.contains("ajuste-baja")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ajuste AJ-2 aplicado");
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
