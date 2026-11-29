import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../ui/notificacion-flotante/notificacion-flotante";
import { ErpHeader } from "./erp-header";

function crearProps(overrides: Partial<React.ComponentProps<typeof ErpHeader>> = {}) {
  return {
    titulo: "Inventario",
    rutaActual: "/inventario/productos",
    menuMovilAbierto: false,
    botonMenuRef: createRef<HTMLButtonElement>(),
    cantidadNotificaciones: 0,
    hayMasAlertasStock: false,
    cargandoMasAlertasStock: false,
    cargarMasAlertasStock: vi.fn().mockResolvedValue(undefined),
    cargandoAlertasStock: false,
    errorAlertasStock: "",
    alertasStockBajo: [],
    seriesFaltantes: [],
    puedeLeerInventario: false,
    puedeVerAlertasIngresos: false,
    puedeAdministrarSeries: false,
    cargarAlertasStock: vi.fn().mockResolvedValue(undefined),
    navegar: vi.fn(),
    onMenuMovilChange: vi.fn(),
    onCerrarSesionSolicitado: vi.fn(),
    ...overrides,
  };
}

function renderHeader(overrides: Partial<React.ComponentProps<typeof ErpHeader>> = {}) {
  const props = crearProps(overrides);
  render(<AlertasProvider><ErpHeader {...props} /></AlertasProvider>);
  return props;
}

describe("ErpHeader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("muestra el título, actualiza el menú y solicita cerrar sesión", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const user = userEvent.setup();
    const props = renderHeader({ menuMovilAbierto: true, cantidadNotificaciones: 104 });

    expect(screen.getByRole("heading", { name: "Inventario" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar menú" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("99+")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar menú" }));
    expect(props.onMenuMovilChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(props.onCerrarSesionSolicitado).toHaveBeenCalledOnce();
  });

  it("carga y muestra notificaciones de stock y series, navega y cierra con Escape", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const user = userEvent.setup();
    const cargar = vi.fn().mockResolvedValue(undefined);
    const props = renderHeader({
      cantidadNotificaciones: 2,
      cargarAlertasStock: cargar,
      puedeAdministrarSeries: true,
      alertasStockBajo: [
        { id: "agotado", nombre: "Filtro", codigo: "F-1", stockActual: "0", stockMinimo: "2", unidad: "unidad" },
        { id: "bajo", nombre: "Bujía", codigo: "B-1", stockActual: "1", stockMinimo: "3", unidad: "unidad" },
      ],
      seriesFaltantes: [{ tipo: "BOLETA", nombre: "boletas", icono: "B" }],
    });
    const trigger = screen.getByRole("button", { name: "Notificaciones, 2 activas" });
    await user.click(trigger);
    expect(cargar).toHaveBeenCalledOnce();
    expect(screen.getByText("Agotado")).toBeTruthy();
    expect(screen.getByText("Mínimo")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /FALTA CONFIGURAR SERIE/ }));
    expect(props.navegar).toHaveBeenCalledWith("/configuracion/series");
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: /Sin stock: Filtro/ }));
    expect(props.navegar).toHaveBeenCalledWith("/inventario/productos");

    await user.click(trigger);
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("presenta carga, error recuperable y carga la siguiente página al llegar al final", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const user = userEvent.setup();
    const reintentar = vi.fn().mockResolvedValue(undefined);
    const cargarMas = vi.fn().mockResolvedValue(undefined);
    renderHeader({
      cargandoAlertasStock: true,
      cargandoMasAlertasStock: true,
      errorAlertasStock: "Falló la consulta",
      cargarAlertasStock: reintentar,
      cargarMasAlertasStock: cargarMas,
      hayMasAlertasStock: true,
    });
    await user.click(screen.getByRole("button", { name: "Notificaciones" }));
    expect(screen.getByText("Actualizando…")).toBeTruthy();
    expect(screen.getByText("Falló la consulta")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Reintentar carga de alertas" }));
    expect(reintentar).toHaveBeenCalledTimes(2);

    const panel = screen.getByRole("region", { name: "Notificaciones" });
    Object.defineProperties(panel, {
      scrollHeight: { configurable: true, value: 600 },
      scrollTop: { configurable: true, value: 500 },
      clientHeight: { configurable: true, value: 100 },
    });
    fireEvent.scroll(panel);
    expect(cargarMas).toHaveBeenCalledOnce();
  });

  it("explica una bandeja vacía según permisos y cierra al pulsar fuera", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const user = userEvent.setup();
    renderHeader({ puedeLeerInventario: true });
    const trigger = screen.getByRole("button", { name: "Notificaciones" });
    await user.click(trigger);
    expect(screen.getByText("Sin alertas activas")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("false"));
  });

  it("oculta acciones de administración de series a usuarios sin ese permiso", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const user = userEvent.setup();
    const props = renderHeader({
      seriesFaltantes: [{ tipo: "FACTURA", nombre: "facturas", icono: "F" }],
      puedeVerAlertasIngresos: true,
    });
    await user.click(screen.getByRole("button", { name: "Notificaciones" }));
    expect(screen.getByText("Solicita a un administrador la serie de facturas.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /FALTA CONFIGURAR SERIE/ })).toBeNull();
    expect(props.navegar).not.toHaveBeenCalled();
  });
});
