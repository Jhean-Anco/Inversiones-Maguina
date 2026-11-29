import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertasProvider,
  NotificacionFlotante,
  NotificacionesGlobales,
  useAlertas,
} from "./notificacion-flotante";

function Emisor({ alMontar = false }: { alMontar?: boolean }) {
  const alertas = useAlertas();
  useEffect(() => {
    if (alMontar) {
      alertas.exito("Listo");
      alertas.error("Falló");
      alertas.advertencia("Revisar");
      alertas.informacion("Dato");
    }
  }, [alertas, alMontar]);
  return <>
    <button onClick={() => alertas.mostrar({ tipo: "informacion", mensaje: "Aviso" })}>Publicar</button>
    <NotificacionesGlobales />
  </>;
}

const renderConProvider = (ui: React.ReactNode) => render(<AlertasProvider>{ui}</AlertasProvider>);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("notificaciones flotantes globales", () => {
  it("exige el provider para ambos hooks", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<NotificacionesGlobales />)).toThrow("NotificacionesGlobales debe usarse dentro de AlertasProvider.");
    expect(() => render(<NotificacionFlotante mensaje="Aviso" />)).toThrow("useAlertas debe usarse dentro de AlertasProvider.");
    error.mockRestore();
  });

  it("publica accesos rapidos con tipos, titulos y niveles ARIA", () => {
    renderConProvider(<Emisor alMontar />);
    expect(screen.getByText("Falló").closest("[role=alert]")?.getAttribute("aria-live")).toBe("assertive");
    expect(screen.getByText("Revisar").closest("[role=alert]")?.getAttribute("aria-live")).toBe("assertive");
    expect(screen.getByText("Dato").closest("[role=status]")?.getAttribute("aria-live")).toBe("polite");
    expect(screen.getByText("Listo").closest("[role=status]")?.textContent).toContain("Operación completada");
    expect(screen.getByRole("region", { name: "Notificaciones del sistema" })).toBeTruthy();
  });

  it("mantiene como maximo cuatro avisos visibles", () => {
    renderConProvider(<Emisor alMontar />);
    expect(screen.getAllByRole("status").length + screen.getAllByRole("alert").length).toBeLessThanOrEqual(4);
  });

  it("cierra con animacion, retira el aviso y ejecuta alCerrar una sola vez", () => {
    vi.useFakeTimers();
    const alCerrar = vi.fn();
    function Cierre() {
      const { mostrar } = useAlertas();
      useEffect(() => { mostrar({ tipo: "error", mensaje: "Error temporal", duracionMs: 1000, alCerrar }); }, [mostrar]);
      return <NotificacionesGlobales />;
    }
    renderConProvider(<Cierre />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar notificación" }));
    expect(screen.getByRole("alert").getAttribute("class")).toContain("animate-[notification-exit_.22s_ease-in_both]");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar notificación" }));
    act(() => { vi.advanceTimersByTime(220); });
    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Error temporal")).toBeNull();
  });

  it("ejecuta acciones, respeta duracion positiva y usa el titulo personalizado", () => {
    const ejecutar = vi.fn();
    function EmisorAccion() {
      const { mostrar } = useAlertas();
      useEffect(() => { mostrar({ tipo: "informacion", mensaje: "Con accion", titulo: "Personal", duracionMs: 2500, accion: { etiqueta: "Reintentar", ejecutar } }); }, [mostrar]);
      return <NotificacionesGlobales />;
    }
    renderConProvider(<EmisorAccion />);
    expect(screen.getByText("Personal")).toBeTruthy();
    expect(screen.getByLabelText("Notificaciones del sistema").querySelector("span[style*='2500ms']")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(ejecutar).toHaveBeenCalledTimes(1);
  });

  it("posiciona con el ancla, observa cambios y desconecta al desmontar", () => {
    const observe = vi.fn(); const disconnect = vi.fn();
    const resizeObserver = vi.fn(function (this: ResizeObserver) { Object.assign(this, { observe, disconnect }); });
    vi.stubGlobal("ResizeObserver", resizeObserver);
    const ancla = document.createElement("button");
    ancla.getBoundingClientRect = () => ({ top: 2, left: 100, right: 200, bottom: 4, width: 100, height: 2, x: 100, y: 2, toJSON: () => ({}) });
    const ref = { current: ancla };
    function EmisorAnclado() {
      const alertas = useAlertas();
      return <><button onClick={() => alertas.mostrar({ tipo: "informacion", mensaje: "Aviso" })}>Publicar</button><NotificacionesGlobales anclaRef={ref} /></>;
    }
    const vista = renderConProvider(<EmisorAnclado />);
    fireEvent.click(screen.getByText("Publicar"));
    const region = screen.getByRole("region");
    expect((region as HTMLElement).style.top).toBe("14px");
    expect((region as HTMLElement).style.right).toBe("824px");
    fireEvent(window, new Event("resize"));
    fireEvent(window, new Event("scroll"));
    expect(observe).toHaveBeenCalledWith(ancla);
    vista.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("adapta el emisor compatible, deduplica, limpia mensajes vacios y sigue callbacks actuales", async () => {
    const primera = vi.fn(); const actual = vi.fn(); const alCerrar = vi.fn();
    const vista = renderConProvider(<><NotificacionFlotante tipo="error" mensaje=" Error " accion={{ etiqueta: "Ir", ejecutar: primera }} onCerrar={alCerrar} /><NotificacionesGlobales /></>);
    expect(screen.getByText("Error")).toBeTruthy();
    vista.rerender(<AlertasProvider><NotificacionFlotante tipo="error" mensaje=" Error " accion={{ etiqueta: "Ir", ejecutar: actual }} onCerrar={alCerrar} /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getAllByText("Error")).toHaveLength(1);
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(actual).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(220); });
    expect(screen.queryByText("Error")).toBeNull();
    vista.rerender(<AlertasProvider><NotificacionFlotante tipo="error" mensaje="  " /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("ignora mensajes vacios y emite una nueva alerta al cambiar el mensaje", () => {
    const vista = renderConProvider(<><NotificacionFlotante mensaje="   " /><NotificacionesGlobales /></>);
    expect(screen.queryByRole("region")).toBeNull();
    vista.rerender(<AlertasProvider><NotificacionFlotante tipo="advertencia" mensaje="Nuevo" /><NotificacionesGlobales /></AlertasProvider>);
    expect(screen.getByText("Nuevo")).toBeTruthy();
  });

  it("evita duplicar una publicación cuando StrictMode repite el efecto de montaje", () => {
    renderConProvider(<StrictMode><NotificacionFlotante mensaje="Solo una vez" /><NotificacionesGlobales /></StrictMode>);
    expect(screen.getAllByText("Solo una vez")).toHaveLength(1);
  });
});
