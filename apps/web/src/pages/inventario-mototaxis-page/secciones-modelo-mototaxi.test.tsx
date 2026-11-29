import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { nuevoModelo } from "./modelo-mototaxi-datos";
import { SeccionesModeloMototaxi } from "./secciones-modelo-mototaxi";

describe("SeccionesModeloMototaxi", () => {
  it("renderiza las cuatro secciones y solo ofrece marcas activas más la marca actual", () => {
    render(<SeccionesModeloMototaxi datos={nuevoModelo()} marcas={[
      { id: "m1", nombre: "Bajaj", activo: true },
      { id: "m2", nombre: "TVS", activo: false },
    ]} errores={{}} alCambiar={vi.fn()} />);

    expect(screen.getByText("Identificación")).toBeTruthy();
    expect(screen.getByText("Motor y características")).toBeTruthy();
    expect(screen.getByText("Capacidades")).toBeTruthy();
    expect(screen.getByText("Fabricación")).toBeTruthy();
    expect(screen.getByRole("option", { name: "Bajaj" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "TVS" })).toBeNull();
    expect(screen.getByText("0/2000")).toBeTruthy();
  });

  it("emite cambios para identificacion, motor, capacidades, fabricacion y especificaciones", () => {
    const alCambiar = vi.fn();
    const datos = { ...nuevoModelo(), marcaId: "m2", tipoMotor: "2_TIEMPOS", especificacionesAdicionales: "Motor revisado" };
    render(<SeccionesModeloMototaxi datos={datos} marcas={[{ id: "m2", nombre: "TVS", activo: false }]} errores={{}} alCambiar={alCambiar} />);

    expect(screen.getByRole("option", { name: "TVS" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "2 tiempos (actual)" })).toBeTruthy();
    fireEvent.change(document.getElementById("modelo-marca")!, { target: { value: "m2" } });
    fireEvent.change(screen.getByLabelText(/^Nombre del modelo/), { target: { value: "King Deluxe" } });
    fireEvent.change(screen.getByLabelText(/^Versión/), { target: { value: "Cargo" } });
    fireEvent.change(screen.getByLabelText(/^Categoría vehicular/), { target: { value: "L4" } });
    fireEvent.change(screen.getByLabelText(/^Tipo de mototaxi/), { target: { value: "CARGA" } });
    fireEvent.change(screen.getByLabelText(/^Tipo de motor/), { target: { value: "ELECTRICO" } });
    fireEvent.change(screen.getByLabelText(/^Cilindrada/), { target: { value: "150" } });
    fireEvent.change(screen.getByLabelText(/^Combustible/), { target: { value: "GLP" } });
    fireEvent.change(screen.getByLabelText(/^Transmisión/), { target: { value: "CVT" } });
    fireEvent.change(screen.getByLabelText(/^Refrigeración/), { target: { value: "LIQUIDO" } });
    fireEvent.change(screen.getByLabelText(/^Carrocería/), { target: { value: "Trimoto de carga" } });
    fireEvent.change(screen.getByLabelText(/^Asientos/), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/^Carga máxima/), { target: { value: "500.5" } });
    fireEvent.change(screen.getByLabelText(/^Fabricante/), { target: { value: "Zongshen" } });
    fireEvent.change(screen.getByLabelText(/^País de fabricación/), { target: { value: "China" } });
    fireEvent.change(screen.getByLabelText(/^Marca del motor/), { target: { value: "ZS" } });
    fireEvent.change(screen.getByLabelText(/^Modelo del motor/), { target: { value: "CG150" } });
    fireEvent.change(screen.getByLabelText(/^Especificaciones adicionales/), { target: { value: "Freno delantero de disco" } });

    for (const cambio of [
      { marcaId: "m2" }, { nombre: "King Deluxe" }, { version: "Cargo" }, { categoriaVehicular: "L4" },
      { tipoMototaxi: "CARGA" }, { tipoMotor: "ELECTRICO" }, { cilindradaCc: "150" }, { combustible: "GLP" },
      { transmision: "CVT" }, { tipoRefrigeracion: "LIQUIDO" }, { carroceria: "Trimoto de carga" },
      { capacidadAsientos: "3" }, { capacidadCargaKg: "500.5" }, { fabricante: "Zongshen" },
      { paisFabricacion: "China" }, { marcaMotor: "ZS" }, { modeloMotor: "CG150" },
      { especificacionesAdicionales: "Freno delantero de disco" },
    ]) expect(alCambiar).toHaveBeenCalledWith(cambio);
    expect(screen.getByText("14/2000")).toBeTruthy();
  });

  it("asocia errores con cada campo y muestra errores, unidades y opciones sugeridas", () => {
    render(<SeccionesModeloMototaxi datos={nuevoModelo()} marcas={[]} errores={{
      "modelo-marca": "Selecciona una marca", "modelo-nombre": "Ingresa el nombre", "modelo-cilindrada": "Debe ser positiva",
      "modelo-asientos": "Debe ser positivo", "modelo-carga": "Revisa la carga",
    }} alCambiar={vi.fn()} />);

    expect(screen.getByText("Selecciona una marca", { selector: "p" })).toBeTruthy();
    expect(screen.getByText("Ingresa el nombre", { selector: "p" })).toBeTruthy();
    expect(screen.getByText("Debe ser positiva")).toBeTruthy();
    expect(screen.getByText("Debe ser positivo")).toBeTruthy();
    expect(screen.getByText("Revisa la carga")).toBeTruthy();
    expect(screen.getByText("cc")).toBeTruthy();
    expect(screen.getByText("kg")).toBeTruthy();
    expect(screen.getAllByRole("option", { name: "Eléctrico" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("option", { name: "Gasolina" })).toBeTruthy();
  });
});
