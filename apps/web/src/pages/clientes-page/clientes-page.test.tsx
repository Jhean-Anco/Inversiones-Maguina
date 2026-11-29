import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import type { ClienteRegistrado } from "../../services/ingresos.service";
import { ClientesPage, FormularioCliente } from "./clientes-page";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), registrar: vi.fn(), actualizar: vi.fn(), identidad: vi.fn() }));
vi.mock("../../services/ingresos.service", () => ({ servicioIngresos: {
  listarClientes: mocks.listar, registrarCliente: mocks.registrar, actualizarCliente: mocks.actualizar, consultarIdentidadCliente: mocks.identidad,
} }));
vi.mock("../../components/ui/confirmar-edicion", () => ({ BotonEditarConfirmacion: ({ onConfirmar, children }: { onConfirmar: () => void; children: React.ReactNode }) => <div>{children}<button onClick={onConfirmar}>Confirmar edición</button></div> }));
vi.mock("../nuevo-ingreso-page/cliente-detalle-dialog", () => ({ ClienteDetalleDialog: ({ cliente, onClose, onSave }: { cliente: ClienteRegistrado; onClose: () => void; onSave: (datos: Record<string, string | null>) => Promise<void> }) => {
  const [error, setError] = useState("");
  return <div role="dialog" aria-label="Ficha de cliente">Ficha: {cliente.nombreComercial || cliente.nombres}{error && <p role="alert">{error}</p>}<button onClick={() => void onSave({ nombreComercial: "Ana Comercial", contactoNombre: "Ana", correo: "ana@example.com", telefono: "999111222", direccion: "Av. Uno", direccionEntrega: "Av. Dos", observacion: "Preferente" }).catch((problema: unknown) => setError(problema instanceof Error ? problema.message : String(problema)))}>Guardar ficha</button><button onClick={onClose}>Cerrar ficha</button></div>;
} }));

const cliente: ClienteRegistrado = {
  id: "cliente-1", tipoPersona: "NATURAL", tipoDocumento: "01", numeroDocumento: "12345678", documentos: [],
  nombres: "Ana", apellidoPaterno: "Prueba", apellidoMaterno: "Lima", fechaNacimiento: null, razonSocial: null,
  nombreComercial: null, contactoNombre: "Ana Prueba", correo: "ana@example.com", telefono: "+51 999 111 222",
  direccion: "Av. Uno", direccionEntrega: null, observacion: null,
};

const pagina = (items = [cliente]) => ({ items, pagina: 1, porPagina: 10, total: items.length, totalPaginas: 1 });
const renderPagina = (props: { puedeCrear?: boolean; puedeEditar?: boolean } = {}) => render(
  <AlertasProvider><AccionPrincipalProvider><ClientesPage puedeCrear puedeEditar {...props} /></AccionPrincipalProvider></AlertasProvider>,
);

