import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ModeloMototaxi } from "../../services/mototaxis.service";
import { FormularioGarantiaModelo } from "./formulario-garantia-modelo";

const mocks = vi.hoisted(() => ({ leer: vi.fn(), guardar: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { garantiaModelo: mocks.leer, guardarGarantiaModelo: mocks.guardar } }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: React.ReactNode; pie?: React.ReactNode; onCerrar?: () => void }) => <section role="dialog" aria-label={titulo} data-close={Boolean(onCerrar)}>{children}<footer>{pie}</footer></section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar?: () => void }) => <div role="alert">{mensaje}{onCerrar && <button onClick={onCerrar}>Cerrar alerta</button>}</div> }));
vi.mock("../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_form: unknown, alCerrar: () => void) => ({ solicitarCancelacion: alCerrar, dialogo: null }) }));
vi.mock("../../hooks/use-errores-validacion", () => ({ useErroresValidacion: () => ({ errores: {}, propsFormulario: {} }) }));

const modelo: ModeloMototaxi = { id: "m1", codigo: "MOTO-1", marcaId: "bajaj", marca: "Bajaj", nombre: "RE 4S", version: "2026", precioVenta: "12000", stockDisponible: 2, precioProgramado: null, precioProgramadoDesde: null, categoriaVehicular: "L5", fabricante: null, paisFabricacion: null, marcaMotor: null, modeloMotor: null, tipoMototaxi: null, tipoRefrigeracion: null, tipoMotor: null, coloresDisponibles: [], cilindradaCc: null, combustible: null, transmision: null, carroceria: null, capacidadAsientos: null, capacidadCargaKg: null, especificacionesAdicionales: null, activo: true };

describe("política de garantía de modelo", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.leer.mockResolvedValue(null); mocks.guardar.mockResolvedValue({}); });

  it("carga la configuración vacía, guarda vigencia y condiciones", async () => {
    const user = userEvent.setup(); const alGuardar = vi.fn();
    render(<FormularioGarantiaModelo modelo={modelo} puedeEditar alCerrar={vi.fn()} alGuardar={alGuardar} />);
    expect(await screen.findByRole("heading", { name: /Vigencia/ })).toBeTruthy();
    await user.clear(screen.getByLabelText(/Duración/)); await user.type(screen.getByLabelText(/Duración/), "24");
    await user.type(screen.getByLabelText(/¿Qué cubre la garantía/), "Motor y caja");
    await user.type(screen.getByLabelText(/¿Qué no cubre/), "Llantas");
    await user.click(screen.getByRole("button", { name: "Guardar garantía" }));
    await waitFor(() => expect(mocks.guardar).toHaveBeenCalledWith("m1", { activa: true, mesesVigencia: 24, alcance: "Motor y caja", exclusiones: "Llantas" }));
    expect(alGuardar).toHaveBeenCalled();
  });

  it("lee una garantía existente y desactiva los campos cuando se consulta o se inhabilita", async () => {
    mocks.leer.mockResolvedValue({ activa: false, mesesVigencia: 6, alcance: "Motor", exclusiones: null });
    const { rerender } = render(<FormularioGarantiaModelo modelo={modelo} puedeEditar={false} alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    expect((await screen.findByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText(/Duración/) as HTMLInputElement).matches(":disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Guardar garantía" })).toBeNull();
    expect(screen.getByText(/Tu perfil permite consultar/)).toBeTruthy();
    rerender(<FormularioGarantiaModelo modelo={modelo} puedeEditar alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    expect(await screen.findByRole("button", { name: "Guardar garantía" })).toBeTruthy();
    expect((screen.getByLabelText(/Duración/) as HTMLInputElement).matches(":disabled")).toBe(true);
  });

  it("informa error de lectura y evita guardar, y permite cerrar la notificación", async () => {
    mocks.leer.mockRejectedValueOnce(new Error("No se pudo leer"));
    const user = userEvent.setup(); const guardar = vi.fn();
    render(<FormularioGarantiaModelo modelo={modelo} puedeEditar alCerrar={vi.fn()} alGuardar={guardar} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Guardar garantía" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cerrar alerta" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(guardar).not.toHaveBeenCalled();
  });

  it("muestra fallos al guardar y permite desactivar la garantía", async () => {
    mocks.leer.mockResolvedValue({ activa: true, mesesVigencia: 12, alcance: "Cubierta", exclusiones: "" });
    mocks.guardar.mockRejectedValueOnce(new Error("Sin permiso de escritura"));
    const user = userEvent.setup();
    render(<FormularioGarantiaModelo modelo={modelo} puedeEditar alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Guardar garantía" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Sin permiso de escritura");
    await user.click(screen.getByRole("checkbox"));
    expect((screen.getByLabelText(/Duración/) as HTMLInputElement).matches(":disabled")).toBe(true);
  });
});
