import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicioIngresos } from "../../services/ingresos.service";
import { NuevaVentaEditor } from "./nueva-venta-editor";
import type { LineaCarrito } from "../../types/nuevo-ingreso";
import type { useNuevoIngreso } from "../../hooks/use-nuevo-ingreso";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

function crearVenta(overrides: Record<string, unknown> = {}) {
  return {
    tipoComprobante: "BOLETA", fechaMinimaComprobante: "2026-11-22", fecha: "2026-11-27", observacion: "", exito: null,
    totales: { total: 0 }, agregarServicio: vi.fn(), actualizarLinea: vi.fn(), quitarLinea: vi.fn(), setObservacion: vi.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useNuevoIngreso>;
}

const producto: LineaCarrito = {
  clave: "producto-1", tipo: "PRODUCTO", listaPrecioCodigo: "GENERAL", cantidad: "2", descuento: "1.00", afectacionIgv: "GRAVADO",
  producto: {
    productoId: "prod-1", presentacionId: "pres-1", codigo: "FIL-1", nombre: "Filtro", marca: "Marca", afectoIgv: true, afectacionIgv: "GRAVADO",
    presentacion: "Unidad", unidadCodigo: "NIU", unidad: "Unidad", factorAUnidadBase: "1", precio: "10.00", stockBase: "8", listaPrecioCodigo: "GENERAL", listaPrecioNombre: "General",
    tramos: [
      { listaCodigo: "GENERAL", listaNombre: "General", precio: "10.00", cantidadMinima: "1" },
      { listaCodigo: "MAYORISTA", listaNombre: "Mayorista", precio: "8.00", cantidadMinima: "2" },
    ],
  },
};
const servicio: LineaCarrito = { clave: "servicio-1", tipo: "SERVICIO", descripcion: "Instalación", cantidad: "1", precio: "20.00", descuento: "0", afectacionIgv: "GRAVADO" };
const mototaxi: LineaCarrito = {
  clave: "moto-1", tipo: "MOTOTAXI", cantidad: "1", precio: "5000", descuento: "0", afectacionIgv: "GRAVADO",
  mototaxi: { mototaxiModeloId: "m1", codigo: "MOTO-1", marca: "Bajaj", modelo: "RE", version: "2026", precioVenta: "5000", stockDisponible: 3 },
};

function props(overrides: Partial<Parameters<typeof NuevaVentaEditor>[0]> = {}) {
  return {
    venta: crearVenta(), tipoVenta: "REPUESTOS" as const, etiquetaNumero: "N.° DE BOLETA", numero: "B001-000001",
    fecha: "2026-11-27", fechaMaxima: "2026-11-27", onTipoComprobanteChange: vi.fn(), onFechaChange: vi.fn(),
    selectorCliente: <div>Selector del cliente</div>, catalogo: <div>Buscador de repuestos</div>, puedeAgregarServicio: true,
    lineas: [], resumen: <div>Contenido del resumen</div>, avisos: <div>Avisos</div>, etiquetaGuardar: "Imprimir boleta",
    guardarDeshabilitado: false, guardando: false, onSubmit: vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault()), onCancelar: vi.fn(),
    ...overrides,
  };
}

const unidad = { id: "unidad-1", vin: "SERIE-1", numeroMotor: "MOTOR-1", anioModelo: 2027, color: "AZUL", categoriaVehicular: "L5", formulaRodante: "3X2", combustible: "GLP", torque: "HT", carroceria: "PASAJEROS" };
beforeEach(() => { vi.spyOn(servicioIngresos, "unidadesMototaxi").mockResolvedValue([unidad]); });

