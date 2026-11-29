import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccionPrincipalProvider } from "../../components/ui/accion-principal/accion-principal";
import { AlertasProvider, NotificacionesGlobales } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { solicitarApi } from "../../services/api-cliente";
import { ConfiguracionSeriesPage } from "./configuracion-series-page";

vi.mock("../../services/api-cliente", () => ({ solicitarApi: vi.fn() }));

const series = [
  { id: "boleta", tipoComprobante: "BOLETA" as const, serie: "B001", activa: true, ultimoNumero: 45 },
  { id: "nota", tipoComprobante: "NOTA_VENTA" as const, serie: "NV01", activa: true, ultimoNumero: 12 },
  { id: "factura", tipoComprobante: "FACTURA" as const, serie: "F001", activa: false, ultimoNumero: 99 },
];

const api = vi.mocked(solicitarApi);
const cargar = () => api.mockResolvedValueOnce(series);
const renderPagina = () => render(<AlertasProvider><AccionPrincipalProvider><ConfiguracionSeriesPage /><NotificacionesGlobales /></AccionPrincipalProvider></AlertasProvider>);

describe("configuración de series", () => {
  beforeEach(() => api.mockReset());

  it("carga las series y filtra por familia, estado y búsqueda", async () => {
    const user = userEvent.setup();
    cargar();
    renderPagina();

    expect(await screen.findByText("B001-000046")).toBeTruthy();
    expect(screen.getByText("NV01-000013")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "INTERNOS");
    expect(screen.getByText("NV01-000013")).toBeTruthy();
    expect(screen.queryByText("B001-000046")).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filtrar por estado" }), "INACTIVAS");
    expect(screen.getByText("F001")).toBeTruthy();
    expect(screen.queryByText("NV01-000013")).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Buscar serie" }), "B001");
    expect(screen.getByText(/No hay series para mostrar/)).toBeTruthy();
  });

  it("valida el formato de una serie fiscal y guarda el valor normalizado", async () => {
    const user = userEvent.setup();
    cargar();
    renderPagina();
    await screen.findByText("B001-000046");
    await user.click(screen.getByRole("button", { name: "Configurar serie" }));
    const dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    const serie = within(dialog).getByRole("textbox", { name: /Serie/ });

    await user.clear(serie);
    await user.type(serie, "x1");
    await user.click(within(dialog).getByRole("button", { name: "Guardar serie" }));
    expect(await screen.findByText(/Formato inválido para Boleta/)).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(1);

    api.mockResolvedValueOnce(undefined);
    api.mockResolvedValueOnce(series);
    await user.clear(serie);
    await user.type(serie, "b123");
    await user.click(within(dialog).getByRole("button", { name: "Guardar serie" }));
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
    expect(api).toHaveBeenNthCalledWith(2, "/ingresos/series/configuracion", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ tipoComprobante: "BOLETA", serie: "B123", ultimoNumero: 0 }),
    }));
    expect(await screen.findByText(/Serie B123 guardada/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("muestra errores de carga y de guardado, y permite cancelar el formulario", async () => {
    const user = userEvent.setup();
    api.mockRejectedValueOnce(new Error("No se pudo cargar"));
    renderPagina();
    expect(await screen.findByText("No hay series para mostrar")).toBeTruthy();
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Configurar serie" }));
    const dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    expect(within(dialog).getByText("Serie activa actual").parentElement?.textContent).toContain("Sin configurar");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Configurar serie" }));
    const nuevoDialog = screen.getByRole("dialog", { name: "Configurar serie" });
    api.mockRejectedValueOnce(new Error("Conflicto de serie"));
    await user.type(within(nuevoDialog).getByRole("textbox", { name: /Serie/ }), "B001");
    await user.click(within(nuevoDialog).getByRole("button", { name: "Guardar serie" }));
    expect(document.querySelector("[data-error-formulario]")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Configurar serie" })).toBeTruthy();
  });

  it("abre una serie activa para editar y cambia entre familias de documentos", async () => {
    const user = userEvent.setup();
    cargar();
    renderPagina();
    await screen.findByText("B001-000046");
    await user.click(screen.getByRole("button", { name: "Configurar Boleta B001" }));
    const dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    expect(within(dialog).getByText("B001-000046")).toBeTruthy();
    const tipo = within(dialog).getByRole("combobox", { name: "Documento *" });
    await user.selectOptions(tipo, "ORDEN_SERVICIO");
    expect(within(dialog).getByRole("textbox", { name: /Serie/ }).getAttribute("placeholder")).toBe("Ej.: OS01");
    await user.selectOptions(tipo, "FACTURA");
    expect(within(dialog).getByRole("textbox", { name: /Serie/ }).getAttribute("placeholder")).toBe("Ej.: F001");
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo de documento" }), "FISCALES");
    expect(screen.getByText("B001-000046")).toBeTruthy();
    expect(screen.queryByText("NV01-000013")).toBeNull();
  });

  it("usa el mensaje genérico si el guardado rechaza con un valor no Error", async () => {
    const user = userEvent.setup();
    cargar();
    renderPagina();
    await screen.findByText("B001-000046");
    await user.click(screen.getByRole("button", { name: "Configurar serie" }));
    api.mockRejectedValueOnce("conflicto desconocido");
    const dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    await user.type(within(dialog).getByRole("textbox", { name: /Serie/ }), "B002");
    await user.click(within(dialog).getByRole("button", { name: "Guardar serie" }));
    expect(await screen.findByText("No se pudo guardar la serie.")).toBeTruthy();
  });

  it("usa el último número de la serie activa al escribir otra serie interna", async () => {
    const user = userEvent.setup();
    const seriesInternas = [
      ...series.filter((item) => item.tipoComprobante !== "NOTA_VENTA"),
      { ...series.find((item) => item.tipoComprobante === "NOTA_VENTA")!, ultimoNumero: 12 },
    ] as unknown as typeof series;
    api.mockResolvedValueOnce(seriesInternas);
    renderPagina();
    await screen.findByText("B001-000046");
    await user.click(screen.getByRole("button", { name: "Configurar Nota de venta NV01" }));
    const dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    const campoSerie = within(dialog).getByRole("textbox", { name: /Serie/ });
    const ultimoNumero = within(dialog).getByRole("spinbutton", { name: /Último número emitido/ }) as HTMLInputElement;
    expect(ultimoNumero.value).toBe("12");
    await user.clear(campoSerie);
    await user.type(campoSerie, "NV02");
    expect(ultimoNumero.value).toBe("12");
  });

  it("usa ejemplos de serie para guías y cotizaciones", async () => {
    const user = userEvent.setup();
    const seriesAdicionales = [
      ...series,
      { id: "guia", tipoComprobante: "GUIA_REMITENTE", serie: "T001", activa: true, ultimoNumero: 10 },
      { id: "cotizacion", tipoComprobante: "COTIZACION", serie: "COT1", activa: true, ultimoNumero: 20 },
    ] as unknown as typeof series;
    api.mockResolvedValueOnce(seriesAdicionales);
    renderPagina();
    await screen.findByText("B001-000046");

    await user.click(screen.getByRole("button", { name: /Configurar.*T001/ }));
    let dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    expect(within(dialog).getByRole("textbox", { name: /Serie/ }).getAttribute("placeholder")).toBe("Ej.: T001");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await user.click(screen.getByRole("button", { name: /Configurar.*COT1/ }));
    dialog = screen.getByRole("dialog", { name: "Configurar serie" });
    expect(within(dialog).getByRole("textbox", { name: /Serie/ }).getAttribute("placeholder")).toBe("Ej.: COT1");
  });

  it("muestra respaldo al fallar la carga con un rechazo no tipado", async () => {
    api.mockRejectedValueOnce("rechazo de carga");
    renderPagina();
    expect(await screen.findByText("No se pudieron cargar las series configuradas.")).toBeTruthy();
  });
});
