import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ServiciosPage } from "./servicios-page";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), crear: vi.fn(), actualizar: vi.fn(), accion: null as null | (() => void) }));
vi.mock("../../services/inventario/servicios-catalogo.service", () => ({ servicioServiciosCatalogo: { listar: mocks.listar, crear: mocks.crear, actualizar: mocks.actualizar } }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button type="button" onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, vacio, error }: { registros: unknown[]; renderizarFila: (item: never) => React.ReactNode; vacio: React.ReactNode; error?: string }) => <section>{error && <p>{error}</p>}{registros.length ? <table><tbody>{registros.map((item) => renderizarFila(item as never))}</tbody></table> : vacio}</section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="status">{mensaje}</p> }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_ref: unknown, cerrar: () => void) => ({ solicitarCancelacion: cerrar, dialogo: null }) }));

const activo = { id: "s1", codigo: "SRV-000001", nombre: "Cambio de aceite", descripcion: "Incluye revisión", precio: "25.00", afectacionIgv: "GRAVADO", activo: true };
const inactivo = { id: "s2", codigo: "SRV-000002", nombre: "Lavado", descripcion: null, precio: "10.00", afectacionIgv: "INAFECTO", activo: false };
const todos = ["INVENTARIO.LEER", "INVENTARIO.CREAR", "INVENTARIO.EDITAR"];

describe("ServiciosPage", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listar.mockResolvedValue([activo, inactivo]); vi.spyOn(window, "confirm").mockReturnValue(true); });

  it("lista los servicios activos por defecto, filtra por estado y busca", async () => {
    const user = userEvent.setup();
    render(<ServiciosPage permisos={todos} />);
    expect(await screen.findByText("Cambio de aceite")).toBeTruthy();
    expect(mocks.listar).toHaveBeenCalledWith({ estado: "TODOS" });
    expect(screen.queryByText("Lavado")).toBeNull();
    expect(screen.getByRole("option", { name: "Activos (1)" })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "INACTIVOS");
    expect(screen.getByText("Lavado")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "ACTIVOS");
    await user.type(screen.getByLabelText("Buscar servicio"), "revision");
    expect(screen.getByText("Cambio de aceite")).toBeTruthy();
    await user.clear(screen.getByLabelText("Buscar servicio"));
    await user.type(screen.getByLabelText("Buscar servicio"), "zzz");
    expect(screen.getByText("No hay servicios para mostrar")).toBeTruthy();
  });

  it("crea un servicio nuevo y lo agrega al listado", async () => {
    const user = userEvent.setup();
    mocks.crear.mockResolvedValue({ ...activo, id: "s3", codigo: "SRV-000003", nombre: "Afinado", precio: "60.00", descripcion: null });
    render(<ServiciosPage permisos={todos} />);
    await screen.findByText("Cambio de aceite");
    await user.click(screen.getByRole("button", { name: "Nuevo servicio" }));
    await user.type(screen.getByLabelText(/Nombre del servicio/), "Afinado");
    await user.type(screen.getByLabelText(/Precio sugerido/), "60");
    await user.click(screen.getByRole("button", { name: "Crear servicio" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith({ nombre: "Afinado", descripcion: null, precio: "60.00", afectacionIgv: "EXONERADO" }));
    expect(await screen.findByText("Afinado")).toBeTruthy();
    expect(screen.getByText("Servicio SRV-000003 creado.")).toBeTruthy();
  });

  it("edita y desactiva un servicio", async () => {
    const user = userEvent.setup();
    mocks.actualizar.mockImplementation(async (_id: string, datos: Record<string, unknown>) => ({ ...activo, ...datos }));
    render(<ServiciosPage permisos={todos} />);
    await screen.findByText("Cambio de aceite");
    await user.click(screen.getByRole("button", { name: "Editar Cambio de aceite" }));
    const precio = screen.getByLabelText(/Precio sugerido/);
    expect((precio as HTMLInputElement).value).toBe("25.00");
    await user.clear(precio); await user.type(precio, "30");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("s1", expect.objectContaining({ precio: "30.00" })));
    await user.click(await screen.findByRole("button", { name: "Desactivar Cambio de aceite" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("s1", { activo: false }));
    expect(await screen.findByText("Servicio desactivado.")).toBeTruthy();
  });

  it("sin permisos de edición no muestra acciones ni el alta", async () => {
    render(<ServiciosPage permisos={["INVENTARIO.LEER"]} />);
    const fila = (await screen.findByText("Cambio de aceite")).closest("tr")!;
    expect(within(fila).queryByRole("button")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nuevo servicio" })).toBeNull();
  });

  it("muestra el error de carga", async () => {
    mocks.listar.mockRejectedValueOnce(new Error("Sin conexión"));
    render(<ServiciosPage permisos={todos} />);
    expect(await screen.findByText(/Sin conexión/)).toBeTruthy();
  });
});
