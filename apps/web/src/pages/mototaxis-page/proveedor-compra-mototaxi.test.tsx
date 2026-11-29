import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProveedorMototaxi } from "../../services/mototaxis.service";
import { ProveedorCompraMototaxi } from "./proveedor-compra-mototaxi";

const mocks = vi.hoisted(() => ({ identidad: vi.fn(), crear: vi.fn() }));
vi.mock("../../services/identidad.service", () => ({ servicioIdentidad: { consultar: mocks.identidad } }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { crearProveedor: mocks.crear } }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: ReactNode; pie: ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}{pie}<button type="button" onClick={onCerrar}>Cerrar diálogo</button></section> }));

const proveedor: ProveedorMototaxi = { id: "prov-1", nombre: "Proveedor Uno", razonSocial: null, nombres: "Proveedor", apellidoPaterno: "Uno", apellidoMaterno: null, tipoDocumento: "DNI", numeroDocumento: "12345678" };
const creado: ProveedorMototaxi = { ...proveedor, id: "prov-2", nombre: "Ana Torres", nombres: "Ana", apellidoPaterno: "Torres" };
const renderBuscador = (proveedores: ProveedorMototaxi[] = [proveedor], proveedorId = "", alElegir = vi.fn(), alCrear = vi.fn(), alError = vi.fn()) => ({
  ...render(<ProveedorCompraMototaxi proveedores={proveedores} proveedorId={proveedorId} alElegir={alElegir} alCrear={alCrear} alError={alError} />), alElegir, alCrear, alError,
});

