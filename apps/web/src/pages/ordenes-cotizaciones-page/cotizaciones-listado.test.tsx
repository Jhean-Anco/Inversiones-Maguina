import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ObtenerDocumento } from "../../impresion/servicio-impresion";
import type { Cotizacion } from "../../services/ingresos.service";
import { CotizacionesListado } from "./cotizaciones-listado";

vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta }: { etiqueta: string }) => <button>{etiqueta}</button> }));

const crearCotizacion = (cambios: Partial<Cotizacion> = {}): Cotizacion => ({
  id: "c1", codigo: "COT-001", clienteId: "cliente-1", clienteNombre: "Ana Pérez", detalles: [], observacion: null,
  estado: "ENVIADA", fecha: "2026-02-01", vigenteHasta: "2026-02-15", ingresoId: null, ...cambios,
});

function renderListado(cotizaciones: Cotizacion[], cambios: Partial<Parameters<typeof CotizacionesListado>[0]> = {}) {
  const prepararDocumento = vi.fn();
  const editar = vi.fn();
  const props: Parameters<typeof CotizacionesListado>[0] = {
    cotizaciones, cargando: false, hayFiltros: false, resetKey: "", estadoVisible: () => "ACTIVA",
    documentoCompletado: () => false, mensajeWhatsApp: () => "cotización", documentoImprimible: () => vi.fn() as ObtenerDocumento,
    prepararDocumento, puedeCrear: true, editar, ...cambios,
  };
  render(<AlertasProvider><CotizacionesListado {...props} /></AlertasProvider>);
  return { prepararDocumento, editar };
}

describe("CotizacionesListado", () => {
  it("distingue el listado vacío inicial del resultado vacío de una búsqueda", () => {
    const { rerender } = render(<AlertasProvider><CotizacionesListado
      cotizaciones={[]} cargando={false} hayFiltros={false} resetKey=""
      estadoVisible={() => "ACTIVA"} documentoCompletado={() => false} mensajeWhatsApp={() => ""}
      documentoImprimible={() => vi.fn() as ObtenerDocumento} prepararDocumento={vi.fn()} puedeCrear editar={vi.fn()}
    /></AlertasProvider>);
    expect(screen.getByText("Aún no hay cotizaciones")).toBeTruthy();

    rerender(<AlertasProvider><CotizacionesListado
      cotizaciones={[]} cargando={false} hayFiltros resetKey="busqueda"
      estadoVisible={() => "ACTIVA"} documentoCompletado={() => false} mensajeWhatsApp={() => ""}
      documentoImprimible={() => vi.fn() as ObtenerDocumento} prepararDocumento={vi.fn()} puedeCrear editar={vi.fn()}
    /></AlertasProvider>);
    expect(screen.getByText("No hay cotizaciones para mostrar")).toBeTruthy();
  });

  it("habilita la edición solo para cotizaciones abiertas sin venta asociada", () => {
    renderListado([
      crearCotizacion(),
      crearCotizacion({ id: "c2", codigo: "COT-002", estado: "RECHAZADA" }),
      crearCotizacion({ id: "c3", codigo: "COT-003", ingresoId: "venta-1" }),
    ]);
    expect(screen.getByRole("button", { name: "Editar cotización COT-001" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Editar cotización COT-002" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar cotización COT-003" })).toBeNull();
    expect(screen.getByText("Documento pendiente")).toBeTruthy();
  });

  it("oculta la edición cuando el usuario no puede crear cotizaciones", () => {
    renderListado([crearCotizacion()], { puedeCrear: false });
    expect(screen.queryByRole("button", { name: "Editar cotización COT-001" })).toBeNull();
  });
});
