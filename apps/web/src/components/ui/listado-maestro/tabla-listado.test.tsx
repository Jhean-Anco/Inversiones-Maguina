import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TablaListado } from "./tabla-listado";

describe("TablaListado", () => {
  it("renderiza siempre una tabla dentro de un contenedor con scroll", () => {
    const { container } = render(<TablaListado
      encabezado={<tr><th>Producto</th><th>Código</th></tr>}
      filas={[<tr key="fila"><td>Filtro</td><td>F-10</td></tr>]}
      claseContenedor="extra"
    />);
    const scroll = container.querySelector(".listado-maestro-tabla-scroll");
    expect(scroll?.className).toContain("overflow-x-auto");
    expect(scroll?.className).toContain("extra");
    expect(screen.getByRole("table").className).toContain("[&_td]:!text-center");
    expect(screen.getAllByRole("cell").map((celda) => celda.textContent)).toEqual(["Filtro", "F-10"]);
  });
});
