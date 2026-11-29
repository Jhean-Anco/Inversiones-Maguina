import type { ReactNode } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalisisModeloMototaxi, ModeloMototaxi, PrecioModeloMototaxi } from "../../services/mototaxis.service";
import { ErrorApi } from "../../services/api-cliente";
import { InventarioMototaxisPage } from "./inventario-mototaxis-page";

const mocks = vi.hoisted(() => ({ modelos: vi.fn(), marcas: vi.fn(), analisis: vi.fn(), precios: vi.fn(), navegar: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { modelos: mocks.modelos, marcas: mocks.marcas, analisisModelo: mocks.analisis, preciosModelo: mocks.precios } }));
vi.mock("react-router-dom", async (load) => { const actual = await load<typeof import("react-router-dom")>(); return { ...actual, useNavigate: () => mocks.navegar }; });
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, vacio, cargando, error }: { registros: ModeloMototaxi[]; renderizarFila: (item: ModeloMototaxi) => ReactNode; vacio: ReactNode; cargando: boolean; error?: string }) => cargando ? <p>cargando modelos</p> : error ? <p role="alert">{error}</p> : registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : vacio }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar?: () => void }) => <p role="alert" onClick={onCerrar}>{mensaje}</p> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ DialogoCatalogo: ({ titulo, children, alCerrar }: { titulo: string; children: ReactNode; alCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}<button onClick={alCerrar}>Cerrar detalle</button></section>, monedaInventario: (valor: string) => `S/ ${valor}` }));
vi.mock("./ficha-modelo", () => ({ FichaModelo: ({ alEditar, alCerrar }: { alEditar?: () => void; alCerrar: () => void }) => <section role="dialog" aria-label="Ficha del modelo"><button onClick={alEditar}>Editar desde ficha</button><button onClick={alCerrar}>Cerrar ficha</button></section> }));
vi.mock("./precios-modelo", () => ({ PreciosModelo: ({ alGuardar, alCerrar }: { alGuardar: () => void; alCerrar: () => void }) => <section role="dialog" aria-label="Precios del modelo"><button onClick={alGuardar}>Guardar precio modelo</button><button onClick={alCerrar}>Cerrar precios modelo</button></section> }));
vi.mock("./formulario-garantia-modelo", () => ({ FormularioGarantiaModelo: ({ alGuardar, alCerrar }: { alGuardar: () => void; alCerrar: () => void }) => <section role="dialog" aria-label="Garantía del modelo"><button onClick={alGuardar}>Guardar garantía modelo</button><button onClick={alCerrar}>Cerrar garantía modelo</button></section> }));
vi.mock("./formulario-modelo-mototaxi", () => ({ FormularioModeloMototaxi: ({ modelo, alGuardar, alCerrar }: { modelo?: ModeloMototaxi; alGuardar: (m: ModeloMototaxi) => void; alCerrar: () => void }) => <section role="dialog" aria-label={modelo ? "Editar modelo" : "Nuevo modelo"}><button onClick={() => alGuardar({ ...modeloItem, nombre: "Carguero Plus" })}>Guardar modelo</button><button onClick={alCerrar}>Cancelar modelo</button></section> }));

const modeloItem: ModeloMototaxi = { id: "m1", codigo: "MOTO-1", marcaId: "bajaj", marca: "Bajaj", nombre: "RE 4S", version: null, precioVenta: "12000.00", stockDisponible: 1, precioProgramado: null, precioProgramadoDesde: null, categoriaVehicular: "L5", fabricante: null, paisFabricacion: null, marcaMotor: null, modeloMotor: null, tipoMototaxi: null, tipoMotor: null, tipoRefrigeracion: null, coloresDisponibles: [], cilindradaCc: null, combustible: null, transmision: null, carroceria: null, capacidadAsientos: null, capacidadCargaKg: null, especificacionesAdicionales: null, activo: true };
const inactivo = { ...modeloItem, id: "m2", codigo: "MOTO-2", nombre: "Cargo", activo: false, stockDisponible: 2, precioVenta: null };
const analisis: AnalisisModeloMototaxi = { modelo: modeloItem, existencias: { disponibles: 1 }, movimientos: [], compras: { unidades: 0, operaciones: 0, ultimoPrecio: null, promedioPonderado: null, ultima: null, historialMensual: [] }, ventas: { unidades: 0, operaciones: 0, ultimoPrecio: null, promedioPonderado: null, ultima: null, historialMensual: [] } };
const historialPrecio: PrecioModeloMototaxi[] = [{ id: "pr1", precio: "12000", vigenteDesde: "2026-01-01", vigenteHasta: null, usuario: null }];

