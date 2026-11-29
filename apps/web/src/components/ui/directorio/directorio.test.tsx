import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccionesContacto, BuscadorDirectorio, Opcional, precargaBusqueda, SelectDirectorio, VacioDirectorio } from "./directorio";

describe("directorio", () => {
  it("precarga documentos numéricos y nombres sin inventar datos", () => {
    expect(precargaBusqueda("  12345678  ")).toEqual({ documento: "12345678", nombre: "" });
    expect(precargaBusqueda(" Ana Pérez ")).toEqual({ documento: "", nombre: "Ana Pérez" });
    expect(precargaBusqueda("12345")).toEqual({ documento: "", nombre: "12345" });
  });

  it("actualiza la búsqueda y presenta el selector personalizado", () => {
    const alCambiar = vi.fn();
    const { container } = render(<>
      <BuscadorDirectorio valor="Ana" alCambiar={alCambiar} placeholder="Buscar persona" etiqueta="Buscar personal" id="buscar-personal" />
      <SelectDirectorio aria-label="Cargo" defaultValue="ADMIN">
        <option value="ADMIN">Administración</option>
      </SelectDirectorio>
      <Opcional />
    </>);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar personal" }), { target: { value: "Ana Pérez" } });
    expect(alCambiar).toHaveBeenCalledWith("Ana Pérez");
    expect((screen.getByRole("combobox", { name: "Cargo" }) as HTMLSelectElement).value).toBe("ADMIN");
    expect(container.querySelector(".directorio-select svg")).toBeTruthy();
    expect(screen.getByText("Opcional")).toBeTruthy();
  });

  it("genera enlaces de teléfono, WhatsApp y correo con datos normalizados", () => {
    const { rerender } = render(<nav><AccionesContacto nombre="Ana" telefono="987 654 321" correo="ana@example.pe" /></nav>);
    expect(screen.getByRole("link", { name: "Llamar a Ana" }).getAttribute("href")).toBe("tel:987654321");
    expect(screen.getByRole("link", { name: "Escribir por WhatsApp a Ana" }).getAttribute("href")).toBe("https://wa.me/51987654321");
    expect(screen.getByRole("link", { name: "Enviar correo a Ana" }).getAttribute("href")).toBe("mailto:ana@example.pe");

    rerender(<nav><AccionesContacto nombre="Luis" telefono="+1 (202) 555-0100" /></nav>);
    expect(screen.getByRole("link", { name: "Llamar a Luis" }).getAttribute("href")).toBe("tel:12025550100");
    expect(screen.getByRole("link", { name: "Escribir por WhatsApp a Luis" }).getAttribute("href")).toBe("https://wa.me/12025550100");
    expect(screen.queryByRole("link", { name: /correo a Luis/ })).toBeNull();
    rerender(<nav><AccionesContacto nombre="Marta" /></nav>);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("ofrece registrar el texto de búsqueda solo cuando hay consulta y permiso de creación", () => {
    const alCrear = vi.fn();
    const { rerender } = render(<VacioDirectorio busqueda=" Ana " entidad="cliente" ayuda="Revisa el documento." sinRegistros={<p>Sin clientes todavía.</p>} alCrear={alCrear} />);
    expect(screen.getByText("No encontramos «Ana»")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Registrar cliente «Ana»" }));
    expect(alCrear).toHaveBeenCalledOnce();

    rerender(<VacioDirectorio busqueda="Ana" entidad="cliente" ayuda="Revisa el documento." sinRegistros={<p>Sin clientes todavía.</p>} />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<VacioDirectorio busqueda="  " entidad="cliente" ayuda="Revisa el documento." sinRegistros={<p>Sin clientes todavía.</p>} alCrear={alCrear} />);
    expect(screen.getByText("Sin clientes todavía.")).toBeTruthy();
  });
});
