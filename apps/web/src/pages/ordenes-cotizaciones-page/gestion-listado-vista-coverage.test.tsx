import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ObtenerDocumento } from "../../impresion/servicio-impresion";
import type { Cotizacion } from "../../services/ingresos.service";
import { GestionListadoVista } from "./gestion-listado-vista";

const cotizacion = (id: string, codigo: string, estado: Cotizacion["estado"]): Cotizacion => ({
  id, codigo, clienteId: null, clienteNombre: "Cliente de prueba", detalles: [], observacion: null,
  estado, fecha: "2026-11-01", vigenteHasta: "2026-12-01", ingresoId: null,
});

describe("GestionListadoVista con datos", () => {
  it("cuenta y filtra cotizaciones abiertas y cerradas", () => {
    const abierta = cotizacion("abierta", "COT-ABIERTA", "ENVIADA");
    const cerrada = cotizacion("cerrada", "COT-CERRADA", "RECHAZADA");
    const props = {
      busqueda: "", setBusqueda: vi.fn(), desde: "", setDesde: vi.fn(), hasta: "", setHasta: vi.fn(),
      cotizaciones: [abierta, cerrada], cargando: false,
      estadoVisible: vi.fn((valor: Cotizacion) => valor.id === abierta.id ? "ACTIVA" as const : "INACTIVA" as const),
      documentoCompletado: vi.fn(() => false), mensajeWhatsApp: vi.fn(() => "mensaje"),
      documentoImprimible: vi.fn(() => vi.fn() as ObtenerDocumento), prepararDocumento: vi.fn(),
      puedeCrear: true, editar: vi.fn(),
    };

    const vista = render(<AlertasProvider><GestionListadoVista {...props} /></AlertasProvider>);

    expect(screen.getByText("COT-ABIERTA")).toBeTruthy();
    expect(screen.queryByText("COT-CERRADA")).toBeNull();
    expect(screen.getByRole("option", { name: "Abiertas (1)" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Cerradas (1)" })).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: "Filtrar por estado" }), { target: { value: "CERRADA" } });
    expect(screen.getByText("COT-CERRADA")).toBeTruthy();
    expect(screen.queryByText("COT-ABIERTA")).toBeNull();

    props.cotizaciones = [];
    vista.rerender(<AlertasProvider><GestionListadoVista {...props} /></AlertasProvider>);
    expect(screen.getByText(/Cuando prepares una propuesta/)).toBeTruthy();
  });
});
