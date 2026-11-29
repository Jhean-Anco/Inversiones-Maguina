import { createPortal } from "react-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TablaListado } from "./tabla-listado";

describe("TablaListado", () => {
  it("etiqueta celdas móviles desde encabezados de texto, aria-label y title", () => {
    render(<TablaListado
      encabezado={<tr><th>Producto</th><th aria-label="Código" /><th title="Estado" /><th><span>Existencias</span></th></tr>}
      filas={[<tr key="fila"><td>Filtro</td><td>F-10</td><td>Disponible</td><td><span>4</span></td></tr>]}
      centrarCeldas={false}
    />);
    const celdas = screen.getAllByRole("cell");
    expect(celdas.map((celda) => celda.getAttribute("data-label"))).toEqual(["Producto", "Código", "Estado", "Existencias"]);
  });

  it("usa etiquetas de reserva y respeta data-label y celdas no estándar", () => {
    render(<TablaListado
      encabezado={<><tr><th /><th>Precio</th></tr></>}
      filas={[
        <tr key="fila"><th>Encabezado de fila</th><td data-label="Importe propio">S/ 20</td><td>S/ 30</td></tr>,
        null,
      ]}
      claseTabla="egresos-table"
      claseContenedor="contenedor-extra"
    />);
    const celdas = screen.getAllByRole("cell");
    expect(celdas[0].getAttribute("data-label")).toBe("Importe propio");
    expect(celdas[1].getAttribute("data-label")).toBe("Dato 2");
    expect(screen.getByRole("columnheader", { name: "Encabezado de fila" })).toBeTruthy();
    expect(screen.getByRole("table").className).toContain("egresos-table");
    expect(screen.getByRole("table").className).not.toContain("tabular-nums");
  });

  it("no inventa etiquetas cuando el encabezado no tiene una fila", () => {
    render(<TablaListado encabezado={<th>Fuera de fila</th>} filas={[<tr key="fila"><td>Dato</td></tr>]} />);
    expect(screen.getByRole("cell").getAttribute("data-label")).toBe("Dato 1");
  });

  it("usa aria-label cuando el encabezado contiene contenido no textual", () => {
    const destino = document.createElement("div");
    render(<TablaListado
      encabezado={<tr><th aria-label="Acciones">{createPortal(<span>botones</span>, destino)}</th></tr>}
      filas={[<tr key="fila"><td>Editar</td></tr>]}
    />);
    expect(screen.getByRole("cell").getAttribute("data-label")).toBe("Acciones");
    expect(destino.textContent).toBe("botones");
  });

  it("ignora contenido de portal en la fila de encabezados y asigna una etiqueta de reserva", () => {
    const destino = document.createElement("div");
    render(<TablaListado
      encabezado={<tr>{createPortal(<span>ayuda</span>, destino)}<th>{createPortal(<span>icono</span>, destino)}</th></tr>}
      filas={[<tr key="fila"><td>Ver</td></tr>]}
    />);
    expect(screen.getByRole("cell").getAttribute("data-label")).toBe("Dato 1");
    expect(destino.textContent).toContain("ayuda");
  });
});
