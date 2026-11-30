import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RegistroCatalogo, ServicioCatalogo } from "../../../services/inventario/catalogos.service";
import { CatalogoAdminPage } from "./catalogo-admin-page";

const mocks = vi.hoisted(() => ({ navegar: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navegar }));
vi.mock("../../ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, icono }: { titulo: string; children: React.ReactNode; pie: React.ReactNode; icono?: React.ReactNode }) => <section role="dialog" aria-label={titulo}>{icono}{children}{pie}</section> }));
vi.mock("../../ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../ui/accion-principal/accion-principal", () => ({ RegistrarAccionPrincipal: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../ui/accion-icono", () => ({ AccionIcono: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../ui/etiqueta", () => ({ Etiqueta: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("../../ui/listado-maestro/listado-maestro", () => ({
  ListadoMaestro: ({ registros, encabezadoTabla, renderizarFila, vacio, cargando }: { registros: Array<{ id: string }>; encabezadoTabla: React.ReactNode; renderizarFila: (registro: never) => React.ReactNode; vacio: React.ReactNode; cargando: boolean }) => <div>{cargando ? <p role="status">Cargando</p> : null}<table><thead>{encabezadoTabla}</thead><tbody>{registros.length ? registros.map((registro) => renderizarFila(registro as never)) : <tr><td>{vacio}</td></tr>}</tbody></table></div>,
}));

type Registro = RegistroCatalogo;
const inicial: Registro[] = [
  { id: "m1", nombre: "Honda", activo: true, uso: "AMBOS" },
  { id: "m2", nombre: "Yamaha", activo: false, uso: "MOTOTAXIS" },
  { id: "m3", nombre: "Bosch", activo: true, uso: "REPUESTOS" },
];
function prepararServicio() {
  let items = [...inicial];
  const servicio: ServicioCatalogo<Registro> = {
    listar: vi.fn(async () => items),
    guardar: vi.fn(async (datos) => {
      const registro = { id: datos.id ?? "m4", nombre: datos.nombre, activo: true, uso: datos.uso };
      items = datos.id ? items.map((item) => item.id === datos.id ? registro : item) : [...items, registro];
      return registro;
    }),
    cambiarEstado: vi.fn(async (actual) => { items = items.map((item) => item.id === actual.id ? { ...item, activo: !actual.activo } : item); }),
  };
  return { servicio, getItems: () => items };
}

describe("CatalogoAdminPage", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("filtra marcas por estado, texto y tipo, mostrando usos de catálogo", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    expect(await screen.findByText("Honda")).toBeTruthy();
    expect(screen.getAllByText("Repuestos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mototaxis").length).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText("Filtrar por tipo de producto"), "REPUESTOS");
    expect(screen.getByText("Honda")).toBeTruthy();
    expect(screen.getByText("Bosch")).toBeTruthy();
    expect(screen.queryByText("Yamaha")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Filtrar por tipo de producto"), "TODOS");
    await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "INACTIVOS");
    expect(screen.getByText("Yamaha")).toBeTruthy();
  });

  it("crea una marca con uso y actualiza el listado", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.click(screen.getByRole("button", { name: "Crear marca" }));
    await user.type(screen.getByLabelText(/Nombre/), "Suzuki");
    await user.selectOptions(screen.getByLabelText(/Se usa en/), "MOTOTAXIS");
    await user.click(within(screen.getByRole("dialog", { name: "Nueva marca" })).getByRole("button", { name: "Crear marca" }));
    await waitFor(() => expect(servicio.guardar).toHaveBeenCalledWith({ nombre: "Suzuki", uso: "MOTOTAXIS" }));
    expect(await screen.findByText("Suzuki")).toBeTruthy();
  });

  it("edita una categoría y confirma el cambio de estado", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="categoria" ejemplo="Ej. Motor" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.click(screen.getByRole("button", { name: "Editar categoría Honda" }));
    await user.click(within(screen.getByRole("dialog", { name: /Editar esta/ })).getByRole("button", { name: /editar/i }));
    await user.clear(screen.getByLabelText(/Nombre/));
    await user.type(screen.getByLabelText(/Nombre/), "Motor actualizado");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(servicio.guardar).toHaveBeenCalledWith({ id: "m1", nombre: "Motor actualizado" }));

    await user.click(screen.getByRole("button", { name: /Desactivar categoría Motor actualizado/ }));
    const confirmar = screen.getByRole("dialog", { name: /Desactivar/ });
    await user.click(within(confirmar).getByRole("button", { name: /desactivar/i }));
    await waitFor(() => expect(servicio.cambiarEstado).toHaveBeenCalled());
  });

  it("presenta errores al cargar y rechaza crear marca sin seleccionar el uso", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    vi.mocked(servicio.listar).mockRejectedValueOnce(new Error("Catálogo fuera de línea"));
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error al cargar" />);
    expect((await screen.findByRole("alert")).textContent).toContain("Catálogo fuera de línea");
    await user.click(screen.getByRole("button", { name: "Crear marca" }));
    await user.type(screen.getByLabelText(/Nombre/), "Kenda");
    await user.click(within(screen.getByRole("dialog", { name: "Nueva marca" })).getByRole("button", { name: "Crear marca" }));
    expect((screen.getByLabelText(/Se usa en/) as HTMLSelectElement).checkValidity()).toBe(false);
    expect(servicio.guardar).not.toHaveBeenCalled();
  });

  it("filtra por mototaxis y muestra el estado sin resultados", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.selectOptions(screen.getByLabelText("Filtrar por tipo de producto"), "MOTOTAXIS");
    expect(screen.getByText("Honda")).toBeTruthy();
    expect(screen.queryByText("Bosch")).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Buscar marcas" }), "marca inexistente");
    expect(screen.getByText("No hay marcas para mostrar")).toBeTruthy();
  });

  it("muestra el catálogo vacío y deja cancelar el alta sin conservar el borrador", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    vi.mocked(servicio.listar).mockResolvedValueOnce([]);
    render(<CatalogoAdminPage tipo="categoria" ejemplo="Ej. Motor" servicio={servicio} mensajeCarga="Error" />);
    expect(await screen.findByText(/Agrega una categoría para organizar/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Crear categoría" }));
    const campo = screen.getByLabelText(/Nombre/) as HTMLInputElement;
    await user.type(campo, "Borrador");
    await user.click(within(screen.getByRole("dialog", { name: "Nueva categoría" })).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear categoría" }));
    expect((screen.getByLabelText(/Nombre/) as HTMLInputElement).value).toBe("");
  });

  it("confirma la activacion de una marca y permite cancelar el dialogo", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "INACTIVOS");
    await user.click(screen.getByRole("button", { name: /Activar marca Yamaha/ }));
    const confirmacion = screen.getByRole("dialog", { name: /Habilitar/ });
    await user.click(within(confirmacion).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Activar marca Yamaha/ }));
    await user.click(within(screen.getByRole("dialog", { name: /Habilitar/ })).getByRole("button", { name: /habilitar/i }));
    await waitFor(() => expect(servicio.cambiarEstado).toHaveBeenCalledWith(expect.objectContaining({ id: "m2", activo: false })));
  });

  it("edita el uso de una marca y conserva ambos usos en el formulario", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.click(screen.getByRole("button", { name: "Editar marca Honda" }));
    await user.click(within(screen.getByRole("dialog", { name: /Editar esta/ })).getByRole("button", { name: /editar/i }));
    expect(screen.getByRole("dialog", { name: "Editar marca" })).toBeTruthy();
    expect(screen.getByLabelText(/Se usa en/)).toHaveProperty("value", "AMBOS");
    await user.selectOptions(screen.getByLabelText(/Se usa en/), "REPUESTOS");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(servicio.guardar).toHaveBeenCalledWith({ id: "m1", nombre: "Honda", uso: "REPUESTOS" }));
  });

  it("valida el uso y mantiene abierto el formulario si falla el guardado", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    vi.mocked(servicio.guardar).mockRejectedValueOnce(new Error("No se pudo guardar la marca"));
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.click(screen.getByRole("button", { name: "Crear marca" }));
    await user.type(screen.getByLabelText(/Nombre/), "Kenda");
    fireEvent.submit(screen.getByRole("dialog", { name: "Nueva marca" }).querySelector("form")!);
    expect(await within(screen.getByRole("dialog", { name: "Nueva marca" })).findByText(/Indica si la marca se usa/)).toBeTruthy();
    await user.selectOptions(screen.getByLabelText(/Se usa en/), "AMBOS");
    fireEvent.submit(screen.getByRole("dialog", { name: "Nueva marca" }).querySelector("form")!);
    expect(await within(screen.getByRole("dialog", { name: "Nueva marca" })).findByText("No se pudo guardar la marca")).toBeTruthy();
    expect(screen.getByLabelText(/Nombre/)).toHaveProperty("value", "Kenda");
  });

  it("avisa nombres duplicados y no guarda una edición sin cambios", async () => {
    const user = userEvent.setup();
    const { servicio } = prepararServicio();
    render(<CatalogoAdminPage tipo="marca" ejemplo="Ej. Honda" servicio={servicio} mensajeCarga="Error" />);
    await screen.findByText("Honda");
    await user.click(screen.getByRole("button", { name: "Crear marca" }));
    await user.type(screen.getByLabelText(/Nombre/), " yamaha ");
    expect(screen.getByText("Ya existe una marca llamada «Yamaha» (inactiva).")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText(/Se usa en/), "AMBOS");
    expect((within(screen.getByRole("dialog", { name: "Nueva marca" })).getByRole("button", { name: "Crear marca" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(screen.getByRole("dialog", { name: "Nueva marca" }).querySelector("form")!);
    expect(servicio.guardar).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("dialog", { name: "Nueva marca" })).getByRole("button", { name: "Cancelar" }));

    await user.click(screen.getByRole("button", { name: "Editar marca Honda" }));
    await user.click(within(screen.getByRole("dialog", { name: /Editar esta/ })).getByRole("button", { name: /editar/i }));
    const dialogo = screen.getByRole("dialog", { name: "Editar marca" });
    expect(within(dialogo).getByLabelText("Datos actuales de la marca").textContent).toContain("Repuestos y mototaxis");
    const guardarCambios = within(dialogo).getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement;
    expect(guardarCambios.disabled).toBe(true);
    expect(within(dialogo).queryByText("Cambios sin guardar")).toBeNull();
    await user.type(screen.getByLabelText(/Nombre/), " Motor");
    expect(within(dialogo).getByText("Cambios sin guardar")).toBeTruthy();
    expect(guardarCambios.disabled).toBe(false);
  });
});
