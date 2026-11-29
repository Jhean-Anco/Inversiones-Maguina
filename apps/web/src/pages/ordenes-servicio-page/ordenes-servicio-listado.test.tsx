import type { ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrdenServicio } from "../../services/ingresos.service";
import { OrdenesServicioListado } from "./ordenes-servicio-listado";

vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../components/ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, cargando, vacio, renderizarFila, encabezadoTabla }: { registros: Array<{ id: string }>; cargando: boolean; vacio: React.ReactNode; renderizarFila: (orden: never) => React.ReactNode; encabezadoTabla: React.ReactNode }) => <div>{cargando && <p role="status">Cargando órdenes</p>}<table><thead>{encabezadoTabla}</thead><tbody>{registros.length ? registros.map((orden) => renderizarFila(orden as never)) : <tr><td>{vacio}</td></tr>}</tbody></table></div> }));
vi.mock("./orden-servicio-row", () => ({ OrdenServicioRow: ({ orden, fecha, estado, total, menuDocumento, alEditar }: { orden: OrdenServicio; fecha: string; estado: string; total: string; menuDocumento: React.ReactNode; alEditar: () => void }) => <tr><td>{orden.codigo}</td><td>{fecha}</td><td>{estado}</td><td>{total}</td><td>{menuDocumento}<button onClick={alEditar}>Editar {orden.codigo}</button></td></tr> }));
vi.mock("./orden-servicio-menu-acciones", () => ({ SelectorDocumentoOrden: ({ tiposDisponibles, onSeleccionar }: { tiposDisponibles: Array<"BOLETA" | "FACTURA" | "NOTA_VENTA">; onSeleccionar: (tipo: "BOLETA" | "FACTURA" | "NOTA_VENTA") => void }) => <div>{tiposDisponibles.map((tipo) => <button key={tipo} onClick={() => onSeleccionar(tipo)}>Emitir {tipo}</button>)}</div> }));

const orden = (id: string, codigo: string, fechaRecepcion: string, estado: string) => ({ id, codigo, fechaRecepcion, estado, detalles: [] } as unknown as OrdenServicio);
const formatearFecha = (fecha: string) => fecha;
const props = (extra: Partial<ComponentProps<typeof OrdenesServicioListado>> = {}) => ({
  ordenes: [orden("1", "OS-001", "2026-11-10", "ABIERTA"), orden("2", "OS-002", "2026-11-20", "EN_PROCESO"), orden("3", "OS-003", "2026-11-19", "FACTURADA"), orden("4", "OS-004", "2026-11-18", "ANULADA"), orden("5", "OS-SIN-CORRELATIVO-A", "2026-11-20", "ABIERTA"), orden("6", "OS-SIN-CORRELATIVO-B", "2026-11-20", "ABIERTA"), orden("7", "OS-FECHA-INVALIDA", "fecha-invalida", "ABIERTA")],
  busqueda: "", cargando: false, error: "", puedeCrear: true, tiposDocumentoDisponibles: ["BOLETA", "FACTURA"] as Array<"BOLETA" | "FACTURA">, onBuscar: vi.fn(), onCrear: vi.fn(), onEmitir: vi.fn(), documentoImprimible: () => ({ tipo: "pdf" }) as never, onEditar: vi.fn(), formatearFecha, formatearTotal: () => "S/ 20.00", etiquetaEstado: (item: OrdenServicio) => item.estado, ...extra,
});

describe("OrdenesServicioListado", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ordena por recepción, agrupa estados abiertos y conecta alta y búsqueda", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<OrdenesServicioListado {...p} />);
    expect(screen.getByText("OS-002")).toBeTruthy();
    expect(screen.getByText("OS-001")).toBeTruthy();
    expect(screen.getByText("OS-SIN-CORRELATIVO-A")).toBeTruthy();
    expect(screen.getByText("OS-SIN-CORRELATIVO-B")).toBeTruthy();
    expect(screen.queryByText("OS-003")).toBeNull();
    expect(screen.getByRole("option", { name: /Abiertas/ }).textContent).toContain("5");
    await user.click(screen.getByRole("button", { name: "Crear orden de servicio" }));
    expect(p.onCrear).toHaveBeenCalled();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Ana" } });
    expect(p.onBuscar).toHaveBeenCalledWith("Ana");
  });

  it("filtra órdenes cerradas, permite emitir y editar, y presenta errores", async () => {
    const user = userEvent.setup();
    const p = props({ error: "API no disponible" });
    render(<OrdenesServicioListado {...p} />);
    expect(screen.getByRole("alert").textContent).toContain("API no disponible");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar por estado" }), "COMPLETADA");
    expect(screen.getByText("OS-003")).toBeTruthy();
    expect(screen.queryByText("OS-001")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Emitir FACTURA" }));
    expect(p.onEmitir).toHaveBeenCalledWith(expect.objectContaining({ id: "3" }), "FACTURA");
    await user.click(screen.getByRole("button", { name: "Editar OS-003" }));
    expect(p.onEditar).toHaveBeenCalledWith(expect.objectContaining({ id: "3" }));
  });

  it("oculta creación sin permiso y muestra carga y estado vacío", () => {
    const p = props({ ordenes: [], puedeCrear: false, cargando: true });
    render(<OrdenesServicioListado {...p} />);
    expect(screen.queryByRole("button", { name: "Crear orden de servicio" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Cargando");
    expect(screen.getByText(/Aún no hay órdenes/)).toBeTruthy();
  });
});
