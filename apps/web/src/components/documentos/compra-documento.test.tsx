import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompraCatalogo, CompraDocumento, CompraPie, CompraRevision } from "./compra-documento";

const mocks = vi.hoisted(() => ({ perfil: "desktop" }));
vi.mock("../../utilidades/use-viewport-profile", () => ({ useViewportProfile: () => mocks.perfil }));
vi.mock("../finanzas/selector-cuenta-financiera/selector-cuenta-financiera", () => ({
  SelectorCuentaFinanciera: ({ value, onChange }: { value: string; onChange: (cuenta: string, medio: string) => void }) => <button type="button" onClick={() => onChange("cuenta-2", "TARJETA")}>{value || "Sin cuenta"}</button>,
}));

describe("documento de compra", () => {
  it("ubica el catálogo en escritorio y cambia a revisión enfocando el encabezado", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { rerender, container } = render(<CompraDocumento titulo="Nueva compra" enRevision={false} catalogo={<div>Catálogo</div>} campos={<div>Proveedor</div>} tituloDetalle="Repuestos" conteoDetalle="1 artículo" detalle={<div>Detalle</div>} pie={<div>Pie</div>} revision={<div>Resumen</div>} onSubmit={onSubmit} />);
    expect(screen.getByLabelText("Nueva compra")).toBeTruthy();
    expect(screen.getByText("Catálogo").parentElement?.className).toContain("compra-editor");
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenCalledOnce();
    rerender(<CompraDocumento titulo="Revisar compra" enRevision catalogo={<div>Catálogo</div>} campos={<div>Proveedor</div>} tituloDetalle="Repuestos" conteoDetalle="1 artículo" detalle={<div>Detalle</div>} pie={<div>Pie</div>} revision={<div>Resumen</div>} onSubmit={onSubmit} />);
    expect(screen.getByText("Resumen")).toBeTruthy();
    expect(screen.queryByText("Proveedor")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Revisar compra" }));
  });

  it("coloca el catálogo dentro del documento en móvil", () => {
    mocks.perfil = "mobile-portrait";
    render(<CompraDocumento titulo="Compra móvil" enRevision={false} catalogo={<div>Catálogo móvil</div>} campos={<div>Campos</div>} tituloDetalle="Detalle" conteoDetalle="0 artículos" detalle={<div>Sin artículos</div>} pie={null} revision={null} onSubmit={vi.fn()} />);
    expect(screen.getByText("Catálogo móvil").parentElement?.className).toContain("venta-form-body");
    mocks.perfil = "desktop";
  });

  it("permite buscar en el catálogo e impide que Enter envíe el formulario", () => {
    const alBuscar = vi.fn();
    render(<CompraCatalogo titulo="Repuestos" etiqueta="Buscar repuesto" placeholder="Código o nombre" valor="filtro" alBuscar={alBuscar} accion={<button>Registrar</button>}><p>Resultados</p></CompraCatalogo>);
    const input = screen.getByRole("searchbox", { name: "Buscar repuesto" });
    fireEvent.change(input, { target: { value: "filtro aire" } });
    expect(alBuscar).toHaveBeenCalledWith("filtro aire");
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(screen.getByText("Resultados")).toBeTruthy();
  });

  it("administra pagos, observaciones, quitar medios y estados del pie", () => {
    const alCambiarPagos = vi.fn(); const alAgregarPago = vi.fn(); const alQuitarPago = vi.fn(); const alCancelar = vi.fn(); const alEditar = vi.fn(); const alObservar = vi.fn();
    const pagos = [{ clave: "p1", cuentaFinancieraId: "cuenta-1", medioPago: "EFECTIVO", importe: "10" }, { clave: "p2", cuentaFinancieraId: "", medioPago: "", importe: "" }];
    const { rerender } = render(<CompraPie total={25} observacion="" alObservar={alObservar} pagos={pagos} alCambiarPagos={alCambiarPagos} alAgregarPago={alAgregarPago} alQuitarPago={alQuitarPago} alCancelar={alCancelar} alEditar={alEditar} guardando={false} tieneDetalle enRevision={false} modalidadPago="Parcial" />);
    fireEvent.change(screen.getByPlaceholderText("Añade una nota"), { target: { value: "Compra de prueba" } });
    expect(alObservar).toHaveBeenCalledWith("Compra de prueba");
    expect(screen.getByText("S/ 25.00")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "cuenta-1" })[0]);
    const recalcular = alCambiarPagos.mock.calls.at(-1)?.[0];
    expect(recalcular(pagos)[0]).toMatchObject({ cuentaFinancieraId: "cuenta-2", medioPago: "TARJETA" });
    fireEvent.click(screen.getAllByRole("button", { name: "Quitar medio de pago" })[0]);
    expect(alQuitarPago).toHaveBeenCalledWith("p1");
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar otro medio de pago" }));
    expect(alAgregarPago).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(alCancelar).toHaveBeenCalledOnce();
    expect((screen.getByRole("button", { name: /Continuar/ }) as HTMLButtonElement).disabled).toBe(false);
    rerender(<CompraPie total={25} observacion="" alObservar={alObservar} pagos={[]} alCambiarPagos={alCambiarPagos} alAgregarPago={alAgregarPago} alQuitarPago={alQuitarPago} alCancelar={alCancelar} alEditar={alEditar} guardando={false} tieneDetalle={false} enRevision />);
    expect(screen.queryByPlaceholderText("Añade una nota")).toBeNull();
    expect(screen.getByRole("button", { name: "Volver a editar" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "Registrar compra" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Volver a editar" }));
    expect(alEditar).toHaveBeenCalledOnce();
  });

  it("resume proveedor, fecha, documento, detalle y observación opcional", () => {
    const { rerender } = render(<CompraRevision proveedor="Proveedor Uno" fecha="2026-11-27" documento={<span>Factura F001-2</span>} detalle={<p>Filtro</p>} observacion="Entrega urgente" />);
    expect(screen.getByText("Proveedor Uno")).toBeTruthy();
    expect(screen.getByText("27/11/2026")).toBeTruthy();
    expect(screen.getByText("Factura F001-2")).toBeTruthy();
    expect(screen.getByText("Entrega urgente")).toBeTruthy();
    rerender(<CompraRevision proveedor="Proveedor Uno" fecha="2026-11-27" documento="Sin documento" detalle={null} observacion="" />);
    expect(screen.getByText("Sin observaciones")).toBeTruthy();
  });
});
