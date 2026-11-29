import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { DatosCuentaFinanciera } from "../../services/finanzas.service";
import { FormularioCuenta } from "./formulario-cuenta";

const formulario = (tipo: DatosCuentaFinanciera["tipo"] = "EFECTIVO"): DatosCuentaFinanciera => ({
  tipo, nombre: "Caja principal", entidad: "Banco Uno", titular: "Inversiones Magina", moneda: "PEN", saldoInicial: "100.00", fechaSaldoInicial: "2026-11-28",
  numeroCuenta: "1234567890", cci: "002123456789", numeroTarjeta: "1234", telefono: "999111222", observacion: "Cuenta operativa",
});

describe("FormularioCuenta", () => {
  it("presenta creación de cuenta en efectivo y envía el tipo y nombre modificados", () => {
    const alCambiar = vi.fn();
    const alGuardar = vi.fn();
    render(<FormularioCuenta editando={false} formulario={formulario()} guardando={false} alCambiar={alCambiar} alGuardar={alGuardar} alCerrar={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Crear cuenta financiera" })).toBeTruthy();
    expect((screen.getByLabelText(/Nombre para identificarla/) as HTMLInputElement).placeholder).toBe("Ej. Caja principal");
    expect(screen.queryByLabelText(/^Banco \*/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Tipo de cuenta *"), { target: { value: "BANCO" } });
    fireEvent.change(screen.getByLabelText(/Nombre para identificarla/), { target: { value: "Caja secundaria" } });
    fireEvent.submit(document.getElementById("finanzas-cuenta-form")!);
    expect(alCambiar).toHaveBeenCalledWith({ tipo: "BANCO" });
    expect(alCambiar).toHaveBeenCalledWith({ nombre: "Caja secundaria" });
    expect(alGuardar).toHaveBeenCalledOnce();
  });

  it("muestra y actualiza los campos de conciliación para una cuenta bancaria", () => {
    const alCambiar = vi.fn();
    render(<FormularioCuenta editando formulario={formulario("BANCO")} guardando={false} alCambiar={alCambiar} alGuardar={vi.fn()} alCerrar={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Editar cuenta financiera" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Banco \*/), { target: { value: "BCP" } });
    fireEvent.change(screen.getByLabelText(/N.mero de cuenta/), { target: { value: "123000" } });
    fireEvent.change(screen.getByLabelText(/^CCI/), { target: { value: "0099887766" } });
    fireEvent.change(screen.getByLabelText(/Saldo inicial/), { target: { value: "850.50" } });
    fireEvent.change(screen.getByLabelText(/Fecha del saldo/), { target: { value: "2026-11-27" } });
    fireEvent.change(screen.getByLabelText(/Observaci/), { target: { value: "Cuenta para proveedores" } });

    expect(alCambiar).toHaveBeenCalledWith({ entidad: "BCP" });
    expect(alCambiar).toHaveBeenCalledWith({ numeroCuenta: "123000" });
    expect(alCambiar).toHaveBeenCalledWith({ cci: "0099887766" });
    expect(alCambiar).toHaveBeenCalledWith({ saldoInicial: "850.50" });
    expect(alCambiar).toHaveBeenCalledWith({ fechaSaldoInicial: "2026-11-27" });
    expect(alCambiar).toHaveBeenCalledWith({ observacion: "Cuenta para proveedores" });
    expect(screen.getByText(/Completa ambos campos para conciliar/)).toBeTruthy();
  });

  it("renderiza los datos particulares de una billetera digital", () => {
    const alCambiar = vi.fn();
    render(<FormularioCuenta editando={false} formulario={formulario("BILLETERA")} guardando={false} alCambiar={alCambiar} alGuardar={vi.fn()} alCerrar={vi.fn()} />);

    expect(screen.getByLabelText(/Billetera digital \*/)).toBeTruthy();
    expect(screen.getByLabelText(/N.mero de celular o cuenta/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/N.mero de celular o cuenta/), { target: { value: "999222333" } });
    expect(alCambiar).toHaveBeenCalledWith({ telefono: "999222333" });
  });

  it("limita los cuatro dígitos de tarjeta y deshabilita acciones mientras guarda", () => {
    const alCambiar = vi.fn();
    const alCerrar = vi.fn();
    render(<FormularioCuenta editando={false} formulario={formulario("TARJETA")} guardando alCambiar={alCambiar} alGuardar={vi.fn()} alCerrar={alCerrar} />);
    const numero = document.body.querySelector<HTMLInputElement>('input[pattern="[0-9]{4}"]')!;
    fireEvent.change(numero, { target: { value: "12a34567" } });

    expect(alCambiar).toHaveBeenCalledWith({ numeroTarjeta: "1234" });
    expect((screen.getByRole("button", { name: /Guardando/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/^Guardando/)).toBeTruthy();
  });
});
