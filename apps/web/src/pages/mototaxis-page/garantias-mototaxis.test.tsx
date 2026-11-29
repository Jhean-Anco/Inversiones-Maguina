import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GarantiaMototaxi, ReclamoGarantia } from "../../services/mototaxis.service";
import { GarantiasMototaxis } from "./garantias-mototaxis";

const mocks = vi.hoisted(() => ({ crear: vi.fn(), avanzar: vi.fn(), actualizar: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { crearReclamo: mocks.crear, avanzarReclamo: mocks.avanzar } }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ titulo, registros, renderizarFila, controlesCabecera, vacio, cargando }: { titulo: string; registros: { id: string }[]; renderizarFila: (item: { id: string }) => ReactNode; controlesCabecera: ReactNode; vacio: ReactNode; cargando: boolean }) => <section aria-label={titulo}>{controlesCabecera}{cargando ? <p>cargando</p> : registros.length ? <table><tbody>{registros.map(renderizarFila)}</tbody></table> : <p>{vacio}</p>}</section> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ clasesCamposPrecio: "grid gap-2", DialogoCatalogo: ({ titulo, articulo, codigo, children, acciones, alCerrar }: { titulo: string; articulo: string; codigo: string; children: ReactNode; acciones?: ReactNode; alCerrar: () => void }) => <section role="dialog" aria-label={titulo}><header>{articulo} {codigo}</header>{children}{acciones}<button onClick={alCerrar}>Cerrar diálogo</button></section>, fechaInventario: (fecha?: string | null) => fecha ?? "Sin fecha", monedaInventario: (monto: string | number) => `S/ ${Number(monto).toFixed(2)}` }));

const garantia: GarantiaMototaxi = { id: "g1", modeloId: "m1", unidadId: "u1", compraDetalleId: "cd1", cantidad: 1, version: "2026", codigo: "GAR-1", vin: "VIN-1", marca: "Bajaj", modelo: "RE 4S", proveedor: "Moto Partes", porcentajeProveedor: "60", mesesVigencia: 12, iniciaEn: "2026-01-01", terminaEn: "2026-12-31", alcance: "Motor", exclusiones: "Desgaste" };
const vencida: GarantiaMototaxi = { ...garantia, id: "g2", codigo: "GAR-2", modelo: "Cargo", iniciaEn: "2025-01-01", terminaEn: "2025-12-31", compraDetalleId: null, alcance: null, exclusiones: null };
const programada: GarantiaMototaxi = { ...garantia, id: "g3", codigo: "GAR-3", modelo: "Futura", iniciaEn: "2027-01-01", terminaEn: "2027-12-31" };
const reclamo: ReclamoGarantia = { id: "r1", garantiaId: "g1", ventaCodigo: "NV-1", ventaCliente: null, fecha: "2026-11-01", descripcionFalla: "Falla de motor", costoTotal: "100.00", porcentajeProveedorAplicado: "60", importeProveedor: "60.00", importeEmpresa: "40.00", estado: "ENVIADO", resolucion: null };

