import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CobroVenta, parteCobroVacia, type ParteCobro } from "./cobro-venta";

const mocks = vi.hoisted(() => ({ opciones: vi.fn() }));
vi.mock("../../services/finanzas.service", () => ({ servicioFinanzas: { opciones: mocks.opciones } }));

const cuentas = [
  { id: "cash-1", tipo: "EFECTIVO", nombre: "Caja principal", entidad: null, moneda: "PEN", activa: true, numeroTarjeta: null },
  { id: "bank-1", tipo: "BANCO", nombre: "Cuenta corriente", entidad: "Banco Uno", moneda: "PEN", activa: true, numeroTarjeta: null },
  { id: "wallet-usd", tipo: "BILLETERA", nombre: "Billetera USD", entidad: null, moneda: "USD", activa: true, numeroTarjeta: null },
  { id: "inactive", tipo: "EFECTIVO", nombre: "Caja inactiva", entidad: null, moneda: "PEN", activa: false, numeroTarjeta: null },
];

function Harness({ inicial = [parteCobroVacia()], total = 100 }: { inicial?: ParteCobro[]; total?: number }) {
  const [partes, setPartes] = useState(inicial);
  return <CobroVenta partes={partes} total={total} onChange={setPartes} />;
}

describe("CobroVenta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.opciones.mockResolvedValue(cuentas);
  });

  it("filtra cuentas no activas o con moneda distinta y selecciona sola la única cuenta compatible", async () => {
    mocks.opciones.mockResolvedValue([cuentas[0], cuentas[2], cuentas[3]]);
    render(<Harness />);
    await waitFor(() => expect((screen.getByRole("combobox", { name: "Cuenta 1 del cobro" }) as HTMLSelectElement).value).toBe("cash-1"));
    expect(screen.getByRole("option", { name: "Caja principal" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Billetera USD" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Caja inactiva" })).toBeNull();
    expect(screen.getByRole("group", { name: "Cobro de la venta" })).toBeTruthy();
  });

  it("divide el pago entre cuentas, calcula el resto, cambio y permite quitar una parte", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const primera = await screen.findByRole("combobox", { name: "Cuenta 1 del cobro" });
    await user.selectOptions(primera, "cash-1");
    await user.click(screen.getByRole("button", { name: "Agregar cuenta" }));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Cuenta 2 del cobro" }), "bank-1");
    await user.clear(screen.getByRole("spinbutton", { name: "Importe de la cuenta 1" }));
    await user.type(screen.getByRole("spinbutton", { name: "Importe de la cuenta 1" }), "40");
    expect(screen.getByText("Resto").parentElement?.textContent).toContain("60.00");
    await user.type(screen.getByRole("spinbutton", { name: "Efectivo recibido en la cuenta 1" }), "50");
    expect(screen.getByText("Vuelto").parentElement?.textContent).toContain("10.00");
    await user.click(screen.getByRole("button", { name: "Quitar cuenta 2 del cobro" }));
    expect(screen.queryByRole("combobox", { name: "Cuenta 2 del cobro" })).toBeNull();
  });

  it("muestra carga, error y ausencia de cuentas configuradas", async () => {
    let rechazar!: (error: Error) => void;
    mocks.opciones.mockReturnValueOnce(new Promise((_, reject) => { rechazar = reject; }));
    const vista = render(<Harness />);
    expect(screen.getByText("Cargando tus cuentas…")).toBeTruthy();
    rechazar(new Error("Fallo de red"));
    expect(await screen.findByText("No se pudieron cargar las cuentas configuradas.")).toBeTruthy();
    vista.unmount();

    mocks.opciones.mockResolvedValueOnce([]);
    render(<MemoryRouter><Harness /></MemoryRouter>);
    expect(await screen.findByRole("link", { name: "Cuentas y medios" })).toBeTruthy();
  });
});
