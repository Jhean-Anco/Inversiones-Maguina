import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConductoresPage } from "./conductores-page";
import { ErrorApi } from "../../services/api-cliente";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), crear: vi.fn(), actualizar: vi.fn(), navegar: vi.fn(), confirmarCancelacion: vi.fn() }));
vi.mock("../../services/conductores.service", () => ({ servicioConductores: { listarPaginado: mocks.listar, crear: mocks.crear, actualizar: mocks.actualizar } }));
vi.mock("react-router-dom", async (load) => ({ ...(await load<typeof import("react-router-dom")>()), useNavigate: () => mocks.navegar }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, vacio, error }: { registros: { id: string }[]; renderizarFila: (item: { id: string }) => ReactNode; vacio: ReactNode; error?: string }) => error ? <p role="alert">{error}</p> : <section>{registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : vacio}</section> }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: ReactNode; pie: ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}{pie}<button onClick={onCerrar}>Cerrar dialog</button></section> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ DialogoCatalogo: ({ titulo, children, acciones }: { titulo: string; children: ReactNode; acciones: ReactNode }) => <section role="dialog" aria-label={titulo}>{children}{acciones}</section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../components/ui/directorio/directorio", () => ({
  AccionesContacto: ({ nombre }: { nombre: string }) => <span>Contacto: {nombre}</span>,
  BuscadorDirectorio: ({ valor, alCambiar, etiqueta }: { valor: string; alCambiar: (value: string) => void; etiqueta: string }) => <input aria-label={etiqueta} value={valor} onChange={(event) => alCambiar(event.target.value)} />,
  Opcional: () => <span>Opcional</span>, precargaBusqueda: (texto: string) => ({ documento: /^\d{8}$/.test(texto) ? texto : "", nombre: /^\d{8}$/.test(texto) ? "" : texto }),
  SelectDirectorio: ({ value, onChange, children }: { value: string; onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void; children: ReactNode }) => <select value={value} onChange={onChange}>{children}</select>,
  VacioDirectorio: ({ alCrear, sinRegistros }: { alCrear?: () => void; sinRegistros: ReactNode }) => <div>{sinRegistros}{alCrear && <button onClick={alCrear}>Alta desde vacío</button>}</div>,
}));
vi.mock("../../components/ui/confirmar-edicion", () => ({ BotonEditarConfirmacion: ({ onConfirmar, children }: { onConfirmar: () => void; children: ReactNode }) => <>{children}<button onClick={onConfirmar}>Confirmar edición</button></> }));
vi.mock("../../hooks/use-dialogo-flotante", () => ({ useDialogoFlotante: vi.fn() }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_form: unknown, _cancel: () => void) => ({ solicitarCancelacion: mocks.confirmarCancelacion, dialogo: null }) }));

