import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../ui/notificacion-flotante/notificacion-flotante";
import { AccionPrincipalProvider } from "../../ui/accion-principal/accion-principal";
import { CatalogoListado } from "./catalogo-listado";

const base = {
  titulo: "Repuestos", descripcion: "Catálogo de repuestos", etiquetaCrear: "Nuevo repuesto", tituloListado: "Resultados",
  registros: ["Filtro"], cargando: false, mensajeCarga: "Cargando", error: "", iconoVacio: <span>Icono</span>,
  tituloVacio: "Sin resultados", descripcionVacio: "Ajusta la búsqueda", pagina: 1, porPagina: 10, totalPaginas: 1,
  desde: 1, hasta: 1, alCambiarPagina: vi.fn(), alCambiarTamanioPagina: vi.fn(),
};

describe("CatalogoListado", () => {
  it("renderiza variante de tabla con búsqueda, filtros y acción de alta", () => {
    const alCrear = vi.fn(); const alBuscar = vi.fn();
    const { container } = render(<AlertasProvider><AccionPrincipalProvider><CatalogoListado {...base} variante="tabla" encabezadoTabla={<tr><th>Nombre</th></tr>} renderizarFila={(nombre) => <tr key={nombre}><td>{nombre}</td></tr>} alCrear={alCrear} alBuscar={alBuscar} busqueda="Fil" controlesFiltro={<button>Marca</button>} /></AccionPrincipalProvider></AlertasProvider>);
    expect(container.querySelector("section.catalog-content")?.getAttribute("aria-label")).toBe("Repuestos");
    expect(screen.getByText("Filtro")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nuevo repuesto" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marca" })).toBeTruthy();
    expect((screen.getByRole("searchbox", { name: "Buscar" }) as HTMLInputElement).value).toBe("Fil");
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar" }), { target: { value: "Pastilla" } });
    expect(alBuscar).toHaveBeenCalledWith("Pastilla");
    fireEvent.click(screen.getByRole("button", { name: "Nuevo repuesto" }));
    expect(alCrear).toHaveBeenCalledOnce();
  });

  it("renderiza valores por defecto de tabla sin controles opcionales", () => {
    const { container } = render(<AlertasProvider><AccionPrincipalProvider><CatalogoListado {...base} registros={[]} variante="tabla" encabezadoTabla={<tr><th>Nombre</th></tr>} renderizarFila={(nombre) => <tr key={nombre}><td>{nombre}</td></tr>} /></AccionPrincipalProvider></AlertasProvider>);
    expect(screen.getByText("Sin resultados")).toBeTruthy();
    expect(screen.getByText("Ajusta la búsqueda")).toBeTruthy();
    expect(container.querySelector("section.catalog-content")?.getAttribute("aria-description")).toBe("Catálogo de repuestos");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nuevo repuesto" })).toBeNull();
  });
});