describe("inventario-mototaxis-page", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.modelos.mockResolvedValue([modeloItem, inactivo]); mocks.marcas.mockResolvedValue([{ id: "bajaj", nombre: "Bajaj", activo: true }]); mocks.analisis.mockResolvedValue(analisis); mocks.precios.mockResolvedValue(historialPrecio); });

  it("filtra por estado y marca y presenta modelo sin precio", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><InventarioMototaxisPage permisos={[]} /></MemoryRouter>);
    expect(await screen.findByText("Bajaj RE 4S")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nuevo modelo de mototaxi" })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "INACTIVOS");
    expect(screen.getByText("Bajaj Cargo")).toBeTruthy();
    expect(screen.getByText("Sin precio")).toBeTruthy();
    expect(screen.queryByText("Bajaj RE 4S")).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Marca" }), "bajaj");
    expect(mocks.modelos).toHaveBeenCalledWith("", true);
  });

  it("crea y edita modelos y comunica el resultado", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><InventarioMototaxisPage permisos={["MOTOTAXIS.CREAR", "MOTOTAXIS.EDITAR"]} /></MemoryRouter>);
    await screen.findByText("Bajaj RE 4S");
    await user.click(screen.getByRole("button", { name: "Nuevo modelo de mototaxi" }));
    await user.click(screen.getByRole("button", { name: "Guardar modelo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("agregado al catálogo");
    await user.click(screen.getByRole("button", { name: "Editar datos de Bajaj RE 4S" }));
    expect(await screen.findByRole("dialog", { name: "Editar modelo" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar modelo" }));
  });

  it("carga ficha, precios y garantía, y maneja error del detalle", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><InventarioMototaxisPage permisos={["MOTOTAXIS.EDITAR"]} /></MemoryRouter>);
    await screen.findByText("Bajaj RE 4S");
    await user.click(screen.getByRole("button", { name: "Ver ficha de Bajaj RE 4S" }));
    expect(await screen.findByRole("dialog", { name: "Ficha del modelo" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar desde ficha" }));
    expect(await screen.findByRole("dialog", { name: "Editar modelo" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar modelo" }));
    await user.click(screen.getByRole("button", { name: "Configurar precios de Bajaj RE 4S" }));
    expect(await screen.findByRole("dialog", { name: "Precios del modelo" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar precio modelo" }));
    await user.click(screen.getByRole("button", { name: "Cerrar precios modelo" }));
    await user.click(screen.getByRole("button", { name: "Gestionar garantías de Bajaj RE 4S" }));
    await user.click(screen.getByRole("button", { name: "Guardar garantía modelo" }));
    const alertaGarantia = await screen.findByRole("alert");
    expect(alertaGarantia.textContent).toContain("La garantía del modelo quedó guardada.");
    await user.click(alertaGarantia);
    mocks.analisis.mockRejectedValueOnce(new Error("Análisis no disponible"));
    await user.click(screen.getByRole("button", { name: "Ver ficha de Bajaj RE 4S" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Análisis no disponible");
  });

  it("muestra fallbacks de carga y redirige cuando vence la sesión", async () => {
    let rechazarMarcas!: (error: unknown) => void;
    mocks.marcas.mockReturnValueOnce(new Promise((_, reject) => { rechazarMarcas = reject; }));
    const marcasFallan = render(<MemoryRouter><InventarioMototaxisPage permisos={[]} /></MemoryRouter>);
    await screen.findByText("Bajaj RE 4S");
    await act(async () => { rechazarMarcas("respuesta sin detalle"); });
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudieron cargar las marcas.");
    marcasFallan.unmount();

    mocks.modelos.mockRejectedValueOnce("respuesta sin detalle");
    const modelosFallan = render(<MemoryRouter><InventarioMototaxisPage permisos={[]} /></MemoryRouter>);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo cargar el catálogo de mototaxis.");
    modelosFallan.unmount();

    mocks.modelos.mockRejectedValueOnce(new ErrorApi("Sesión vencida", 401));
    render(<MemoryRouter><InventarioMototaxisPage permisos={[]} /></MemoryRouter>);
    await vi.waitFor(() => expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true }));
  });

  it("ignora las respuestas tardías del detalle cerrado y permite verlo sin permiso de edición", async () => {
    const user = userEvent.setup();
    let resolver!: (valor: AnalisisModeloMototaxi) => void;
    let rechazar!: (error: unknown) => void;
    mocks.analisis.mockReturnValueOnce(new Promise<AnalisisModeloMototaxi>((resolve) => { resolver = resolve; }))
      .mockReturnValueOnce(new Promise<AnalisisModeloMototaxi>((_resolve, reject) => { rechazar = reject; }));
    render(<MemoryRouter><InventarioMototaxisPage permisos={[]} /></MemoryRouter>);
    await screen.findByText("Bajaj RE 4S");

    await user.click(screen.getByRole("button", { name: "Ver ficha de Bajaj RE 4S" }));
    await screen.findByRole("status");
    await user.click(screen.getByRole("button", { name: "Cerrar detalle" }));
    await act(async () => { resolver(analisis); });
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Ver precios de Bajaj RE 4S" }));
    await screen.findByRole("status");
    await user.click(screen.getByRole("button", { name: "Cerrar detalle" }));
    await act(async () => { rechazar("error tardío"); });
    expect(screen.queryByRole("alert")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Ver ficha de Bajaj RE 4S" }));
    await screen.findByRole("dialog", { name: "Ficha del modelo" });
    await user.click(screen.getByRole("button", { name: "Editar desde ficha" }));
    expect(screen.queryByRole("dialog", { name: "Editar modelo" })).toBeNull();
  });

  it("informa cuando guarda cambios de un modelo existente", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><InventarioMototaxisPage permisos={["MOTOTAXIS.CREAR", "MOTOTAXIS.EDITAR"]} /></MemoryRouter>);
    await screen.findByText("Bajaj RE 4S");
    await user.click(screen.getByRole("button", { name: "Editar datos de Bajaj RE 4S" }));
    await user.click(screen.getByRole("button", { name: "Guardar modelo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("actualizado al catálogo");
  });
});
