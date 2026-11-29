import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ObtenerDocumento } from "../../impresion/servicio-impresion";
import type { OrdenServicio } from "../../services/ingresos.service";
import { OrdenServicioRow } from "./orden-servicio-row";
import { ConfirmarDescartarOrden } from "./confirmar-descartar-orden";
import { ConfirmarEdicionOrden } from "./confirmar-edicion-orden";

vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ etiqueta }: { etiqueta: string }) => <button>{etiqueta}</button> }));

const orden = (cambios: Partial<OrdenServicio> = {}) => ({
  id: "o1", codigo: "OS-1", estado: "EN_PROCESO", vehiculoPlaca: null, responsableNombre: null,
  clienteNombre: "Ana Pérez", clienteTelefono: null, clienteCorreo: null, fechaAcabado: null, ingresoId: null,
  ...cambios,
} as unknown as OrdenServicio);

const renderFila = (registro: OrdenServicio, puedeCrear = true) => {
  const alEditar = vi.fn();
  render(<AlertasProvider><table><tbody><OrdenServicioRow orden={registro} fecha="12 feb." estado="Abierta" total="S/ 100.00" puedeCrear={puedeCrear} menuDocumento={<button>Emitir documento</button>} formatearFecha={(fecha) => `F ${fecha}`} documentoImprimible={vi.fn() as ObtenerDocumento} alEditar={alEditar} /></tbody></table></AlertasProvider>);
  return alEditar;
};

describe("OrdenServicioRow", () => {
  it("muestra orden abierta, confirma edición y permite emitir", () => {
    const alEditar = renderFila(orden({ vehiculoPlaca: "ABC-123", responsableNombre: "Luis", fechaAcabado: "2026-02-20" }));
    expect(screen.getByText("OS-1")).toBeTruthy();
    expect(screen.getByText("ABC-123")).toBeTruthy();
    expect(screen.getByText("Revisa: Luis")).toBeTruthy();
    expect(screen.getByText("Entrega F 2026-02-20")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Editar orden OS-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, editar orden" }));
    expect(alEditar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Emitir documento" }));
  });

  it("oculta edición y emisión en órdenes cerradas y muestra enlaces de contacto", () => {
    renderFila(orden({
      estado: "FACTURADA", vehiculoPlaca: "XYZ-789", clienteTelefono: "+51 (987) 654-321", clienteCorreo: "ana@example.com", ingresoId: "ing-1",
    }), true);
    expect(screen.getByText("Sin fecha de entrega")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Editar orden/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Emitir documento" })).toBeNull();
    expect(screen.getByRole("link", { name: "Llamar a Ana Pérez" }).getAttribute("href")).toBe("tel:+51987654321");
    expect(screen.getByRole("link", { name: "Enviar correo a ana@example.com" }).getAttribute("href")).toBe("mailto:ana@example.com");
    expect(screen.getByRole("button", { name: "Ver orden emitida" })).toBeTruthy();
  });

  it("confirma descarte y edición desde los diálogos de orden", () => {
    const seguir = vi.fn(); const descartar = vi.fn();
    const { unmount } = render(<ConfirmarDescartarOrden onSeguirEditando={seguir} onDescartar={descartar} />);
    fireEvent.click(screen.getByRole("button", { name: "Descartar orden" }));
    expect(descartar).toHaveBeenCalledOnce();
    unmount();
    const cancelar = vi.fn(); const confirmar = vi.fn();
    render(<ConfirmarEdicionOrden codigo="OS-99" onCancelar={cancelar} onConfirmar={confirmar} />);
    expect(screen.getByText("OS-99")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(cancelar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Sí, editar orden" }));
    expect(confirmar).toHaveBeenCalledOnce();
  });
});
