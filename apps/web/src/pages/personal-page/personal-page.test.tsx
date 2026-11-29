import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { solicitarApi } from "../../services/api-cliente";
import { PersonalPage } from "./personal-page";

vi.mock("../../services/api-cliente", () => ({ solicitarApi: vi.fn() }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie }: { titulo: string; children: React.ReactNode; pie: React.ReactNode }) => <div role="dialog" aria-label={titulo}>{children}{pie}</div> }));
vi.mock("../../components/ui/directorio/directorio", () => ({
  BuscadorDirectorio: ({ valor, alCambiar, etiqueta }: { valor: string; alCambiar: (valor: string) => void; etiqueta: string }) => <input aria-label={etiqueta} value={valor} onChange={(event) => alCambiar(event.target.value)} />,
  Opcional: () => <span>Opcional</span>,
  precargaBusqueda: (busqueda: string) => /^\d{8}$/.test(busqueda) ? { documento: busqueda, nombre: "" } : { documento: "", nombre: busqueda.trim() },
  VacioDirectorio: ({ sinRegistros, alCrear }: { sinRegistros: React.ReactNode; alCrear?: () => void }) => <div>{sinRegistros}{alCrear && <button onClick={alCrear}>Registrar persona</button>}</div>,
}));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({
  ListadoMaestro: ({ registros, cargando, error, encabezadoTabla, renderizarFila, vacio, resetKey = "" }: { registros: Array<{ id: string }>; cargando: boolean; error?: string; encabezadoTabla: React.ReactNode; renderizarFila: (registro: never) => React.ReactNode; vacio: React.ReactNode; resetKey?: string }) => { const filtrados = registros.filter((item) => JSON.stringify(item).toLowerCase().includes(resetKey.toLowerCase())); return <div>{cargando && <p role="status">Cargando</p>}{error && <p role="alert">{error}</p>}<table><thead>{encabezadoTabla}</thead><tbody>{filtrados.length ? filtrados.map((item) => renderizarFila(item as never)) : <tr><td>{vacio}</td></tr>}</tbody></table></div>; },
}));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <div role="alert"><span>{mensaje}</span><button onClick={onCerrar}>Cerrar aviso</button></div> }));