describe("NuevaVentaEditor", () => {
  it("renderiza el estado vacío y conecta tipo, fecha, observación, servicio, submit y cancelación", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<NuevaVentaEditor {...p} />);

    expect(screen.getByText("Agrega el primer repuesto o servicio")).toBeTruthy();
    expect(screen.getByText("B001-000001")).toBeTruthy();
    expect(screen.getByText("Contenido del resumen")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Tipo de comprobante *"), "FACTURA");
    expect(p.onTipoComprobanteChange).toHaveBeenCalledWith("FACTURA");
    fireEvent.change(screen.getByLabelText("Fecha de emisión *"), { target: { value: "2026-11-26" } });
    expect(p.onFechaChange).toHaveBeenCalledWith("2026-11-26");
    fireEvent.change(screen.getByLabelText(/Nota para el comprobante/), { target: { value: "entrega coordinada" } });
    expect(p.venta.setObservacion).toHaveBeenCalledWith("entrega coordinada");
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(p.venta.agregarServicio).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Imprimir boleta" }));
    expect(p.onSubmit).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(p.onCancelar).toHaveBeenCalledTimes(1);
  });

  it("agrupa producto, mototaxi y servicio, y propaga cambios en cada línea de factura", async () => {
    const user = userEvent.setup();
    const p = props({ venta: crearVenta({ tipoComprobante: "FACTURA", fechaMinimaComprobante: "2026-11-24", observacion: "Nota inicial", totales: { total: 5119 } }),
      lineas: [servicio, mototaxi, producto], etiquetaNumero: "N.° DE FACTURA", numero: "F001-000001", etiquetaGuardar: "Imprimir factura" });
    render(<NuevaVentaEditor {...p} />);

    expect(screen.getByRole("group", { name: "repuestos de la venta" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "mototaxis de la venta" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "servicios de la venta" })).toBeTruthy();
    expect(screen.queryByLabelText(/Tipo de operación/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Descripción del servicio"), { target: { value: "CAMBIO DE ACEITE" } });
    expect(p.venta.actualizarLinea).toHaveBeenCalledWith("servicio-1", { descripcion: "CAMBIO DE ACEITE" });
    await user.selectOptions(screen.getByLabelText("Lista de precios para Filtro"), "MAYORISTA");
    expect(p.venta.actualizarLinea).toHaveBeenCalledWith("producto-1", { listaPrecioCodigo: "MAYORISTA" });
    expect((screen.getByLabelText("Cantidad de Bajaj RE 2026") as HTMLInputElement).readOnly).toBe(true);
    await user.click(await screen.findByRole("button", { name: "Vender la serie SERIE-1" }));
    expect(p.venta.actualizarLinea).toHaveBeenCalledWith("moto-1", { unidadId: "unidad-1" });
    await user.click(screen.getByRole("button", { name: "Quitar Filtro" }));
    expect(p.venta.quitarLinea).toHaveBeenCalledWith("producto-1");
    expect(screen.getByLabelText("Total de la venta").textContent).toContain("5,119.00");
  });

  it("adapta el resumen y el botón cuando la venta ya quedó registrada", () => {
    const venta = crearVenta({ tipoComprobante: "NOTA_VENTA", exito: { total: "75.00" }, totales: { total: 50 } });
    render(<NuevaVentaEditor {...props({ venta, tipoVenta: "MOTOTAXIS", etiquetaNumero: "N.° DE NOTA", numero: "NV01-000001", etiquetaGuardar: "Nota de venta registrada", guardarDeshabilitado: true, guardando: true, puedeAgregarServicio: false, lineas: [mototaxi] })} />);
    expect(screen.getByText(/Venta de mototaxis/)).toBeTruthy();
    expect(screen.getByText("Fecha de salida *")).toBeTruthy();
    expect(screen.getByLabelText("Total de la venta").textContent).toContain("75.00");
    expect((screen.getByRole("button", { name: "Nota de venta registrada" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Volver al listado" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Agregar servicio" })).toBeNull();
  });

  it("presenta el carrito vacío de mototaxis y resuelve nombres de líneas incompletas", () => {
    const vacia = render(<NuevaVentaEditor {...props({ tipoVenta: "MOTOTAXIS", puedeAgregarServicio: false })} />);
    expect(screen.getByText("Agrega la primera mototaxi")).toBeTruthy();
    expect(screen.getByText("Busca un modelo disponible para iniciar la venta.")).toBeTruthy();
    vacia.unmount();

    const motoSinVersion: LineaCarrito = { ...mototaxi, clave: "moto-sin-version", mototaxi: { ...mototaxi.mototaxi, version: "" } };
    const servicioSinDescripcion: LineaCarrito = { ...servicio, clave: "servicio-sin-descripcion", descripcion: "", cantidad: "inválida", precio: "inválido" };
    const productoSinPrecioVigente: LineaCarrito = { ...producto, clave: "producto-sin-lista", listaPrecioCodigo: "", producto: { ...producto.producto, listaPrecioCodigo: "", precio: "" } };
    render(<NuevaVentaEditor {...props({ tipoVenta: "MOTOTAXIS", puedeAgregarServicio: false, lineas: [motoSinVersion, servicioSinDescripcion, productoSinPrecioVigente] })} />);
    expect(screen.getByRole("group", { name: "mototaxis de la venta" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "servicios de la venta" })).toBeTruthy();
    expect(screen.getByLabelText("Cantidad de Bajaj RE")).toBeTruthy();
    expect(screen.getByLabelText("Descripción del servicio")).toBeTruthy();
  });
});

describe("NuevaVentaEditor en celular y tablet", () => {
  it("separa datos y resumen en dos pantallas", () => {
    render(<NuevaVentaEditor {...props({ soloEmitir: true, etiquetaGuardar: "Emitir boleta" })} />);
    expect(screen.queryByRole("complementary", { name: "Resumen de la venta" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Continuar al resumen/ }));
    expect(screen.getByRole("button", { name: /Emitir boleta/ })).toBeTruthy();
    expect(screen.queryByText("Datos de la venta")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Volver a los datos/ }));
    expect(screen.getByText("Datos de la venta")).toBeTruthy();
  });
});
