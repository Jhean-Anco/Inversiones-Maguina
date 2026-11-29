import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icono } from "./erp-icon";

describe("Icono del aside", () => {
  it("usa el icono de inicio ante una clave desconocida", () => {
    const { container } = render(<Icono nombre="desconocido" />);
    expect(container.querySelector("svg > rect[x='3'][y='3']")).toBeTruthy();
    expect(container.querySelectorAll("svg > rect")).toHaveLength(4);
  });
});
