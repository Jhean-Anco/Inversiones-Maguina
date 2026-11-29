import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertasProvider } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import type { MarcaMototaxi, ModeloMototaxi } from "../../services/mototaxis.service";
import { FormularioModeloMototaxi } from "./formulario-modelo-mototaxi";

const mocks = vi.hoisted(() => ({ crearModelo: vi.fn(), actualizarModelo: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: mocks }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({
  AlertasProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <div>{mensaje}</div>,
}));

const marcas: MarcaMototaxi[] = [{ id: "marca-1", nombre: "Bajaj", activo: true }];
const modelo = { id: "modelo-1", marcaId: "marca-1", nombre: "Torito", codigo: "MOD-1", categoriaVehicular: "L5", activo: true } as ModeloMototaxi;
const renderFormulario = (props: Partial<Parameters<typeof FormularioModeloMototaxi>[0]> = {}) => {
  const alCerrar = vi.fn(); const alGuardar = vi.fn();
  render(<AlertasProvider><FormularioModeloMototaxi marcas={marcas} alCerrar={alCerrar} alGuardar={alGuardar} {...props} /></AlertasProvider>);
  return { alCerrar, alGuardar };
};

describe("FormularioModeloMototaxi", () => {
  it("crea un modelo y entrega el resultado al guardar", async () => {
    const guardado = { ...modelo, id: "nuevo" };
    mocks.crearModelo.mockResolvedValueOnce(guardado);
    const { alGuardar } = renderFormulario();
    fireEvent.change(document.getElementById("modelo-marca")!, { target: { value: "marca-1" } });
    fireEvent.change(screen.getByLabelText(/^Nombre del modelo/), { target: { value: "Torito Max" } });
    fireEvent.submit(document.getElementById("modelo-form")!);
    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(guardado));
    expect(mocks.crearModelo).toHaveBeenCalledWith(expect.objectContaining({ marcaId: "marca-1", nombre: "Torito Max" }));
  });

  it("actualiza y muestra errores del servicio sin dejar el formulario bloqueado", async () => {
    mocks.actualizarModelo.mockRejectedValueOnce(new Error("No se pudo guardar"));
    renderFormulario({ modelo });
    fireEvent.change(screen.getByLabelText(/^Nombre del modelo/), { target: { value: "Torito actualizado" } });
    fireEvent.submit(document.getElementById("modelo-form")!);
    expect(mocks.actualizarModelo).toHaveBeenCalled();
    expect(await screen.findByText("No se pudo guardar")).toBeTruthy();
    expect(mocks.actualizarModelo).toHaveBeenCalledWith("modelo-1", expect.objectContaining({ nombre: "Torito actualizado" }));
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("confirma la cancelación cuando hay cambios y permite continuar editando", () => {
    const { alCerrar } = renderFormulario();
    fireEvent.change(screen.getByLabelText(/^Nombre del modelo/), { target: { value: "Temporal" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("alertdialog", { name: "¿Descartar el modelo de mototaxi?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Seguir editando" }));
    expect(alCerrar).not.toHaveBeenCalled();
  });
});
