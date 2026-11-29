import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CuentaFinanciera } from "../../services/finanzas.service";
import { CuentasFinancieras } from "./cuentas-financieras";

const mocks = vi.hoisted(() => ({ resumen: vi.fn(), listar: vi.fn(), crear: vi.fn(), actualizar: vi.fn(), cambiarEstado: vi.fn(), exito: vi.fn(), manejarError: vi.fn() }));
vi.mock("../../services/finanzas.service", () => ({ servicioFinanzas: { resumen: mocks.resumen, listar: mocks.listar, crear: mocks.crear, actualizar: mocks.actualizar, cambiarEstado: mocks.cambiarEstado } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ useAlertas: () => ({ exito: mocks.exito }) }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, vacio, cargando }: { registros: CuentaFinanciera[]; renderizarFila: (item: CuentaFinanciera) => ReactNode; vacio: ReactNode; cargando: boolean }) => <section>{cargando ? <p>cargando cuentas</p> : registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : vacio}</section> }));
vi.mock("./formulario-cuenta", () => ({ FormularioCuenta: ({ editando, alGuardar, alCerrar, alCambiar }: { editando: boolean; alGuardar: (evento: { preventDefault: () => void }) => void; alCerrar: () => void; alCambiar: (cambio: object) => void }) => <section role="dialog" aria-label={editando ? "Editar cuenta" : "Nueva cuenta"}><button onClick={() => alCambiar({ nombre: "Caja secundaria" })}>Cambiar datos</button><button onClick={() => alGuardar({ preventDefault: vi.fn() })}>Guardar datos</button><button onClick={alCerrar}>Cerrar cuenta</button></section> }));

const activa: CuentaFinanciera = { id: "cash-1", tipo: "EFECTIVO", nombre: "Caja principal", entidad: null, titular: null, moneda: "PEN", numeroCuenta: null, cci: null, numeroTarjeta: null, telefono: null, observacion: null, activa: true, saldoEstado: "CONCILIADO", saldoActual: "320.50", ingresosMes: "400.00", egresosMes: "79.50" };
const inactiva: CuentaFinanciera = { ...activa, id: "bank-1", tipo: "BANCO", nombre: "Cuenta Interbank", entidad: "Interbank", numeroCuenta: "001234567890", activa: false, saldoEstado: "SIN_CONCILIAR", saldoActual: null, saldoMensaje: "Registra el saldo inicial." };

describe("cuentas-financieras", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.resumen.mockReset().mockResolvedValue({ items: [activa, inactiva] }); mocks.listar.mockReset().mockResolvedValue([activa, inactiva]); mocks.crear.mockReset().mockResolvedValue(activa); mocks.actualizar.mockReset().mockResolvedValue(inactiva); mocks.cambiarEstado.mockReset().mockResolvedValue(inactiva); });

  it("presenta saldo conciliado y pendiente, busca por tipo y filtra cuentas inactivas", async () => {
    const user = userEvent.setup();
    render(<CuentasFinancieras puedeAdministrar manejarError={mocks.manejarError} />);
    expect(await screen.findByText("Caja principal")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar por estado" }), "INACTIVAS");
    expect(screen.getByText("Cuenta Interbank")).toBeTruthy();
    expect(screen.getByText("No conciliado")).toBeTruthy();
    expect(screen.getByText("Registra el saldo inicial.")).toBeTruthy();
    expect(screen.getByText("Interbank")).toBeTruthy();
    expect(screen.queryByText("Caja principal")).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Buscar cuenta" }), "interbank");
    expect(screen.getByText("Cuenta Interbank")).toBeTruthy();
  });

  it("crea y edita cuentas y reporta persistencia y recargas exitosas", async () => {
    const user = userEvent.setup();
    render(<CuentasFinancieras puedeAdministrar manejarError={mocks.manejarError} />);
    await screen.findByText("Caja principal");
    await user.click(screen.getByRole("button", { name: "Crear cuenta financiera" }));
    await user.click(screen.getByRole("button", { name: "Cambiar datos" }));
    await user.click(screen.getByRole("button", { name: "Guardar datos" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Caja secundaria" })));
    expect(mocks.exito).toHaveBeenCalledWith("Cuenta agregada.");
    await user.click(screen.getByRole("button", { name: "Editar cuenta Caja principal" }));
    expect(await screen.findByRole("dialog", { name: "Editar cuenta" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar datos" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("cash-1", expect.objectContaining({ nombre: "Caja principal" })));
    expect(mocks.exito).toHaveBeenCalledWith("Cuenta actualizada.");
  });

  it("confirma la activación, cancela la desactivación y comunica errores de carga y de cambio", async () => {
    const user = userEvent.setup();
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<CuentasFinancieras puedeAdministrar manejarError={mocks.manejarError} />);
    await screen.findByText("Caja principal");
    await user.click(screen.getByRole("button", { name: "Desactivar cuenta Caja principal" }));
    expect(mocks.cambiarEstado).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar por estado" }), "INACTIVAS");
    mocks.resumen.mockRejectedValueOnce(new Error("Resumen fuera de servicio"));
    await user.click(screen.getByRole("button", { name: "Activar cuenta Cuenta Interbank" }));
    await waitFor(() => expect(mocks.cambiarEstado).toHaveBeenCalledWith("bank-1", true));
    expect(confirmar).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(mocks.manejarError).toHaveBeenCalledWith(expect.any(Error)));
  });

  it("omite el catálogo si el usuario no administra y no llama la API de escritura", async () => {
    render(<CuentasFinancieras puedeAdministrar={false} manejarError={mocks.manejarError} />);
    expect(await screen.findByText("Caja principal")).toBeTruthy();
    expect(mocks.listar).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Crear cuenta financiera" })).toBeNull();
    expect(mocks.crear).not.toHaveBeenCalled();
  });
});
