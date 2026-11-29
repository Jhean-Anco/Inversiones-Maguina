import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BotonAccion, EnlaceAccion, clasesBotonAccion } from "./boton-accion";

describe("acciones icono", () => {
  it("renderiza boton y enlace accesibles con sus props", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<BotonAccion etiqueta="Editar" icono={<span>lapiz</span>} onClick={onClick} />);
    const boton = screen.getByRole("button", { name: "Editar" });
    expect(boton.getAttribute("type")).toBe("button");
    expect(boton.textContent).toBe("lapiz");
    await boton.click();
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<BotonAccion etiqueta="Enviar" icono={<span>correo</span>} href="mailto:ana@example.com" target="_blank" />);
    expect(screen.getByRole("link", { name: "Enviar" }).getAttribute("href")).toBe("mailto:ana@example.com");
    expect(screen.getByRole("link", { name: "Enviar" }).getAttribute("target")).toBe("_blank");

    rerender(<EnlaceAccion etiqueta="Ver" icono={<span>ojo</span>} href="/clientes" className="custom" />);
    expect(screen.getByRole("link", { name: "Ver" }).className).toContain("custom");
  });

  it("incluye las variantes publicas de tono y dimension", () => {
    const tonos = ["principal", "neutral", "informativa", "positiva", "advertencia", "peligro"] as const;
    const dimensiones = ["compacta", "normal", "amplia"] as const;
    for (const tono of tonos) for (const dimension of dimensiones) {
      expect(clasesBotonAccion(tono, dimension)).toContain("erp-icon-action");
    }
  });
});
