import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { NotaVentaEditable } from "../../services/ingresos.service";
import { ErrorApi } from "../../services/api-cliente";
import { EditorNotaVenta } from "./editor-nota-venta";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

const mocks = vi.hoisted(() => ({ obtener: vi.fn(), editar: vi.fn(), clientes: vi.fn(), productos: vi.fn(), mototaxis: vi.fn(), preparar: vi.fn(), imprimir: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: { obtenerNotaVenta: mocks.obtener, editarNotaVenta: mocks.editar, buscarClientes: mocks.clientes, buscarProductos: mocks.productos, buscarMototaxis: mocks.mototaxis } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../components/ui/notificacion-flotante/notificacion-flotante")>();
  return { ...original, NotificacionFlotante: ({ mensaje, accion, onCerrar }: { mensaje: string; accion?: { etiqueta: string; ejecutar: () => void }; onCerrar?: () => void }) => <div role="alert">{mensaje}{accion && <button onClick={accion.ejecutar}>{accion.etiqueta}</button>}{onCerrar && <button onClick={onCerrar}>Cerrar aviso</button>}</div> };
});
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("../../impresion/servicio-impresion", () => ({ documentoDeIngreso: vi.fn(async () => ({ titulo: "Nota" })) }));
vi.mock("../../components/ui/confirmar-descarte-formulario", () => ({ ConfirmarDescarteFormulario: ({ accion, onSeguirEditando, onDescartar }: { accion: string; onSeguirEditando: () => void; onDescartar: () => void }) => <div role="dialog" aria-label="Descartar los cambios de la nota"><button onClick={onSeguirEditando}>Seguir editando</button><button onClick={onDescartar}>{accion}</button></div> }));

const nota: NotaVentaEditable = {
  id: "ingreso-1", codigo: "NV01-000001", fecha: "2026-11-27", clienteId: "cliente-1", clienteNombre: "Ana Pérez", clienteNumeroDocumento: "12345678",
  medioPago: "EFECTIVO", observacion: null, total: "20", importePagado: "20", versionDocumento: "1", editable: true, motivoNoEditable: null,
  detalles: [{ id: "linea-1", tipo: "PRODUCTO", presentacionId: "presentacion-1", mototaxiModeloId: null, codigoProducto: "FIL-1", descripcion: "Filtro", presentacion: "Unidad", cantidad: "1", precioUnitario: "20", descuento: "0", afectacionIgv: "GRAVADO", total: "20", bloqueo: null }],
};
const renderEditor = (esMototaxi = false, onCerrar = vi.fn(), onGuardada = vi.fn()) => render(<AlertasProvider><EditorNotaVenta ingresoId="ingreso-1" codigo="NV01-000001" esMototaxi={esMototaxi} onCerrar={onCerrar} onGuardada={onGuardada} /></AlertasProvider>);

describe("EditorNotaVenta", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Object.assign(window, { innerWidth: 1366, innerHeight: 768 });
    mocks.obtener.mockResolvedValue(nota);
    mocks.editar.mockResolvedValue({ nota: { codigo: nota.codigo }, sinCambios: false });
    mocks.clientes.mockResolvedValue([]);
    mocks.productos.mockResolvedValue([]);
    mocks.mototaxis.mockResolvedValue([]);
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
  });

  it("carga y edita la nota, muestra confirmación al cancelar y permite continuar", async () => {
    const user = userEvent.setup();
    const alCerrar = vi.fn();
    renderEditor(false, alCerrar);
    expect(await screen.findByText("Ana Pérez")).toBeTruthy();
    expect(screen.getByText("Nota de venta · repuestos")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: /Medio de pago/ }), "TARJETA");
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    const confirmacion = screen.getByRole("dialog", { name: /Descartar los cambios de la nota/ });
    await user.click(within(confirmacion).getByRole("button", { name: "Seguir editando" }));
    expect(alCerrar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(within(screen.getByRole("dialog", { name: /Descartar los cambios/ })).getByRole("button", { name: "Descartar y volver al listado" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it("agrega una línea de servicio, valida el formulario y guarda imprimiendo", async () => {
    const user = userEvent.setup();
    const alGuardada = vi.fn();
    renderEditor(false, vi.fn(), alGuardada);
    await screen.findByDisplayValue("Filtro");
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    const servicio = screen.getByRole("textbox", { name: "Descripción del servicio" });
    await user.type(servicio, "Cambio de aceite");
    await user.type(screen.getByRole("spinbutton", { name: "Cantidad de CAMBIO DE ACEITE" }), "1");
    await user.type(screen.getByRole("spinbutton", { name: "Precio unitario de CAMBIO DE ACEITE" }), "15");
    await user.click(screen.getByRole("button", { name: "Imprimir nota de venta" }));
    await waitFor(() => expect(mocks.editar).toHaveBeenCalled());
    expect(mocks.preparar).toHaveBeenCalledWith("TICKET");
    expect(mocks.imprimir).toHaveBeenCalledOnce();
    expect(alGuardada).toHaveBeenCalledWith("La nota NV01-000001 se actualizó.");
  });

  it("informa si la nota no se puede editar y permite volver a intentar su carga", async () => {
    const user = userEvent.setup();
    mocks.obtener.mockRejectedValueOnce(new Error("Servicio no disponible")).mockResolvedValueOnce({ ...nota, editable: false, motivoNoEditable: "Tiene una guía vigente" });
    const onCerrar = vi.fn();
    renderEditor(false, onCerrar);
    expect((await screen.findByRole("alert")).textContent).toContain("Servicio no disponible");
    await user.click(screen.getByRole("button", { name: "Volver a cargar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Tiene una guía vigente");
    expect((screen.getByRole("button", { name: "Imprimir nota de venta" }) as HTMLButtonElement).disabled).toBe(true);
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it("muestra el error si no se puede preparar la impresión y deja la nota sin guardar", async () => {
    const user = userEvent.setup();
    mocks.preparar.mockRejectedValue(new Error("Impresora no disponible"));
    renderEditor();
    await screen.findByDisplayValue("Filtro");
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.type(screen.getByRole("textbox", { name: "Descripción del servicio" }), "Diagnóstico");
    await user.type(screen.getByRole("spinbutton", { name: /Cantidad de DIAGNÓSTICO/ }), "1");
    await user.type(screen.getByRole("spinbutton", { name: /Precio unitario de DIAGNÓSTICO/ }), "10");
    await user.click(screen.getByRole("button", { name: "Imprimir nota de venta" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Impresora no disponible");
    expect(mocks.editar).not.toHaveBeenCalled();
  });

  it("edita una nota vacía de mototaxi y permite cambiar el cliente y agregar un modelo", async () => {
    const user = userEvent.setup();
    mocks.obtener.mockResolvedValueOnce({ ...nota, clienteNombre: "", detalles: [], total: "0", importePagado: "0" });
    mocks.clientes.mockResolvedValueOnce([{ id: "cliente-2", razonSocial: "Transportes Rivera", nombres: null, apellidoPaterno: null, apellidoMaterno: null, numeroDocumento: "20123456789" }]);
    mocks.mototaxis.mockResolvedValueOnce([{ mototaxiModeloId: "modelo-2", marca: "Honda", modelo: "Cargo 200", codigo: "MTX-200", precioVenta: "12000" }]);
    renderEditor(true);
    expect(await screen.findByText("La nota no tiene líneas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar servicio" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Cambiar cliente" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar cliente" }), "Rive");
    await waitFor(() => expect(mocks.clientes).toHaveBeenCalledWith("Rive"));
    await user.click(await screen.findByRole("button", { name: /Transportes Rivera/ }));
    expect(screen.getByText("Transportes Rivera")).toBeTruthy();

    await user.type(screen.getByRole("searchbox", { name: "Agregar modelo de mototaxi" }), "Honda");
    await waitFor(() => expect(mocks.mototaxis).toHaveBeenCalledWith("Honda"));
    await user.click(await screen.findByRole("button", { name: /Honda Cargo 200/ }));
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    expect(screen.getByDisplayValue("Honda Cargo 200")).toBeTruthy();
    expect((screen.getByRole("spinbutton", { name: "Precio unitario de Honda Cargo 200" }) as HTMLInputElement).readOnly).toBe(true);
  });

  it("edita los campos de una nota de repuestos y agrega una presentaciÃ³n del catÃ¡logo", async () => {
    const user = userEvent.setup();
    mocks.productos.mockResolvedValueOnce([{ productoId: "producto-2", codigo: "ACE-1", nombre: "Aceite", marca: "Honda", afectoIgv: true,
      afectacionIgv: "GRAVADO", presentacionId: "presentacion-2", presentacion: "Botella", unidadCodigo: "NIU", unidad: "Unidad", factorAUnidadBase: "1",
      precio: "30.00", stockBase: "12", listaPrecioCodigo: "GENERAL", listaPrecioNombre: "General" }]);
    renderEditor();
    await screen.findByDisplayValue("Filtro");
    await user.clear(screen.getByLabelText("Fecha *"));
    await user.type(screen.getByLabelText("Fecha *"), "2026-11-26");
    await user.type(screen.getByRole("searchbox", { name: "Agregar repuesto" }), "Aceite");
    await waitFor(() => expect(mocks.productos).toHaveBeenCalledWith("Aceite", false, false, true));
    await user.click(await screen.findByRole("button", { name: /Aceite/ }));
    expect(screen.getByDisplayValue("Aceite")).toBeTruthy();
    await user.clear(screen.getByLabelText("Cantidad de Aceite"));
    await user.type(screen.getByLabelText("Cantidad de Aceite"), "2");
    await user.clear(screen.getByLabelText("Descuento de Aceite"));
    await user.type(screen.getByLabelText("Descuento de Aceite"), "1");
    await user.type(screen.getByRole("textbox", { name: /Nota para el documento/ }), "Entregar en tienda");
    await user.click(screen.getByRole("button", { name: "Quitar Aceite" }));
    expect(screen.queryByDisplayValue("Aceite")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("dialog", { name: /Descartar los cambios/ })).toBeTruthy();
  });

  it("rechaza un servicio sin descripción antes de preparar la impresión", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByDisplayValue("Filtro");
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.editar).not.toHaveBeenCalled();
  });

  it("solicita confirmación si la edición reduce un pago ya cobrado", async () => {
    const user = userEvent.setup();
    mocks.editar.mockRejectedValueOnce(new ErrorApi("Confirma la devolución del exceso cobrado.", 409));
    renderEditor();
    await screen.findByDisplayValue("Filtro");
    await user.clear(screen.getByLabelText("Cantidad de Filtro"));
    await user.type(screen.getByLabelText("Cantidad de Filtro"), "0.5");
    await user.click(screen.getByRole("button", { name: "Imprimir nota de venta" }));
    const devolucion = await screen.findByRole("checkbox");
    expect((screen.getByRole("button", { name: "Imprimir nota de venta" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(devolucion);
    await user.click(screen.getByRole("button", { name: "Imprimir nota de venta" }));
    await waitFor(() => expect(mocks.editar).toHaveBeenCalledTimes(2));
    expect(mocks.editar.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ confirmarDevolucionExceso: true }));
  });

  it("ignora submit durante la carga y mantiene una línea bloqueada", async () => {
    let resolver!: (valor: NotaVentaEditable) => void;
    mocks.obtener.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
    const vista = renderEditor();
    fireEvent.submit(document.querySelector("form.os-formulario")!);
    expect(mocks.preparar).not.toHaveBeenCalled();
    resolver({ ...nota, detalles: [{ ...nota.detalles[0]!, bloqueo: "Incluido en una guía" }] });
    expect(await screen.findByText(/Incluido en una guía/)).toBeTruthy();
    expect((screen.getByLabelText("Cantidad de Filtro") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Quitar Filtro" })).toBeNull();
    vista.unmount();
  });

  it("en celular separa datos y resumen y guarda sin imprimir", async () => {
    Object.assign(window, { innerWidth: 390, innerHeight: 800 });
    const onGuardada = vi.fn();
    renderEditor(false, vi.fn(), onGuardada);
    await screen.findByText("Datos de la nota");
    expect(screen.queryByRole("complementary", { name: "Resumen de la nota de venta" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Continuar al resumen/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Emitir nota de venta/ }));
    await waitFor(() => expect(mocks.editar).toHaveBeenCalled());
    await waitFor(() => expect(onGuardada).toHaveBeenCalledWith(expect.stringContaining("Puedes imprimirla desde el listado.")));
  });
});
