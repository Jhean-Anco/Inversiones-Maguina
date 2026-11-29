import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AnalisisModeloMototaxi } from "../../services/mototaxis.service";
import { FichaModelo } from "./ficha-modelo";

const crearAnalisis = (activo = true, conMovimiento = false) => ({
  modelo: {
    id: "m1", codigo: "MOD-1", marca: "Bajaj", nombre: "Torito", version: "2026", activo,
    categoriaVehicular: "L5", tipoMototaxi: "PASAJEROS", fabricante: "Bajaj Auto", paisFabricacion: "India",
    marcaMotor: "Bajaj", modeloMotor: "DTS-i", tipoMotor: "MONOCILINDRICO_4T", cilindradaCc: 200,
    combustible: "GASOLINA", transmision: "MANUAL", tipoRefrigeracion: "POR_AIRE", carroceria: "METAL",
    capacidadAsientos: 3, capacidadCargaKg: 500, precioVenta: null, especificacionesAdicionales: "Modelo de prueba",
  },
  existencias: { disponibles: 1 },
  compras: { ultimoPrecio: null, ultima: null, historialMensual: [] },
  ventas: { ultimoPrecio: null, ultima: null, historialMensual: [] },
  movimientos: conMovimiento ? [{ id: "mov1", fecha: "2026-02-12", tipo: "COMPRA", cantidadAnterior: 0, cantidadFinal: 1, usuario: "Ana" }] : [],
} as unknown as AnalisisModeloMototaxi);

describe("FichaModelo", () => {
  it("muestra datos técnicos, estado, movimientos vacíos e historial comercial", () => {
    const alCerrar = vi.fn();
    render(<FichaModelo analisis={crearAnalisis(false)} alCerrar={alCerrar} />);
    expect(screen.getByRole("dialog", { name: "Ficha del modelo" })).toBeTruthy();
    expect(screen.getByText("Inactivo")).toBeTruthy();
    expect(screen.getByText("Sin precio")).toBeTruthy();
    expect(screen.getByText("200 cc")).toBeTruthy();
    expect(screen.getByText("Modelo de prueba")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Movimientos" }));
    expect(screen.getByText("Todavía no hay movimientos de este modelo.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Historial comercial" }));
    expect(screen.getByText("Sin compras")).toBeTruthy();
    expect(screen.getByText("Sin ventas")).toBeTruthy();
    expect(screen.getAllByText("Aún no hay movimientos para mostrar.")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it("muestra movimientos y precios comerciales disponibles", () => {
    const analisis = crearAnalisis(true, true);
    analisis.modelo.precioVenta = "5000";
    analisis.compras.ultimoPrecio = "4000";
    analisis.ventas.ultimoPrecio = "5200";
    render(<FichaModelo analisis={analisis} alCerrar={vi.fn()} alEditar={vi.fn()} />);
    expect(screen.getByText("Activo")).toBeTruthy();
    expect(screen.getByText(/S\/.*5,000/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Movimientos" }));
    expect(screen.getByText("Compra")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Historial comercial" }));
    expect(screen.queryByText("Sin compras")).toBeNull();
    expect(screen.getByText("Costo promedio de compra")).toBeTruthy();
    expect(screen.getByText("Precio promedio de venta")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Editar datos" })).toBeTruthy();
  });

  it("presenta el tipo de motor eléctrico y los datos técnicos opcionales", () => {
    const analisis = crearAnalisis();
    analisis.modelo.tipoMotor = "ELECTRICO";
    analisis.modelo.tipoRefrigeracion = null;
    render(<FichaModelo analisis={analisis} alCerrar={vi.fn()} />);
    expect(screen.getByText("Eléctrico")).toBeTruthy();
    expect(screen.getByText("Tipo de motor").nextElementSibling?.textContent).toBe("Eléctrico");
  });

  it("normaliza otros tipos de motor y muestra historial con movimientos no catalogados", () => {
    const analisis = crearAnalisis(true, true);
    analisis.modelo.tipoMotor = "BICILINDRICO_4T";
    analisis.existencias.disponibles = 2;
    analisis.movimientos.push({ id: "mov2", fecha: "2026-02-13", tipo: "OTRO", cantidadAnterior: 1, cantidadFinal: 2, usuario: "Luis" } as never);
    analisis.compras.ultimoPrecio = "4000";
    analisis.compras.ultima = { fecha: "2026-11-01" } as never;
    analisis.ventas.ultimoPrecio = "5200";
    analisis.ventas.ultima = { fecha: "2026-11-02" } as never;
    render(<FichaModelo analisis={analisis} alCerrar={vi.fn()} />);
    expect(screen.getByText("BICILINDRICO 4T")).toBeTruthy();
    expect(screen.getByText("2 disponibles")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Movimientos" }));
    expect(screen.getByText("OTRO")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Historial comercial" }));
    expect(screen.queryByText("Sin compras")).toBeNull();
    expect(screen.queryByText("Sin ventas")).toBeNull();
  });
});
