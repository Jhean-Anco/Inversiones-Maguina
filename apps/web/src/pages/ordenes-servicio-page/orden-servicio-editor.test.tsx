import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { ClienteRegistrado, OrdenServicio, ProductoParaIngreso } from "../../services/ingresos.service";
import { OrdenServicioEditor } from "./orden-servicio-editor";
import type { LineaOrden } from "./types";
vi.mock("../../components/servicios/use-selector-servicio", () => ({ BotonAgregarServicio: ({ className, alAgregar, children }: { className: string; alAgregar: () => void; children: React.ReactNode }) => <button type="button" className={className} onClick={() => alAgregar()}>{children}</button> }));

const cliente = {
  id: "cliente-1", tipoDocumento: "01", numeroDocumento: "12345678", tipoPersona: "NATURAL", nombres: "Ana", apellidoPaterno: "Prueba", apellidoMaterno: null,
  fechaNacimiento: null, razonSocial: null, nombreComercial: null, contactoNombre: null, telefono: null, correo: null, direccion: "Lima", direccionEntrega: null, observacion: null,
} as ClienteRegistrado;
const producto = { presentacionId: "producto-1", nombre: "Filtro", codigo: "FIL-1", presentacion: "UNIDAD", stockBase: 4, precio: "25" } as unknown as ProductoParaIngreso;
const ordenGuardada = { id: "orden-1", codigo: "OS01-000001", clienteNombre: "Ana Prueba", estado: "ABIERTA", fechaRecepcion: "2026-11-20", fechaAcabado: null, vehiculoPlaca: "ABC123" } as OrdenServicio;

function props(editando = false) {
  return {
    alert: { message: "", onClose: vi.fn() }, onSubmit: vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault()),
    orden: { activa: editando ? ordenGuardada : null, codigo: "OS01-000002", estado: "ABIERTA" as const, modificada: editando, fechaRecepcion: "2026-11-20", fechaAcabado: "2026-11-25", fechaMaxima: "2026-11-28", onFechaRecepcion: vi.fn(), onFechaAcabado: vi.fn() },
    catalogo: { busqueda: "", productos: [] as ProductoParaIngreso[], recientes: [], buscando: false, onBusqueda: vi.fn(), onAgregar: vi.fn(), onAgregarReciente: vi.fn() },
    vehiculo: { datos: { placa: "ABC123", diagnostico: "" }, onChange: vi.fn() },
    recepcion: { trabajadorId: "", condicion: "", personal: [{ id: "personal-1", nombre: "Luis" }], onTrabajador: vi.fn(), onCondicion: vi.fn() },
    cliente: { seleccionado: null as ClienteRegistrado | null, nombreSeleccionado: "", busqueda: "", busquedaConfirmada: "", tipoDocumento: "DNI" as "DNI" | "RUC" | "NOMBRE", clientes: [] as ClienteRegistrado[], buscando: false, onBusqueda: vi.fn(), onTipoDocumento: vi.fn(), onBuscar: vi.fn(), onEnter: vi.fn(), onSeleccionar: vi.fn(), onAgregar: vi.fn() },
    detalle: { lineas: [] as LineaOrden[], error: "", recientes: [], buscando: false, onAgregarReciente: vi.fn(), onAgregarServicio: vi.fn(), onAgregarProducto: vi.fn(), onActualizarLinea: vi.fn(), onQuitarLinea: vi.fn(), onCrearRepuesto: vi.fn() },
    pago: { motivo: "", onMotivo: vi.fn(), adelanto: "0", onAdelanto: vi.fn(), maximoAdelanto: 200, cuentaId: "", medio: "EFECTIVO", onCuenta: vi.fn(), guardando: false, guardarDeshabilitado: false, etiquetaGuardar: "Imprimir orden", onCancelar: vi.fn() },
    formatearSoles: (monto: number) => `S/ ${monto.toFixed(2)}`, importes: { subtotal: 100, igv: 18, total: 118 },
  };
}