describe("garantias-mototaxis", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.crear.mockResolvedValue(undefined); mocks.avanzar.mockResolvedValue(undefined); mocks.actualizar.mockResolvedValue(undefined); });

  it("filtra coberturas por vigencia, abre detalle y respeta permisos de alta", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<GarantiasMototaxis garantias={[garantia, vencida]} reclamos={[reclamo]} cargando={false} puedeCrear={false} puedeEditar={false} alActualizar={mocks.actualizar} />);
    expect(screen.getAllByText("Bajaj RE 4S 2026")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Registrar reclamo" })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Vigencia"), "Vencida");
    expect(screen.getByText("Bajaj Cargo 2026")).toBeTruthy();
    expect(screen.getAllByText("Bajaj RE 4S 2026")).toHaveLength(1);
    await user.clear(screen.getByPlaceholderText("Modelo, proveedor o referencia"));
    await user.selectOptions(screen.getByLabelText("Vigencia"), "");
    await user.selectOptions(screen.getByLabelText("Estado"), "ENVIADO");
    expect(screen.getByText("Falla de motor")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Estado"), "APROBADO");
    expect(screen.getByText("No hay reclamos para este estado.")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Estado"), "");
    await user.click(screen.getAllByRole("button", { name: "Ver cobertura" })[0]);
    const dialog = await screen.findByRole("dialog", { name: "Cobertura de garantía" });
    expect(within(dialog).getByText("Moto Partes")).toBeTruthy();
    expect(within(dialog).getByText("Motor")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cerrar diálogo" }));
    unmount();
  });

  it("registra reclamo, calcula participación del proveedor y muestra error de persistencia", async () => {
    const user = userEvent.setup();
    mocks.crear.mockRejectedValueOnce(new Error("No se pudo guardar el reclamo"));
    render(<GarantiasMototaxis garantias={[garantia]} reclamos={[]} cargando={false} puedeCrear puedeEditar={false} alActualizar={mocks.actualizar} />);
    await user.click(screen.getByRole("button", { name: "Registrar reclamo" }));
    const dialog = await screen.findByRole("dialog", { name: "Registrar reclamo de garantía" });
    fireEvent.change(within(dialog).getByLabelText("Fecha del reclamo"), { target: { value: "2026-11-27" } });
    await user.type(within(dialog).getByLabelText("Costo total en soles"), "100");
    await user.type(within(dialog).getByLabelText("Diagnóstico"), "Falla en el motor");
    expect(within(dialog).getByText(/Proveedor S\/ 60.00/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Registrar reclamo" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("No se pudo guardar el reclamo");
    await user.click(within(dialog).getByRole("button", { name: "Cerrar diálogo" }));
    await user.click(screen.getByRole("button", { name: "Registrar reclamo" }));
    const dialog2 = await screen.findByRole("dialog", { name: "Registrar reclamo de garantía" });
    fireEvent.change(within(dialog2).getByLabelText("Fecha del reclamo"), { target: { value: "2026-11-27" } });
    await user.type(within(dialog2).getByLabelText("Costo total en soles"), "50");
    await user.type(within(dialog2).getByLabelText("Diagnóstico"), "Fuga");
    await user.click(within(dialog2).getByRole("button", { name: "Registrar reclamo" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({ garantiaId: "g1", fecha: "2026-11-27", costoTotal: "50", descripcionFalla: "Fuga" })));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(mocks.actualizar).toHaveBeenCalledOnce();
  });

  it("avanza reclamo enviado a aprobado y conserva el historial cuando es de solo lectura", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<GarantiasMototaxis garantias={[garantia]} reclamos={[reclamo]} cargando={false} puedeCrear={false} puedeEditar alActualizar={mocks.actualizar} />);
    await user.click(screen.getByRole("button", { name: "Dar seguimiento" }));
    const dialog = await screen.findByRole("dialog", { name: "Seguimiento del reclamo" });
    await user.selectOptions(within(dialog).getByLabelText("Nuevo estado"), "APROBADO");
    await user.type(within(dialog).getByLabelText("Resolución"), "Proveedor aprobó el cambio");
    await user.click(within(dialog).getByRole("button", { name: "Guardar estado" }));
    await waitFor(() => expect(mocks.avanzar).toHaveBeenCalledWith("r1", { estado: "APROBADO", estadoAnterior: "ENVIADO", resolucion: "Proveedor aprobó el cambio" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    unmount();
    render(<GarantiasMototaxis garantias={[garantia]} reclamos={[{ ...reclamo, estado: "RESUELTO", resolucion: "Listo" }]} cargando={false} puedeCrear={false} puedeEditar alActualizar={mocks.actualizar} />);
    await user.click(screen.getByRole("button", { name: "Ver reclamo" }));
    expect(await screen.findByText("Estado actual")).toBeTruthy();
    expect(screen.queryByLabelText("Nuevo estado")).toBeNull();
  });

  it("encuentra garantías programadas y conserva reclamos huérfanos o de estado desconocido", async () => {
    const user = userEvent.setup();
    const reclamoHuérfano: ReclamoGarantia = { ...reclamo, id: "r2", garantiaId: "no-existe", ventaCodigo: null, ventaCliente: null, estado: "ESTADO_ANTERIOR", resolucion: null };
    render(<GarantiasMototaxis garantias={[programada]} reclamos={[reclamoHuérfano]} cargando={false} puedeCrear={false} puedeEditar={false} alActualizar={mocks.actualizar} />);
    expect(screen.getAllByText("Programada")).toHaveLength(2);
    expect(screen.getByText("Mototaxi")).toBeTruthy();
    expect(screen.getByText("ESTADO_ANTERIOR")).toBeTruthy();
    const userFilter = screen.getByLabelText("Vigencia");
    await user.selectOptions(userFilter, "Programada");
    expect(screen.getByText("Bajaj Futura 2026")).toBeTruthy();
    await user.selectOptions(userFilter, "Vigente");
    expect(screen.getByText("No hay garantías para esta búsqueda.")).toBeTruthy();
  });

  it("no guarda un seguimiento de solo lectura sin estado y muestra errores no estándar al actualizar", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<GarantiasMototaxis garantias={[garantia]} reclamos={[reclamo]} cargando={false} puedeCrear={false} puedeEditar={false} alActualizar={mocks.actualizar} />);
    await user.click(screen.getByRole("button", { name: "Ver reclamo" }));
    const dialog = await screen.findByRole("dialog", { name: "Seguimiento del reclamo" });
    fireEvent.submit(dialog.querySelector("form")!);
    expect(mocks.avanzar).not.toHaveBeenCalled();
    unmount();
    mocks.avanzar.mockRejectedValueOnce("sin detalle del servidor");
    render(<GarantiasMototaxis garantias={[garantia]} reclamos={[reclamo]} cargando={false} puedeCrear={false} puedeEditar alActualizar={mocks.actualizar} />);
    await user.click(screen.getByRole("button", { name: "Dar seguimiento" }));
    const editable = await screen.findByRole("dialog", { name: "Seguimiento del reclamo" });
    await user.selectOptions(within(editable).getByLabelText("Nuevo estado"), "APROBADO");
    await user.type(within(editable).getByLabelText("Resolución"), "Cambio aprobado");
    await user.click(within(editable).getByRole("button", { name: "Guardar estado" }));
    expect((await within(editable).findByRole("alert")).textContent).toContain("No se pudo guardar el reclamo.");
  });
});
