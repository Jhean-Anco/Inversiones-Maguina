import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { GestionListadoVista } from "./gestion-listado-vista";
import type { ObtenerDocumento } from "../../impresion/servicio-impresion";

const crearProps = () => ({
  busqueda: "COT-0", setBusqueda: vi.fn(), desde: "", setDesde: vi.fn(), hasta: "", setHasta: vi.fn(), cotizaciones: [],
  cargando: false, estadoVisible: vi.fn(() => "ACTIVA" as const), documentoCompletado: vi.fn(() => false),
  mensajeWhatsApp: vi.fn(() => "mensaje"), documentoImprimible: vi.fn(() => vi.fn() as ObtenerDocumento),
  prepararDocumento: vi.fn(), puedeCrear: true, editar: vi.fn(),
});

describe("GestionListadoVista", () => {
  it("filtra por grupo, actualiza búsqueda y vigencias y refleja conteos vacíos", () => {
    const props = crearProps();
    render(<AlertasProvider><GestionListadoVista {...props} /></AlertasProvider>);
    expect(screen.getByRole("button", { name: /Abiertas/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /Cerradas/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /Cerradas/ }));
    expect(screen.getByRole("button", { name: /Cerradas/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar cotizaciones" }), { target: { value: "COT-1" } });
    expect(props.setBusqueda).toHaveBeenCalledWith("COT-1");
    fireEvent.change(screen.getByLabelText("Vigencia desde"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Vigencia hasta"), { target: { value: "2026-01-31" } });
    expect(props.setDesde).toHaveBeenCalledWith("2026-01-01");
    expect(props.setHasta).toHaveBeenCalledWith("2026-01-31");
    expect(screen.getByText("Prueba con otra búsqueda, otra vigencia o con otro estado.")).toBeTruthy();
  });
});
