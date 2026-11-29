import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import type { FichaProveedor, ProveedorRegistrado } from "../../services/proveedores.service";
import { ErrorApi } from "../../services/api-cliente";
import { ProveedoresPage } from "./proveedores-page";

const mocks = vi.hoisted(() => ({ navegar: vi.fn(), listar: vi.fn(), crear: vi.fn(), ficha: vi.fn(), consultar: vi.fn() }));
vi.mock("react-router-dom", async (importOriginal) => ({ ...await importOriginal<typeof import("react-router-dom")>(), useNavigate: () => mocks.navegar }));
vi.mock("../../services/proveedores.service", () => ({ servicioProveedores: { listarPaginado: mocks.listar, crear: mocks.crear, ficha: mocks.ficha } }));
vi.mock("../../services/identidad.service", () => ({ servicioIdentidad: { consultar: mocks.consultar } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <p role="alert">{mensaje}</p> }));
vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: ReactNode; pie: ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}>{children}{pie}<button type="button" onClick={onCerrar}>Cerrar ventana</button></section> }));
vi.mock("../../components/inventario/dialogo-catalogo", () => ({ DialogoCatalogo: ({ titulo, children, acciones }: { titulo: string; children: ReactNode; acciones: ReactNode }) => <section role="dialog" aria-label={titulo}>{children}{acciones}</section> }));
vi.mock("../../hooks/use-dialogo-flotante", () => ({ useDialogoFlotante: vi.fn() }));
vi.mock("../../components/ui/listado-maestro/listado-maestro", () => ({ ListadoMaestro: ({ registros, renderizarFila, encabezadoTabla, vacio, error }: {
  registros: ProveedorRegistrado[]; renderizarFila: (proveedor: ProveedorRegistrado) => ReactNode; encabezadoTabla: ReactNode; vacio: ReactNode; error?: string;
}) => <div>{error && <p role="alert">{error}</p>}<table><thead>{encabezadoTabla}</thead><tbody>{registros.length ? registros.map((registro) => renderizarFila(registro)) : <tr><td>{vacio}</td></tr>}</tbody></table></div> }));

const persona: ProveedorRegistrado = { id: "prov-1", nombre: "Ana Torres", nombreComercial: "Repuestos Ana", razonSocial: null, nombres: "Ana", apellidoPaterno: "Torres", apellidoMaterno: null, tipoDocumento: "DNI", numeroDocumento: "12345678" };
const empresa: ProveedorRegistrado = { id: "prov-2", nombre: "Maq Perú", nombreComercial: null, razonSocial: "Maq Perú SAC", nombres: null, apellidoPaterno: null, apellidoMaterno: null, tipoDocumento: "RUC", numeroDocumento: "20100066603" };
const ficha: FichaProveedor = {
  proveedor: persona, permisosCompras: { repuestos: true, mototaxis: true },
  resumenCompras: [{ moneda: "PEN", compras: 2, totalComprado: "150.00", saldoPendiente: "50.00" }],
  compras: [{ id: "compra-1", codigo: "CM-001", fecha: "2026-11-20", total: "100.00", moneda: "PEN", origen: "MOTOTAXIS", estadoPago: "PAGADA" }],
};

const renderPage = (puedeCrear = true) => render(<AccionPrincipalProvider><ProveedoresPage puedeCrear={puedeCrear} /></AccionPrincipalProvider>);

