import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_RECIENTES_CATALOGO, useCatalogoRecientes } from "./use-catalogo-recientes";

const clave = "magina:catalogo:recientes:v1:repuestos";

describe("useCatalogoRecientes", () => {
  beforeEach(() => localStorage.clear());

  it("filtra entradas inválidas, conserva recientes distintos y limita el historial", () => {
    localStorage.setItem(clave, JSON.stringify([
      { id: "1", nombre: "Uno", codigo: "U1", detalle: "Unidad" },
      { id: 2, nombre: "Inválido", codigo: "I" },
      { id: "2", nombre: "Dos", codigo: "D2", detalle: 4 },
      "dato primitivo",
    ]));
    const { result } = renderHook(() => useCatalogoRecientes("repuestos"));
    expect(result.current.recientes).toEqual([{ id: "1", nombre: "Uno", codigo: "U1", detalle: "Unidad" }]);

    for (let indice = 0; indice < MAX_RECIENTES_CATALOGO + 2; indice++) {
      act(() => result.current.registrar({ id: `id-${indice}`, nombre: `Artículo ${indice}`, codigo: `COD-${indice}` }));
    }
    expect(result.current.recientes).toHaveLength(MAX_RECIENTES_CATALOGO);
    expect(result.current.recientes[0].id).toBe(`id-${MAX_RECIENTES_CATALOGO + 1}`);
    expect(JSON.parse(localStorage.getItem(clave) ?? "[]")).toEqual(result.current.recientes);
    act(() => result.current.registrar({ id: "id-5", nombre: "Actualizado", codigo: "COD-5" }));
    expect(result.current.recientes.filter((item) => item.id === "id-5")).toHaveLength(1);
    expect(result.current.recientes[0].nombre).toBe("Actualizado");
  });

  it("migra búsquedas antiguas con y sin presentación y tolera JSON dañado o no iterable", () => {
    localStorage.setItem("legacy", JSON.stringify([
      { presentacionId: "p1", nombre: "Filtro", codigo: "FIL-1", presentacion: "Unidad" },
      { presentacionId: "p2", nombre: "Aceite", codigo: "ACE-2" },
      { presentacionId: 3, nombre: "No válido", codigo: "X" },
      null,
    ]));
    const { result } = renderHook(() => useCatalogoRecientes("repuestos", "legacy"));
    expect(result.current.recientes).toEqual([
      { id: "p1", nombre: "Filtro", codigo: "FIL-1", detalle: "Unidad" },
      { id: "p2", nombre: "Aceite", codigo: "ACE-2", detalle: undefined },
    ]);
    expect(JSON.parse(localStorage.getItem(clave) ?? "[]")).toEqual(result.current.recientes);

    localStorage.setItem("legacy-preexistente", JSON.stringify([{ presentacionId: "viejo", nombre: "No migrar", codigo: "V" }]));
    localStorage.setItem(clave, JSON.stringify([{ id: "actual", nombre: "Actual", codigo: "A" }]));
    const existentes = renderHook(() => useCatalogoRecientes("repuestos", "legacy-preexistente"));
    expect(existentes.result.current.recientes).toEqual([{ id: "actual", nombre: "Actual", codigo: "A" }]);
    expect(localStorage.getItem("legacy-preexistente")).not.toBeNull();

    localStorage.setItem(clave, JSON.stringify({ value: 1 }));
    expect(renderHook(() => useCatalogoRecientes("repuestos")).result.current.recientes).toEqual([]);

    localStorage.setItem("malformed", "{");
    expect(renderHook(() => useCatalogoRecientes("mototaxis-venta", "malformed")).result.current.recientes).toEqual([]);
    expect(renderHook(() => useCatalogoRecientes("mototaxis-venta", "missing-migration-key")).result.current.recientes).toEqual([]);
    localStorage.setItem("not-array", JSON.stringify({ value: 1 }));
    expect(renderHook(() => useCatalogoRecientes("mototaxis-modelos", "not-array")).result.current.recientes).toEqual([]);
  });

  it("recupera errores de lectura y escritura de almacenamiento sin interrumpir la selección", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    const { result } = renderHook(() => useCatalogoRecientes("repuestos"));
    expect(result.current.recientes).toEqual([]);
    getItem.mockRestore();

    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
    act(() => result.current.registrar({ id: "p1", nombre: "Filtro", codigo: "FIL-1" }));
    expect(result.current.recientes).toEqual([{ id: "p1", nombre: "Filtro", codigo: "FIL-1" }]);
    setItem.mockRestore();
  });
});
