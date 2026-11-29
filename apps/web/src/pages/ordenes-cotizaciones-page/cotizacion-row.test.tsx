import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ObtenerDocumento } from "../../impresion/servicio-impresion";
import type { Cotizacion } from "../../services/ingresos.service";
import { CotizacionRow } from "./cotizacion-row";

vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta }: { etiqueta: string }) => <button>{etiqueta}</button> }));

const cotizacion = (cambios: Partial<Cotizacion> = {}): Cotizacion => ({
  id: "c1", codigo: "COT-001", aplicaIgv: true, clienteId: "cli-1", clienteNombre: "Ana Pérez", detalles: [
    { nombreVisible: "Filtro", cantidad: "2", precioUnitario: "50", descuento: "0", afectacionIgv: "GRAVADO" },
  ], observacion: null, estado: "ENVIADA", fecha: "2026-02-01", vigenteHasta: "2026-02-15", ingresoId: null,
  ...cambios,
});

const renderRow = (registro: Cotizacion, overrides: Partial<Parameters<typeof CotizacionRow>[0]> = {}) => {
  const preparar = vi.fn(); const editar = vi.fn();
  const props = {
    cotizacion: registro, estado: "ACTIVA" as const, mensajeWhatsApp: "mensaje con espacios",
    mostrarMenuDocumento: true, documentoPendiente: false, documentoImprimible: vi.fn() as ObtenerDocumento,
    onPrepararDocumento: preparar, puedeEditar: true, onEditar: editar, ...overrides,
  };
  const vista = render(<AlertasProvider><table><tbody><CotizacionRow {...props} /></tbody></table></AlertasProvider>);
  return { ...vista, preparar, editar };
};

describe("CotizacionRow", () => {
  it("presenta cotización vigente, confirma edición, comparte y permite emitir documento", () => {
    const { preparar, editar } = renderRow(cotizacion());
    expect(screen.getByText("COT-001")).toBeTruthy();
    expect(screen.getByText("Ana Pérez")).toBeTruthy();
    expect(screen.getByText(/Vigente hasta/)).toBeTruthy();
    expect(screen.getByText("Abierta")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Enviar cotización COT-001 por WhatsApp" }).getAttribute("href")).toContain("mensaje%20con%20espacios");
    fireEvent.click(screen.getByRole("button", { name: "Editar cotización COT-001" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, editar cotización" }));
    expect(editar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Emitir documento de COT-001" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Factura" }));
    expect(preparar).toHaveBeenCalledWith("FACTURA");
  });

  it("usa valores alternos, muestra documento pendiente y oculta acciones no permitidas", () => {
    renderRow(cotizacion({ clienteNombre: null, fecha: "fecha-inválida", vigenteHasta: null }), {
      estado: "INACTIVA", documentoPendiente: true, puedeEditar: false, mostrarMenuDocumento: false,
    });
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByText("fecha-inválida")).toBeTruthy();
    expect(screen.getByText("Sin fecha de vigencia")).toBeTruthy();
    expect(screen.getByText("Documento pendiente")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Editar cotización/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Emitir documento/ })).toBeNull();
  });
});
