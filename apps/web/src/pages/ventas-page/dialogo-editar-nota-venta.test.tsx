import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormularioNota, LineaEdicion } from "../../domain/ingresos/edicion-nota-venta";
import { DialogoEditarNotaVenta } from "./dialogo-editar-nota-venta";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

const mocks = vi.hoisted(() => ({ edicion: null as any, buscarClientes: vi.fn(), buscarProductos: vi.fn(), buscarMototaxis: vi.fn() }));
vi.mock("../../hooks/use-editar-nota-venta", () => ({ useEditarNotaVenta: () => mocks.edicion }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: {
  buscarClientes: mocks.buscarClientes, buscarProductos: mocks.buscarProductos, buscarMototaxis: mocks.buscarMototaxis,
} }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje?: string }) => <span>{mensaje}</span> }));

const linea: LineaEdicion = { clave: "linea-1", tipo: "PRODUCTO", presentacionId: "pres-1", descripcion: "Filtro", detalle: "Unidad", cantidad: "2", precio: "10.00", descuento: "0.00", afectacionIgv: "GRAVADO", bloqueo: null };
const formulario: FormularioNota = { fecha: "2026-11-20", clienteId: "cliente-1", clienteNombre: "Ana Pérez", medioPago: "EFECTIVO", observacion: "", lineas: [linea] };
const crearEdicion = (extra: Record<string, unknown> = {}) => ({
  nota: { id: "n1", ingresoId: "v1", codigo: "NV-001", editable: true, versionDocumento: "rev-1", motivoNoEditable: "La nota no admite cambios." },
  formulario, cargando: false, guardando: false, error: "", requiereDevolucion: false, devolucionConfirmada: false,
  setDevolucionConfirmada: vi.fn(), total: 20, hoy: "2026-11-27", recargar: vi.fn(), cambiar: vi.fn(), cambiarLinea: vi.fn(), quitarLinea: vi.fn(), agregarLinea: vi.fn(), guardar: vi.fn(),
  ...extra,
});

describe("diálogo de edición de nota de venta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.edicion = crearEdicion();
    mocks.buscarClientes.mockResolvedValue([]); mocks.buscarProductos.mockResolvedValue([]); mocks.buscarMototaxis.mockResolvedValue([]);
  });

  it("muestra carga, edición de cliente, medios, líneas, servicio y guardado", async () => {
    const onCerrar = vi.fn(); const onGuardada = vi.fn();
    mocks.edicion = crearEdicion({ formulario: null, cargando: true });
    const { rerender } = render(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi={false} onCerrar={onCerrar} onGuardada={onGuardada} />);
    expect(screen.getByRole("status").textContent).toContain("Cargando la nota");
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(true);
    const edicion = crearEdicion(); mocks.edicion = edicion;
    rerender(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi={false} onCerrar={onCerrar} onGuardada={onGuardada} />);
    expect(screen.getByText("Cliente:").textContent).toContain("Ana Pérez");
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-11-21" } });
    expect(edicion.cambiar).toHaveBeenCalledWith({ fecha: "2026-11-21" });
    fireEvent.change(screen.getByLabelText("Medio de pago"), { target: { value: "TARJETA" } });
    expect(edicion.cambiar).toHaveBeenCalledWith({ medioPago: "TARJETA" });
    fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "3" } });
    expect(edicion.cambiarLinea).toHaveBeenCalledWith("linea-1", { cantidad: "3" });
    fireEvent.click(screen.getByRole("button", { name: /Quitar l/ }));
    expect(edicion.quitarLinea).toHaveBeenCalledWith("linea-1");
    fireEvent.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(edicion.agregarLinea).toHaveBeenCalledWith(expect.objectContaining({ tipo: "SERVICIO", descripcion: "" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(edicion.guardar).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCerrar).toHaveBeenCalledOnce();
  });

  it("exige confirmar devolución y restaura el consentimiento cuando cambia el importe", () => {
    const edicion = crearEdicion({ requiereDevolucion: true, devolucionConfirmada: false }); mocks.edicion = edicion;
    const { rerender } = render(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi={false} onCerrar={vi.fn()} onGuardada={vi.fn()} />);
    const guardar = screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement;
    expect(guardar.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(edicion.setDevolucionConfirmada).toHaveBeenCalledWith(true);
    edicion.devolucionConfirmada = true;
    rerender(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi={false} onCerrar={vi.fn()} onGuardada={vi.fn()} />);
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(edicion.guardar).toHaveBeenCalledOnce();
  });

  it("cambia clientes y agrega productos con la búsqueda contextual", async () => {
    const edicion = crearEdicion(); mocks.edicion = edicion;
    const cliente = { id: "cliente-2", razonSocial: null, nombres: "Luis", apellidoPaterno: "Rojas", apellidoMaterno: "Díaz", numeroDocumento: "12345678" };
    const producto = { presentacionId: "pres-2", nombre: "Pastilla", presentacion: "Par", precio: "18.5", afectacionIgv: "GRAVADO", tramos: [] };
    mocks.buscarClientes.mockResolvedValue([cliente]); mocks.buscarProductos.mockResolvedValue([producto]);
    render(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi={false} onCerrar={vi.fn()} onGuardada={vi.fn()} />);
    const clienteSearch = screen.getByRole("searchbox", { name: "Cambiar cliente" });
    fireEvent.change(clienteSearch, { target: { value: "Luis" } });
    await waitFor(() => expect(mocks.buscarClientes).toHaveBeenCalledWith("Luis"), { timeout: 1000 });
    fireEvent.click(await screen.findByRole("button", { name: /Luis Rojas Díaz/ }));
    expect(edicion.cambiar).toHaveBeenCalledWith({ clienteId: "cliente-2", clienteNombre: "Luis Rojas Díaz" });
    const productSearch = screen.getByRole("searchbox", { name: "Agregar repuesto" });
    fireEvent.change(productSearch, { target: { value: "Pastilla" } });
    await waitFor(() => expect(mocks.buscarProductos).toHaveBeenCalledWith("Pastilla", false, false, true), { timeout: 1000 });
    fireEvent.click(await screen.findByRole("button", { name: /Pastilla/ }));
    expect(edicion.agregarLinea).toHaveBeenCalledWith(expect.objectContaining({ tipo: "PRODUCTO", presentacionId: "pres-2", precio: "18.50" }));
  });

  it("maneja modo mototaxi, nota bloqueada, errores y recarga", async () => {
    const edicion = crearEdicion({ nota: { id: "n1", editable: false, motivoNoEditable: "Ya tiene pagos aplicados." }, error: "No se pudo guardar." }); mocks.edicion = edicion;
    const { rerender } = render(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi onCerrar={vi.fn()} onGuardada={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("Ya tiene pagos aplicados.");
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Volver a cargar la nota" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver a cargar la nota" }));
    expect(edicion.recargar).toHaveBeenCalledOnce();
    const formularioMoto: FormularioNota = { ...formulario, lineas: [{ ...linea, tipo: "MOTOTAXI", mototaxiModeloId: "m1", presentacionId: undefined }] };
    mocks.edicion = crearEdicion({ formulario: formularioMoto });
    rerender(<DialogoEditarNotaVenta ingresoId="v1" codigo="NV-001" esMototaxi onCerrar={vi.fn()} onGuardada={vi.fn()} />);
    expect(screen.getByRole("searchbox", { name: "Agregar modelo de mototaxi" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar servicio" })).toBeNull();
  });
});
