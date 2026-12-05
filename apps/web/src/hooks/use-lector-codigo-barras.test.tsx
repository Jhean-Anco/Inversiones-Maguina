import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { articuloEscaneado, useEscanerArticulos, useLectorCodigoBarras } from "./use-lector-codigo-barras";

function Formulario({ alLeer, alEnviar }: { alLeer: (codigo: string) => void; alEnviar: () => void }) {
  useLectorCodigoBarras(alLeer);
  return <form onSubmit={(evento) => { evento.preventDefault(); alEnviar(); }}><input aria-label="campo" /></form>;
}

const escanear = (campo: HTMLElement, codigo: string) => {
  for (const tecla of codigo) fireEvent.keyDown(campo, { key: tecla });
  return fireEvent.keyDown(campo, { key: "Enter" });
};

describe("useLectorCodigoBarras", () => {
  it("entrega cada lectura y bloquea el Enter del escáner en lecturas consecutivas", () => {
    const alLeer = vi.fn();
    const { getByLabelText } = render(<Formulario alLeer={alLeer} alEnviar={vi.fn()} />);
    const campo = getByLabelText("campo");
    for (const codigo of ["7750001000011", "7750001000028", "7750001000035", "7750001000042"]) {
      expect(escanear(campo, codigo)).toBe(false);
    }
    expect(alLeer.mock.calls.map(([codigo]) => codigo)).toEqual(["7750001000011", "7750001000028", "7750001000035", "7750001000042"]);
  });

  it("no intercepta un Enter sin lectura previa", () => {
    const alLeer = vi.fn();
    const { getByLabelText } = render(<Formulario alLeer={alLeer} alEnviar={vi.fn()} />);
    expect(fireEvent.keyDown(getByLabelText("campo"), { key: "Enter" })).toBe(true);
    expect(alLeer).not.toHaveBeenCalled();
  });
});

describe("useEscanerArticulos", () => {
  it("agrega directo en lecturas repetidas consultando una sola vez y avisa si no encuentra", async () => {
    const buscar = vi.fn(async (codigo: string) => codigo === "7750001000011" ? [{ codigo: "R-1" }] : []);
    const alEncontrar = vi.fn();
    const alError = vi.fn();
    renderHook(() => useEscanerArticulos({ buscar, codigoDe: (item) => item.codigo, alEncontrar, alError }));
    await act(async () => {
      for (let vez = 0; vez < 3; vez += 1) escanear(document.body, "7750001000011");
      escanear(document.body, "0000000000000");
      await new Promise((resolver) => setTimeout(resolver, 0));
    });
    expect(alEncontrar).toHaveBeenCalledTimes(3);
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(alError).toHaveBeenCalledWith("No se encontró ningún artículo con el código 0000000000000.");
  });

  it("prefiere la coincidencia exacta de código entre varios resultados", () => {
    expect(articuloEscaneado([{ codigo: "A-10" }, { codigo: "a-1" }], "A-1", (item) => item.codigo)).toEqual({ codigo: "a-1" });
    expect(articuloEscaneado([{ codigo: "X" }, { codigo: "Y" }], "Z", (item) => item.codigo)).toBeNull();
  });
});
