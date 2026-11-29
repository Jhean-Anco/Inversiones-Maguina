import { beforeEach, describe, expect, it, vi } from "vitest";
import { documentoEjemplo, emisorEjemplo as emisor } from "../test/documento-ejemplo";
import { codificarTexto, columnas, EscPos, envolver, trocear } from "./escpos";
import { escaparHtml, fechaCorta, montoSoles } from "./formato";
import { guardarDirecto, guardarFormato, leerDirecto, leerFormato } from "./memoria-impresion";
import { logoDesdePixeles } from "./logo-ticket";
import { matrizQr, qrSvg } from "./qr";
import { a4Html, altoPaginaMm, ticketHtml } from "./ticket-html";
import { ticketEscPos } from "./ticket-escpos";
import type { DocumentoImprimible } from "./tipos";

const base = documentoEjemplo(emisor);
const electronico: DocumentoImprimible = {
  ...base, tipo: "FACTURA", titulo: "FACTURA ELECTRÓNICA", electronico: true, fechaVencimiento: "2026-12-25", condicionPago: "CREDITO",
  cuotas: [{ cuota: 1, fecha: "2026-12-25", importe: "110.00" }], cliente: { tipoDocumento: "RUC", numeroDocumento: "20100066603", nombre: "<Cliente & Cía>", direccion: "Jr. Dos" },
  documentoModificado: { serieNumero: "F001-000001", motivo: "Ajuste" }, totales: { ...base.totales!, exonerada: "1.00", inafecta: "2.00" }, advertencias: ["SUNAT aún no confirma"],
};
const texto = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("formato y QR", () => {
  it("formatea fechas, montos y escapa HTML", () => {
    expect(fechaCorta("2026-01-02")).toBe("02/01/2026");
    expect(fechaCorta("x")).toBe("x");
    expect(montoSoles("1250.5")).toMatch(/^S\/ 1.250[.,]50$/);
    expect(montoSoles("abc")).toBe("S/ 0.00");
    expect(escaparHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    expect(escaparHtml(null)).toBe("");
  });
  it("genera matriz y SVG del QR", () => {
    expect(matrizQr("20100066603|01|F001|1|").length).toBeGreaterThanOrEqual(21);
    expect(qrSvg("hola", 100)).toContain("width=\"100\"");
  });
});

describe("memoria de impresión del equipo", () => {
  beforeEach(() => { window.localStorage.clear(); });
  it("recuerda el último tamaño (Ticket por defecto)", () => {
    expect(leerFormato()).toBe("TICKET");
    guardarFormato("A4");
    expect(leerFormato()).toBe("A4");
    window.localStorage.setItem("magina.impresion.formato.v2", "58");
    expect(leerFormato()).toBe("TICKET");
  });
  it("recuerda la impresora directa y descarta datos corruptos", () => {
    expect(leerDirecto()).toBeNull();
    guardarDirecto({ tipo: "bluetooth", id: "d1", nombre: "MPT" });
    expect(leerDirecto()).toEqual({ tipo: "bluetooth", id: "d1", nombre: "MPT" });
    guardarDirecto({ tipo: "serial" });
    expect(leerDirecto()).toEqual({ tipo: "serial" });
    guardarDirecto({ tipo: "sistema" });
    expect(leerDirecto()).toEqual({ tipo: "sistema" });
    window.localStorage.setItem("magina.impresion.directo.v2", JSON.stringify({ tipo: "bluetooth", id: 1 }));
    expect(leerDirecto()).toBeNull();
    window.localStorage.setItem("magina.impresion.directo.v2", "{no-json");
    expect(leerDirecto()).toBeNull();
    guardarDirecto(null);
    expect(window.localStorage.getItem("magina.impresion.directo.v2")).toBeNull();
  });
  it("tolera almacenamiento bloqueado", () => {
    const lectura = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    const escritura = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("lleno"); });
    expect(leerFormato()).toBe("TICKET");
    expect(leerDirecto()).toBeNull();
    expect(() => guardarFormato("A4")).not.toThrow();
    lectura.mockRestore();
    escritura.mockRestore();
  });
});

