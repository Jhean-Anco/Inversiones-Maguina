import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import type { ReporteIngresos } from "../../services/reportes.service";
import { ReporteIngresosPage } from "./reporte-ingresos-page";

const mocks = vi.hoisted(() => ({
  reporte: vi.fn(),
  imprimir: vi.fn(),
  viewport: vi.fn(),
}));
vi.mock("../../services/reportes.service", () => ({
  servicioReportes: { reporteIngresos: mocks.reporte },
}));
vi.mock("../../utilidades/use-viewport-profile", () => ({
  useViewportProfile: mocks.viewport,
}));
vi.mock("./boton-descargar-pdf", () => ({
  BotonDescargarPdf: ({
    onClick,
    disabled,
  }: {
    onClick: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      Descargar PDF
    </button>
  ),
}));

const datos: ReporteIngresos = {
  rango: { desde: "2026-11-01", hasta: "2026-11-27" },
  linea: "TODAS",
  resumen: { totalNeto: "12500", documentosNetos: 5, ticketPromedio: "2500" },
  porMes: [
    { mes: "2026-10", total: "2500" },
    { mes: "2026-11", total: "10000" },
  ],
  porDocumento: [
    { tipo: "01", etiqueta: "Factura", documentos: 4, total: "15000" },
    { tipo: "07", etiqueta: "Nota de crédito", documentos: -1, total: "-2500" },
  ],
};

describe("ReporteIngresosPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.reporte.mockResolvedValue(datos);
    mocks.viewport.mockReturnValue("laptop");
  });

  it("consulta por periodo y línea, presenta indicadores, gráfica y tabla e imprime", async () => {
    const user = userEvent.setup();
    const imprimir = vi
      .spyOn(window, "print")
      .mockImplementation(mocks.imprimir);
    render(<ReporteIngresosPage />);

    expect(await screen.findByText("Ingresos del periodo")).toBeTruthy();
    expect(screen.getByText("Comprobantes")).toBeTruthy();
    expect(screen.getByText("Ticket promedio")).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /Ingresos netos mensuales/ }),
    ).toBeTruthy();
    expect(screen.getByRole("table").textContent).toContain("Factura");
    expect(
      (
        screen.getByRole("button", {
          name: "Descargar PDF",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);

    await user.selectOptions(screen.getByRole("combobox"), "MOTOTAXI");
    await waitFor(() =>
      expect(mocks.reporte).toHaveBeenLastCalledWith(
        expect.objectContaining({ linea: "MOTOTAXI" }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Descargar PDF" }));
    expect(imprimir).toHaveBeenCalledOnce();
    imprimir.mockRestore();
  });

  it("muestra la tabla en móvil y una gráfica vacía sin filas mensuales", async () => {
    mocks.viewport.mockReturnValue("mobile-portrait");
    mocks.reporte.mockResolvedValue({ ...datos, porMes: [] });
    render(<ReporteIngresosPage />);

    expect(
      await screen.findByText(
        "No hay comprobantes para mostrar en este periodo.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Factura").closest("table")).toBeTruthy();
  });

  it("rechaza un periodo invertido y recupera la consulta al corregirlo", async () => {
    const user = userEvent.setup();
    render(<ReporteIngresosPage />);
    await screen.findByText("Ingresos del periodo");
    const llamadasIniciales = mocks.reporte.mock.calls.length;
    const desde = screen.getByLabelText("Desde") as HTMLInputElement;
    await act(async () => {
      fireEvent.change(desde, { target: { value: "2026-12-11" } });
    });

    expect(
      await screen.findByText("El periodo seleccionado no es válido."),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Descargar PDF",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mocks.reporte).toHaveBeenCalledTimes(llamadasIniciales);

    await user.clear(screen.getByLabelText("Hasta"));
    await user.type(screen.getByLabelText("Hasta"), "2026-12-12");
    expect(await screen.findByText("Ingresos del periodo")).toBeTruthy();
  });

  it.each([
    [
      new ErrorApi("Denegado", 403),
      "Tu usuario no tiene permiso para consultar este reporte.",
    ],
    [new Error("API caída"), "API caída"],
    ["fallo inesperado", "No se pudo cargar el reporte de ingresos."],
  ])("presenta el error de consulta", async (problema, mensaje) => {
    mocks.reporte.mockRejectedValueOnce(problema);
    render(<ReporteIngresosPage />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      mensaje as string,
    );
  });

  it("ignora la respuesta de una consulta anterior que se desmontó", async () => {
    let resolver: (valor: ReporteIngresos) => void = () => undefined;
    mocks.reporte.mockReturnValueOnce(
      new Promise<ReporteIngresos>((resolve) => {
        resolver = resolve;
      }),
    );
    const { unmount } = render(<ReporteIngresosPage />);
    unmount();
    resolver(datos);
    await waitFor(() => expect(mocks.reporte).toHaveBeenCalledOnce());
  });
});
