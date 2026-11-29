import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "./login-page";

const mocks = vi.hoisted(() => ({
  aviso: "", cargando: false, accesoConfirmado: false,
  setAviso: vi.fn(), iniciar: vi.fn(), informacion: vi.fn(),
}));

vi.mock("../../hooks/use-inicio-sesion", () => ({ useInicioSesion: () => ({ aviso: mocks.aviso, setAviso: mocks.setAviso, cargando: mocks.cargando, accesoConfirmado: mocks.accesoConfirmado, iniciar: mocks.iniciar }) }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({
  useAlertas: () => ({ informacion: mocks.informacion }),
  NotificacionesGlobales: () => null,
  NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <div role="alert">{mensaje}<button onClick={onCerrar}>Cerrar aviso</button></div>,
}));

describe("LoginPage", () => {
  beforeEach(() => { mocks.aviso = ""; mocks.cargando = false; mocks.accesoConfirmado = false; vi.clearAllMocks(); });

  it("envía usuario, clave y preferencia de sesión, alternando la visibilidad de la clave", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    const usuario = screen.getByLabelText(/Usuario o correo/);
    const clave = screen.getByLabelText(/^Contrase/);
    await user.type(usuario, "ana@example.com");
    await user.type(clave, "secreto-123");
    await user.click(screen.getByRole("checkbox", { name: /Recordar mi usuario/ }));
    expect((clave as HTMLInputElement).type).toBe("password");
    await user.click(screen.getByRole("button", { name: /Mostrar contrase/ }));
    expect((screen.getByLabelText(/^Contrase/) as HTMLInputElement).type).toBe("text");
    await user.click(screen.getByRole("button", { name: /Ocultar contrase/ }));
    expect((screen.getByLabelText(/^Contrase/) as HTMLInputElement).type).toBe("password");
    fireEvent.submit((usuario as HTMLInputElement).form!);
    expect(mocks.iniciar).toHaveBeenCalledWith({ usuario: "ana@example.com", contrasena: "secreto-123", recordar: true });
  });

  it("informa el proceso de recuperación y permite cerrar una notificación", async () => {
    const user = userEvent.setup();
    mocks.aviso = "Credenciales no válidas";
    render(<LoginPage />);
    await user.click(screen.getByRole("button", { name: /Olvidaste tu contrase/ }));
    expect(mocks.informacion).toHaveBeenCalledWith(expect.stringContaining("administrador"));
    expect(screen.getByRole("alert").textContent).toContain("Credenciales no válidas");
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(mocks.setAviso).toHaveBeenCalledWith("");
  });

  it("bloquea el envío mientras inicia sesión y muestra la confirmación de acceso", () => {
    mocks.cargando = true;
    mocks.accesoConfirmado = true;
    render(<LoginPage />);
    expect((screen.getByRole("button", { name: /Ingresando/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Validando datos");
  });
});
