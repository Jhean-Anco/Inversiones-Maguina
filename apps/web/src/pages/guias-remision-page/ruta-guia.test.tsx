import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RutaGuia } from "./ruta-guia";

const mocks = vi.hoisted(() => ({ listarUbigeos: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { listarUbigeos: mocks.listarUbigeos } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <div role="alert">{mensaje}</div> }));
vi.mock("./campos-guia", () => ({
  claseCampoGuia: "",
  SeccionGuia: ({ children, titulo }: { children: React.ReactNode; titulo: string }) => <section aria-label={titulo}>{children}</section>,
  SelectGuia: (props: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...props} />,
}));

const ubigeos = [
  { codigo: "120101", departamento: "Junín", provincia: "Huancayo", distrito: "Huancayo" },
  { codigo: "120114", departamento: "Junín", provincia: "Huancayo", distrito: "El Tambo" },
  { codigo: "120201", departamento: "Junín", provincia: "Concepción", distrito: "Concepción" },
  { codigo: "150101", departamento: "Lima", provincia: "Lima", distrito: "Lima" },
];

describe("RutaGuia", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listarUbigeos.mockResolvedValue(ubigeos); });

  it("carga ubigeos y filtra en cascada departamentos, provincias y distritos para cada punto", async () => {
    render(<RutaGuia />);
    const departamento = screen.getByLabelText("Departamento de partida") as HTMLSelectElement;
    const provincia = screen.getByLabelText("Provincia de partida") as HTMLSelectElement;
    const distrito = screen.getByLabelText("Distrito de partida") as HTMLSelectElement;
    expect(screen.getAllByRole("option", { name: /Cargando/ })).toHaveLength(2);
    expect(provincia.disabled).toBe(true);
    expect(distrito.disabled).toBe(true);

    await waitFor(() => expect(screen.getAllByRole("option", { name: "Junín" })).toHaveLength(2));
    fireEvent.change(departamento, { target: { value: "Junín" } });
    expect(provincia.disabled).toBe(false);
    expect(screen.getAllByRole("option", { name: "Huancayo" })).toHaveLength(1);
    expect(screen.getByRole("option", { name: "Concepción" })).toBeTruthy();
    fireEvent.change(provincia, { target: { value: "Huancayo" } });
    expect(distrito.disabled).toBe(false);
    expect(screen.getByRole("option", { name: "El Tambo" })).toBeTruthy();
    fireEvent.change(distrito, { target: { value: "120114" } });
    expect(distrito.value).toBe("120114");

    const llegadaDepartamento = screen.getByLabelText("Departamento de llegada") as HTMLSelectElement;
    fireEvent.change(llegadaDepartamento, { target: { value: "Lima" } });
    const llegadaProvincia = screen.getByLabelText("Provincia de llegada") as HTMLSelectElement;
    fireEvent.change(llegadaProvincia, { target: { value: "Lima" } });
    fireEvent.change(screen.getByLabelText("Distrito de llegada"), { target: { value: "150101" } });
    expect((screen.getByLabelText("Distrito de llegada") as HTMLSelectElement).value).toBe("150101");
    expect(mocks.listarUbigeos).toHaveBeenCalledOnce();
  });

  it("muestra un error de servicio y usa un mensaje alternativo para fallos no Error", async () => {
    mocks.listarUbigeos.mockRejectedValueOnce(new Error("Servicio de ubigeos no disponible"));
    const { unmount } = render(<RutaGuia />);
    expect((await screen.findByRole("alert")).textContent).toContain("Servicio de ubigeos no disponible");
    unmount();

    mocks.listarUbigeos.mockRejectedValueOnce({ detalle: "desconocido" });
    render(<RutaGuia />);
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudieron cargar los ubigeos.");
  });
});
