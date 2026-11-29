import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SelectorClienteVenta } from "./selector-cliente-venta";

vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, subtitulo, children, pie, onCerrar }: any) => <section role="dialog" aria-label={titulo}><p>{subtitulo}</p><button type="button" onClick={onCerrar}>Cerrar diálogo</button>{children}{pie}</section> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, titulo }: { mensaje?: string; titulo?: string }) => <div role="alert"><strong>{titulo}</strong>{mensaje}</div> }));

const cliente = { id: "c1", nombreComercial: null, razonSocial: null, nombres: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Díaz", tipoDocumento: "01", numeroDocumento: "12345678", documentos: [{ tipoDocumento: "01", numeroDocumento: "12345678" }] };
const makeVenta = (extra: Record<string, unknown> = {}) => ({ tipoComprobante: "BOLETA", clienteSeleccionado: null, camposNubefact: { cliente_direccion: "" }, busquedaCliente: "", buscandoClientes: false, clientesEncontrados: [], registrandoCliente: false, quitarCliente: vi.fn(), ...extra });
const makeFormulario = (extra: Record<string, unknown> = {}) => ({
  setModoCliente: vi.fn(), tipoDocumentoBusqueda: "01", busquedaClienteEjecutada: "", errorBusquedaCliente: "", mostrarRegistroCliente: false, setMostrarRegistroCliente: vi.fn(),
  tipoDocumentoNuevo: "DNI", setTipoDocumentoNuevo: vi.fn(), numeroDocumentoNuevo: "12345678", setNumeroDocumentoNuevo: vi.fn(), nombresNuevo: "Ana", setNombresNuevo: vi.fn(),
  apellidoPaternoNuevo: "Pérez", setApellidoPaternoNuevo: vi.fn(), apellidoMaternoNuevo: "Díaz", setApellidoMaternoNuevo: vi.fn(), razonSocialNueva: "Empresa Uno", direccionNueva: "Av. Central",
  errorRegistroCliente: "", buscandoIdentidadNueva: false, identidadNuevaConsultada: false, setIdentidadNuevaConsultada: vi.fn(), personaJuridicaNueva: false, documentoNuevoValido: true,
  longitudDocumentoBusqueda: 8, busquedaSinResultados: false, ejecutarBusquedaCliente: vi.fn(), abrirRegistroCliente: vi.fn(), consultarIdentidadNueva: vi.fn(), guardarClienteNuevo: vi.fn(),
  cambiarTipoDocumentoBusqueda: vi.fn(), cambiarBusquedaDocumento: vi.fn(), seleccionarCliente: vi.fn(), setDireccionNueva: vi.fn(), setRazonSocialNueva: vi.fn(),
  ...extra,
});
const props = (extra: Record<string, unknown> = {}) => ({ venta: makeVenta(), formulario: makeFormulario(), esFactura: false, nombreCliente: "", numeroDocumento: "", tipoDocumento: "1", intentoIdentificacion: false, identificacionFacturaPendiente: false, identificacionBoletaPendiente: false, onVerDetalle: vi.fn(), ...extra }) as any;

describe("selector de cliente de la venta", () => {
  it("busca por DNI o RUC, limita la entrada y bloquea la búsqueda duplicada", () => {
    const formulario = makeFormulario(); const venta = makeVenta({ buscandoClientes: true });
    const { rerender } = render(<SelectorClienteVenta {...props({ venta, formulario })} />);
    expect(screen.getByText("Cliente")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Buscando…" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("option", { name: "DNI" })).toBeTruthy();
    const numero = screen.getByRole("textbox", { name: /DNI/ });
    fireEvent.change(numero, { target: { value: "12-345678" } });
    expect(formulario.cambiarBusquedaDocumento).toHaveBeenCalledWith("12-345678");
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    numero.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(formulario.setModoCliente).toHaveBeenCalledWith("buscar");
    expect(formulario.ejecutarBusquedaCliente).toHaveBeenCalledOnce();
    rerender(<SelectorClienteVenta {...props({ venta: makeVenta(), formulario, esFactura: true })} />);
    expect((screen.getByRole("combobox", { name: "Tipo de documento para buscar" }) as HTMLSelectElement).value).toBe("06");
    expect(screen.queryByRole("option", { name: "DNI" })).toBeNull();
  });

  it("muestra resultados de clientes y permite seleccionar uno o inspeccionar al seleccionado", () => {
    const onVerDetalle = vi.fn(); const formulario = makeFormulario({ busquedaClienteEjecutada: "12345678" });
    const venta = makeVenta({ busquedaCliente: "12345678", clientesEncontrados: [cliente] });
    const { rerender } = render(<SelectorClienteVenta {...props({ venta, formulario, onVerDetalle })} />);
    fireEvent.click(screen.getByRole("button", { name: /Ana Pérez Díaz/ }));
    expect(formulario.seleccionarCliente).toHaveBeenCalledWith(cliente);
    rerender(<SelectorClienteVenta {...props({ venta: makeVenta({ tipoComprobante: "FACTURA", clienteSeleccionado: cliente, camposNubefact: { cliente_direccion: "Av. Lima" } }), nombreCliente: "Ana Pérez Díaz", numeroDocumento: "12345678", tipoDocumento: "1", onVerDetalle })} />);
    expect(screen.getByText("Cliente *")).toBeTruthy();
    expect(screen.getByText("Av. Lima")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle del cliente seleccionado" }));
    expect(onVerDetalle).toHaveBeenCalledWith(cliente);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar cliente" }));
    expect(screen.getByText("Cliente *")).toBeTruthy();
  });

  it("abre un registro de persona natural y consulta su identidad antes de guardarla", () => {
    const formulario = makeFormulario({ mostrarRegistroCliente: true, busquedaSinResultados: true, identidadNuevaConsultada: true });
    const venta = makeVenta({ busquedaCliente: "12345678" });
    render(<SelectorClienteVenta {...props({ venta, formulario })} />);
    expect(screen.getByRole("dialog", { name: "Registrar cliente" })).toBeTruthy();
    expect(screen.getByText(/Datos completados desde la consulta/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar y usar en esta venta" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(formulario.consultarIdentidadNueva).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar en esta venta" }));
    expect(formulario.guardarClienteNuevo).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
    expect(formulario.setMostrarRegistroCliente).toHaveBeenCalledWith(false);
  });

  it("muestra formulario de RUC jurídico y opciones de identificación según el documento", () => {
    const formulario = makeFormulario({ mostrarRegistroCliente: true, tipoDocumentoNuevo: "RUC", numeroDocumentoNuevo: "20123456789", personaJuridicaNueva: true, documentoNuevoValido: true, buscandoIdentidadNueva: true });
    render(<SelectorClienteVenta {...props({ formulario })} />);
    expect(screen.getByRole("textbox", { name: "Razón social" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Nombres" })).toBeNull();
    expect((screen.getByRole("button", { name: "Consultando…" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Razón social" }), { target: { value: "Comercial XYZ" } });
    expect(formulario.setRazonSocialNueva).toHaveBeenCalledWith("Comercial XYZ");
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo de documento para buscar" }), { target: { value: "06" } });
    expect(formulario.cambiarTipoDocumentoBusqueda).toHaveBeenCalledWith("06");
  });

  it("expone requisitos de identificación de boleta y factura", () => {
    render(<SelectorClienteVenta {...props({ esFactura: true, intentoIdentificacion: true, identificacionFacturaPendiente: true, identificacionBoletaPendiente: true })} />);
    expect(screen.getByText("Completa los datos fiscales del cliente")).toBeTruthy();
    expect(screen.getByText("La boleta requiere identificar al comprador")).toBeTruthy();
  });

  it("usa el documento principal cuando el cliente no trae documentos adicionales", () => {
    const sinDocumentos = { ...cliente, documentos: [], tipoDocumento: "04", numeroDocumento: "CE-77" };
    const formulario = makeFormulario({ busquedaClienteEjecutada: "77777777" });
    const venta = makeVenta({ busquedaCliente: "77777777", clientesEncontrados: [sinDocumentos] });
    render(<SelectorClienteVenta {...props({ venta, formulario })} />);
    expect(screen.getByRole("button", { name: /04 CE-77/ })).toBeTruthy();
  });

  it("maneja pasaporte y CE como documentos al registrar e informa errores", () => {
    const formulario = makeFormulario({
      mostrarRegistroCliente: true,
      tipoDocumentoNuevo: "PASAPORTE",
      numeroDocumentoNuevo: "A-77",
      documentoNuevoValido: false,
      errorBusquedaCliente: "No fue posible buscar el cliente.",
      errorRegistroCliente: "No fue posible registrarlo.",
    });
    render(<SelectorClienteVenta {...props({ formulario })} />);
    expect(screen.getAllByRole("alert").length).toBe(2);
    const documento = screen.getByDisplayValue("A-77") as HTMLInputElement;
    expect(documento.inputMode).toBe("text");
    expect(documento.maxLength).toBe(20);
    expect(screen.queryByRole("button", { name: "Buscar" })).toBeNull();
    expect((screen.getByRole("button", { name: "Guardar y usar en esta venta" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(documento, { target: { value: "AB-123" } });
    expect(formulario.setNumeroDocumentoNuevo).toHaveBeenCalledWith("AB-123");
    expect(formulario.setIdentidadNuevaConsultada).toHaveBeenCalledWith(false);
    fireEvent.change(screen.getByRole("combobox", { name: "Documento" }), { target: { value: "CE" } });
    expect(formulario.setTipoDocumentoNuevo).toHaveBeenCalledWith("CE");
  });

  it("activa el alta solo cuando la búsqueda no encuentra clientes y evita duplicar un registro", () => {
    const formulario = makeFormulario({ busquedaSinResultados: false, mostrarRegistroCliente: true });
    const venta = makeVenta({ registrandoCliente: true });
    const { rerender } = render(<SelectorClienteVenta {...props({ venta, formulario })} />);
    expect((screen.getByRole("button", { name: "Crear cliente" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Guardando cliente…" }) as HTMLButtonElement).disabled).toBe(true);
    const habilitado = makeFormulario({ busquedaSinResultados: true });
    rerender(<SelectorClienteVenta {...props({ venta: makeVenta(), formulario: habilitado })} />);
    fireEvent.click(screen.getByRole("button", { name: "Crear cliente" }));
    expect(habilitado.abrirRegistroCliente).toHaveBeenCalledOnce();
  });

  it("presenta el nombre comercial y el RUC alternativo de una empresa encontrada", () => {
    const empresa = { ...cliente, id: "empresa-1", nombreComercial: "Taller Norte", razonSocial: "Taller Norte SAC", tipoDocumento: "06", numeroDocumento: "20100066603", documentos: [{ tipoDocumento: "06", numeroDocumento: "20100066603" }] };
    const formulario = makeFormulario({ busquedaClienteEjecutada: "20100066603" });
    const venta = makeVenta({ busquedaCliente: "20100066603", clientesEncontrados: [empresa] });
    render(<SelectorClienteVenta {...props({ venta, formulario })} />);
    expect(screen.getByRole("button", { name: /Taller NorteRUC 20100066603/ })).toBeTruthy();
  });

  it("muestra la etiqueta adecuada para RUC, documento desconocido y direcciÃ³n vacÃ­a", () => {
    const { rerender } = render(<SelectorClienteVenta {...props({
      venta: makeVenta({ clienteSeleccionado: cliente, camposNubefact: { cliente_direccion: null } }),
      nombreCliente: "Ana PÃ©rez", numeroDocumento: "20100066603", tipoDocumento: "6",
    })} />);
    expect(screen.getByText("RUC 20100066603")).toBeTruthy();
    expect(screen.queryByText("null")).toBeNull();

    rerender(<SelectorClienteVenta {...props({
      venta: makeVenta({ clienteSeleccionado: cliente }), nombreCliente: "Ana PÃ©rez",
      numeroDocumento: "X-7", tipoDocumento: "04",
    })} />);
    expect(screen.getByText("Documento X-7")).toBeTruthy();
  });

  it("no busca con teclas distintas a Enter y ejecuta la bÃºsqueda con el botÃ³n", () => {
    const formulario = makeFormulario();
    render(<SelectorClienteVenta {...props({ formulario })} />);
    const input = screen.getByRole("textbox", { name: /DNI/ });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(formulario.ejecutarBusquedaCliente).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Buscar cliente" }));
    expect(formulario.setModoCliente).toHaveBeenCalledWith("buscar");
    expect(formulario.setMostrarRegistroCliente).toHaveBeenCalledWith(false);
    expect(formulario.ejecutarBusquedaCliente).toHaveBeenCalledOnce();
  });

  it("filtra caracteres no numÃ©ricos para DNI al registrar un cliente", () => {
    const formulario = makeFormulario({ mostrarRegistroCliente: true, numeroDocumentoNuevo: "87654321" });
    render(<SelectorClienteVenta {...props({ formulario })} />);
    fireEvent.change(screen.getByDisplayValue("87654321"), { target: { value: "87-65A321" } });
    expect(formulario.setNumeroDocumentoNuevo).toHaveBeenCalledWith("8765321");
    expect(formulario.setIdentidadNuevaConsultada).toHaveBeenCalledWith(false);
    fireEvent.change(screen.getByDisplayValue("Av. Central"), { target: { value: "Av. Central 123" } });
    expect(formulario.setDireccionNueva).toHaveBeenCalledWith("Av. Central 123");
  });
});
