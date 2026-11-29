import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ClienteRegistrado } from "../../services/ingresos.service";
import { ClienteDetalleDialog } from "./cliente-detalle-dialog";

vi.mock("../../components/ui/dialogo/dialogo", () => ({ Dialogo: ({ titulo, children, pie }: { titulo: string; children: React.ReactNode; pie: React.ReactNode }) => <section role="dialog" aria-label={titulo}><h2>{titulo}</h2>{children}<footer>{pie}</footer></section> }));
vi.mock("../../components/ui/confirmar-edicion", () => ({ BotonEditarConfirmacion: ({ children, onConfirmar, titulo, etiquetaConfirmar }: { children: React.ReactNode; onConfirmar: () => void; titulo: string; etiquetaConfirmar: string }) => <div><span>{titulo}</span>{children}<button onClick={onConfirmar}>{etiquetaConfirmar}</button></div> }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje }: { mensaje: string }) => <div role="alert">{mensaje}</div> }));

const cliente: ClienteRegistrado = { id: "c1", tipoPersona: "NATURAL", tipoDocumento: "01", numeroDocumento: "12345678", nombres: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Díaz", fechaNacimiento: null, razonSocial: null, nombreComercial: "Taller Ana", contactoNombre: "Ana", correo: "ana@example.test", telefono: "999", direccion: "Lima", direccionEntrega: "Callao", observacion: "Cliente frecuente", documentos: [{ tipoDocumento: "01", numeroDocumento: "12345678" }, { tipoDocumento: "04", numeroDocumento: "CE-77" }] };

describe("ficha de cliente", () => {
  it("muestra identidad y permite editar los campos tras confirmación", async () => {
    const user = userEvent.setup(); const onSave = vi.fn().mockResolvedValue(undefined); const onClose = vi.fn();
    render(<ClienteDetalleDialog cliente={cliente} editable onClose={onClose} onSave={onSave} />);
    expect(screen.getByRole("heading", { name: "Ana Pérez Díaz" })).toBeTruthy();
    expect(screen.getAllByText("Persona natural").length).toBe(2);
    expect(screen.getByText("CE CE-77")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sí, editar cliente" }));
    expect(screen.getByLabelText("Nombre comercial")).toBeTruthy();
    await user.clear(screen.getByLabelText("Nombre comercial"));
    await user.type(screen.getByLabelText("Nombre comercial"), "Motor Sur");
    await user.clear(screen.getByLabelText("Nota interna"));
    await user.type(screen.getByLabelText("Nota interna"), "Requiere factura");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nombreComercial: "Motor Sur", observacion: "Requiere factura" })));
    expect(screen.queryByLabelText("Nombre comercial")).toBeNull();
  });

  it("mantiene la edición al fallar, permite cancelar y cerrar", async () => {
    const user = userEvent.setup(); const onSave = vi.fn().mockRejectedValue(new Error("Correo duplicado")); const onClose = vi.fn();
    render(<ClienteDetalleDialog cliente={{ ...cliente, documentos: [] }} editable onClose={onClose} onSave={onSave} />);
    expect(screen.getAllByText("DNI 12345678").length).toBe(2);
    await user.click(screen.getByRole("button", { name: "Sí, editar cliente" }));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Correo duplicado");
    expect(screen.getByLabelText("Correo")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Correo")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("resuelve nombre e iniciales de empresa y usa tipo de documento desconocido", () => {
    const empresa: ClienteRegistrado = { ...cliente, tipoPersona: "JURIDICA", razonSocial: "Comercial Los Andes SAC", nombreComercial: null, nombres: null, apellidoPaterno: null, apellidoMaterno: null, documentos: [{ tipoDocumento: "99" as "01", numeroDocumento: "X-1" }] };
    render(<ClienteDetalleDialog cliente={empresa} editable={false} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Comercial Los Andes SAC" })).toBeTruthy();
    expect(screen.getByText("CL")).toBeTruthy();
    expect(screen.getAllByText("Empresa / organización").length).toBe(2);
    expect(screen.getAllByText(/99/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Editar cliente" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
  });

  it("muestra los valores predeterminados cuando el registro carece de identidad y contacto", async () => {
    const usuario = userEvent.setup();
    const incompleto: ClienteRegistrado = {
      ...cliente,
      tipoPersona: "JURIDICA",
      nombres: null,
      apellidoPaterno: null,
      apellidoMaterno: null,
      nombreComercial: null,
      razonSocial: null,
      contactoNombre: null,
      correo: null,
      telefono: null,
      direccion: null,
      direccionEntrega: null,
      observacion: null,
      documentos: [],
    };
    render(<ClienteDetalleDialog cliente={incompleto} editable onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "" })).toBeTruthy();
    expect(screen.getByText("CL")).toBeTruthy();
    expect(screen.getAllByText("DNI 12345678").length).toBe(2);
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(6);
    await usuario.click(screen.getByRole("button", { name: "Sí, editar cliente" }));
    for (const campo of ["Nombre comercial", "Persona de contacto", "Correo", "Teléfono", "Dirección fiscal", "Dirección de entrega", "Nota interna"]) {
      expect((screen.getByLabelText(campo) as HTMLInputElement).value).toBe("");
    }
  });
});