describe("ProveedoresPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue({ items: [persona, empresa], pagina: 1, porPagina: 10, total: 2, totalPaginas: 1 });
    mocks.crear.mockResolvedValue(persona);
    mocks.ficha.mockResolvedValue(ficha);
    mocks.consultar.mockResolvedValue({ razonSocial: "Maq Perú SAC", nombres: null, apellidoPaterno: null, apellidoMaterno: null });
  });

  it("lista persona y empresa, busca y abre la ficha de compras", async () => {
    const user = userEvent.setup();
    renderPage(false);
    expect(await screen.findByText("Ana Torres")).toBeTruthy();
    expect(screen.getByText("Empresa")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Crear proveedor" })).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "Maq");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 10, "Maq"), { timeout: 1000 });
    await user.click(screen.getByRole("button", { name: "Ver ficha de Ana Torres" }));
    expect(await screen.findByRole("dialog", { name: "Ficha del proveedor" })).toBeTruthy();
    expect(mocks.ficha).toHaveBeenCalledWith("prov-1");
    expect(screen.getByRole("region", { name: "Historial de compras" })).toBeTruthy();
    expect(screen.getByText("CM-001")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog", { name: "Ficha del proveedor" })).toBeNull();
  });

  it("usa fallbacks si falla la carga y si la ficha rechaza con un valor no estándar", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce("sin detalle");
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo cargar el directorio.");
    mocks.listar.mockResolvedValue({ items: [{ ...persona, nombre: "", nombreComercial: "" }], pagina: 1, porPagina: 10, total: 1, totalPaginas: 1 });
    mocks.ficha.mockRejectedValueOnce("sin detalle");
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "Ana");
    await user.click(await screen.findByRole("button", { name: "Ver ficha de Ana Torres" }));
    expect(await screen.findByText("No se pudo cargar la ficha del proveedor.")).toBeTruthy();
    expect(screen.getAllByText("Sin nombre comercial")).toHaveLength(2);
  });

  it("registra un proveedor empresa desde la acción principal y recarga el directorio", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Ana Torres");
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar proveedor" });
    await user.selectOptions(within(dialog).getByLabelText("Documento *"), "RUC");
    await user.type(within(dialog).getByLabelText(/Número de documento/), "20100066603");
    await user.type(within(dialog).getByLabelText(/Razón social/), "Maq Perú SAC");
    await user.click(within(dialog).getByRole("button", { name: "Guardar proveedor" }));
    await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith(expect.objectContaining({ tipoDocumento: "RUC", numeroDocumento: "20100066603", razonSocial: "Maq Perú SAC" })));
    expect((await screen.findByRole("alert")).textContent).toContain("Proveedor registrado y disponible para las compras.");
    expect(mocks.listar).toHaveBeenCalledTimes(2);
  });

  it("precarga un documento DNI del buscador y muestra errores de lista", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce(new Error("Directorio fuera de servicio"));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain("Directorio fuera de servicio");
    mocks.listar.mockResolvedValueOnce({ items: [], pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 });
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "12345678");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 10, "12345678"), { timeout: 1000 });
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar proveedor" });
    expect(within(dialog).getByDisplayValue("12345678")).toBeTruthy();
    expect(within(dialog).getByLabelText("Documento *")).toHaveProperty("value", "DNI");
  });

  it("precarga un RUC de once dígitos como empresa al abrir el alta", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Ana Torres");
    await user.type(screen.getByRole("searchbox", { name: "Buscar proveedor" }), "20123456789");
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith(1, 10, "20123456789"), { timeout: 1000 });
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar proveedor" });
    expect(within(dialog).getByLabelText("Documento *")).toHaveProperty("value", "RUC");
    expect(within(dialog).getByDisplayValue("20123456789")).toBeTruthy();
    expect(within(dialog).getByLabelText(/Razón social/)).toBeTruthy();
  });

  it("redirige al login si el directorio o la ficha devuelve 401", async () => {
    const user = userEvent.setup();
    mocks.listar.mockRejectedValueOnce(new ErrorApi("Sesión vencida", 401));
    renderPage();
    await waitFor(() => expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true }));
    mocks.listar.mockResolvedValue({ items: [persona], pagina: 1, porPagina: 10, total: 1, totalPaginas: 1 });
    renderPage();
    mocks.ficha.mockRejectedValueOnce(new ErrorApi("Sesión vencida", 401));
    await user.click(await screen.findByRole("button", { name: "Ver ficha de Ana Torres" }));
    await waitFor(() => expect(mocks.navegar).toHaveBeenCalledTimes(2));
  });

  it("muestra el estado vacío y permite registrar desde el llamado a la acción", async () => {
    const user = userEvent.setup();
    mocks.listar.mockResolvedValue({ items: [], pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 });
    renderPage();
    expect(await screen.findByText("Aún no hay proveedores registrados")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    expect(screen.getByRole("dialog", { name: "Registrar proveedor" })).toBeTruthy();
  });

  it("muestra una ficha sin historial cuando el proveedor no tiene compras", async () => {
    const user = userEvent.setup();
    mocks.ficha.mockResolvedValue({ ...ficha, permisosCompras: { repuestos: false, mototaxis: false }, resumenCompras: [], compras: [] });
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Ver ficha de Ana Torres" }));
    expect(await screen.findByText("Tu usuario no tiene permisos para consultar el historial de compras.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    mocks.ficha.mockResolvedValue({ ...ficha, resumenCompras: [], compras: [] });
    await user.click(screen.getByRole("button", { name: "Ver ficha de Ana Torres" }));
    expect(await screen.findByText("No hay compras vinculadas a este proveedor.")).toBeTruthy();
    expect(screen.getAllByText("—").length).toBe(2);
  });

  it("permite reintentar una ficha fallida y clasifica estados de pago", async () => {
    const user = userEvent.setup();
    mocks.ficha.mockRejectedValueOnce(new Error("Historial no disponible"));
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Ver ficha de Ana Torres" }));
    expect(await screen.findByText("Historial no disponible")).toBeTruthy();
    mocks.ficha.mockResolvedValue({ ...ficha, compras: [
      ...ficha.compras,
      { ...ficha.compras[0], id: "compra-2", codigo: "CM-002", estadoPago: "SIN_PAGO" },
      { ...ficha.compras[0], id: "compra-3", codigo: "CM-003", estadoPago: "PARCIAL" },
    ] });
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Sin pago")).toBeTruthy();
    expect(screen.getByText("Con saldo")).toBeTruthy();
  });

  it("gestiona errores y éxito al consultar identidad y registrar DNI", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Ana Torres");
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar proveedor" });
    await user.selectOptions(within(dialog).getByLabelText("Documento *"), "DNI");
    await user.type(within(dialog).getByLabelText(/Número de documento/), "87654321");
    mocks.consultar.mockRejectedValueOnce("fallo sin detalle");
    await user.click(within(dialog).getByRole("button", { name: "Buscar" }));
    expect(await within(dialog).findByText("No se pudo consultar el documento en APIS Perú.")).toBeTruthy();
    mocks.consultar.mockResolvedValueOnce({ razonSocial: null, nombres: "Luis", apellidoPaterno: "Vega", apellidoMaterno: null });
    await user.click(within(dialog).getByRole("button", { name: "Buscar" }));
    expect(await within(dialog).findByDisplayValue("Luis")).toBeTruthy();
    mocks.crear.mockRejectedValueOnce("error sin mensaje");
    await user.type(within(dialog).getByLabelText("Apellido paterno *"), "Vega");
    await user.click(within(dialog).getByRole("button", { name: "Guardar proveedor" }));
    expect(await within(dialog).findByText("No se pudo registrar el proveedor.")).toBeTruthy();
  });

  it("cambia entre persona y empresa y precarga razón social consultada", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Ana Torres");
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar proveedor" });
    await user.selectOptions(within(dialog).getByLabelText("Documento *"), "RUC");
    await user.type(within(dialog).getByLabelText(/Número de documento/), "20100066603");
    await user.click(within(dialog).getByRole("button", { name: "Consultar en SUNAT" }));
    await waitFor(() => expect(within(dialog).getAllByDisplayValue("Maq Perú SAC").length).toBe(2));
    expect(within(dialog).getByLabelText(/Razón social/)).toBeTruthy();
    await user.selectOptions(within(dialog).getByLabelText("Documento *"), "DNI");
    expect(within(dialog).queryByLabelText(/Razón social/)).toBeNull();
    expect(within(dialog).getByLabelText("Nombres *")).toBeTruthy();
  });
});
