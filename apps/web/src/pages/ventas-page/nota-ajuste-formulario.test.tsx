import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FuenteNota, NotaRelacionada, VentaListado } from "../../services/ingresos.service";
import { NotaAjusteFormulario } from "./nota-ajuste-formulario";

vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ NotificacionFlotante: ({ mensaje, accion }: { mensaje?: string; accion?: { etiqueta: string; ejecutar: () => void } }) => <div>{mensaje}{accion && <button onClick={accion.ejecutar}>{accion.etiqueta}</button>}</div> }));
vi.mock("../../components/ui/boton-accion", () => ({ BotonAccion: ({ etiqueta, onClick }: { etiqueta: string; onClick?: () => void }) => <button onClick={onClick}>{etiqueta}</button> }));
vi.mock("../../components/impresion/menu-impresion", () => ({ MenuImpresion: ({ codigo }: { codigo: string }) => <button>Imprimir {codigo}</button> }));
vi.mock("../../components/finanzas/selector-cuenta-financiera/selector-cuenta-financiera", () => ({ SelectorCuentaFinanciera: ({ onChange, etiqueta }: { onChange: (id: string, medio: string) => void; etiqueta: string }) => <button onClick={() => onChange("caja-1", "EFECTIVO")}>{etiqueta}</button> }));
vi.mock("../../components/ui/confirmar-descarte-formulario", () => ({ ConfirmarDescarteFormulario: ({ onDescartar, onSeguirEditando }: { onDescartar: () => void; onSeguirEditando: () => void }) => <div role="dialog"><button onClick={onDescartar}>Descartar y volver al listado</button><button onClick={onSeguirEditando}>Seguir editando</button></div> }));
vi.mock("./documento-enlaces", () => ({ DocumentoEnlaces: ({ codigo }: { codigo: string }) => <span>Enlaces {codigo}</span> }));

