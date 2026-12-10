import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MarcaMototaxi, ModeloMototaxi, ProveedorMototaxi } from "../../services/mototaxis.service";
import { FormularioCompraMototaxis } from "./formulario-compra-mototaxis";

const mocks = vi.hoisted(() => ({ comprar: vi.fn(), imprimir: vi.fn(), preparar: vi.fn(), error: vi.fn(), mostrar: vi.fn(), reciente: vi.fn() }));
vi.mock("../../services/mototaxis.service", () => ({ servicioMototaxis: { comprar: mocks.comprar } }));
vi.mock("../../components/ui/notificacion-flotante/notificacion-flotante", () => ({ useAlertas: () => ({ error: mocks.error, mostrar: mocks.mostrar }), NotificacionFlotante: ({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) => <div role="alert">{mensaje}<button type="button" onClick={onCerrar}>Cerrar alerta</button></div> }));
vi.mock("../../impresion/use-imprimir-al-emitir", () => ({ useImprimirAlEmitir: () => ({ preparar: mocks.preparar, imprimir: mocks.imprimir }) }));
vi.mock("../../impresion/use-impresion", () => ({ mensajeErrorImpresion: (problema: unknown) => problema instanceof Error ? problema.message : "Error de impresión" }));
vi.mock("../../components/catalogo/use-catalogo-recientes", () => ({ useCatalogoRecientes: () => ({ recientes: [], registrar: mocks.reciente }) }));
vi.mock("../nuevo-ingreso-page/cobro-venta", async (importOriginal) => {
  const original = await importOriginal<typeof import("../nuevo-ingreso-page/cobro-venta")>();
  return { ...original, CobroVenta: ({ onChange }: { onChange: (partes: Array<{ clave: number; cuentaId: string; medioPago: string; monto: string; recibido: string }>) => void }) => <div><button type="button" onClick={() => onChange([{ clave: 1, cuentaId: "", medioPago: "", monto: "", recibido: "" }])}>Pago incompleto</button><button type="button" onClick={() => onChange([{ clave: 1, cuentaId: "caja-1", medioPago: "EFECTIVO", monto: "", recibido: "" }])}>Elegir caja</button><button type="button" onClick={() => onChange([{ clave: 1, cuentaId: "caja-1", medioPago: "EFECTIVO", monto: "50", recibido: "" }, { clave: 2, cuentaId: "banco-1", medioPago: "TARJETA", monto: "", recibido: "" }])}>Dividir pago</button></div> };
});
vi.mock("./proveedor-compra-mototaxi", () => ({ ProveedorCompraMototaxi: ({ alElegir, alCrear }: { alElegir: (id: string) => void; alCrear: (proveedor: ProveedorMototaxi) => void }) => <><button type="button" onClick={() => alElegir("prov-1")}>Elegir proveedor</button><button type="button" onClick={() => alCrear(proveedor)}>Crear proveedor</button></> }));
const fichas = (modeloId: string) => Array.from({ length: 5 }, (_, i) => ({ vin: `${modeloId}-S${i}`, numeroMotor: `${modeloId}-M${i}`, anioModelo: "2027", color: "AZUL", categoriaVehicular: "L5", formulaRodante: "3X2", combustible: "GLP", torque: "HT", carroceria: "PASAJEROS" }));
vi.mock("./modelos-compra-mototaxi", () => ({ ModelosCompraMototaxi: ({ modelos, lineas, alElegir, alCambiar, alQuitar, alCrearModelo, alElegirReciente }: {
  modelos: ModeloMototaxi[]; lineas: Array<{ clave: string; modeloId: string; cantidad: string; costoUnitario: string }>;
  alElegir: (modelo: ModeloMototaxi) => void; alCambiar: (clave: string, cambios: Record<string, unknown>) => void;
  alQuitar: (clave: string) => void; alCrearModelo: () => void; alElegirReciente: (reciente: { id: string; nombre: string; codigo: string }) => void;
}) => <div><button type="button" onClick={() => alElegir(modelos[0])}>Agregar modelo</button><button type="button" onClick={() => modelos.forEach(alElegir)}>Agregar todos los modelos</button>{modelos.slice(1).map((item) => <button type="button" key={item.id} onClick={() => alElegir(item)}>Agregar modelo {item.id}</button>)}<button type="button" onClick={() => alElegirReciente({ id: "moto-1", nombre: "TVS King", codigo: "TVS-1" })}>Agregar reciente</button><button type="button" onClick={() => alElegirReciente({ id: "retirado", nombre: "Modelo retirado", codigo: "OLD-1" })}>Agregar reciente retirado</button>{lineas.map((linea) => <div key={linea.clave}><button type="button" onClick={() => alCambiar(linea.clave, { costoUnitario: "100.00" })}>Solo costo</button><span>Costo {linea.costoUnitario || "pendiente"}</span><button type="button" onClick={() => alCambiar(linea.clave, { costoUnitario: "100.00", unidades: fichas(linea.modeloId) })}>Completar costo</button><button type="button" onClick={() => alCambiar(linea.clave, { mesesGarantia: "121" })}>Garantía inválida</button><button type="button" onClick={() => alCambiar(linea.clave, { cantidad: "0" })}>Cantidad cero</button><button type="button" onClick={() => alCambiar(linea.clave, { cantidad: "1.5" })}>Cantidad decimal</button><button type="button" onClick={() => alCambiar(linea.clave, { cantidad: "2147483648" })}>Cantidad excedida</button><button type="button" onClick={() => alCambiar(linea.clave, { costoUnitario: "0" })}>Costo cero</button><button type="button" onClick={() => alCambiar(linea.clave, { costoUnitario: "100.001" })}>Costo con fracción</button><button type="button" onClick={() => alCambiar(linea.clave, { mesesGarantia: "0" })}>Garantía cero</button><button type="button" onClick={() => alCambiar(linea.clave, { mesesGarantia: "1.5" })}>Garantía decimal</button><button type="button" onClick={() => alQuitar(linea.clave)}>Quitar modelo</button></div>)}<button type="button" onClick={alCrearModelo}>Crear modelo nuevo</button></div> }));
vi.mock("../inventario-mototaxis-page/formulario-modelo-mototaxi", () => ({ FormularioModeloMototaxi: ({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar: (modelo: ModeloMototaxi) => void }) => <div role="dialog" aria-label="Modelo nuevo"><button onClick={() => alGuardar(modelo)}>Guardar modelo nuevo</button><button onClick={alCerrar}>Cerrar modelo</button></div> }));

const marca: MarcaMototaxi = { id: "marca-1", nombre: "TVS", activo: true };
const modelo: ModeloMototaxi = {
  id: "moto-1", codigo: "TVS-1", marcaId: marca.id, marca: "TVS", nombre: "King", version: "200", precioVenta: null, stockDisponible: 0, precioProgramado: null, precioProgramadoDesde: null, categoriaVehicular: "L5",
  fabricante: null, paisFabricacion: null, marcaMotor: null, modeloMotor: null, tipoMototaxi: null, tipoMotor: null, tipoRefrigeracion: null, coloresDisponibles: [], cilindradaCc: null, combustible: null, transmision: null, carroceria: null, capacidadAsientos: null, capacidadCargaKg: null, especificacionesAdicionales: null, activo: true,
};
const proveedor: ProveedorMototaxi = { id: "prov-1", nombre: "Proveedor Uno", razonSocial: null, nombres: "Proveedor", apellidoPaterno: "Uno", apellidoMaterno: null, tipoDocumento: "DNI", numeroDocumento: "12345678" };
const renderFormulario = (alCerrar = vi.fn(), alCambiarCatalogo = vi.fn(), alAgregarProveedor = vi.fn()) => render(<FormularioCompraMototaxis marcas={[marca]} modelos={[modelo]} proveedores={[proveedor]} alCerrar={alCerrar} alCambiarCatalogo={alCambiarCatalogo} alAgregarProveedor={alAgregarProveedor} />);

describe("FormularioCompraMototaxis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "uuid-test") });
    mocks.preparar.mockResolvedValue({ ticket: true });
    mocks.imprimir.mockResolvedValue(undefined);
    mocks.comprar.mockResolvedValue({ id: "compra-1", codigo: "CM-0001", fecha: "2026-11-27", total: "200.00", unidades: 2, importePagado: "200.00", saldoPendiente: "0.00" });
  });

  it("en celular separa datos y resumen y registra sin imprimir", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const user = userEvent.setup();
    renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-77");
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Busca y selecciona un proveedor");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    expect(screen.queryByText("Datos de la compra")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Registrar compra" }));
    expect(await screen.findByText(/Puedes imprimirla desde el listado/)).toBeTruthy();
    expect(mocks.comprar).toHaveBeenCalled();
    expect(mocks.preparar).not.toHaveBeenCalled();
    expect(mocks.imprimir).not.toHaveBeenCalled();
  });

  it("valida proveedor, número de documento, línea, cuenta y guarda el pedido completo", async () => {
    const user = userEvent.setup();
    const alCambiarCatalogo = vi.fn();
    renderFormulario(vi.fn(), alCambiarCatalogo);
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    expect(screen.getByText("2 unidades")).toBeTruthy();
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-77");
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Busca y selecciona un proveedor");

    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Completa la cantidad, el costo unitario");
    await user.click(screen.getByRole("button", { name: "Solo costo" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Completa la ficha de cada mototaxi: falta serie");
    await user.click(screen.getAllByRole("button", { name: "Completar costo" })[0]);
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.comprar).toHaveBeenCalledWith(expect.objectContaining({
      proveedorPersonaId: "prov-1", documentoTipo: "FACTURA", documentoNumero: "F001-77", importePagoInicial: "200.00",
      pagosIniciales: [{ cuentaFinancieraId: "caja-1", medioPago: "EFECTIVO", importePagado: "200.00" }],
      detalles: [expect.objectContaining({ modeloId: "moto-1", cantidad: "2", costoUnitario: "100.00", unidades: [expect.objectContaining({ vin: "moto-1-S0", anioModelo: 2027 }), expect.objectContaining({ vin: "moto-1-S1" })] })],
    })));
    expect(alCambiarCatalogo).toHaveBeenCalledOnce();
    expect((await screen.findByRole("status")).textContent).toContain("Compra CM-0001 registrada");
    expect(mocks.imprimir).toHaveBeenCalledOnce();
    expect(mocks.imprimir.mock.calls[0][0]()).toBeTruthy();
    mocks.imprimir.mockRejectedValueOnce(new Error("Atasco de papel"));
    await user.click(screen.getByRole("button", { name: "Reimprimir" }));
    expect(mocks.preparar).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Atasco de papel"));
  });

  it("permite compra sin documento ni proveedor, y vuelve al listado tras registrarla", async () => {
    const user = userEvent.setup();
    const alCerrar = vi.fn();
    mocks.comprar.mockResolvedValueOnce({ id: "compra-1", codigo: "CM-0001", fecha: "2026-11-27", total: "100.00", unidades: 1, importePagado: "100.00", saldoPendiente: "0.00" });
    renderFormulario(alCerrar);
    await user.selectOptions(screen.getByLabelText("Tipo de documento *"), "SIN_DOCUMENTO");
    expect(screen.queryByRole("button", { name: "Elegir proveedor" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.comprar).toHaveBeenCalledWith(expect.objectContaining({ documentoTipo: "SIN_DOCUMENTO", documentoNumero: "", proveedorPersonaId: undefined })));
    expect((await screen.findByRole("status")).textContent).toContain("Se agregaron 1 unidad al inventario");
    await user.click(screen.getByRole("button", { name: "Volver al listado" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it("usa el nombre real del modelo creado desde la compra aunque el catálogo aún no se recargue", async () => {
    const user = userEvent.setup();
    render(<FormularioCompraMototaxis marcas={[marca]} modelos={[]} proveedores={[proveedor]} alCerrar={vi.fn()} alCambiarCatalogo={vi.fn()} alAgregarProveedor={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Crear modelo nuevo" }));
    await user.click(screen.getByRole("button", { name: "Guardar modelo nuevo" }));
    expect(mocks.reciente).toHaveBeenCalledWith(expect.objectContaining({ id: "moto-1", nombre: "TVS King 200" }));
  });

  it("abre y guarda un modelo nuevo y reporta fallos de impresión y compra", async () => {
    const user = userEvent.setup();
    mocks.comprar.mockRejectedValueOnce(new Error("Compra duplicada"));
    mocks.preparar.mockRejectedValueOnce(new Error("Impresora no disponible"));
    renderFormulario();
    await user.click(screen.getByRole("button", { name: "Crear modelo nuevo" }));
    await user.click(screen.getByRole("button", { name: "Cerrar modelo" }));
    await user.click(screen.getByRole("button", { name: "Crear modelo nuevo" }));
    await user.click(screen.getByRole("button", { name: "Guardar modelo nuevo" }));
    expect(mocks.mostrar).toHaveBeenCalledWith(expect.objectContaining({ mensaje: "Modelo agregado al catálogo." }));
    expect(screen.getByText(/1 unidad/)).toBeTruthy();
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-88");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Impresora no disponible"));
  });

  it("valida el número del documento, líneas vacías y pagos incompletos", async () => {
    const user = userEvent.setup();
    const { container } = renderFormulario();
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    fireEvent.submit(container.querySelector("form")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Ingresa el número del documento");

    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-55");
    fireEvent.submit(container.querySelector("form")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Agrega al menos un modelo");

    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: "Pago incompleto" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pago/i);
    expect(mocks.preparar).not.toHaveBeenCalled();
  });

  it("incrementa el modelo repetido y usa la acción de modelo reciente", async () => {
    const user = userEvent.setup();
    renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    expect(screen.getByText("2 unidades")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar reciente" }));
    expect(screen.getByText("3 unidades")).toBeTruthy();
    expect(mocks.reciente).toHaveBeenCalledTimes(3);
  });

  it("avisa si el modelo reciente ya no existe y rechaza una garantía fuera de rango", async () => {
    const user = userEvent.setup();
    renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar reciente retirado" }));
    expect((await screen.findByRole("alert")).textContent).toContain("ya no está disponible");
    await user.click(screen.getByRole("button", { name: "Cerrar alerta" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: "Garantía inválida" }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-99");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("meses de garantía");
    expect(mocks.preparar).not.toHaveBeenCalled();
  });

  it.each([
    ["cantidad cero", "Cantidad cero", false],
    ["cantidad fraccionaria", "Cantidad decimal", false],
    ["cantidad superior al máximo", "Cantidad excedida", false],
    ["costo cero", "Costo cero", false],
    ["costo con más de dos decimales", "Costo con fracción", false],
    ["garantía cero", "Garantía cero", true],
    ["garantía fraccionaria", "Garantía decimal", true],
  ])("rechaza una línea con %s", async (_caso, control, necesitaCostoValido) => {
    const user = userEvent.setup();
    const { container } = renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    if (necesitaCostoValido) await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.click(screen.getByRole("button", { name: control }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-VALIDACION");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    fireEvent.submit(container.querySelector("form")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Completa la cantidad, el costo unitario");
    expect(mocks.preparar).not.toHaveBeenCalled();
  });

  it("registra un proveedor desde el formulario y divide el pago en dos cuentas", async () => {
    const user = userEvent.setup();
    const alAgregarProveedor = vi.fn();
    renderFormulario(vi.fn(), vi.fn(), alAgregarProveedor);
    await user.click(screen.getByRole("button", { name: "Crear proveedor" }));
    expect(alAgregarProveedor).toHaveBeenCalledWith(proveedor);
    expect(mocks.mostrar).toHaveBeenCalledWith(expect.objectContaining({ mensaje: "Proveedor registrado para esta compra." }));
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Quitar modelo" }));
    expect(screen.getByText("0 unidades")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-101");
    await user.clear(screen.getByLabelText("Fecha de compra *"));
    await user.type(screen.getByLabelText("Fecha de compra *"), "2026-11-01");
    await user.type(screen.getByPlaceholderText(/El proveedor entregará/), "Revisar documentos.");
    await user.click(screen.getByRole("button", { name: "Dividir pago" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.comprar).toHaveBeenCalledWith(expect.objectContaining({
      fecha: "2026-11-01",
      observacion: "Revisar documentos.",
      medioPago: undefined,
      cuentaFinancieraId: undefined,
      pagosIniciales: [
        { cuentaFinancieraId: "caja-1", medioPago: "EFECTIVO", importePagado: "50.00" },
        { cuentaFinancieraId: "banco-1", medioPago: "TARJETA", importePagado: "50.00" },
      ],
    })));
  });

  it("muestra un mensaje genérico ante un fallo del servicio que no es Error", async () => {
    const user = userEvent.setup();
    mocks.comprar.mockReset().mockRejectedValueOnce("rechazo inesperado");
    renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-100");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo registrar la compra.");
    expect(mocks.comprar).toHaveBeenCalledOnce();
  });

  it("ignora un segundo envío mientras la compra sigue guardándose", async () => {
    const user = userEvent.setup();
    let terminarCompra: ((respuesta: { id: string; codigo: string; fecha: string; total: string; unidades: number; importePagado: string; saldoPendiente: string }) => void) | undefined;
    mocks.comprar.mockImplementationOnce(() => new Promise((resolve) => { terminarCompra = resolve; }));
    const { container } = renderFormulario();
    await user.click(screen.getByRole("button", { name: "Agregar modelo" }));
    await user.click(screen.getByRole("button", { name: "Completar costo" }));
    await user.type(screen.getByPlaceholderText("Ej. F001-00001234"), "F001-DOBLE");
    await user.click(screen.getByRole("button", { name: "Elegir proveedor" }));
    await user.click(screen.getByRole("button", { name: "Elegir caja" }));
    await user.click(screen.getByRole("button", { name: "Imprimir compra" }));
    await waitFor(() => expect(mocks.comprar).toHaveBeenCalledOnce());
    fireEvent.submit(container.querySelector("form")!);
    expect(mocks.comprar).toHaveBeenCalledOnce();
    terminarCompra?.({ id: "compra-1", codigo: "CM-0001", fecha: "2026-11-27", total: "100.00", unidades: 1, importePagado: "100.00", saldoPendiente: "0.00" });
    expect((await screen.findByRole("status")).textContent).toContain("Compra CM-0001 registrada");
  });

  it("detiene el alta de una linea que excede el limite de treinta", async () => {
    let uuid = 0;
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => `uuid-${uuid++}`) });
    const modelos = Array.from({ length: 31 }, (_, indice) => ({ ...modelo, id: `moto-${indice + 1}`, codigo: `TVS-${indice + 1}`, nombre: `King ${indice + 1}` }));
    render(<FormularioCompraMototaxis marcas={[marca]} modelos={modelos} proveedores={[proveedor]} alCerrar={vi.fn()} alCambiarCatalogo={vi.fn()} alAgregarProveedor={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Agregar todos los modelos" }));

    expect(screen.getByText("30 unidades")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toMatch(/hasta 30 l.neas/);
    expect(mocks.comprar).not.toHaveBeenCalled();
  });});
