import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DesgloseImportes } from "./desglose-importes";

describe("DesgloseImportes", () => {
  it("muestra guiones cuando no recibe subtotal ni IGV y conserva el total", () => {
    const { container } = render(<DesgloseImportes total={123.45} />);
    const detalle = container.querySelector<HTMLElement>("dl[aria-label]")!;
    const importes = within(detalle).getAllByRole("definition");
    expect(importes[0].textContent).toContain("—");
    expect(importes[1].textContent).toContain("—");
    expect(importes[2].textContent).toContain("123.45");
    expect(screen.getByText("IGV")).toBeTruthy();
  });

  it("formatea valores numéricos y textuales, tasa IGV y jerarquía del total destacado", () => {
    const { container } = render(<DesgloseImportes subtotal="100" igv={18} total="118" tasaIgv={18} destacado />);
    const detalle = container.querySelector<HTMLElement>("dl[aria-label]")!;
    const importes = within(detalle).getAllByRole("definition");
    expect(importes[0].textContent).toContain("100.00");
    expect(importes[1].textContent).toContain("18.00");
    expect(importes[2].textContent).toContain("118.00");
    expect(screen.getByText("IGV (18%)")).toBeTruthy();
    expect(container.querySelector("dl")?.className).toContain("text-xs");
    expect(importes[2].className).toContain("text-[clamp(14px,1.3vw,20px)]");
  });
});
