import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AjusteInventarioMototaxis } from "./ajuste-inventario-mototaxis";

const mocks = vi.hoisted(() => ({ modelos: vi.fn(), ajustes: vi.fn(), reconteo: vi.fn(), crear: vi.fn(), registrarReciente: vi.fn(), recientes: [] as { id: string; nombre: string; codigo: string; detalle: string }[] }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: {
  modelos: mocks.modelos, ajustesInventario: mocks.ajustes, reconteoModelo: mocks.reconteo, crearAjusteInventario: mocks.crear,
} }));
vi.mock("../../components/catalogo/use-catalogo-recientes", () => ({ MAX_RESULTADOS_CATALOGO: 8, useCatalogoRecientes: () => ({ recientes: mocks.recientes, registrar: mocks.registrarReciente }) }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: () => ({ solicitarCancelacion: vi.fn(), dialogo: null }) }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar?: () => void }) => <div role="alert">{mensaje}{onCerrar && <button onClick={onCerrar}>Cerrar aviso</button>}</div> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, cargando, renderizarFila }: { registros: { codigo: string }[]; cargando: boolean; renderizarFila: (item: unknown) => React.ReactNode }) => <div>{cargando ? "Cargando" : <table><tbody>{registros.map((item) => renderizarFila(item))}</tbody></table>}</div> }));

const modelo = { id: "m1", marca: "Bajaj", nombre: "RE", version: "2026", codigo: "BAJ-1", categoriaVehicular: "L5" };
const ajuste = { id: "a1", codigo: "AJ-1", marca: "Bajaj", modelo: "RE", version: "2026", cantidadSistema: 4, cantidadContada: 5, aplicado: true,
  motivo: "Conteo fÃ­sico", observacion: "RevisiÃ³n", usuario: "Ana", creadoEn: "2026-11-26T12:00:00.000Z" };

describe("ajuste de inventario de mototaxis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
    mocks.recientes = [];
    mocks.modelos.mockResolvedValue([modelo]); mocks.ajustes.mockResolvedValue([ajuste]);
    mocks.reconteo.mockResolvedValue({ modelo, cantidadSistema: 4 });
    mocks.crear.mockResolvedValue({ codigo: "AJ-2", cantidadContada: 6 });
  });

  it("busca y selecciona el modelo, calcula el ingreso y registra el ajuste", async () => {
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    expect(await screen.findByText("AJ-1")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    expect(await screen.findByText("Stock actual: 4 und.")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "INGRESO");
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "2");
    await user.type(screen.getByLabelText(/Observaci.*n del ajuste/), "RecepciÃ³n encontrada");
    expect(screen.getByText("6 und.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith({ modeloId: "m1", cantidadSistema: 4, cantidadContada: 6, motivo: "Conteo de inventario", observacion: "RecepciÃ³n encontrada" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ajuste AJ-2 aplicado");
    expect(mocks.ajustes).toHaveBeenCalledTimes(2);
  });

  it("en celular separa datos y resumen antes de registrar", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    expect(screen.queryByRole("button", { name: "Registrar ajuste" })).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    await screen.findByText("Stock actual: 4 und.");
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "INGRESO");
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "2");
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.queryByText("Detalle del ajuste")).toBeNull();
    expect(screen.getByText("6 und.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({ modeloId: "m1", cantidadContada: 6 })));
  });

  it("valida retiros que exceden el saldo y permite filtrar el historial", async () => {
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.type(screen.getByRole("searchbox", { name: "Buscar ajustes de inventario de mototaxis" }), "no-existe");
    expect(screen.queryByText("AJ-1")).toBeNull();
    await user.clear(screen.getByRole("searchbox", { name: "Buscar ajustes de inventario de mototaxis" }));
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "RETIRO");
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "5");
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/No se puede retirar m.*s stock/);
    expect(mocks.crear).not.toHaveBeenCalled();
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

  it("valida selecciÃ³n, enteros y cantidades segÃºn el tipo de ajuste", async () => {
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Elige el modelo");
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "INGRESO");
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "0");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("cantidad entera mayor que cero");
    await user.clear(screen.getByLabelText("Cantidad a ajustar *"));
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "1.5");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("cantidad entera mayor que cero");
    expect(mocks.crear).not.toHaveBeenCalled();
  });

  it("rechaza conteos fraccionados y cantidades proyectadas fuera del rango", async () => {
    const user = userEvent.setup();
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    await user.type(screen.getByLabelText("Cantidad contada *"), "1.5");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("cantidad entera igual o mayor que cero");
    await user.clear(screen.getByLabelText("Cantidad contada *"));
    await user.type(screen.getByLabelText("Cantidad contada *"), "2147483648");
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect((await screen.findByRole("alert")).textContent).toContain("demasiado grande");
    expect(mocks.crear).not.toHaveBeenCalled();
  });

  it("recupera fallos no estÃ¡ndar al consultar o registrar y permite cambiar el modelo", async () => {
    const user = userEvent.setup();
    mocks.reconteo.mockRejectedValueOnce("fallo no estÃ¡ndar");
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo consultar el inventario del modelo");
    mocks.reconteo.mockResolvedValueOnce({ modelo, cantidadSistema: 4 });
    await user.click(screen.getByRole("button", { name: "Cambiar" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" }), "bajaj");
    await user.click(screen.getByRole("button", { name: /Bajaj RE 2026/ }));
    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "INGRESO");
    await user.type(screen.getByLabelText("Cantidad a ajustar *"), "1");
    mocks.crear.mockRejectedValueOnce("fallo no estÃ¡ndar");
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo registrar el ajuste");
    expect(mocks.crear).toHaveBeenCalledTimes(1);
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
    expect(historico).toBeTruthy();
    expect(historico.getAttribute("title")).toContain("no modificó existencias");
  });

  it("reutiliza un modelo reciente y permite cerrar la búsqueda y los avisos", async () => {
    const user = userEvent.setup();
    mocks.recientes = [{ id: modelo.id, nombre: "Bajaj RE 2026", codigo: modelo.codigo, detalle: modelo.categoriaVehicular }];
    render(<AjusteInventarioMototaxis puedeAjustar />);
    await screen.findByText("AJ-1");
    await user.click(screen.getByRole("button", { name: "Nuevo ajuste de mototaxis" }));
    await user.click(screen.getByRole("button", { name: "Volver a elegir Bajaj RE 2026" }));
    expect(mocks.registrarReciente).toHaveBeenCalledWith({ id: "m1", nombre: "Bajaj RE 2026", codigo: "BAJ-1", detalle: "L5" });
    await screen.findByText("Stock actual: 4 und.");
    await user.click(screen.getByRole("button", { name: "Cambiar" }));

    const buscar = screen.getByRole("searchbox", { name: "Buscar modelo para ajustar" });
    await user.type(buscar, "modelo inexistente");
    expect(await screen.findByText("No hay modelos para mostrar")).toBeTruthy();
    fireEvent.keyDown(buscar, { key: "Enter" });
    await user.clear(buscar);
    await user.click(screen.getByRole("button", { name: "Volver a elegir Bajaj RE 2026" }));
    await screen.findByText("Stock actual: 4 und.");

    await user.selectOptions(screen.getByLabelText("Tipo de ajuste *"), "CONTEO");
    await user.clear(screen.getByLabelText("Cantidad contada *"));
    await user.type(screen.getByLabelText("Cantidad contada *"), "0");
    expect(screen.getByText("−4").classList.contains("ajuste-baja")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Registrar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ajuste AJ-2 aplicado");
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