describe("OrdenServicioEditor", () => {
  it("permite capturar una orden nueva y seleccionar datos del catálogo", async () => {
    const user = userEvent.setup();
    const p = props();
    p.cliente.clientes = [cliente];
    p.catalogo.busqueda = "FILTRO";
    p.catalogo.productos = [producto];
    p.detalle.lineas = [{ tipo: "SERVICIO", descripcion: "Mantenimiento", nombreVisible: "Mantenimiento", cantidad: "1", precioUnitario: "50", descuento: "0" } as never];
    render(<AlertasProvider><OrdenServicioEditor {...p} /></AlertasProvider>);

    expect(screen.getByText("Se creará como Abierta")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Tipo de documento para buscar"), "RUC");
    await user.click(screen.getByRole("button", { name: "Buscar cliente" }));
    await user.click(screen.getByRole("button", { name: /Ana Prueba/ }));
    expect(p.cliente.onSeleccionar).toHaveBeenCalledWith(cliente);
    await user.clear(screen.getByLabelText(/Descripci/));
    await user.type(screen.getByLabelText(/Descripci/), "cambio aceite");
    await user.clear(screen.getByLabelText("Cantidad de servicio"));
    await user.type(screen.getByLabelText("Cantidad de servicio"), "0");
    await user.type(screen.getByLabelText("Precio unitario del servicio"), "50");
    await user.type(screen.getByLabelText("Descuento de servicio"), "5");
    expect(p.detalle.onActualizarLinea).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Filtro/ }));
    expect(p.detalle.onAgregarProducto).toHaveBeenCalledWith(producto);
    await user.click(screen.getByRole("button", { name: "Agregar servicio" }));
    await user.type(screen.getByLabelText("Motivo de ingreso (opcional)"), "Revisión preventiva");
    await user.type(screen.getAllByRole("spinbutton").at(-1)!, "20");
    expect(p.pago.onAdelanto).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(p.pago.onCancelar).toHaveBeenCalledOnce();
  });

  it("muestra cliente fijo, aviso de edición, alertas, búsquedas vacías y estados de guardado", () => {
    const p = props(true);
    p.alert.message = "No se pudo guardar";
    p.catalogo.busqueda = "AB";
    p.cliente.busqueda = "  XX  ";
    p.cliente.busquedaConfirmada = "XX";
    p.cliente.tipoDocumento = "NOMBRE";
    p.pago.guardando = true;
    p.pago.guardarDeshabilitado = true;
    p.pago.etiquetaGuardar = "Imprimiendo";
    render(<AlertasProvider><OrdenServicioEditor {...p} /></AlertasProvider>);
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    expect(screen.getByRole("note")).toBeTruthy();
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
    expect(screen.getByText(/cuatro caracteres/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimiendo" })).toHaveProperty("disabled", true);
  });

  it("ofrece crear el repuesto faltante y volver a agregar un repuesto reciente", async () => {
    const user = userEvent.setup();
    const p = props();
    p.cliente.busqueda = "FILTRO NUEVO";
    p.cliente.busquedaConfirmada = "FILTRO NUEVO";
    p.catalogo.busqueda = "FILTRO NUEVO";
    p.catalogo.recientes = [{ id: "reciente-1", nombre: "Aceite", codigo: "ACE-1", detalle: "Litro" }] as never;
    const view = render(<AlertasProvider><OrdenServicioEditor {...p} /></AlertasProvider>);
    expect(await screen.findByRole("button", { name: /Crear repuesto/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Crear repuesto/ }));
    expect(p.detalle.onCrearRepuesto).toHaveBeenCalledOnce();
    p.catalogo.busqueda = "";
    view.rerender(<AlertasProvider><OrdenServicioEditor {...p} /></AlertasProvider>);
    await user.click(screen.getByRole("button", { name: /Volver a agregar Aceite/ }));
    expect(p.catalogo.onAgregarReciente).toHaveBeenCalledWith(p.catalogo.recientes[0]);
  });

  it("en celular y tablet separa los datos y el resumen en dos pantallas y emite sin imprimir", async () => {
    const user = userEvent.setup();
    const p = props(true);
    p.recepcion.trabajadorId = "personal-1";
    render(<AlertasProvider><OrdenServicioEditor {...p} pago={{ ...p.pago, soloEmitir: true, etiquetaGuardar: "Emitir orden" }} /></AlertasProvider>);

    expect(screen.queryByRole("complementary", { name: "Resumen de la orden" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Continuar al resumen/ }));
    expect(screen.getByRole("complementary", { name: "Resumen de la orden" })).toBeTruthy();
    expect(screen.queryByText("Recepción del móvil")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Emitir orden" }));
    expect(p.onSubmit).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Volver a los datos/ }));
    expect(screen.getByText("Recepción del móvil")).toBeTruthy();
  });

  it("edita fechas y datos de recepción y muestra los documentos de un cliente seleccionado", () => {
    const p = props();
    p.cliente.seleccionado = { ...cliente, razonSocial: "Taller Ana", documentos: [{ tipoDocumento: "06", numeroDocumento: "20123456789" }, { tipoDocumento: "04", numeroDocumento: "AB123" }], direccion: "Av. Lima" };
    p.cliente.nombreSeleccionado = "Taller Ana";
    render(<AlertasProvider><OrdenServicioEditor {...p} /></AlertasProvider>);

    fireEvent.change(screen.getByLabelText("Fecha estimada de acabado"), { target: { value: "2026-11-29" } });
    fireEvent.change(screen.getByLabelText("Placa o identificador *"), { target: { value: "abc-123" } });
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "personal-1" } });
    fireEvent.change(screen.getByPlaceholderText(/Rayón en guardafango/), { target: { value: "Rayón lateral" } });
    fireEvent.change(screen.getByLabelText("Motivo de ingreso (opcional)"), { target: { value: "Mantenimiento" } });

    expect(p.orden.onFechaAcabado).toHaveBeenCalledWith("2026-11-29");
    expect(p.vehiculo.onChange).toHaveBeenCalledWith({ placa: "ABC-123", diagnostico: "" });
    expect(p.recepcion.onTrabajador).toHaveBeenCalledWith("personal-1");
    expect(p.recepcion.onCondicion).toHaveBeenCalledWith("Rayón lateral");
    expect(p.pago.onMotivo).toHaveBeenCalledWith("Mantenimiento");
    expect(screen.getByText("RUC 20123456789")).toBeTruthy();
    expect(screen.getByText("04 AB123")).toBeTruthy();
    expect(screen.getByText("Av. Lima")).toBeTruthy();
  });
});
