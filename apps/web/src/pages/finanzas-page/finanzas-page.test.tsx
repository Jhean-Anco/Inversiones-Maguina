import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../../services/api-cliente";
import { FinanzasPage } from "./finanzas-page";

const mocks = vi.hoisted(() => ({ navegar: vi.fn(), error: vi.fn() }));

vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => mocks.navegar };
});

vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../components/ui/notificacion-flotante/notificacion-flotante")>();
  return { ...original, useAlertas: () => ({ ...original.useAlertas, error: mocks.error }) };
});

vi.mock("./cuentas-financieras", () => ({
  CuentasFinancieras: ({ puedeAdministrar, manejarError }: { puedeAdministrar: boolean; manejarError: (error: unknown) => void }) => <div>
    <span>{puedeAdministrar ? "administrador" : "consulta"}</span>
    <button type="button" onClick={() => manejarError(new Error("Fallo de API"))}>Error con mensaje</button>
    <button type="button" onClick={() => manejarError("fallo desconocido")}>Error genérico</button>
    <button type="button" onClick={() => manejarError(new ErrorApi("Sesión vencida", 401))}>Sesión vencida</button>
    <button type="button" onClick={() => manejarError(new ErrorApi("Sin permisos", 403))}>Sin permisos</button>
  </div>,
}));

describe("FinanzasPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("propaga el permiso de administración y comunica errores con su mensaje", () => {
    render(<FinanzasPage puedeAdministrar={false} />);
    expect(screen.getByText("consulta")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Error con mensaje" }));
    expect(mocks.error).toHaveBeenCalledWith("Fallo de API");
  });

  it("usa un mensaje de respaldo para errores desconocidos y redirige ante una sesión vencida", () => {
    render(<FinanzasPage puedeAdministrar />);
    expect(screen.getByText("administrador")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Error genérico" }));
    expect(mocks.error).toHaveBeenCalledWith("No se pudo completar la solicitud.");
    fireEvent.click(screen.getByRole("button", { name: "Sesión vencida" }));
    expect(mocks.navegar).toHaveBeenCalledWith("/login", { replace: true });
    fireEvent.click(screen.getByRole("button", { name: "Sin permisos" }));
    expect(mocks.error).toHaveBeenCalledWith("Sin permisos");
  });
});
