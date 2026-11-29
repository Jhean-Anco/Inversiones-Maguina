import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { DetalleDocumentoGuia } from "../../services/ingresos.service";
import { BienesGuia } from "./bienes-guia";
import { DatosTrasladoGuia, TransporteGuia } from "./transporte-guia";

vi.mock("./participante-guia", () => ({
  ConductorGuia: () => <p>Selector de conductor</p>,
  TransportistaGuia: () => <p>Selector de transportista</p>,
}));

const bienes: DetalleDocumentoGuia[] = [
  { id: "producto-1", tipo: "PRODUCTO", codigo: "REP-1", descripcion: "Filtro de aceite", unidad: "NIU", cantidad: "4" },
  { id: "moto-1", tipo: "MOTOTAXI", codigo: null, descripcion: "Mototaxi Cargo", unidad: null, cantidad: "2" },
];

describe("BienesGuia", () => {
  it("agrega y filtra bienes disponibles, edita cantidad y quita una línea", async () => {
    const user = userEvent.setup();
    const alCambiarCantidad = vi.fn();
    render(<BienesGuia bienes={bienes} cantidades={{ "producto-1": "1" }} alCambiarCantidad={alCambiarCantidad} />);
    expect(screen.getByText("1 bien")).toBeTruthy();
    expect(screen.getByText("Mototaxi · 2 NIU en el comprobante")).toBeTruthy();
    await user.click(screen.getByRole("listitem"));
    expect(alCambiarCantidad).toHaveBeenCalledWith("moto-1", "2");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Cantidad a trasladar de Filtro de aceite" }), { target: { value: "0.5" } });
    expect(alCambiarCantidad).toHaveBeenCalledWith("producto-1", "0.5");
    await user.click(screen.getByRole("button", { name: "Quitar Filtro de aceite" }));
    expect(alCambiarCantidad).toHaveBeenCalledWith("producto-1", null);
  });

  it("muestra resultados vacíos de búsqueda y el estado cuando no hay artículos agregados", async () => {
    const user = userEvent.setup();
    render(<BienesGuia bienes={bienes} cantidades={{}} alCambiarCantidad={vi.fn()} />);
    expect(screen.getByText("Aún no hay bienes en la guía")).toBeTruthy();
    const buscador = screen.getByRole("searchbox", { name: "Buscar bienes del comprobante" });
    await user.type(buscador, "xyz");
    expect(screen.getByText(/No encontramos «xyz» en el comprobante/)).toBeTruthy();
    const evento = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    buscador.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
  });

  it("muestra una línea de mototaxi seleccionada con unidad NIU de reserva", () => {
    render(<BienesGuia bienes={bienes} cantidades={{ "moto-1": "2" }} alCambiarCantidad={vi.fn()} />);
    expect(screen.getByText("Mototaxi Cargo")).toBeTruthy();
    expect(screen.getByText("Mototaxi", { selector: "small" })).toBeTruthy();
    expect(screen.getByText("2 NIU")).toBeTruthy();
  });
});

describe("campos de transporte de guía", () => {
  it("incluye la descripción requerida para el motivo Otros y el transporte público", async () => {
    const user = userEvent.setup();
    render(<><DatosTrasladoGuia hoy="2026-11-28" /><TransporteGuia hoy="2026-11-28" /></>);
    expect(screen.getByText("Selector de transportista")).toBeTruthy();
    expect(screen.getByLabelText("Entrega al transportista *")).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "Motivo del traslado *" }), "13");
    expect(screen.getByRole("textbox", { name: "Descripción del motivo *" })).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Descripción del motivo *" }), "Traslado a feria");
    expect((screen.getByLabelText("Fecha de inicio *") as HTMLInputElement).min).toBe("2026-11-28");
    expect((screen.getByLabelText("Número de bultos *") as HTMLInputElement).value).toBe("1");
  });

  it("cambia a transporte privado sin fecha de entrega ni selector público", async () => {
    const user = userEvent.setup();
    render(<TransporteGuia hoy="2026-11-28" />);
    await user.click(screen.getByRole("radio", { name: "Privado" }));
    expect(screen.queryByLabelText("Entrega al transportista *")).toBeNull();
    expect(screen.getByText("Selector de conductor")).toBeTruthy();
    expect(screen.queryByText("Selector de transportista")).toBeNull();
    expect((screen.getByLabelText("Placa del vehículo *") as HTMLInputElement).maxLength).toBe(8);
  });
});
