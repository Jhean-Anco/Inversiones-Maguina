import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VentaListado } from "../../services/ingresos.service";
import { VentaRow } from "./venta-row";

const mocks = vi.hoisted(() => ({ urlApi: vi.fn((ruta: string) => `https://api.test${ruta}`) }));
vi.mock("../../services/api-cliente", () => ({ urlApi: mocks.urlApi }));
vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ codigo }: { codigo: string }) => <button>Imprimir {codigo}</button> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick, href, disabled }: { etiqueta: string; onClick?: () => void; href?: string; disabled?: boolean }) => href ? <a href={href}>{etiqueta}</a> : <button disabled={disabled} onClick={onClick}>{etiqueta}</button> }));

const base: VentaListado = { id: "v1", codigoVenta: "V1", codigoComprobante: "B001-1", fecha: "2026-11-27", tipoComprobante: "BOLETA", clienteNombre: " Ana ", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO", condicionPago: "CONTADO", subtotal: "100", igv: "18", total: "118", estado: "EMITIDO", estadoProveedor: "ACEPTADO_SUNAT", estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: null, enlacePdf: null, enlaceXml: "/xml", enlaceCdr: "/cdr", mototaxis: [{ id: "m1", ingresoId: "v1", modeloId: "mod-1", garantiaModeloActiva: true, garantiaAplicada: null, descripcion: "Bajaj RE 4S", cantidad: "1" }] };

describe("venta-row", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solo ofrece aplicar garantía si el modelo vendido tiene garantía activa", () => {
    const sinGarantia = { ...base, mototaxis: base.mototaxis!.map((moto) => ({ ...moto, garantiaModeloActiva: false })) };
    const { rerender } = render(<table><tbody><VentaRow venta={sinGarantia} puedeEmitirNotas={false} puedeAnular={false} onConsultarEstado={vi.fn()} onEmitirNota={vi.fn()} onAnular={vi.fn()} onAplicarGarantia={vi.fn()} /></tbody></table>);
    expect(screen.queryByRole("button", { name: /Aplicar garantía/ })).toBeNull();
    rerender(<table><tbody><VentaRow venta={{ ...base, tipoComprobante: "NOTA_VENTA", estado: "REGISTRADO", estadoProveedor: "NO_APLICA" }} puedeEmitirNotas={false} puedeAnular={false} onConsultarEstado={vi.fn()} onEmitirNota={vi.fn()} onAnular={vi.fn()} onAplicarGarantia={vi.fn()} /></tbody></table>);
    expect(screen.getByRole("button", { name: /Aplicar garantía/ })).toBeTruthy();
  });

  it("expone acciones de nota, garantía, anulación, impresión y enlaces en comprobante aceptado", async () => {
    const user = userEvent.setup();
    const onEmitirNota = vi.fn(); const onAnular = vi.fn(); const onAplicarGarantia = vi.fn(); const onEditarNota = vi.fn(); const onConsultarEstado = vi.fn();
    const { container } = render(<table><tbody><VentaRow venta={base} puedeEmitirNotas puedeAnular onConsultarEstado={onConsultarEstado} onEmitirNota={onEmitirNota} onAnular={onAnular} onAplicarGarantia={onAplicarGarantia} onEditarNota={onEditarNota} /></tbody></table>);
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Bajaj RE 4S · 1 und")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimir B001-1" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Descargar XML de B001-1" }).getAttribute("href")).toBe("https://api.test/xml");
    expect(screen.getByRole("link", { name: "Ver constancia SUNAT de B001-1" }).getAttribute("href")).toBe("https://api.test/cdr");
    await user.click(screen.getByRole("button", { name: "Emitir nota de crédito para B001-1" }));
    await user.click(screen.getByRole("button", { name: "Emitir nota de débito para B001-1" }));
    await user.click(screen.getByRole("button", { name: "Aplicar garantía a la venta B001-1" }));
    await user.click(screen.getByRole("button", { name: "Anular B001-1" }));
    expect(onEmitirNota).toHaveBeenNthCalledWith(1, base, "NOTA_CREDITO");
    expect(onEmitirNota).toHaveBeenNthCalledWith(2, base, "NOTA_DEBITO");
    expect(onAplicarGarantia).toHaveBeenCalledWith(base);
    expect(onAnular).toHaveBeenCalledWith(expect.objectContaining({ ingresoId: "v1", pendiente: false, esNota: false }));
    expect(container.querySelector("tr")).toBeTruthy();
  });

  it("muestra consulta de estado en error fiscal y solicitudes pendientes de baja", async () => {
    const user = userEvent.setup(); const onConsultarEstado = vi.fn(); const onAnular = vi.fn();
    const rechazado = { ...base, estado: "ERROR_NUBEFACT", estadoProveedor: "ERROR_NUBEFACT", enlacePdf: null, enlaceXml: null, enlaceCdr: null, mototaxis: [{ id: "m1", ingresoId: "v1", modeloId: "mod-1", garantiaAplicada: null, descripcion: "Bajaj", cantidad: "1.25" }] };
    const { rerender } = render(<table><tbody><VentaRow venta={rechazado} puedeEmitirNotas={false} puedeAnular onConsultarEstado={onConsultarEstado} onEmitirNota={vi.fn()} onAnular={onAnular} /></tbody></table>);
    expect(screen.queryByRole("button", { name: "Imprimir B001-1" })).toBeNull();
    expect(screen.getByText(/1\.25/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Consultar estado SUNAT de B001-1" }));
    expect(onConsultarEstado).toHaveBeenCalledWith(rechazado);
    const pendiente = { ...base, estado: "ANULACION_PENDIENTE", estadoProveedor: "PENDIENTE_CONFIRMACION", enlaceXml: null, enlaceCdr: null };
    rerender(<table><tbody><VentaRow venta={pendiente} puedeEmitirNotas={false} puedeAnular onConsultarEstado={onConsultarEstado} onEmitirNota={vi.fn()} onAnular={onAnular} /></tbody></table>);
    await user.click(screen.getByRole("button", { name: "Consultar baja de B001-1" }));
    expect(onAnular).toHaveBeenCalledWith(expect.objectContaining({ pendiente: true, ingresoId: "v1" }));
  });

  it("permite editar y anular nota de venta interna y usa datos alternativos", async () => {
    const user = userEvent.setup(); const onEditarNota = vi.fn(); const onAnular = vi.fn();
    const nota: VentaListado = { ...base, tipoComprobante: "NOTA_VENTA", estado: "REGISTRADO", estadoProveedor: "NO_APLICA", clienteNombre: null, clienteNumeroDocumento: null, mototaxis: [{ id: "m2", ingresoId: "v1", modeloId: "mod-2", garantiaAplicada: null, descripcion: "Carga", cantidad: "inválida" }], enlaceXml: null, enlaceCdr: null };
    render(<table><tbody><VentaRow venta={nota} puedeEmitirNotas puedeAnular onConsultarEstado={vi.fn()} onEmitirNota={vi.fn()} onAnular={onAnular} onEditarNota={onEditarNota} /></tbody></table>);
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByText(/inválida/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimir B001-1" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar B001-1" }));
    await user.click(screen.getByRole("button", { name: "Anular B001-1" }));
    expect(onEditarNota).toHaveBeenCalledWith(nota);
    expect(onAnular).toHaveBeenCalledWith(expect.objectContaining({ interna: true, esNota: false }));
  });

  it("presenta una factura a crédito pendiente y conserva enlaces externos", () => {
    const factura: VentaListado = {
      ...base,
      tipoComprobante: "FACTURA",
      condicionPago: "CREDITO",
      estado: "EMISION_PENDIENTE",
      estadoProveedor: "EN_PROCESO",
      clienteNombre: "  ",
      clienteNumeroDocumento: null,
      mototaxis: [],
      enlacePdf: "https://docs.example/factura.pdf",
      enlaceXml: "https://docs.example/factura.xml",
      enlaceCdr: null,
    };
    render(<table><tbody><VentaRow venta={factura} puedeEmitirNotas={false} puedeAnular={false} onConsultarEstado={vi.fn()} onEmitirNota={vi.fn()} onAnular={vi.fn()} /></tbody></table>);
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByText("Factura")).toBeTruthy();
    expect(screen.getByText("Crédito")).toBeTruthy();
    expect(screen.getByText("Confirmando con SUNAT")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Descargar XML de B001-1" }).getAttribute("href")).toBe("https://docs.example/factura.xml");
    expect(mocks.urlApi).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /garantía/ })).toBeNull();
  });
});
