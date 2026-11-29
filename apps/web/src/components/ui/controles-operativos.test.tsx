import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccionIcono } from "./accion-icono";
import { SelectorCuentaFinanciera } from "../finanzas/selector-cuenta-financiera/selector-cuenta-financiera";
import { LineaEdicionNota } from "../../pages/ventas-page/linea-edicion-nota";
import type { LineaEdicion } from "../../domain/ingresos/edicion-nota-venta";
import type { CuentaFinanciera } from "../../services/finanzas.service";

const mocks = vi.hoisted(() => ({ opciones: vi.fn() }));
vi.mock("../../services/finanzas.service", () => ({ servicioFinanzas: { opciones: mocks.opciones } }));
vi.mock("./notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje?: string }) => mensaje ? <div>{mensaje}</div> : null }));

const cuenta = (extra: Partial<CuentaFinanciera> = {}) => ({
  id: "caja-1", nombre: "Caja principal", tipo: "EFECTIVO", moneda: "PEN", activa: true, saldoActual: "100", entidad: null,
  numeroTarjeta: null, ...extra,
} as CuentaFinanciera);

describe("controles reutilizables de operaciones", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.opciones.mockResolvedValue([cuenta()]); });

  it("pide confirmación al editar y ejecuta directamente las demás acciones", () => {
    const editar = vi.fn(); const eliminar = vi.fn();
    render(<><AccionIcono accion="editar" etiqueta="Editar cliente Ana" onClick={editar} /><AccionIcono accion="eliminar" etiqueta="Eliminar cliente Ana" onClick={eliminar} /></>);
    fireEvent.click(screen.getByRole("button", { name: "Editar cliente Ana" }));
    expect(editar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, editar" }));
    expect(editar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar cliente Ana" }));
    expect(eliminar).toHaveBeenCalledOnce();
  });

  it("renderiza líneas de repuesto y servicio con edición, bloqueo y retiro", () => {
    const onCambiar = vi.fn(); const onQuitar = vi.fn();
    const base = { clave: "linea-1", descripcion: "Filtro de aire", cantidad: "2", precio: "10", descuento: "1", bloqueo: null, afectacionIgv: "GRAVADO" };
    const { rerender } = render(<LineaEdicionNota linea={{ ...base, tipo: "PRODUCTO", detalle: "Unidad" } as LineaEdicion} numero={1} onCambiar={onCambiar} onQuitar={onQuitar} />);
    fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Descuento"), { target: { value: "2" } });
    expect(onCambiar).toHaveBeenNthCalledWith(1, { cantidad: "3" });
    expect(onCambiar).toHaveBeenNthCalledWith(2, { descuento: "2" });
    fireEvent.click(screen.getByRole("button", { name: /Quitar línea 1/ }));
    expect(onQuitar).toHaveBeenCalledOnce();
    rerender(<LineaEdicionNota linea={{ ...base, tipo: "SERVICIO", descripcion: "Afinación" } as LineaEdicion} numero={2} onCambiar={onCambiar} onQuitar={onQuitar} />);
    fireEvent.change(screen.getByLabelText("Servicio"), { target: { value: "Afinación completa" } });
    expect(onCambiar).toHaveBeenLastCalledWith({ descripcion: "Afinación completa" });
    rerender(<LineaEdicionNota linea={{ ...base, tipo: "MOTOTAXI", descripcion: "Modelo M1", bloqueo: "Ya emitida." } as LineaEdicion} numero={3} onCambiar={onCambiar} onQuitar={onQuitar} />);
    expect(screen.getByText(/No se puede cambiar su cantidad ni quitarla/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Quitar línea/ })).toBeNull();
    expect((screen.getByLabelText("Cantidad") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Precio unitario") as HTMLInputElement).disabled).toBe(true);
  });

  it("carga cuentas PEN activas, selecciona una opción compatible y permite elegir otra", async () => {
    const onChange = vi.fn();
    mocks.opciones.mockResolvedValue([cuenta(), cuenta({ id: "dolares", nombre: "Caja USD", moneda: "USD" }), cuenta({ id: "inactiva", activa: false })]);
    render(<SelectorCuentaFinanciera value="" medioActual="EFECTIVO" onChange={onChange} />);
    expect(screen.getByText(/Cargando tus cuentas/)).toBeTruthy();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("caja-1", "EFECTIVO"));
    const select = screen.getByRole("combobox");
    expect(select.querySelectorAll("option")).toHaveLength(2);
    fireEvent.change(select, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("", "");
    fireEvent.change(select, { target: { value: "caja-1" } });
    expect(onChange).toHaveBeenLastCalledWith("caja-1", "EFECTIVO");
  });

  it("presenta alternativas cuando faltan cuentas o no se pueden consultar", async () => {
    const onChange = vi.fn();
    mocks.opciones.mockResolvedValueOnce([]);
    const { unmount } = render(<MemoryRouter><SelectorCuentaFinanciera value="" medioActual="TARJETA" onChange={onChange} mostrarAyudaMedio={false} /></MemoryRouter>);
    expect(await screen.findByRole("link", { name: "Abrir Cuentas y medios" })).toBeTruthy();
    unmount();
    mocks.opciones.mockRejectedValueOnce(new Error("fallo"));
    render(<MemoryRouter><SelectorCuentaFinanciera value="" medioActual="TARJETA" onChange={onChange} /></MemoryRouter>);
    expect(await screen.findByText("No se pudieron cargar las cuentas configuradas.")).toBeTruthy();
    expect(screen.getByText("Cuentas no disponibles")).toBeTruthy();
  });
});