describe("ESC/POS", () => {
  it("codifica acentos en PC850 y translitera lo desconocido", () => {
    expect(codificarTexto("Ñañá\t")).toEqual([0xa5, 0x61, 0xa4, 0xa0, 0x20]);
    expect(codificarTexto("ç✓")).toEqual([0x63, 0x3f]);
  });
  it("construye comandos de formato, QR y corte", () => {
    const bytes = Array.from(new EscPos().iniciar().alinear("derecha").alinear("centro").alinear("izquierda").negrita(true).tamano(9, 0).linea("A").qr("Q", 99).cortar().resultado());
    expect(bytes.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 2]);
    expect(bytes).toContain(0x70);
    expect(bytes.slice(-4)).toEqual([0x1d, 0x56, 0x42, 3]);
  });
  it("envuelve, alinea columnas y trocea", () => {
    expect(envolver("uno dos tres", 7)).toEqual(["uno dos", "tres"]);
    expect(envolver("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(envolver("a\nb", 5)).toEqual(["a", "b"]);
    expect(columnas("Total", "S/ 1", 10)).toBe("Total S/ 1");
    expect(columnas("Descripción larga", "S/ 10", 12)).toBe("Descri S/ 10");
    expect(trocear(new Uint8Array(5), 2).map((b) => b.length)).toEqual([2, 2, 1]);
    expect(() => trocear(new Uint8Array(1), 0)).toThrow(RangeError);
  });
  it("arma el ticket con emisor, totales, crédito y QR", () => {
    const ticket = texto(ticketEscPos(electronico));
    expect(ticket).toContain("FACTURA ELECTR");
    expect(ticket).toContain("Cuota 1");
    expect(ticket).toContain("DOC. MODIFICADO: F001-000001");
    expect(ticket).toContain("OP. EXONERADA");
    expect(texto(ticketEscPos({ ...base, emisor: { ...emisor!, nombreComercial: null, telefono: null, mensajePie: null }, hash: null, observacion: null, medioPago: null }))).not.toContain("Hash:");
    expect(ticketEscPos({ ...base, emisor: null, cadenaQr: null, cliente: { ...base.cliente, numeroDocumento: null } }).length).toBeGreaterThan(50);
  });
  it("imprime documentos sin totales, con datos extra y sin precios", () => {
    const guia: DocumentoImprimible = { ...base, tipo: "GUIA_REMISION", titulo: "GUÍA", totales: null, cadenaQr: null, hash: null, etiquetaCliente: "Destinatario", datosExtra: [{ etiqueta: "Estado", valor: "Emitida" }], items: [{ codigo: null, descripcion: "Bien", unidad: null, cantidad: "3", precioUnitario: null, descuento: null, total: null }] };
    const ticket = texto(ticketEscPos(guia));
    expect(ticket).toContain("DESTINATARIO");
    expect(ticket).toContain("ESTADO: Emitida");
    expect(ticket).toMatch(/3 +Bien/);
    expect(ticket).not.toContain("TOTAL");
    expect(texto(ticketEscPos({ ...guia, items: [] }))).not.toContain("CANT");
    expect(texto(ticketEscPos({ ...guia, items: [{ ...guia.items[0], precioUnitario: null, total: "5.00" }] }))).toContain("S/ 5.00");
  });

  it("imprime los campos opcionales de un comprobante mixto con adelanto", () => {
    const documento: DocumentoImprimible = {
      ...base,
      tipo: "FACTURA",
      electronico: true,
      horaEmision: null,
      fechaVencimiento: "2026-12-01",
      emisor: { ...emisor!, nombreComercial: "", telefono: null, mensajePie: "Gracias", urlConsultaComprobantes: "https://consulta.test" },
      cliente: { ...base.cliente, tipoDocumento: null, numeroDocumento: null, direccion: "Av. Norte" },
      documentoModificado: null,
      items: [
        { ...base.items[0], precioUnitario: "1.00", descuento: null, total: null },
        { ...base.items[1], precioUnitario: "5.00", descuento: "1.00", total: "4.00" },
      ],
      totales: { gravada: "4.00", exonerada: "1.00", inafecta: "2.00", descuento: "1.00", igv: "0.72", tasaIgv: "18.00", total: "7.72" },
      adelanto: { monto: "2.00", saldo: "5.72" },
      montoEnLetras: "SIETE CON 72/100 SOLES",
      condicionPago: "CONTADO",
      observacion: null,
      hash: null,
      cadenaQr: null,
      leyenda: "",
      advertencias: [],
    };

    const ticket = texto(ticketEscPos(documento));
    expect(ticket).toContain("INVERSIONES DEMO SAC");
    expect(ticket).toContain("FECHA DE VENC");
    expect(ticket).toContain("Av. Norte");
    expect(ticket).toContain("Dsct.");
    expect(ticket).toContain("OP. GRAVADA");
    expect(ticket).toContain("OP. EXONERADA");
    expect(ticket).toContain("OP. INAFECTA");
    expect(ticket).toContain("ADELANTO");
    expect(ticket).toContain("FALTA PAGAR");
    expect(ticket).toContain("IMPORTE EN LETRAS");
    expect(ticket).toContain("Consulta en https://consulta.test");
    expect(ticket).toContain("Gracias");
  });

  it("omite el desglose tributario cuando sus importes son cero", () => {
    const documento: DocumentoImprimible = {
      ...base,
      tipo: "BOLETA",
      electronico: true,
      emisor: null,
      horaEmision: null,
      fechaVencimiento: null,
      cliente: { ...base.cliente, tipoDocumento: null, numeroDocumento: "A-1", direccion: null },
      totales: { gravada: "0", exonerada: "0", inafecta: "0", descuento: "0", igv: "0", tasaIgv: "18", total: "0" },
      montoEnLetras: "",
      documentoModificado: null,
      items: [{ ...base.items[0], precioUnitario: null, descuento: null, total: null }],
      cadenaQr: null,
      hash: null,
      condicionPago: "CONTADO",
      medioPago: null,
      observacion: null,
      leyenda: "",
      advertencias: [],
    };
    const ticket = texto(ticketEscPos(documento));
    expect(ticket).toContain("MONEDA:");
    expect(ticket).toContain("DOC.: A-1");
    expect(ticket).not.toContain("OP. GRAVADA");
    expect(ticket).not.toContain("DESCUENTOS");
    expect(ticket).not.toContain("IMPORTE EN LETRAS");
  });
});

describe("ticket y A4 HTML", () => {
  it("genera ticket de 80 mm y A4 escapando datos", () => {
    const html80 = ticketHtml(electronico);
    expect(html80).toContain("@page{size:80mm");
    expect(html80).toContain("&lt;Cliente &amp; Cía&gt;");
    expect(html80).toContain("OP. EXONERADA");
    expect(html80).toContain("CRÉDITO");
    expect(ticketHtml({ ...base, emisor: null, cadenaQr: null, hash: null, medioPago: null })).toContain("width:72mm");
    expect(a4Html(base)).toContain("A4 portrait");
    expect(altoPaginaMm(10)).toBe(60);
    expect(altoPaginaMm(3780)).toBe(1007);
  });
  it("detalla IGV en órdenes y cotizaciones solo si lo hay, y omite totales en guías", () => {
    const orden: DocumentoImprimible = { ...base, tipo: "ORDEN_SERVICIO" };
    expect(ticketHtml(orden)).toContain("IGV (18%)");
    expect(ticketHtml({ ...orden, totales: { ...base.totales!, tasaIgv: "0.00" } })).not.toContain("IGV (");
    expect(ticketHtml(base)).not.toContain("IGV (");
    const guia: DocumentoImprimible = { ...base, tipo: "GUIA_REMISION", totales: null, items: [], datosExtra: [{ etiqueta: "Estado", valor: "Emitida" }], etiquetaCliente: "Destinatario" };
    const html = a4Html(guia);
    expect(html).not.toContain("TOTAL");
    expect(html).not.toContain("<table>");
    expect(html).toContain("DESTINATARIO");
    expect(html).toContain("ESTADO:");
    expect(ticketHtml({ ...base, items: [{ ...base.items[0], precioUnitario: null, total: null }] })).toContain("<td class=\"num\"></td>");
  });
});

describe("diseño del ticket y logo", () => {
  const logo = { ancho: 16, alto: 2, bytes: new Uint8Array(4).fill(0xff), dataUrl: "data:image/png;base64,AAAA" };
  it("convierte el logo a 1 bit: negro = 1, blanco = 0, transparente = blanco", () => {
    const pixeles = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 255]);
    const { bytes } = logoDesdePixeles(pixeles, 4, 1);
    expect(bytes).toEqual(Uint8Array.from([0b10010000]));
  });
  it("rechaza un bitmap que no coincide con sus dimensiones", () => {
    expect(() => new EscPos().imagen(8, 2, new Uint8Array(1))).toThrow(RangeError);
    const bytes = Array.from(new EscPos().imagen(16, 2, new Uint8Array(4)).resultado());
    expect(bytes.slice(0, 8)).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 2, 0]);
  });
  it("incluye el logo solo cuando se entrega", () => {
    expect(ticketHtml(electronico, logo)).toContain('<img class="logo" src="data:image/png;base64,AAAA"');
    expect(ticketHtml(electronico)).not.toContain("<img");
    const conLogo = Array.from(ticketEscPos(electronico, logo));
    expect(conLogo.join(",")).toContain("29,118,48,0,2,0,2,0");
    expect(Array.from(ticketEscPos(electronico)).join(",")).not.toContain("29,118,48,0");
  });
  it("sigue el diseño de NubeFact: adquirente, columnas, importe en letras y resumen", () => {
    const html = ticketHtml(electronico);
    expect(html).toContain("ADQUIRIENTE");
    expect(html).toContain("FECHA EMISIÓN:");
    expect(html).toContain("MONEDA:");
    expect(html).toContain("P/U");
    expect(html).toContain("IMPORTE EN LETRAS:");
    expect(html).toContain("Resumen:");
    const ticket = texto(ticketEscPos(electronico));
    expect(ticket).toContain("ADQUIRIENTE");
    expect(ticket).toContain("CANT  DESCRIPCI");
    expect(ticket).toContain("IMPORTE EN LETRAS:");
    expect(ticket).toContain("Resumen:");
    // Solo líneas de texto: las que llevan comandos binarios (QR, imagen) no cuentan.
    for (const linea of ticket.split("\n")) if (!/[\u0000-\u001f]/.test(linea)) expect(linea.length).toBeLessThanOrEqual(48);
  });

  it("representa adelantos, desglose completo y datos del emisor alternativos", () => {
    const orden: DocumentoImprimible = {
      ...base,
      tipo: "ORDEN_SERVICIO",
      titulo: "Orden",
      electronico: true,
      horaEmision: null,
      fechaVencimiento: null,
      emisor: { ...emisor!, nombreComercial: null, telefono: null, correo: null, urlConsultaComprobantes: "https://consulta.example.test" },
      cliente: { ...base.cliente, tipoDocumento: null, numeroDocumento: "12345678", direccion: "Calle Uno" },
      datosExtra: [],
      totales: { gravada: "80.00", exonerada: "5.00", inafecta: "3.00", descuento: "4.00", igv: "14.40", tasaIgv: "18.00", total: "98.40" },
      adelanto: { monto: "20.00", saldo: "78.40" },
      montoEnLetras: "NOVENTA Y OCHO SOLES",
      condicionPago: "CREDITO",
      medioPago: null,
      cuotas: [{ cuota: 1, fecha: "2026-12-01", importe: "40.00" }, { cuota: 2, fecha: "2026-12-15", importe: "38.40" }],
      documentoModificado: null,
      observacion: null,
      hash: null,
      cadenaQr: null,
      leyenda: "",
      advertencias: [],
      items: [{ codigo: null, descripcion: "Servicio", unidad: null, cantidad: "1", precioUnitario: null, descuento: null, total: null }],
    };
    const html = ticketHtml(orden);
    expect(html).toContain("INVERSIONES DEMO SAC");
    expect(html).toContain("RUC 20100066603");
    expect(html).toContain(`DIRECCI\u00d3N: Calle Uno`);
    expect(html).toContain("OP. GRAVADA");
    expect(html).toContain("OP. EXONERADA");
    expect(html).toContain("OP. INAFECTA");
    expect(html).toContain("DESCUENTOS");
    expect(html).toContain("ADELANTO");
    expect(html).toContain("FALTA PAGAR");
    expect(html).toContain("Cuota 2");
    expect(html).toContain("Consulta en https://consulta.example.test");
    expect(html).not.toContain("Tel.");
    expect(html).not.toContain("<p>a@b.pe</p>");
    expect(html).not.toContain("<p class=\"hash\">");
  });
});
