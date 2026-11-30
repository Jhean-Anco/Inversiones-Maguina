import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Producto } from "../../services/inventario/productos.service";
import { EtiquetaCodigoBarras } from "./etiqueta-codigo-barras";

vi.mock("../ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, kicker, children, pie, onCerrar }: { titulo: string; kicker: string; children: ReactNode; pie: ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}><span>{kicker}</span>{children}{pie}<button type="button" onClick={onCerrar}>Cerrar modal</button></section> }));

const producto = (codigo: string | null, precioGeneral: string | null = "125.50"): Producto => ({
  id: "producto-1", codigoInterno: "REP-1", nombre: "Filtro de aceite", descripcion: null, categoriaId: "cat-1", categoria: "Motor", marcaId: "marca-1", marca: "Bosch", unidadBaseCodigo: "UND", stockActual: "4", stockMinimo: "1", precioGeneral, unidadBase: "Unidad", afectacionIgv: "GRAVADO", afectoIgv: true, fichaTecnica: {}, activo: true,
  creadoEn: "2026-01-01", actualizadoEn: "2026-01-01", codigos: codigo ? [{ tipo: "BARRAS", codigo }] : [], presentaciones: [], precios: [],
});

describe("EtiquetaCodigoBarras", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("muestra una etiqueta EAN-13 válida, conserva el precio y permite cerrar", () => {
    const alCerrar = vi.fn();
    render(<EtiquetaCodigoBarras producto={producto("1234567890128")} alCerrar={alCerrar} />);
    expect(screen.getByRole("img", { name: "Código de barras" })).toBeTruthy();
    expect(screen.getByText("Filtro de aceite")).toBeTruthy();
    expect(screen.getByText(/125\.50/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimir etiqueta" })).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar modal" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it.each(["1234567890123", "123", ""]) ("bloquea la impresión si el código %s no es EAN-13 válido", (codigo) => {
    render(<EtiquetaCodigoBarras producto={producto(codigo || null, null)} alCerrar={vi.fn()} />);
    expect(screen.getByText(/no tiene formato EAN-13/)).toBeTruthy();
    expect(screen.getByText("Precio Sin precio")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimir etiqueta" })).toHaveProperty("disabled", true);
  });

  it("clona la etiqueta a una página 40 x 20 mm e inicia impresión una sola vez", () => {
    vi.useFakeTimers();
    render(<EtiquetaCodigoBarras producto={producto("1234567890128")} alCerrar={vi.fn()} />);
    const imprimir = vi.fn();
    const anexarOriginal = document.body.append.bind(document.body);
    const anexar = vi.spyOn(document.body, "append").mockImplementation((...nodos) => {
      anexarOriginal(...nodos);
      const ventanaNueva = (nodos[0] as HTMLIFrameElement).contentWindow;
      if (ventanaNueva) {
        Object.defineProperty(ventanaNueva, "focus", { configurable: true, value: vi.fn() });
        Object.defineProperty(ventanaNueva, "print", { configurable: true, value: imprimir });
      }
    });
    fireEvent.click(screen.getByRole("button", { name: "Imprimir etiqueta" }));
    anexar.mockRestore();
    const iframe = document.querySelector<HTMLIFrameElement>('iframe[title="Vista de impresión de etiqueta"]');
    expect(iframe).not.toBeNull();
    const ventana = iframe?.contentWindow;
    expect(ventana).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(imprimir).toHaveBeenCalledOnce();
    expect(iframe?.contentDocument?.body.innerHTML).toContain("barcode-print-label");
    expect(iframe?.contentDocument?.head.innerHTML).toContain("40mm 20mm");
    fireEvent(ventana as Window, new Event("afterprint"));
    act(() => { vi.advanceTimersByTime(0); });
    expect(document.querySelector('iframe[title="Vista de impresión de etiqueta"]')).toBeNull();
  });
});
