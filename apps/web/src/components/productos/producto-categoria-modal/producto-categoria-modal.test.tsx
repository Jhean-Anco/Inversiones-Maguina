import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductoCategoriaModal } from "./producto-categoria-modal";

vi.mock("../../ui/dialogo/dialogo", () => ({ Dialogo: ({ children, pie, onCerrar, cerrable }: { children: React.ReactNode; pie: React.ReactNode; onCerrar: () => void; cerrable: boolean }) => <section role="dialog"><button type="button" disabled={!cerrable} onClick={onCerrar}>Cerrar</button>{children}{pie}</section> }));
vi.mock("../../ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <div role="alert">{mensaje}</div> }));

describe("ProductoCategoriaModal", () => {
  it("edita el nombre, envía el formulario y permite cancelar", () => {
    const alCambiarNombre = vi.fn();
    const alCrear = vi.fn();
    const alCerrar = vi.fn();
    render(<ProductoCategoriaModal nombre="Motor" error="" guardando={false} alCambiarNombre={alCambiarNombre} alCrear={alCrear} alCerrar={alCerrar} />);

    fireEvent.change(screen.getByLabelText(/Nombre de la categor/), { target: { value: "Frenos" } });
    expect(alCambiarNombre).toHaveBeenCalledWith("Frenos");
    fireEvent.submit(document.getElementById("producto-categoria-form")!);
    expect(alCrear).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it("muestra error y bloquea cierre o envío durante el guardado", () => {
    const alCrear = vi.fn();
    const alCerrar = vi.fn();
    render(<ProductoCategoriaModal nombre="Motor" error="No se pudo crear" guardando alCambiarNombre={vi.fn()} alCrear={alCrear} alCerrar={alCerrar} />);

    expect(screen.getByRole("alert").textContent).toContain("No se pudo crear");
    expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Guardando/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cerrar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(alCerrar).not.toHaveBeenCalled();
    expect(alCrear).not.toHaveBeenCalled();
  });
});
