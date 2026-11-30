import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogosProducto, Producto } from "../../../services/inventario/productos.service";
import { ProductoFormulario } from "./producto-formulario";

const mocks = vi.hoisted(() => ({ cancelacion: vi.fn() }));
let uuidCounter = 0;
vi.mock("../../ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie, onCerrar }: { titulo: string; children: React.ReactNode; pie: React.ReactNode; onCerrar: () => void }) => <section role="dialog" aria-label={titulo}><button type="button" aria-label="Cerrar diÃƒÆ’Ã‚Â¡logo" onClick={onCerrar}>ÃƒÆ’Ã¢â‚¬â€</button>{children}{pie}</section> }));
vi.mock("../../ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ titulo, mensaje }: { titulo?: string; mensaje?: string }) => <div role="status">{titulo}{mensaje}</div> }));
vi.mock("../../ui/accion-icono", () => ({ AccionIcono: ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => <button type="button" aria-label={etiqueta} onClick={onClick}>Eliminar</button> }));
vi.mock("../producto-categoria-modal/producto-categoria-modal", () => ({ ProductoCategoriaModal: ({ nombre, error, alCambiarNombre, alCrear, alCerrar }: { nombre: string; error: string; alCambiarNombre: (value: string) => void; alCrear: () => void; alCerrar: () => void }) => <div role="dialog" aria-label="Agregar categoría"><input aria-label="Nombre de la categoría" value={nombre} onChange={(event) => alCambiarNombre(event.target.value)} />{error && <div role="alert">{error}</div>}<button onClick={alCrear}>Guardar categoría</button><button onClick={alCerrar}>Cancelar categoría</button></div> }));
vi.mock("../../../hooks/use-confirmar-cancelacion-formulario", () => ({ useConfirmarCancelacionFormulario: (_ref: unknown, cerrar: () => void) => ({ solicitarCancelacion: mocks.cancelacion.mockImplementation(cerrar), dialogo: null }) }));

const catalogos: CatalogosProducto = {
  categorias: [{ id: "cat-1", nombre: "Motor" }],
  marcas: [{ id: "marca-1", nombre: "Honda" }],
  unidadesMedida: [{ codigo: "NIU", nombre: "Unidad" }, { codigo: "BX", nombre: "Caja" }],
  tiposListasPrecio: [],
};
const producto = {
  id: "p1", codigoInterno: "REP-1", nombre: "Filtro", descripcion: "Filtro aceite", categoriaId: "cat-1", categoria: "Motor", marcaId: "marca-1", marca: "Honda", unidadBaseCodigo: "NIU", stockActual: "10", stockMinimo: "2", precioGeneral: null, unidadBase: "Unidad", afectacionIgv: "GRAVADO", afectoIgv: true, fichaTecnica: { rosca: "M20" }, activo: true, creadoEn: "2026-01-01", actualizadoEn: "2026-01-02", codigos: [{ tipo: "BARRAS", codigo: "12345" }], presentaciones: [], precios: [],
} as unknown as Producto;
const props = (extra: Partial<React.ComponentProps<typeof ProductoFormulario>> = {}) => ({ catalogos, error: "", alCerrar: vi.fn(), alGuardar: vi.fn().mockResolvedValue(true), alCrearMarca: vi.fn().mockResolvedValue({ id: "marca-2", nombre: "Bosch" }), alCrearCategoria: vi.fn().mockResolvedValue({ id: "cat-2", nombre: "Frenos" }), ...extra });

describe("ProductoFormulario", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uuidCounter = 0;
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => `uuid-test-${++uuidCounter}`), getRandomValues: (values: Uint32Array) => values.fill(8) });
  });

  it("creates a spare part with EAN-13, pack options, and technical specifications", () => {
    const p = props();
    render(<ProductoFormulario {...p} />);
    fireEvent.change(screen.getByLabelText(/Nombre del repuesto/), { target: { value: "Pastilla de freno" } });
    fireEvent.change(screen.getByLabelText(/Categor/), { target: { value: "cat-1" } });
    fireEvent.change(screen.getByLabelText(/^Marca/), { target: { value: "marca-1" } });
    fireEvent.click(screen.getByRole("button", { name: /Agregar c.digo de barras/ }));
    fireEvent.click(screen.getByRole("button", { name: /Generar EAN-13/ }));
    expect((screen.getByLabelText(/C.digo de barras/) as HTMLInputElement).value).toMatch(/^20\d{11}$/);

    fireEvent.click(screen.getByRole("button", { name: /Agregar presentaci/ }));
    fireEvent.change(screen.getByLabelText(/Nombre de presentaci/), { target: { value: "Caja" } });
    fireEvent.change(screen.getByLabelText(/Unidad de presentaci/), { target: { value: "BX" } });
    fireEvent.change(screen.getByLabelText(/Factor de conversi/), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: /Agregar caracter/ }));
    fireEvent.change(screen.getByLabelText(/Caracter/), { target: { value: "Rosca" } });
    fireEvent.change(screen.getByLabelText(/Valor de caracter/), { target: { value: "M20" } });
    fireEvent.submit(document.getElementById("producto-form")!);

    expect(p.alGuardar).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Pastilla de freno", categoriaId: "cat-1", marcaId: "marca-1", codigos: [expect.objectContaining({ codigo: expect.stringMatching(/^20\d{11}$/) })], fichaTecnica: { Rosca: "M20" } }));
  });

  it("crea marca y categorÃƒÆ’Ã‚Â­a desde sus diÃƒÆ’Ã‚Â¡logos rÃƒÆ’Ã‚Â¡pidos", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<ProductoFormulario {...p} />);
    await user.click(screen.getByRole("button", { name: /Agregar marca/ }));
    await user.type(screen.getByLabelText(/^Nombre de la marca/), "Bosch");
    await user.click(screen.getByRole("button", { name: "Guardar marca" }));
    expect(p.alCrearMarca).toHaveBeenCalledWith("Bosch");

    await user.click(screen.getByRole("button", { name: /Agregar categor/ }));
    await user.type(screen.getByLabelText("Nombre de la categoría"), "Frenos");
    await user.click(screen.getByRole("button", { name: "Guardar categoría" }));
    expect(p.alCrearCategoria).toHaveBeenCalledWith("Frenos");

    const marca = screen.getByLabelText(/^Marca/) as HTMLSelectElement;
    const categoria = screen.getByLabelText(/Categor/) as HTMLSelectElement;
    expect(marca.value).toBe("marca-2");
    expect(within(marca).getByRole("option", { name: "Bosch" })).toBeTruthy();
    expect(categoria.value).toBe("cat-2");
    expect(within(categoria).getByRole("option", { name: "Frenos" })).toBeTruthy();
  });

  it("edita datos y stock mÃƒÆ’Ã‚Â­nimo, y delega la cancelaciÃƒÆ’Ã‚Â³n del formulario", async () => {
    const user = userEvent.setup();
    const p = props({ producto });
    render(<ProductoFormulario {...p} />);
    expect(screen.getByRole("dialog", { name: "Editar repuesto" })).toBeTruthy();
    await user.clear(screen.getByLabelText(/Stock m/));
    await user.type(screen.getByLabelText(/Stock m/), "4");
    await user.click(screen.getByRole("button", { name: "Guardar repuesto" }));
    expect(p.alGuardar).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Filtro", stockMinimo: "4" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(mocks.cancelacion).toHaveBeenCalled();
  });

  it("muestra errores locales y del padre, y permite cancelar el modal de marca", async () => {
    const user = userEvent.setup();
    render(<ProductoFormulario {...props({ producto, error: "Error al guardar" })} />);
    expect(screen.getByRole("status").textContent).toContain("Error al guardar");
    await user.click(screen.getByRole("button", { name: /Agregar marca/ }));
    await user.click(within(screen.getByRole("dialog", { name: "Agregar marca" })).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "Agregar marca" })).toBeNull();
  });

  it("edita todas las filas y transforma valores de ficha al guardar", async () => {
    const user = userEvent.setup();
    const p = props();
    render(<ProductoFormulario {...p} valoresIniciales={{ nombre: "Bujía", codigoBarras: "98765" }} />);
    fireEvent.change(screen.getByLabelText(/Descripción para búsqueda/), { target: { value: "  Iridium  " } });
    fireEvent.change(screen.getByLabelText(/Unidad base de inventario/), { target: { value: "BX" } });
    fireEvent.change(screen.getByLabelText(/Afectación del IGV/), { target: { value: "EXONERADO" } });
    fireEvent.change(screen.getByLabelText(/^Categoría/), { target: { value: "cat-1" } });
    fireEvent.change(screen.getByLabelText(/^Marca/), { target: { value: "marca-1" } });
    await user.click(screen.getByRole("button", { name: /Agregar presentación/ }));
    await user.click(screen.getByRole("button", { name: /Agregar presentación/ }));
    fireEvent.change(screen.getAllByLabelText("Nombre de presentación")[0], { target: { value: "Paquete" } });
    fireEvent.change(screen.getAllByLabelText("Unidad de presentación")[0], { target: { value: "BX" } });
    fireEvent.change(screen.getAllByLabelText("Factor de conversión")[0], { target: { value: "4" } });
    fireEvent.click(screen.getAllByLabelText("Se compra en esta presentación")[0]);
    fireEvent.click(screen.getAllByLabelText("Se vende en esta presentación")[0]);
    fireEvent.click(screen.getAllByLabelText("Eliminar presentación")[1]);
    await user.click(screen.getByRole("button", { name: /Agregar código de barras/ }));
    fireEvent.change(screen.getAllByLabelText("Código de barras, listo para lector")[0], { target: { value: "  98765  " } });
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    screen.getAllByLabelText("Código de barras, listo para lector")[0].dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Escanear" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "Generar EAN-13" })[1]);
    expect((screen.getAllByLabelText("Código de barras, listo para lector")[1] as HTMLInputElement).value).toMatch(/^20\d{11}$/);
    fireEvent.click(screen.getAllByLabelText("Eliminar código")[1]);
    await user.click(screen.getByRole("button", { name: /Agregar característica/ }));
    await user.click(screen.getByRole("button", { name: /Agregar característica/ }));
    fireEvent.change(screen.getAllByLabelText("Característica técnica")[0], { target: { value: " voltaje " } });
    fireEvent.change(screen.getAllByLabelText("Valor de característica")[0], { target: { value: "12" } });
    fireEvent.change(screen.getAllByLabelText("Característica técnica")[1], { target: { value: "compatible" } });
    fireEvent.change(screen.getAllByLabelText("Valor de característica")[1], { target: { value: "true" } });
    fireEvent.click(screen.getAllByLabelText("Eliminar característica")[1]);
    fireEvent.submit(document.getElementById("producto-form")!);
    expect(p.alGuardar).toHaveBeenCalledWith(expect.objectContaining({
      nombre: "Bujía", descripcion: "Iridium", unidadBaseCodigo: "BX", afectacionIgv: "EXONERADO", afectoIgv: false,
      codigos: [{ tipo: "BARRAS", codigo: "98765" }], fichaTecnica: { voltaje: 12 },
      presentaciones: [expect.objectContaining({ nombre: "Paquete", unidadMedidaCodigo: "BX", factorAUnidadBase: "4", seCompra: false, seVende: true })],
    }));
  });

  it("cubre validaciones y fallos al crear marca y categoría", async () => {
    const user = userEvent.setup();
    const p = props({ alCrearMarca: vi.fn().mockRejectedValueOnce(new Error("Marca duplicada")), alCrearCategoria: vi.fn().mockRejectedValueOnce("fallo") });
    render(<ProductoFormulario {...p} />);
    fireEvent.change(screen.getByLabelText(/Nombre del repuesto/), { target: { value: "Filtro" } });
    fireEvent.change(screen.getByLabelText(/^Categoría/), { target: { value: "cat-1" } });
    fireEvent.submit(document.getElementById("producto-form")!);
    expect(screen.getByRole("status").textContent).toContain("Selecciona o crea la marca");
    expect(p.alGuardar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Agregar marca/ }));
    fireEvent.submit(document.getElementById("marca-rapida-form")!);
    expect(screen.getByRole("status").textContent).toContain("Escribe el nombre de la marca");
    await user.type(screen.getByLabelText(/^Nombre de la marca/), "AC");
    await user.click(screen.getByRole("button", { name: "Guardar marca" }));
    expect((await screen.findByRole("status")).textContent).toContain("Marca duplicada");
    await user.click(screen.getByRole("button", { name: /Agregar categor/ }));
    await user.click(screen.getByRole("button", { name: /Guardar categor/ }));
    expect(screen.getByRole("alert").textContent).toContain("Escribe el nombre");
    await user.type(screen.getByLabelText("Nombre de la categoría"), "AC");
    await user.click(screen.getByRole("button", { name: /Guardar categor/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo crear la categoría");
  });

  it("precarga el código de barras y muestra advertencias al crear marca", async () => {
    const user = userEvent.setup();
    const p = props({ valoresIniciales: { codigoBarras: "123456" }, alCrearMarca: vi.fn().mockResolvedValue({ id: "marca-2", nombre: "Bosch", advertencia: "Marca creada con observación" }) });
    render(<ProductoFormulario {...p} />);
    expect((screen.getByLabelText("Código de barras, listo para lector") as HTMLInputElement).value).toBe("123456");
    await user.click(screen.getByRole("button", { name: /Agregar marca/ }));
    await user.type(screen.getByLabelText(/^Nombre de la marca/), "Bosch");
    await user.click(screen.getByRole("button", { name: "Guardar marca" }));
    expect((await screen.findByRole("status")).textContent).toContain("Marca creada con observación");
  });
});
