import { screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ roots: [] as Array<{ unmount: () => void }> }));

vi.mock("react-dom/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-dom/client")>();
  return { ...original, createRoot: (...args: Parameters<typeof original.createRoot>) => {
    const root = original.createRoot(...args);
    mocks.roots.push(root);
    return root;
  } };
});
vi.mock("../pages/login-page/login-page", () => ({ LoginPage: () => <div data-testid="login-route">Pantalla de acceso</div> }));
vi.mock("../pages/inicio-page/inicio-page", () => ({ InicioPage: () => <div data-testid="inicio-route">Panel del negocio</div> }));
vi.mock("../components/ui/notificacion-flotante/notificacion-flotante", () => ({ AlertasProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

describe("arranque web y enrutamiento raíz", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    document.body.innerHTML = '<div id="root"></div>';
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
  });

  afterEach(() => {
    cleanup();
    mocks.roots.splice(0).forEach((root) => root.unmount());
    document.body.innerHTML = "";
  });

  it("redirige rutas principales y aliases, y actualiza el perfil responsive al cambiar tamaño", async () => {
    await import("./main");
    await screen.findByTestId("login-route");
    await waitFor(() => expect(window.location.pathname).toBe("/login"));
    expect(document.documentElement.dataset.responsiveProfile).toBe("mobile-portrait");

    window.history.pushState(null, "", "/ingresos/nuevo");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await screen.findByTestId("inicio-route");
    await waitFor(() => expect(window.location.pathname).toBe("/ingresos/nuevo/repuestos"));

    window.history.pushState(null, "", "/mototaxis/modelos");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => expect(window.location.pathname).toBe("/inventario/mototaxis"));

    window.history.pushState(null, "", "/ruta-inexistente");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => expect(window.location.pathname).toBe("/login"));

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 720 });
    window.dispatchEvent(new Event("resize"));
    expect(document.documentElement.dataset.responsiveProfile).toBe("laptop");
  });
});
