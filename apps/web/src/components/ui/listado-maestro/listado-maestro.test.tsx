import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertasProvider, NotificacionesGlobales } from "../notificacion-flotante/notificacion-flotante";
import { ListadoMaestro } from "./listado-maestro";

type Registro = { id: number; nombre: string };
const registros: Registro[] = Array.from({ length: 23 }, (_, index) => ({ id: index + 1, nombre: `Registro ${index + 1}` }));
const cabecera = <tr><th>Nombre</th><th aria-label="Acciones"><span /></th></tr>;
type PropsTabla = Extract<React.ComponentProps<typeof ListadoMaestro<Registro>>, { variante: "tabla" }>;

function tabla(overrides: Partial<PropsTabla> = {}) {
  const props = {
    variante: "tabla" as const,
    titulo: "Directorio",
    registros,
    paginacion: { modo: "local" as const },
    encabezadoTabla: cabecera,
    renderizarFila: (registro: Registro) => <tr key={registro.id}><td>{registro.nombre}</td><td data-label="Acciones"><button type="button" aria-label={`Editar ${registro.nombre}`}>Editar</button></td></tr>,
    ...overrides,
  };
  return render(<AlertasProvider><ListadoMaestro<Registro> {...props} /><NotificacionesGlobales /></AlertasProvider>);
}

function cambiarViewport(ancho: number, alto: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: ancho });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: alto });
  fireEvent(window, new Event("resize"));
}

describe("ListadoMaestro", () => {
  beforeEach(() => cambiarViewport(390, 844));

  it("página una tabla local en móvil y recalcula el tamaño al cambiar de viewport", async () => {
    const user = userEvent.setup();
    tabla();
    expect(screen.getByRole("region", { name: "Directorio" })).toBeTruthy();
    expect(screen.getByText("Registro 1")).toBeTruthy();
    expect(screen.queryByText("Registro 5")).toBeNull();
    expect(screen.getByText(/Mostrando 1/).textContent).toContain("de 23");
    const primeraFila = screen.getByRole("row", { name: /Registro 1/ });
    expect(primeraFila.querySelectorAll("td")[0]?.getAttribute("data-label")).toBe("Nombre");
    expect(primeraFila.querySelectorAll("td")[1]?.getAttribute("data-label")).toBe("Acciones");

    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(screen.getByText("Registro 5")).toBeTruthy();
    expect(screen.queryByText("Registro 1")).toBeNull();
    cambiarViewport(1440, 900);
    await waitFor(() => expect(screen.getByText("Registro 1")).toBeTruthy());
    expect(screen.getByText("Registro 10")).toBeTruthy();
    expect(screen.queryByText("Registro 11")).toBeNull();
  });

  it("resetea página cuando cambia resetKey y conserva el control de paginación remota", async () => {
    const user = userEvent.setup();
    const vista = tabla({ resetKey: "uno" });
    await user.click(screen.getByRole("button", { name: "Página 2" }));
    expect(screen.getByText("Registro 5")).toBeTruthy();
    vista.rerender(<AlertasProvider><ListadoMaestro<Registro>
      variante="tabla" titulo="Directorio" registros={registros} paginacion={{ modo: "local" }} resetKey="dos"
      encabezadoTabla={cabecera} renderizarFila={(registro) => <tr key={registro.id}><td>{registro.nombre}</td></tr>}
    /></AlertasProvider>);
    await waitFor(() => expect(screen.getByText("Registro 1")).toBeTruthy());

    cambiarViewport(1440, 900);
    const cambiarPagina = vi.fn();
    const cambiarTamanio = vi.fn();
    vista.rerender(<AlertasProvider><ListadoMaestro<Registro>
      variante="tabla" titulo="Remoto" registros={registros.slice(10, 20)} paginacion={{ modo: "remota", pagina: 2, tamanio: 10, total: 23, totalPaginas: 3, desde: 11, hasta: 20, alCambiarPagina: cambiarPagina, alCambiarTamanio: cambiarTamanio }}
      encabezadoTabla={cabecera} renderizarFila={(registro) => <tr key={registro.id}><td>{registro.nombre}</td></tr>}
    /></AlertasProvider>);
    expect(screen.getByText(/Mostrando 11/).textContent).toContain("20 de 23");
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(cambiarPagina).toHaveBeenCalledWith(3);
    expect(cambiarTamanio).not.toHaveBeenCalled();
  });

  it("muestra carga, vacío y error recuperable con el contenido que corresponde", async () => {
    const cargando = tabla({ registros: [], cargando: true });
    expect(screen.getByRole("status").getAttribute("aria-label")).toBe("Cargando");
    cargando.unmount();

    const vacio = tabla({ registros: [], vacio: "Aún no hay movimientos" });
    expect(screen.getByText("Aún no hay movimientos")).toBeTruthy();
    vacio.unmount();

    tabla({ registros: [], error: "No se pudo consultar", vacio: "Sin registros" });
    expect(screen.getByText("No se pudieron cargar los datos.")).toBeTruthy();
    expect(await screen.findByText("No se pudo consultar")).toBeTruthy();
  });

  it("renderiza tarjetas y usa el grid especial de catálogo", () => {
    render(<AlertasProvider><ListadoMaestro<Registro>
      variante="tarjetas" titulo="Catálogo" registros={registros.slice(0, 2)} paginacion={{ modo: "local" }} columnas={3}
      claseTarjeta="catalog-admin-grid" renderizarTarjeta={(registro) => <article key={registro.id}>{registro.nombre}</article>}
    /></AlertasProvider>);
    const tarjetas = screen.getByText("Registro 1").parentElement;
    expect(tarjetas?.className).toContain("catalog-admin-grid");
    expect(tarjetas?.className).not.toContain("grid-cols-[repeat(var(--listado-columnas,3)");
  });

  it("respeta tarjetas egresos y acciones de encabezado", () => {
    const accion = vi.fn();
    tabla({
      claseTabla: "egresos-table",
      centrarCeldas: false,
      controlesCabecera: <button type="button" onClick={accion}>Nuevo registro</button>,
      contenidoCabecera: <strong>Administración</strong>,
      etiqueta: "Movimientos de egresos",
    });
    expect(screen.getByRole("region", { name: "Movimientos de egresos" })).toBeTruthy();
    expect(screen.getByText("Administración")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Nuevo registro" }));
    expect(accion).toHaveBeenCalledOnce();
    expect(screen.getByRole("table").className).not.toContain("border-collapse");
  });
});
