import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPOS_FICHA } from "../../domain/mototaxis/ficha-unidad";
import { UnidadMototaxiVenta } from "./unidad-mototaxi-venta";

const mocks = vi.hoisted(() => ({ unidades: vi.fn(), registrar: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { unidadesMototaxi: mocks.unidades } }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { registrarFicha: mocks.registrar }, hexColorMototaxi: () => "#000" }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <div role="alert">{mensaje}</div> }));

const unidad = (id: string) => ({ id, vin: `SERIE-${id}`, numeroMotor: `MOTOR-${id}`, anioModelo: 2027, color: "AZUL", categoriaVehicular: "L5", formulaRodante: "3X2", combustible: "GLP", torque: "HT", carroceria: "PASAJEROS" });
const props = { modelo: { mototaxiModeloId: "m1", codigo: "M", marca: "Atul", modelo: "RIK", version: null, precioVenta: "1", stockDisponible: 12, categoriaVehicular: "L5" }, fichaObligatoria: true, nombre: "Atul RIK", ocupadas: ["b"], onElegir: vi.fn() };

describe("UnidadMototaxiVenta", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.unidades.mockResolvedValue([unidad("a"), unidad("b")]); });

  it("ofrece solo las series libres y muestra la ficha de la elegida", async () => {
    const { rerender } = render(<UnidadMototaxiVenta {...props} />);
    expect(await screen.findByRole("button", { name: "Vender la serie SERIE-a" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /SERIE-b/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Vender la serie SERIE-a" }));
    expect(props.onElegir).toHaveBeenCalledWith("a");
    rerender(<UnidadMototaxiVenta {...props} unidadId="a" />);
    expect(screen.getByText("Serie SERIE-a")).toBeTruthy();
    expect(screen.getByText("MOTOR-a")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Vender la serie/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));
    expect(props.onElegir).toHaveBeenLastCalledWith(undefined);
  });

  it("registra la ficha de una mototaxi en stock y la elige", async () => {
    mocks.unidades.mockResolvedValueOnce([]);
    mocks.registrar.mockRejectedValueOnce(new Error("Serie repetida")).mockResolvedValueOnce({ id: "a" });
    render(<UnidadMototaxiVenta {...props} />);
    expect((await screen.findByLabelText("Categoría de Atul RIK") as HTMLInputElement).value).toBe("L5");
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar esta mototaxi" }));
    expect(screen.getByRole("alert").textContent).toContain("falta serie");
    expect(screen.getByLabelText("Serie de Atul RIK").getAttribute("aria-invalid")).toBe("true");
    for (const { campo, etiqueta } of CAMPOS_FICHA) fireEvent.change(screen.getByLabelText(`${etiqueta} de Atul RIK`), { target: { value: campo === "anioModelo" ? "2027" : "dato" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar esta mototaxi" }));
    expect(await screen.findByText("Serie repetida")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar esta mototaxi" }));
    await waitFor(() => expect(props.onElegir).toHaveBeenCalledWith("a"));
    expect(mocks.registrar).toHaveBeenLastCalledWith("m1", expect.objectContaining({ vin: "DATO", anioModelo: 2027 }));
  });

  it("en una nota de venta la ficha es opcional", async () => {
    mocks.unidades.mockResolvedValueOnce([]);
    render(<UnidadMototaxiVenta {...props} fichaObligatoria={false} />);
    fireEvent.click(await screen.findByRole("button", { name: /Registrar los datos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar registro" }));
    expect(screen.queryByLabelText("Serie de Atul RIK")).toBeNull();
  });

  it("avisa si no carga las series", async () => {
    mocks.unidades.mockRejectedValueOnce(new Error("Sin red"));
    render(<UnidadMototaxiVenta {...props} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Sin red");
  });
});