describe("directorio de clientes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.listar.mockResolvedValue(pagina());
    mocks.registrar.mockResolvedValue(undefined);
    mocks.actualizar.mockResolvedValue(undefined);
    mocks.identidad.mockResolvedValue({ tipoPersona: "NATURAL", nombres: "María", apellidoPaterno: "Pérez", apellidoMaterno: "Solís", direccion: "Jr. Sol 20" });
  });

  it("muestra datos de contacto y filtra el directorio por búsqueda", async () => {
    const user = userEvent.setup();
    renderPagina({ puedeCrear: false });
    expect(await screen.findByText("Ana Prueba Lima")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Llamar a Ana Prueba Lima" }).getAttribute("href")).toBe("tel:51999111222");
    expect(screen.getByRole("link", { name: "Escribir por WhatsApp a Ana Prueba Lima" }).getAttribute("href")).toBe("https://wa.me/51999111222");
    await user.type(screen.getByRole("searchbox", { name: "Buscar cliente" }), "María");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 10, "María"), { timeout: 1000 });
  });

  it("presenta el fallback si la carga del directorio falla con un error no estándar", async () => {
    mocks.listar.mockRejectedValueOnce("sin conexión");
    renderPagina({ puedeCrear: false });
    expect(await screen.findByText("No se pudieron cargar los datos.")).toBeTruthy();
  });

  it("ignora respuestas de carga que llegan después de desmontar el directorio", async () => {
    let resolver!: (respuesta: ReturnType<typeof pagina>) => void;
    mocks.listar.mockReturnValue(new Promise((resolve) => { resolver = resolve; }));
    const vistaResueltaTarde = renderPagina({ puedeCrear: false });
    await waitFor(() => expect(mocks.listar).toHaveBeenCalled());
    vistaResueltaTarde.unmount();
    await act(async () => { resolver(pagina()); });

    let rechazar!: (problema: Error) => void;
    mocks.listar.mockReturnValue(new Promise((_, reject) => { rechazar = reject; }));
    const vistaRechazadaTarde = renderPagina({ puedeCrear: false });
    await waitFor(() => expect(mocks.listar).toHaveBeenCalledTimes(2));
    vistaRechazadaTarde.unmount();
    await act(async () => { rechazar(new Error("La carga tardía falló")); });
  });

  it("usa la razón social y las etiquetas RUC o texto originales para otros documentos", async () => {
    const empresa = {
      ...cliente,
      id: "empresa-1",
      tipoPersona: "JURIDICA" as const,
      tipoDocumento: "06" as const,
      razonSocial: "Comercial Andina SAC",
      nombres: null,
      apellidoPaterno: null,
      apellidoMaterno: null,
      telefono: null,
    };
    const documentoNoCatalogado = { ...cliente, id: "cliente-2", tipoDocumento: "99" as const, telefono: null } as unknown as typeof cliente;
    mocks.listar.mockResolvedValue(pagina([empresa, documentoNoCatalogado]));
    renderPagina({ puedeCrear: false });

    expect(await screen.findByText("Comercial Andina SAC")).toBeTruthy();
    expect(screen.getByText("RUC")).toBeTruthy();
    expect(screen.getByText("99")).toBeTruthy();
    expect(screen.getByText("Empresa / organización")).toBeTruthy();
  });

  it("muestra estados vacíos distintos para el directorio y para una búsqueda", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValue(pagina([]));
    renderPagina({ puedeCrear: false });
    expect(await screen.findByText(/clientes registrados/)).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "Buscar cliente" }), "desconocido");
    expect(await screen.findByText("No hay coincidencias")).toBeTruthy();
  });

  it("formatea teléfonos de nueve dígitos y omite acciones sin contacto", async () => {
    const contactoLocal = { ...cliente, nombreComercial: "Ana Comercial", telefono: "999111222", correo: null, documentos: [{ tipoDocumento: "07" as const, numeroDocumento: "P123" }] };
    mocks.listar.mockResolvedValue(pagina([contactoLocal]));
    renderPagina({ puedeCrear: false });
    expect(await screen.findByText("Ana Comercial")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Escribir por WhatsApp a Ana Comercial" }).getAttribute("href")).toBe("https://wa.me/51999111222");
    expect(screen.queryByRole("link", { name: "Enviar correo a Ana Comercial" })).toBeNull();
    expect(screen.getByText("Pasaporte")).toBeTruthy();
  });

  it("muestra el error de consulta de identidad si el proveedor rechaza con un valor no estándar", async () => {
    const user = userEvent.setup();
    mocks.identidad.mockRejectedValueOnce("proveedor fuera de línea");
    renderPagina();
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.type(within(dialog).getByRole("textbox", { name: /Número de documento/ }), "12345678");
    await user.click(within(dialog).getByRole("button", { name: "Buscar" }));
    expect(mocks.identidad).toHaveBeenCalledWith("DNI", "12345678");
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
  });

  it("consulta la identidad y registra una persona con los datos completados", async () => {
    const user = userEvent.setup();
    renderPagina();
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    const documento = within(dialog).getByRole("textbox", { name: /Número de documento/ });
    await user.type(documento, "12345678");
    await user.click(within(dialog).getByRole("button", { name: "Buscar" }));
    expect(await screen.findByText(/Datos completados desde la consulta/)).toBeTruthy();
    expect((within(dialog).getByRole("textbox", { name: "Nombres *" }) as HTMLInputElement).value).toBe("María");
    await user.type(within(dialog).getByRole("textbox", { name: "Apellido paterno *" }), " Pérez");
    await user.click(within(dialog).getByRole("button", { name: "Guardar cliente" }));
    await waitFor(() => expect(mocks.registrar).toHaveBeenCalledWith(expect.objectContaining({
      tipoPersona: "NATURAL", tipoDocumento: "DNI", numeroDocumento: "12345678", nombres: "María", apellidoPaterno: "Pérez Pérez", apellidoMaterno: "Solís",
    })));
    expect(screen.queryByRole("dialog", { name: "Registrar cliente" })).toBeNull();
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 10, "12345678"));
  });

  it("registra RUC jurídico y conserva el formulario cuando falla la API", async () => {
    const user = userEvent.setup();
    mocks.registrar.mockRejectedValueOnce(new Error("El RUC ya está registrado"));
    renderPagina();
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Tipo de cliente/ }), "JURIDICA");
    await user.type(within(dialog).getByRole("textbox", { name: /Número de documento/ }), "20123456789");
    await user.type(within(dialog).getByRole("textbox", { name: "Razón social *" }), "Empresa Ejemplo SAC");
    await user.click(within(dialog).getByRole("button", { name: "Guardar cliente" }));
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Registrar cliente" })).toBeTruthy();
    expect(mocks.registrar).toHaveBeenCalledWith(expect.objectContaining({ tipoPersona: "JURIDICA", tipoDocumento: "RUC", numeroDocumento: "20123456789", razonSocial: "Empresa Ejemplo SAC" }));
  });

  it("exige confirmar la edición y permite actualizar desde la ficha", async () => {
    const user = userEvent.setup();
    renderPagina({ puedeEditar: true });
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Ver ficha de Ana Prueba Lima" }));
    const ficha = screen.getByRole("dialog", { name: "Ficha de cliente" });
    await user.click(within(ficha).getByRole("button", { name: "Guardar ficha" }));
    expect(mocks.actualizar).toHaveBeenCalledWith("cliente-1", expect.objectContaining({ nombreComercial: "Ana Comercial" }));

    await user.click(screen.getByRole("button", { name: "Editar cliente Ana Prueba Lima" }));
    expect(screen.queryByRole("dialog", { name: "Ana Prueba Lima" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Confirmar edición" }));
    const editar = screen.getByRole("dialog", { name: "Ana Prueba Lima" });
    await user.type(within(editar).getByRole("textbox", { name: "Nombre comercial" }), "Ana Comercial");
    await user.clear(within(editar).getByRole("textbox", { name: "Persona de contacto" }));
    await user.type(within(editar).getByRole("textbox", { name: "Persona de contacto" }), "Ana Compras");
    await user.clear(within(editar).getByRole("textbox", { name: "Correo electrónico" }));
    await user.type(within(editar).getByRole("textbox", { name: "Correo electrónico" }), "ana.comercial@example.com");
    await user.clear(within(editar).getByRole("textbox", { name: "Dirección fiscal" }));
    await user.type(within(editar).getByRole("textbox", { name: "Dirección fiscal" }), "Av. Dos");
    await user.clear(within(editar).getByRole("textbox", { name: "Dirección de entrega" }));
    await user.type(within(editar).getByRole("textbox", { name: "Dirección de entrega" }), "Av. Tres");
    await user.clear(within(editar).getByRole("textbox", { name: "Nota interna" }));
    await user.type(within(editar).getByRole("textbox", { name: "Nota interna" }), "Confirmar entrega");
    await user.clear(within(editar).getByRole("textbox", { name: "Teléfono" }));
    await user.type(within(editar).getByRole("textbox", { name: "Teléfono" }), "999000111");
    await user.click(within(editar).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenLastCalledWith("cliente-1", expect.objectContaining({
      nombreComercial: "Ana Comercial", contactoNombre: "Ana Compras", telefono: "999000111", correo: "ana.comercial@example.com",
      direccion: "Av. Dos", direccionEntrega: "Av. Tres", observacion: "Confirmar entrega",
    })));
    expect(screen.queryByRole("dialog", { name: "Ana Prueba Lima" })).toBeNull();
  }, 15_000);

  it("inicializa vacíos los datos de contacto que aún no existen", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValueOnce(pagina([{ ...cliente, contactoNombre: null, correo: null, telefono: null, direccion: null }]));
    renderPagina({ puedeEditar: true });
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Editar cliente Ana Prueba Lima" }));
    await user.click(screen.getByRole("button", { name: /Confirmar edici/ }));
    const dialog = screen.getByRole("dialog", { name: "Ana Prueba Lima" });
    for (const nombre of ["Persona de contacto", "Correo electrónico", "Teléfono", "Dirección fiscal"]) {
      expect((within(dialog).getByRole("textbox", { name: nombre }) as HTMLInputElement).value).toBe("");
    }
  });

  it("mantiene la edición abierta y muestra un mensaje de fallback ante un rechazo no estándar", async () => {
    const user = userEvent.setup();
    mocks.actualizar.mockRejectedValueOnce("fallo sin detalle");
    renderPagina({ puedeEditar: true });
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Editar cliente Ana Prueba Lima" }));
    await user.click(screen.getByRole("button", { name: "Confirmar edición" }));
    const editar = screen.getByRole("dialog", { name: "Ana Prueba Lima" });
    await user.click(within(editar).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.actualizar).toHaveBeenCalledWith("cliente-1", expect.any(Object)));
    expect(within(editar).getByRole("button", { name: "Guardar cambios" })).toBeTruthy();
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Ana Prueba Lima" })).toBeTruthy();
    await user.click(within(editar).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "Ana Prueba Lima" })).toBeNull();
  });

  it("limpia el tipo y documento al cambiar entre empresa y persona y usa fallback al fallar el alta", async () => {
    const user = userEvent.setup();
    mocks.registrar.mockRejectedValueOnce("servicio caído");
    renderPagina();
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    const tipo = within(dialog).getByRole("combobox", { name: /Tipo de cliente/ });
    await user.selectOptions(tipo, "JURIDICA");
    expect(within(dialog).getByRole("combobox", { name: /Documento de identidad/ })).toHaveProperty("value", "RUC");
    await user.type(within(dialog).getByRole("textbox", { name: /Número de documento/ }), "20123456789");
    await user.selectOptions(tipo, "NATURAL");
    const documento = within(dialog).getByRole("textbox", { name: /Número de documento/ });
    expect((documento as HTMLInputElement).value).toBe("");
    expect(within(dialog).getByRole("combobox", { name: /Documento de identidad/ })).toHaveProperty("value", "DNI");
    await user.type(documento, "87654321");
    await user.type(within(dialog).getByRole("textbox", { name: "Nombres *" }), "Luis");
    await user.type(within(dialog).getByRole("textbox", { name: "Apellido paterno *" }), "Vega");
    await user.click(within(dialog).getByRole("button", { name: "Guardar cliente" }));
    await waitFor(() => expect(document.querySelector("[data-error-formulario]")).toBeTruthy());
    expect(mocks.registrar).toHaveBeenCalledWith(expect.objectContaining({ numeroDocumento: "87654321" }));
  });

  it("no permite editar si falta el permiso y conserva ficha consultada cuando falla guardar", async () => {
    const user = userEvent.setup();
    mocks.actualizar.mockRejectedValueOnce(new Error("No se pudo actualizar la ficha"));
    renderPagina({ puedeEditar: false });
    await screen.findByText("Ana Prueba Lima");
    expect(screen.queryByRole("button", { name: "Editar cliente Ana Prueba Lima" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ver ficha de Ana Prueba Lima" }));
    const ficha = screen.getByRole("dialog", { name: "Ficha de cliente" });
    await user.click(within(ficha).getByRole("button", { name: "Guardar ficha" }));
    expect(mocks.actualizar).toHaveBeenCalledWith("cliente-1", expect.objectContaining({ nombreComercial: "Ana Comercial" }));
    expect(await within(ficha).findByText("No se pudo actualizar la ficha")).toBeTruthy();
    await user.click(within(ficha).getByRole("button", { name: "Cerrar ficha" }));
    expect(screen.queryByRole("dialog", { name: "Ficha de cliente" })).toBeNull();
  });

  it("consulta un RUC jurídico y envía los datos empresariales normalizados", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(null);
    mocks.identidad.mockResolvedValueOnce({ tipoPersona: "JURIDICA", razonSocial: "Orion SAC", nombres: null, apellidoPaterno: null, apellidoMaterno: null, direccion: "Av. Central 123" });
    render(<AlertasProvider><FormularioCliente onGuardar={onGuardar} onCancelar={vi.fn()} /></AlertasProvider>);
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Tipo de cliente/ }), "JURIDICA");
    await user.type(within(dialog).getByRole("textbox", { name: /Número de documento/ }), "20111222333");
    await user.click(within(dialog).getByRole("button", { name: "Consultar en SUNAT" }));
    expect(await within(dialog).findByText(/Datos completados desde la consulta/)).toBeTruthy();
    expect((within(dialog).getByRole("textbox", { name: "Razón social *" }) as HTMLInputElement).value).toBe("Orion SAC");
    expect((within(dialog).getByRole("textbox", { name: "Dirección fiscal" }) as HTMLInputElement).value).toBe("Av. Central 123");
    await user.clear(within(dialog).getByRole("textbox", { name: /fiscal/ }));
    await user.type(within(dialog).getByRole("textbox", { name: /fiscal/ }), "Av. Actualizada");
    await user.type(within(dialog).getByRole("textbox", { name: "Nombre comercial" }), "Orion");
    await user.type(within(dialog).getByRole("textbox", { name: "Persona de contacto" }), "María");
    await user.type(within(dialog).getByRole("textbox", { name: "Dirección de entrega" }), "Av. Norte");
    await user.type(within(dialog).getByRole("textbox", { name: "Nota interna" }), "Atender en horario laboral");
    await user.click(within(dialog).getByRole("button", { name: "Guardar cliente" }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledWith(expect.objectContaining({
      tipoPersona: "JURIDICA", tipoDocumento: "RUC", numeroDocumento: "20111222333", razonSocial: "Orion SAC",
      nombreComercial: "Orion", contactoNombre: "María", direccion: "Av. Actualizada", direccionEntrega: "Av. Norte", observacion: "Atender en horario laboral",
    })));
  });

  it("usa valores vacíos de reserva cuando la consulta RUC no devuelve datos personales", async () => {
    const user = userEvent.setup();
    mocks.identidad.mockResolvedValueOnce({ tipoPersona: null, razonSocial: null, nombres: null, apellidoPaterno: null, apellidoMaterno: null, direccion: null });
    render(<AlertasProvider><FormularioCliente onGuardar={vi.fn().mockResolvedValue(null)} onCancelar={vi.fn()} numeroDocumentoInicial="20123456789" /></AlertasProvider>);
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    expect((within(dialog).getByRole("combobox", { name: /Tipo de cliente/ }) as HTMLSelectElement).value).toBe("JURIDICA");
    expect((within(dialog).getByRole("combobox", { name: /Documento de identidad/ }) as HTMLSelectElement).value).toBe("RUC");
    await user.click(within(dialog).getByRole("button", { name: "Consultar en SUNAT" }));
    expect(await within(dialog).findByText(/Datos completados desde la consulta/)).toBeTruthy();
    expect((within(dialog).getByRole("combobox", { name: /Tipo de cliente/ }) as HTMLSelectElement).value).toBe("NATURAL");
    for (const nombre of ["Nombres *", "Apellido paterno *", "Apellido materno"]) {
      expect((within(dialog).getByRole("textbox", { name: nombre }) as HTMLInputElement).value).toBe("");
    }
    expect(within(dialog).queryByRole("textbox", { name: "Dirección fiscal" })).toBeNull();
  });

  it("registra una persona con fecha de nacimiento y admite documentos alfanuméricos de extranjero", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(null);
    render(<AlertasProvider><FormularioCliente onGuardar={onGuardar} onCancelar={vi.fn()} /></AlertasProvider>);
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.type(within(dialog).getByRole("textbox", { name: /Número de documento/ }), "87654321");
    await user.type(within(dialog).getByRole("textbox", { name: "Nombres *" }), "Luis");
    await user.type(within(dialog).getByRole("textbox", { name: "Apellido paterno *" }), "Vega");
    await user.type(within(dialog).getByLabelText("Fecha de nacimiento"), "1995-04-12");
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Documento de identidad/ }), "CE");
    const documentoExtranjero = within(dialog).getByRole("textbox", { name: /Número de documento/ });
    await user.clear(documentoExtranjero);
    await user.type(documentoExtranjero, "CE-AB12345");
    expect(within(dialog).queryByRole("button", { name: "Buscar" })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Guardar cliente" }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledWith(expect.objectContaining({
      tipoPersona: "NATURAL", tipoDocumento: "CE", numeroDocumento: "CE-AB12345", fechaNacimiento: "1995-04-12",
    })));
  });

  it("usa valores de reserva cuando la ficha llega sin nombre ni contacto", async () => {
    const sinDatos = { ...cliente, id: "cliente-vacio", nombres: "", apellidoPaterno: "", apellidoMaterno: "", razonSocial: null, nombreComercial: null, telefono: null, correo: null, direccion: null, contactoNombre: null, documentos: [] };
    mocks.listar.mockResolvedValue(pagina([sinDatos]));
    renderPagina({ puedeCrear: false, puedeEditar: false });
    expect(await screen.findByText("Clientes varios")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("Sin dirección fiscal")).toBeTruthy();
    expect(screen.getByText("Sin teléfono")).toBeTruthy();
    expect(screen.getByText("Sin correo")).toBeTruthy();
    expect(screen.getByText("DNI")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Llamar a Clientes varios/ })).toBeNull();
  });

  it("avanza la paginación remota del directorio", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValueOnce({ items: [cliente], pagina: 1, porPagina: 10, total: 20, totalPaginas: 2 })
      .mockResolvedValue({ items: [cliente], pagina: 2, porPagina: 10, total: 20, totalPaginas: 2 });
    renderPagina({ puedeCrear: false });
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(2, expect.any(Number), ""));
  });
  it("updates optional personal contact fields", async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn().mockResolvedValue(null);
    render(<AlertasProvider><FormularioCliente onGuardar={onGuardar} onCancelar={vi.fn()} /></AlertasProvider>);
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.type(within(dialog).getByRole("textbox", { name: /documento/ }), "12345678");
    await user.type(within(dialog).getByRole("textbox", { name: "Nombres *" }), "Ana");
    await user.type(within(dialog).getByRole("textbox", { name: "Apellido paterno *" }), "Rojas");
    await user.type(within(dialog).getByRole("textbox", { name: /Apellido materno/ }), "Sol");
    await user.type(within(dialog).getByRole("textbox", { name: /Tel/ }), "999888777");
    await user.type(within(dialog).getByRole("textbox", { name: /Correo/ }), "ana@example.com");
    expect((within(dialog).getByRole("textbox", { name: /Apellido materno/ }) as HTMLInputElement).value).toBe("Sol");
    expect((within(dialog).getByRole("textbox", { name: /Tel/ }) as HTMLInputElement).value).toBe("999888777");
    expect((within(dialog).getByRole("textbox", { name: /Correo/ }) as HTMLInputElement).value).toBe("ana@example.com");
  });
  it("closes the untouched customer form through its cancel action", async () => {
    const user = userEvent.setup();
    renderPagina();
    await screen.findByText("Ana Prueba Lima");
    await user.click(screen.getByRole("button", { name: "Crear cliente" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar cliente" });
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Registrar cliente" })).toBeNull());
  });

  it("adapts remote page size to viewport changes", async () => {
    const userWidth = window.innerWidth;
    const userHeight = window.innerHeight;
    renderPagina({ puedeCrear: false });
    await screen.findByText("Ana Prueba Lima");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 600 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    window.dispatchEvent(new Event("resize"));
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 8, ""));
    Object.defineProperty(window, "innerWidth", { configurable: true, value: userWidth });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: userHeight });
    window.dispatchEvent(new Event("resize"));
  });
});