const venta: VentaListado = { id: "i1", codigoVenta: "v1", codigoComprobante: "B001-1", fecha: "2026-11-27", tipoComprobante: "BOLETA", clienteNombre: "Ana", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO", condicionPago: "CONTADO", subtotal: "100", igv: "18", total: "118", estado: "EMITIDO", estadoProveedor: "ACEPTADO_SUNAT", estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: null, enlacePdf: null, enlaceXml: null, enlaceCdr: null };
const fuente: FuenteNota = { id: "i1", codigo: "B001-1", tipoComprobante: "BOLETA", fecha: "2026-11-27", clienteNombre: " Ana ", clienteNumeroDocumento: "12345678", total: "118", moneda: "PEN", lineas: [{ id: "l1", tipo: "PRODUCTO", codigo: "F1", descripcion: "Filtro", cantidad: "2", unidad: "und", precioUnitario: "59", subtotal: "100", igv: "18", total: "118", afectacionIgv: "GRAVADO", saldoParaCredito: "50", creditoAplicado: "68" }, { id: "l2", tipo: "PRODUCTO", codigo: null, descripcion: "Sin saldo", cantidad: "1", unidad: "und", precioUnitario: "1", subtotal: "1", igv: "0", total: "1", afectacionIgv: "EXONERADO", saldoParaCredito: "0", creditoAplicado: "1" }] };
const nota: NotaRelacionada = { id: "n1", codigoComprobante: "FC01-1", tipoComprobante: "NOTA_CREDITO", codigoMotivo: 1, fecha: "2026-11-27", estado: "EMITIDO", estadoAnulacion: null, motivo: "Devolución", motivoAnulacion: null, total: "10", enlacePdf: null, enlaceXml: null, enlaceCdr: null };
const props = (overrides: Partial<React.ComponentProps<typeof NotaAjusteFormulario>> = {}) => ({ venta, fuente, notas: [nota], tipo: "NOTA_CREDITO" as const, ajustes: {}, motivo: "DESCUENTO" as const, devoluciones: {}, onMotivo: vi.fn(), onCantidadDevuelta: vi.fn(), totalAjuste: 0, cargando: false, error: "", guardando: false, emitida: "", onRecargar: vi.fn(), observacion: "", cuentaFinancieraId: "", medioPago: "", puedeAnular: true, onCancelar: vi.fn(), onAmount: vi.fn(), onAccount: vi.fn(), onObservation: vi.fn(), onSubmit: vi.fn((e: React.FormEvent) => e.preventDefault()), onAnular: vi.fn(), onCerrarError: vi.fn(), ...overrides });

describe("formulario de nota de ajuste", () => {
  it("presenta origen, disponibilidad, notas relacionadas y permite editar campos", async () => {
    const user = userEvent.setup(); const p = props();
    render(<NotaAjusteFormulario {...p} />);
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getAllByText("FC01-1", { exact: false }).length).toBeGreaterThan(1);
    const descuento = screen.getByRole("spinbutton", { name: /Descuento para Filtro/ });
    expect((screen.getByRole("spinbutton", { name: /Descuento para Sin saldo/ }) as HTMLInputElement).disabled).toBe(true);
    await user.type(descuento, "12.50");
    expect(p.onAmount).toHaveBeenCalledWith("l1", "1");
    await user.type(screen.getByLabelText(/Motivo de la nota/), "Defecto");
    expect(p.onObservation).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cuenta desde donde se devuelve" }));
    expect(p.onAccount).toHaveBeenCalledWith("caja-1", "EFECTIVO");
    await user.click(screen.getByRole("button", { name: "Anular FC01-1" }));
    expect(p.onAnular).toHaveBeenCalledWith(expect.objectContaining({ documentoId: "n1", esNota: true, pendiente: false }));
    render(<NotaAjusteFormulario {...props({ fuente: { ...fuente, lineas: [{ ...fuente.lineas[0]!, saldoParaCredito: "0" }] } })} />);
    expect(screen.getByText("No queda saldo disponible para aplicar otro descuento a este comprobante.")).toBeTruthy();
  });

  it("recarga errores, muestra carga, nota emitida y habilita regreso al listado", async () => {
    const user = userEvent.setup(); const p = props({ fuente: null, cargando: false, error: "No disponible", emitida: "FC01-2" });
    render(<NotaAjusteFormulario {...p} />);
    expect(screen.getByText("No disponible")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Recargar comprobante" }));
    expect(p.onRecargar).toHaveBeenCalled();
    expect(screen.getByText(/Se emitió la nota de crédito FC01-2/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(p.onCancelar).toHaveBeenCalled();
  });

  it("cambia a débito, limita motivo y confirma el descarte de cambios", async () => {
    const user = userEvent.setup(); const p = props({ tipo: "NOTA_DEBITO", ajustes: { l1: "5" }, totalAjuste: 5, cuentaFinancieraId: "caja", observacion: "Cambio" });
    render(<NotaAjusteFormulario {...p} />);
    expect(screen.getByText(/Nota de débito · aumenta el comprobante/)).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "AUMENTO" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Seguir editando" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Descartar y volver al listado" }));
    expect(p.onCancelar).toHaveBeenCalled();
  });

  it("bloquea descuentos inválidos y cubre estados vacíos de líneas", () => {
    const p = props({ ajustes: { l1: "99.999" }, fuente: { ...fuente, lineas: [fuente.lineas[0]!] } });
    const { rerender } = render(<NotaAjusteFormulario {...p} />);
    expect((screen.getByRole("button", { name: /Imprimir nota de crédito/ }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<NotaAjusteFormulario {...props({ fuente: { ...fuente, lineas: [] }, notas: [], cargando: false })} />);
    expect(screen.getByText("El comprobante no tiene líneas para ajustar")).toBeTruthy();
    expect(screen.getByText("Aún no hay notas vinculadas a este comprobante.")).toBeTruthy();
    rerender(<NotaAjusteFormulario {...props({ fuente: null, cargando: true, notas: [] })} />);
    expect(screen.getByText(/Cargando el comprobante/)).toBeTruthy();
  });

  it("manda el evento submit al manejador y deshabilita controles al guardar", () => {
    const p = props({ ajustes: { l1: "5" }, totalAjuste: 5, cuentaFinancieraId: "caja", guardando: true });
    render(<NotaAjusteFormulario {...p} />);
    fireEvent.submit(screen.getByRole("button", { name: /Emitiendo/ }).closest("form")!);
    expect(p.onSubmit).toHaveBeenCalled();
    expect((screen.getByLabelText(/Descuento para Filtro/) as HTMLInputElement).disabled).toBe(true);
  });

  it("cubre estados de anulaciÃ³n y etiquetas de datos de origen alternativos", () => {
    const notas = [
      { ...nota, id: "n-pendiente", codigoComprobante: "FC01-2", estado: "ANULACION_PENDIENTE", estadoAnulacion: "PENDIENTE", motivoAnulacion: "En proceso" },
      { ...nota, id: "n-anulada", codigoComprobante: "FC01-3", estado: "RECHAZADO", estadoAnulacion: "ANULADO", motivoAnulacion: "Duplicada" },
      { ...nota, id: "n-rechazada", codigoComprobante: "FC01-4", estado: "EMITIDO", estadoAnulacion: "RECHAZADO", motivoAnulacion: "No procede" },
      { ...nota, id: "n-error", codigoComprobante: "FC01-5", estado: "ERROR_EMISION", estadoAnulacion: null, motivoAnulacion: null },
    ] as NotaRelacionada[];
    render(<NotaAjusteFormulario {...props({
      venta: { ...venta, tipoComprobante: "FACTURA", clienteNombre: "   ", clienteNumeroDocumento: "" },
      fuente: { ...fuente, clienteNombre: "  ", clienteNumeroDocumento: "", lineas: [fuente.lineas[0]!] },
      notas,
    })} />);

    expect(screen.getByText("FACTURA DE ORIGEN")).toBeTruthy();
    expect(screen.getByText("Clientes varios")).toBeTruthy();
    expect(screen.getByText(/Sin n/)).toBeTruthy();
    expect(screen.getByText("Baja pendiente")).toBeTruthy();
    expect(screen.getByText("Anulada")).toBeTruthy();
    expect(screen.getByText("Baja rechazada")).toBeTruthy();
    expect(screen.getByText("Motivo de baja: Duplicada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Imprimir FC01-5" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anular FC01-3" })).toBeNull();
  });

  it("cancela sin cambios y bloquea cancelaciÃ³n durante el guardado", async () => {
    const user = userEvent.setup();
    const p = props({ fuente: { ...fuente, lineas: [fuente.lineas[0]!] }, notas: [] });
    const { rerender } = render(<NotaAjusteFormulario {...p} />);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(p.onCancelar).toHaveBeenCalledOnce();

    rerender(<NotaAjusteFormulario {...props({ guardando: true, fuente: { ...fuente, lineas: [fuente.lineas[0]!] }, notas: [] })} />);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("en devolución pide la cantidad devuelta y no permite pasar lo vendido", async () => {
    const onMotivo = vi.fn();
    const { rerender } = render(<NotaAjusteFormulario {...props({ onMotivo })} />);
    await userEvent.click(screen.getByRole("radio", { name: /Devolución por ítem/ }));
    expect(onMotivo).toHaveBeenCalledWith("DEVOLUCION");

    const onCantidadDevuelta = vi.fn();
    const base = { motivo: "DEVOLUCION" as const, ajustes: { l1: "20" }, cuentaFinancieraId: "caja-1", onCantidadDevuelta };
    rerender(<NotaAjusteFormulario {...props({ ...base, devoluciones: { l1: "3" } })} />);
    const cantidad = screen.getByRole("textbox", { name: "Cantidad devuelta de Filtro" });
    expect(cantidad.getAttribute("placeholder")).toBe("Máx. 2");
    expect((screen.getByRole("button", { name: /Imprimir nota de crédito/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(cantidad, { target: { value: "1.5" } });
    expect(onCantidadDevuelta).toHaveBeenCalledWith("l1", "1.5");

    rerender(<NotaAjusteFormulario {...props({ ...base, devoluciones: { l1: "1.5" } })} />);
    expect((screen.getByRole("button", { name: /Imprimir nota de crédito/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});
