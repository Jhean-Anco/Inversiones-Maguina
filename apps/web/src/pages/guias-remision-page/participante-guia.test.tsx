import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConductorGuia, TransportistaGuia } from "./participante-guia";

const mocks = vi.hoisted(() => ({ listarConductores: vi.fn(), crearConductor: vi.fn(), listarTransportistas: vi.fn() }));
vi.mock("../../services/conductores.service", () => ({ servicioConductores: { listar: mocks.listarConductores, crear: mocks.crearConductor } }));
vi.mock("../../services/transportistas.service", () => ({ servicioTransportistas: { listar: mocks.listarTransportistas } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));

describe("participantes de guía", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listarConductores.mockResolvedValue([]); mocks.listarTransportistas.mockResolvedValue([]); });

  it("busca y selecciona transportista, y permite cambiarlo", async () => {
    const user = userEvent.setup();
    mocks.listarTransportistas.mockResolvedValue([{ id: "t1", nombre: "Repartos Sur", numeroDocumento: "20123456789" }]);
    render(<TransportistaGuia />);
    await user.type(screen.getByRole("searchbox", { name: "Buscar transportista" }), "repartos");
    await waitFor(() => expect(mocks.listarTransportistas).toHaveBeenLastCalledWith("repartos"));
    await user.click(await screen.findByRole("listitem"));
    expect(screen.getByDisplayValue("t1")).toBeTruthy();
    expect(screen.getByText("Repartos Sur")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cambiar transportista" }));
    expect(screen.getByRole("searchbox", { name: "Buscar transportista" })).toBeTruthy();
  });

  it("muestra errores de búsqueda y permite registrar un conductor con datos completos", async () => {
    const user = userEvent.setup();
    mocks.listarConductores.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Error al buscar"));
    render(<ConductorGuia />);
    const buscar = screen.getByRole("searchbox", { name: "Buscar conductor" });
    await user.type(buscar, "12345678");
    expect((await screen.findByRole("alert")).textContent).toContain("Error al buscar");
    await user.click(await screen.findByRole("button", { name: /Registrar conductor/ }));
    await user.type(screen.getByLabelText(/Nombres/), "Elena");
    await user.type(screen.getByLabelText(/Apellido paterno/), "Rojas");
    await user.type(screen.getByLabelText(/Licencia/), "Q1234567");
    mocks.crearConductor.mockResolvedValue({ id: "c1", nombres: "Elena", apellidoPaterno: "Rojas", apellidoMaterno: "", numeroDocumento: "12345678", numeroLicencia: "Q1234567", tipoDocumento: "DNI" });
    await user.click(screen.getByRole("button", { name: "Guardar conductor" }));
    await waitFor(() => expect(mocks.crearConductor).toHaveBeenCalledWith(expect.objectContaining({ numeroDocumento: "12345678", nombres: "Elena", apellidoPaterno: "Rojas", numeroLicencia: "Q1234567" })));
    expect(screen.getByText("Elena Rojas")).toBeTruthy();
  });

  it("valida campos requeridos y deja visible un error de registro", async () => {
    const user = userEvent.setup();
    mocks.crearConductor.mockRejectedValue(new Error("Licencia duplicada"));
    render(<ConductorGuia />);
    await user.click(await screen.findByRole("button", { name: "Registrar conductor" }));
    await user.click(screen.getByRole("button", { name: "Guardar conductor" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Completa los datos requeridos");
    await user.type(screen.getByLabelText(/Nombres/), "Luis");
    await user.type(screen.getByLabelText(/Apellido paterno/), "Soto");
    await user.type(screen.getByLabelText(/Número de documento/), "87654321");
    await user.type(screen.getByLabelText(/Licencia/), "L1234567");
    await user.click(screen.getByRole("button", { name: "Guardar conductor" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