const persona = { id: "p1", codigo: "MEC-01", fechaIngreso: "2024-04-12", cargo: "Mecánico", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Rojas", apellidoMaterno: "Pérez" };

describe("PersonalPage", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.mocked(solicitarApi).mockResolvedValue([persona] as never); });

  it("lista personal y da de baja con confirmación, recargando tras el cambio", async () => {
    const user = userEvent.setup();
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<PersonalPage puedeCrear puedeEditar />);
    expect(await screen.findByText(/^Ana Rojas/)).toBeTruthy();
    expect(screen.getByText("MEC-01")).toBeTruthy();
    expect(screen.getByText("Mecánico")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Dar de baja a Ana Rojas Pérez" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/personas/personal/p1/baja", { method: "PATCH" }));
    expect(confirmar).toHaveBeenCalled();
    expect(await screen.findByText("Persona dada de baja del personal.")).toBeTruthy();
    confirmar.mockRestore();
  });

  it("no ejecuta la baja si se cancela y oculta acciones sin permiso", async () => {
    const user = userEvent.setup();
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PersonalPage puedeCrear={false} puedeEditar />);
    expect(await screen.findByText(/^Ana Rojas/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar personal" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Dar de baja/ }));
    expect(confirmar).toHaveBeenCalled();
    expect(solicitarApi).toHaveBeenCalledTimes(1);
    confirmar.mockRestore();
  });

  it("precarga la búsqueda como DNI, registra personal y muestra confirmación", async () => {
    const user = userEvent.setup();
    render(<PersonalPage puedeCrear puedeEditar={false} />);
    await screen.findByText(/^Ana Rojas/);
    const buscar = screen.getByRole("textbox", { name: "Buscar en el personal" });
    await user.clear(buscar);
    await user.type(buscar, "87654321");
    await waitFor(() => expect(solicitarApi).toHaveBeenLastCalledWith("/personas/personal?busqueda=87654321"));
    await user.click(await screen.findByRole("button", { name: "Registrar persona" }));
    expect(screen.getByLabelText("Registrar personal")).toBeTruthy();
    expect((screen.getByLabelText(/DNI/) as HTMLInputElement).value).toBe("87654321");

    await user.type(screen.getByLabelText("Nombres *"), "Lucia");
    await user.type(screen.getByLabelText("Apellido paterno *"), "Lopez");
    await user.click(screen.getByRole("button", { name: "Guardar personal" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/personas/personal", expect.objectContaining({ method: "POST", body: expect.stringContaining('"numeroDocumento":"87654321"') })));
    expect(await screen.findByText("Persona registrada en el personal.")).toBeTruthy();
  });

  it("expone los fallos de carga y de registro", async () => {
    vi.mocked(solicitarApi).mockRejectedValueOnce(new Error("Sin conexión"));
    const user = userEvent.setup();
    render(<PersonalPage puedeCrear puedeEditar />);
    expect((await screen.findByRole("alert")).textContent).toContain("Sin conexión");
    await user.click(screen.getByRole("button", { name: "Agregar personal" }));
    await user.type(screen.getByLabelText(/DNI/), "12345678");
    await user.type(screen.getByLabelText("Nombres *"), "Luis");
    await user.type(screen.getByLabelText("Apellido paterno *"), "Vega");
    vi.mocked(solicitarApi).mockRejectedValueOnce(new Error("No se pudo guardar"));
    await user.click(screen.getByRole("button", { name: "Guardar personal" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo guardar");
  });

  it("usa mensajes de respaldo para errores no estándar y precarga nombres desde la búsqueda", async () => {
    vi.mocked(solicitarApi).mockRejectedValueOnce("sin detalle");
    const user = userEvent.setup();
    render(<PersonalPage puedeCrear puedeEditar={false} />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo cargar el personal.");
    const buscar = screen.getByRole("textbox", { name: "Buscar en el personal" });
    await user.type(buscar, "Lucia Vega");
    await waitFor(() => expect(solicitarApi).toHaveBeenLastCalledWith("/personas/personal?busqueda=Lucia%20Vega"));
    await user.click(await screen.findByRole("button", { name: "Registrar persona" }));
    expect((screen.getByLabelText("Nombres *") as HTMLInputElement).value).toBe("Lucia Vega");
    await user.type(screen.getByLabelText(/DNI/), "12a345678");
    expect((screen.getByLabelText(/DNI/) as HTMLInputElement).value).toBe("12345678");
    await user.type(screen.getByLabelText("Apellido paterno *"), "Rojas");
    vi.mocked(solicitarApi).mockRejectedValueOnce("fallo inesperado");
    await user.click(screen.getByRole("button", { name: "Guardar personal" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo registrar al trabajador.");
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("covers date and optional personal fields and lets the user cancel the draft", async () => {
    const user = userEvent.setup();
    render(<PersonalPage puedeCrear puedeEditar={false} />);
    await screen.findByText(/^Ana Rojas/);
    await user.click(screen.getByRole("button", { name: "Agregar personal" }));
    fireEvent.change(screen.getByLabelText("Fecha de ingreso *"), { target: { value: "2025-02-01" } });
    await user.type(screen.getByRole("textbox", { name: /Apellido materno/ }), "Salas");
    await user.type(screen.getByRole("textbox", { name: /interno/ }), "AUX-02");
    expect((screen.getByLabelText("Fecha de ingreso *") as HTMLInputElement).value).toBe("2025-02-01");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "Registrar personal" })).toBeNull();
  });

  it("closes the registration success notification", async () => {
    const user = userEvent.setup();
    render(<PersonalPage puedeCrear puedeEditar={false} />);
    await screen.findByText(/^Ana Rojas/);
    await user.click(screen.getByRole("button", { name: "Agregar personal" }));
    await user.type(screen.getByLabelText(/DNI/), "12345678");
    await user.type(screen.getByLabelText("Nombres *"), "Luz");
    await user.type(screen.getByLabelText("Apellido paterno *"), "Vega");
    await user.click(screen.getByRole("button", { name: "Guardar personal" }));
    await screen.findByText("Persona registrada en el personal.");
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText("Persona registrada en el personal.")).toBeNull();
  });
});