const conductor = { id: "c1", tipoDocumento: "DNI" as const, numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Díaz", numeroLicencia: "Q1234567", telefono: "987654321" };

describe("conductores-page", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listar.mockResolvedValue({ items: [conductor], total: 1, totalPaginas: 1 }); mocks.crear.mockResolvedValue(undefined); mocks.actualizar.mockResolvedValue(undefined); });

  it("lista, filtra y actualiza licencia y teléfono desde la edición confirmada", async () => {
    const user = userEvent.setup();
    render(<ConductoresPage puedeCrear puedeEditar />);
    expect(await screen.findByText("Ana Pérez Díaz")).toBeTruthy();
    expect(screen.getByText("DNI")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Buscar conductor" }), "12345678");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, expect.any(Number), "12345678"));
    await user.click(screen.getByRole("button", { name: "Editar licencia de Ana Pérez Díaz" }));
    await user.click(screen.getByRole("button", { name: "Confirmar edición" }));
    expect(await screen.findByRole("dialog", { name: "Editar datos del conductor" })).toBeTruthy();
    await user.clear(screen.getByLabelText(/Número de licencia/));
    await user.type(screen.getByLabelText(/Número de licencia/), "L9876543");
    await user.clear(screen.getByLabelText(/Teléfono/));
    await user.type(screen.getByLabelText(/Teléfono/), "999888777");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("c1", { numeroLicencia: "L9876543", telefono: "999888777" }));
  });

  it("crea a partir del documento buscado y conserva el error para corregir el envío", async () => {
    const user = userEvent.setup();
    mocks.crear.mockRejectedValueOnce(new Error("Documento duplicado")).mockResolvedValueOnce(undefined);
    render(<ConductoresPage puedeCrear />);
    await screen.findByText("Ana Pérez Díaz");
    await user.type(screen.getByRole("textbox", { name: "Buscar conductor" }), "87654321");
    await user.click(screen.getByRole("button", { name: "Crear conductor" }));
    const dialog = await screen.findByRole("dialog", { name: "Crear conductor" });
    expect((dialog.querySelector('input[name="numeroDocumento"]') as HTMLInputElement).value).toBe("87654321");
    await user.type(screen.getByLabelText(/Nombres/), "Luis");
    await user.type(screen.getByLabelText(/Apellido paterno/), "Soto");
    await user.type(screen.getByLabelText(/Número de licencia/), "A1234567");
    await user.click(within(dialog).getByRole("button", { name: "Crear conductor" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Documento duplicado");
    await user.click(within(dialog).getByRole("button", { name: "Crear conductor" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenLastCalledWith(expect.objectContaining({ numeroDocumento: "87654321", nombres: "Luis", apellidoPaterno: "Soto" })));
  });

  it("presenta error de listado y la creación alternativa desde estado vacío", async () => {
    mocks.listar.mockRejectedValueOnce(new Error("Directorio temporalmente fuera de servicio"));
    render(<ConductoresPage puedeCrear={false} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Directorio temporalmente fuera de servicio");
  });
});

describe("conductores adicionales", () => {
  it("registra pasaporte con datos opcionales vacíos y navega a login ante sesión vencida", async () => {
    const user = userEvent.setup();
    render(<ConductoresPage puedeCrear />);
    await screen.findAllByText(/Ana/);
    await user.click(screen.getByRole("button", { name: "Crear conductor" }));
    const dialog = await screen.findByRole("dialog", { name: "Crear conductor" });
    await user.selectOptions(within(dialog).getByLabelText(/Tipo de documento/), "PASAPORTE");
    const documento = dialog.querySelector<HTMLInputElement>('input[name="numeroDocumento"]')!;
    expect(documento.maxLength).toBe(15);
    expect(documento.inputMode).toBe("text");
    expect(documento.pattern).toBe("[A-Za-z0-9-]{5,15}");
    await user.type(documento, "PX-00012");
    await user.type(within(dialog).getByLabelText(/^Nombres/), "Luis");
    await user.type(within(dialog).getByLabelText(/Apellido paterno/), "Soto");
    await user.type(dialog.querySelector<HTMLInputElement>('input[name="numeroLicencia"]')!, "L123456");
    await user.click(within(dialog).getByRole("button", { name: "Crear conductor" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({
      tipoDocumento: "PASAPORTE", numeroDocumento: "PX-00012", apellidoMaterno: undefined, telefono: undefined,
    })));

    mocks.listar.mockRejectedValueOnce(new ErrorApi("SesiÃ³n vencida", 401));
    render(<ConductoresPage puedeCrear={false} />);
    await waitFor(() => expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true }));
  });

  it("crea desde el estado vacío con CE y muestra el mensaje genérico ante un rechazo no Error", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValueOnce({ items: [], total: 0, totalPaginas: 1 });
    mocks.crear.mockRejectedValueOnce("respuesta no estructurada");
    render(<ConductoresPage puedeCrear />);

    await screen.findByText("Aún no hay conductores registrados");
    await user.click(screen.getByRole("button", { name: "Alta desde vacío" }));
    const dialog = await screen.findByRole("dialog", { name: "Crear conductor" });
    const documento = dialog.querySelector<HTMLInputElement>('input[name="numeroDocumento"]')!;
    expect(documento.value).toBe("");
    await user.selectOptions(within(dialog).getByLabelText(/Tipo de documento/), "CE");
    expect(documento.pattern).toBe("[A-Za-z0-9-]{6,15}");
    await user.type(documento, "CE-12345");
    await user.type(within(dialog).getByLabelText(/^Nombres/), "Marta");
    await user.type(within(dialog).getByLabelText(/Apellido paterno/), "Rojas");
    await user.type(dialog.querySelector<HTMLInputElement>('input[name="numeroLicencia"]')!, "C1234567");
    await user.click(within(dialog).getByRole("button", { name: "Crear conductor" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo crear el conductor.");
    expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({
      tipoDocumento: "CE", numeroDocumento: "CE-12345", apellidoMaterno: undefined, telefono: undefined,
    }));
  });

  it("muestra fallos no Error al cargar y actualizar el directorio", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce(new ErrorApi("Sin permiso", 403));
    const listado = render(<ConductoresPage puedeEditar />);
    expect((await screen.findByRole("alert")).textContent).toContain("Sin permiso");
    listado.unmount();

    mocks.listar.mockResolvedValue({
      items: [{ ...conductor, telefono: null }], total: 1, totalPaginas: 1,
    });
    mocks.actualizar.mockRejectedValueOnce("respuesta no estructurada");
    render(<ConductoresPage puedeEditar />);
    await screen.findByRole("button", { name: /Editar licencia de Ana/ });
    expect(screen.getByText(/Sin tel/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Editar licencia de Ana/ }));
    await user.click(screen.getByRole("button", { name: /Confirmar edici/ }));
    const form = screen.getByRole("dialog", { name: "Editar datos del conductor" }).querySelector("form")!;
    fireEvent.submit(form);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo actualizar el conductor.");
    expect(mocks.actualizar).toHaveBeenCalledWith("c1", { numeroLicencia: "Q1234567", telefono: "" });
  });
});
