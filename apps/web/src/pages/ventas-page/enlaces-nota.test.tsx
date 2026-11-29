import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { VentaListado } from "../../services/ingresos.service";
import { DialogoInicioNota } from "./dialogo-inicio-nota";
import { DocumentoEnlaces } from "./documento-enlaces";

const venta: VentaListado = {
  id: "venta-1", codigoVenta: "V-1", codigoComprobante: "B001-1", fecha: "2026-11-27", tipoComprobante: "BOLETA",
  clienteNombre: "Ana", clienteNumeroDocumento: "12345678", medioPago: "EFECTIVO", condicionPago: "CONTADO",
  subtotal: "10", igv: "1.8", total: "11.8", estado: "EMITIDO", estadoProveedor: "ACEPTADO",
  estadoAnulacion: null, motivoAnulacion: null, detalleProveedor: null, enlacePdf: null, enlaceXml: null, enlaceCdr: null,
};

describe("enlaces y creación de notas", () => {
  it("confirma notas de crédito y débito con el documento origen correcto", () => {
    const onCancelar = vi.fn(); const onContinuar = vi.fn();
    const { rerender } = render(<DialogoInicioNota venta={venta} tipo="NOTA_CREDITO" onCancelar={onCancelar} onContinuar={onContinuar} />);
    expect(screen.getByText(/Boleta de origen/)).toBeTruthy();
    expect(screen.getByText(/reducir el precio/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir formulario" }));
    expect(onContinuar).toHaveBeenCalledOnce();
    rerender(<DialogoInicioNota venta={{ ...venta, tipoComprobante: "FACTURA" }} tipo="NOTA_DEBITO" onCancelar={onCancelar} onContinuar={onContinuar} />);
    expect(screen.getByText(/Factura de origen/)).toBeTruthy();
    expect(screen.getByText(/aumentar el precio/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancelar).toHaveBeenCalledOnce();
  });

  it("muestra enlaces a PDF, XML, CDR y WhatsApp con sus distintas opciones", () => {
    const { rerender } = render(<DocumentoEnlaces pdf="https://docs.test/1.pdf" xml="https://docs.test/1.xml" cdr="https://docs.test/1.zip" codigo="B001-1" />);
    expect(screen.getByRole("link", { name: "Abrir o imprimir documento B001-1" }).getAttribute("href")).toBe("https://docs.test/1.pdf");
    expect(screen.getByRole("link", { name: "Descargar XML B001-1" }).getAttribute("href")).toBe("https://docs.test/1.xml");
    expect(screen.getByRole("link", { name: "Ver constancia de recepción SUNAT B001-1" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Compartir B001-1 por WhatsApp" })).toBeTruthy();
    rerender(<DocumentoEnlaces pdf="/api/ventas/1.pdf" xml={null} cdr={null} codigo="F001-2" whatsapp={false} pdfComoDocumento={false} />);
    expect(screen.getByRole("link", { name: "Abrir PDF fiscal F001-2" })).toBeTruthy();
    rerender(<DocumentoEnlaces pdf="/api/ventas/1.pdf" xml={null} cdr={null} codigo="F001-2" mostrarPdf={false} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