describe("ProveedorCompraMototaxi", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.identidad.mockResolvedValue({ razonSocial: "Taller Ejemplo", nombres: "Ana", apellidoPaterno: "Torres", apellidoMaterno: "Díaz" }); mocks.crear.mockResolvedValue(creado); });

  it("filtra proveedores y fija o quita el proveedor elegido", async () => {
    const user = userEvent.setup();
    const alElegir = vi.fn();
    const directorio = renderBuscador([proveedor, { ...proveedor, id: "prov-3", nombre: "Taller del Norte", tipoDocumento: "RUC", numeroDocumento: "20100066603" }], "", alElegir);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "taller");
    await user.click(screen.getByRole("button", { name: /Taller del Norte/ }));
    expect(alElegir).toHaveBeenCalledWith("prov-3");
    directorio.unmount();
    const fijado = renderBuscador([proveedor], "prov-1", alElegir);
    expect(screen.getByText("Proveedor Uno")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cambiar proveedor" }));
    expect(alElegir).toHaveBeenCalledWith("");
    fijado.unmount();
  });

  it("evita enviar el formulario con Enter y limita los resultados a ocho", async () => {
    const user = userEvent.setup();
    const proveedores = Array.from({ length: 10 }, (_, indice) => ({ ...proveedor, id: `prov-${indice}`, nombre: `Proveedor ${indice}` }));
    renderBuscador(proveedores);
    const busqueda = screen.getByRole("searchbox", { name: "Buscar proveedor" });
    expect(fireEvent.keyDown(busqueda, { key: "Enter" })).toBe(false);
    await user.type(busqueda, "proveedor");
    expect(within(screen.getByRole("list", { name: "Proveedores encontrados" })).getAllByRole("button")).toHaveLength(8);
  });

  it("consulta el DNI precargado y registra una persona para esta compra", async () => {
    const user = userEvent.setup();
    const alCrear = vi.fn();
    renderBuscador([], "", vi.fn(), alCrear);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "12345678");
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    expect(screen.getByRole("dialog", { name: "Agregar proveedor" })).toBeTruthy();
    expect(within(screen.getByRole("dialog", { name: "Agregar proveedor" })).getByDisplayValue("12345678")).toBeTruthy();
    await user.type(screen.getByLabelText(/Nombre comercial/), "Mi taller");
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(mocks.identidad).toHaveBeenCalledWith("DNI", "12345678"));
    expect(screen.getByDisplayValue("Mi taller")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar y usar en esta compra" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({ tipoDocumento: "DNI", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Torres", nombreComercial: "Mi taller" })));
    expect(alCrear).toHaveBeenCalledWith(creado);
    expect(screen.queryByRole("dialog", { name: "Agregar proveedor" })).toBeNull();
  });

  it("registra RUC jurídico y devuelve errores de consulta y alta", async () => {
    const user = userEvent.setup();
    const alCrear = vi.fn();
    const alError = vi.fn();
    mocks.identidad.mockRejectedValueOnce("sin conexión");
    mocks.crear.mockRejectedValueOnce(new Error("RUC duplicado"));
    renderBuscador([], "", vi.fn(), alCrear, alError);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "20100066603");
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    expect(screen.getByLabelText(/Razón social/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(alError).toHaveBeenCalledWith("No se pudo consultar el documento del proveedor."));
    await user.type(screen.getByLabelText(/Razón social/), "Empresa Ejemplo");
    await user.click(screen.getByRole("button", { name: "Guardar y usar en esta compra" }));
    await waitFor(() => expect(alError).toHaveBeenCalledWith("RUC duplicado"));
    expect(alCrear).not.toHaveBeenCalled();
  });

  it("permite cambiar el documento de RUC a DNI y muestra el error genérico de alta", async () => {
    const user = userEvent.setup();
    const alError = vi.fn();
    mocks.crear.mockRejectedValueOnce("error remoto");
    renderBuscador([], "", vi.fn(), vi.fn(), alError);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "20100066603");
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    await user.selectOptions(screen.getByLabelText("Tipo de documento"), "DNI");
    await user.type(screen.getByLabelText("DNI del proveedor"), "87654321");
    await user.type(screen.getByLabelText("Nombres"), "Elena");
    await user.type(screen.getByLabelText("Apellido paterno"), "Paz");
    await user.type(screen.getByLabelText("Apellido materno"), "Díaz");
    await user.click(screen.getByRole("button", { name: "Guardar y usar en esta compra" }));
    await waitFor(() => expect(alError).toHaveBeenCalledWith("No se pudo registrar el proveedor."));
    expect(screen.getByRole("dialog", { name: "Agregar proveedor" })).toBeTruthy();
  });

  it("cierra el alta con las acciones Cancelar y cerrar del diálogo", async () => {
    const user = userEvent.setup();
    renderBuscador([]);
    await user.click(screen.getByRole("button", { name: "Agregar proveedor" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "Agregar proveedor" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Agregar proveedor" }));
    await user.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
    expect(screen.queryByRole("dialog", { name: "Agregar proveedor" })).toBeNull();
  });

  it("muestra inicial de respaldo para un proveedor sin nombre", () => {
    renderBuscador([{ ...proveedor, nombre: "" }], "prov-1");
    expect(screen.getByText("P")).toBeTruthy();
  });

  it("acepta una identidad incompleta y muestra el error concreto del servicio", async () => {
    const user = userEvent.setup();
    const alError = vi.fn();
    mocks.identidad.mockResolvedValueOnce({ razonSocial: null, nombres: null, apellidoPaterno: null, apellidoMaterno: null });
    renderBuscador([], "", vi.fn(), vi.fn(), alError);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "12345678");
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(mocks.identidad).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("Nombre comercial (opcional)")).toBeTruthy();
    mocks.identidad.mockRejectedValueOnce(new Error("Servicio de identidad no disponible"));
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(alError).toHaveBeenCalledWith("Servicio de identidad no disponible"));
  });

  it("ignora la respuesta de identidad si se cancela el alta mientras consulta", async () => {
    const user = userEvent.setup();
    let resolver!: (valor: { razonSocial: string; nombres: string; apellidoPaterno: string; apellidoMaterno: string }) => void;
    mocks.identidad.mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve; }));
    renderBuscador([]);
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "12345678");
    await user.click(screen.getByRole("button", { name: /Registrar proveedor/ }));
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    resolver({ razonSocial: "Identidad", nombres: "Ana", apellidoPaterno: "Paz", apellidoMaterno: "" });
    await waitFor(() => expect(mocks.identidad).toHaveBeenCalledOnce());
    expect(screen.queryByRole("dialog", { name: "Agregar proveedor" })).toBeNull();
  });
});
