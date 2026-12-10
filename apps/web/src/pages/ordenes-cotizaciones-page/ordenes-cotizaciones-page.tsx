import {
  NotificacionFlotante,
  useAlertas,
} from "../../components/ui/notificacion-flotante/notificacion-flotante";
import { useEscanerArticulos } from "../../hooks/use-lector-codigo-barras";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { RegistrarAccionPrincipal } from "../../components/ui/accion-principal/accion-principal";
import { ConfirmarDescarteFormulario } from "../../components/ui/confirmar-descarte-formulario";
import {
  servicioIngresos,
  type ClienteRegistrado,
  type Cotizacion,
} from "../../services/ingresos.service";
import { useImprimirAlEmitir } from "../../impresion/use-imprimir-al-emitir";
import { mensajeErrorImpresion } from "../../impresion/use-impresion";
import { documentoDeCotizacion } from "./documento-cotizacion";
import { FormularioCliente } from "../clientes-page/clientes-page";
import "../nuevo-ingreso-page/nuevo-ingreso-page.css";
import "../ordenes-servicio-page/ordenes-servicio-page.css";
import { CotizacionEditor } from "./cotizacion-editor";
import { useAltaRapidaRepuesto } from "../../components/productos/use-alta-rapida-repuesto";
import { useGestionListado } from "./use-gestion-listado";
import { useViewportProfile } from "../../utilidades/use-viewport-profile";
import { useGestionCliente } from "./use-gestion-cliente";
import { useLineasGestion } from "./use-lineas-gestion";
import {
  calcularTotalesCotizacion,
  mensajeWhatsAppCotizacion as crearMensajeWhatsApp,
} from "./gestion-utils";
import { GestionListadoVista } from "./gestion-listado-vista";
import { useAccionesPersistencia } from "./use-acciones-persistencia";
import type { LineaGestion } from "./gestion-utils";

const hoy = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(
    new Date(),
  );
const sumarDias = (fecha: string, dias: number) => {
  const resultado = new Date(`${fecha}T00:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
};
const dinero = (valor: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
    valor,
  );
const nombreCliente = (cliente: ClienteRegistrado) =>
  cliente.razonSocial ??
  [cliente.nombres, cliente.apellidoPaterno, cliente.apellidoMaterno]
    .filter(Boolean)
    .join(" ");
const claveDatosCotizacion = (datos: unknown) => JSON.stringify(datos);
export function OrdenesCotizacionesPage({
  puedeCrear,
}: {
  modo: "COTIZACIONES";
  puedeCrear: boolean;
}) {
  const alertas = useAlertas();
  const imprimirAlGuardar = useImprimirAlEmitir(alertas);
  const soloEmitir = useViewportProfile() !== "laptop";
  const navegar = useNavigate();
  const listado = useGestionListado();
  const {
    cotizacionesFiltradas,
    busqueda,
    setBusqueda,
    filtroVigenciaDesde,
    setFiltroVigenciaDesde,
    filtroVigenciaHasta,
    setFiltroVigenciaHasta,
    cargando,
    error,
    setError,
    cargar,
    documentoCotizacionCompletado,
    estadoVisibleCotizacion,
  } = listado;
  const clientesGestion = useGestionCliente({ setError, nombreCliente });
  const lineasGestion = useLineasGestion({ setError });
  const {
    cliente,
    setCliente,
    clienteBusqueda,
    setClienteBusqueda,
    clienteBusquedaConsultada,
    setClienteBusquedaConsultada,
    tipoDocumentoBusqueda,
    setTipoDocumentoBusqueda,
    cambiarTipoDocumentoBusqueda,
    cambiarBusquedaClienteCotizacion,
    buscandoClientes,
    clientes,
    setClientes,
    mostrarFormularioCliente,
    setMostrarFormularioCliente,
    ejecutarBusquedaCliente,
    registrarYSeleccionarCliente,
    seleccionarClienteCotizacion,
    limpiarClienteCotizacion,
    manejarEnterBusquedaCliente,
  } = clientesGestion;
  const {
    busquedaProducto,
    setBusquedaProducto,
    productos,
    setProductos,
    buscandoProductos,
    productosRecientes,
    agregarProductoReciente,
    lineas,
    setLineas,
    agregarProducto,
    agregarServicioCotizacion,
    actualizarLineaCotizacion,
    eliminarLineaCotizacion,
  } = lineasGestion;
  const altaRepuesto = useAltaRapidaRepuesto({
    busqueda: busquedaProducto,
    alCrear: (producto) => agregarProducto(producto),
    alError: setError,
  });
  const [guardando, setGuardando] = useState(false);
  const [codigoCotizacionPrevisualizado, setCodigoCotizacionPrevisualizado] =
    useState<string | null>(null);
  const [consultandoSerieCotizacion, setConsultandoSerieCotizacion] =
    useState(false);
  const [errorConsultaSerieCotizacion, setErrorConsultaSerieCotizacion] =
    useState(false);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [cotizacionActivaEdicion, setCotizacionActivaEdicion] =
    useState<Cotizacion | null>(null);
  const [clienteInicialEdicionId, setClienteInicialEdicionId] = useState<
    string | null
  >(null);
  const [clienteInicialEdicionNombre, setClienteInicialEdicionNombre] =
    useState<string | null>(null);
  const [confirmarDescarteCotizacion, setConfirmarDescarteCotizacion] =
    useState(false);
  useEscanerArticulos({
    buscar: (codigo) => servicioIngresos.buscarProductos(codigo, false, true),
    codigoDe: (producto) => producto.codigo,
    alEncontrar: lineasGestion.agregarProducto,
    alError: setError,
    activo: mostrarFormulario,
  });
  const [observacion, setObservacion] = useState("");
  const [fechaEmisionCotizacion, setFechaEmisionCotizacion] = useState(hoy);
  const [vigenteHasta, setVigenteHasta] = useState(() => sumarDias(hoy(), 15));
  const claveInicialCotizacion = useRef<string | null>(null);

  const claveCotizacionActual = claveDatosCotizacion({
    clienteId: cliente?.id ?? clienteInicialEdicionId,
    clienteBusqueda,
    lineas,
    observacion,
    fechaEmision: fechaEmisionCotizacion,
    vigenteHasta,
  });
  const totales = calcularTotalesCotizacion(lineas);

  useEffect(() => {
    if (!mostrarFormulario) return;
    if (cotizacionActivaEdicion) {
      setCodigoCotizacionPrevisualizado(cotizacionActivaEdicion.codigo);
      setErrorConsultaSerieCotizacion(false);
      setConsultandoSerieCotizacion(false);
      return;
    }
    let vigente = true;
    setCodigoCotizacionPrevisualizado(null);
    setErrorConsultaSerieCotizacion(false);
    setConsultandoSerieCotizacion(true);
    void servicioIngresos
      .numeraciones()
      .then((numeraciones) => {
        if (vigente) {
          setCodigoCotizacionPrevisualizado(numeraciones.COTIZACION.codigo);
          setErrorConsultaSerieCotizacion(false);
        }
      })
      .catch(() => {
        if (vigente) {
          setCodigoCotizacionPrevisualizado(null);
          setErrorConsultaSerieCotizacion(true);
        }
      })
      .finally(() => {
        if (vigente) setConsultandoSerieCotizacion(false);
      });
    return () => {
      vigente = false;
    };
  }, [mostrarFormulario, cotizacionActivaEdicion]);

  function nuevaGestion() {
    const fechaCotizacion = hoy();
    setCotizacionActivaEdicion(null);
    setClienteInicialEdicionId(null);
    setClienteInicialEdicionNombre(null);
    setFechaEmisionCotizacion(fechaCotizacion);
    setCliente(null);
    setClienteBusqueda("");
    setClienteBusquedaConsultada("");
    setTipoDocumentoBusqueda("DNI");
    setClientes([]);
    setLineas([]);
    setObservacion("");
    setVigenteHasta(sumarDias(fechaCotizacion, 15));
    setBusquedaProducto("");
    claveInicialCotizacion.current = claveDatosCotizacion({
      clienteId: null,
      clienteBusqueda: "",
      lineas: [],
      observacion: "",
      fechaEmision: fechaCotizacion,
      vigenteHasta: sumarDias(fechaCotizacion, 15),
    });
    setMostrarFormularioCliente(false);
    setConfirmarDescarteCotizacion(false);
    setMostrarFormulario(true);
    setError("");
  }
  function cerrarFormularioGestion() {
    if (claveInicialCotizacion.current === claveCotizacionActual) {
      setMostrarFormulario(false);
      limpiarBorradorCotizacion();
      return;
    }
    setConfirmarDescarteCotizacion(true);
  }
  function limpiarBorradorCotizacion() {
    const fecha = hoy();
    setCotizacionActivaEdicion(null);
    setClienteInicialEdicionId(null);
    setClienteInicialEdicionNombre(null);
    setFechaEmisionCotizacion(fecha);
    setVigenteHasta(sumarDias(fecha, 15));
    setCliente(null);
    setClienteBusqueda("");
    setClienteBusquedaConsultada("");
    setTipoDocumentoBusqueda("DNI");
    setClientes([]);
    setLineas([]);
    setObservacion("");
    setBusquedaProducto("");
    setProductos([]);
    setError("");
  }
  function descartarCotizacion() {
    setConfirmarDescarteCotizacion(false);
    setMostrarFormulario(false);
    limpiarBorradorCotizacion();
  }
  function seleccionarClienteParaCotizacion(item: ClienteRegistrado) {
    seleccionarClienteCotizacion(item);
    setClienteInicialEdicionId(null);
    setClienteInicialEdicionNombre(null);
  }
  function limpiarClienteParaCotizacion() {
    limpiarClienteCotizacion();
    setClienteInicialEdicionId(null);
    setClienteInicialEdicionNombre(null);
  }
  const { validarGestion, guardarGestion } = useAccionesPersistencia({
    datos: {
      cliente,
      clienteInicialId: clienteInicialEdicionId,
      lineas,
      vigenteHasta,
      fechaEmision: fechaEmisionCotizacion,
      codigoCotizacion: codigoCotizacionPrevisualizado,
      cotizacionId: cotizacionActivaEdicion?.id ?? null,
      errorConsultaSerie: errorConsultaSerieCotizacion,
      observacion,
    },
    acciones: {
      setError,
      setGuardando,
      setConfirmarDescarte: setConfirmarDescarteCotizacion,
      setMostrarFormulario,
      cargar,
      limpiarBorradorCotizacion,
    },
  });

  function abrirVentaCotizacion(
    cotizacion: Cotizacion,
    tipoComprobante: "BOLETA" | "FACTURA" | "NOTA_VENTA",
  ) {
    navegar("/ingresos/nuevo/repuestos", {
      state: {
        cotizacion: {
          id: cotizacion.id,
          codigo: cotizacion.codigo,
          clienteId: cotizacion.clienteId,
          clienteNombre: cotizacion.clienteNombre,
          detalles: cotizacion.detalles,
          observacion: cotizacion.observacion,
          tipoComprobante,
        },
      },
    });
  }

  function editarCotizacion(cotizacion: Cotizacion) {
    const fechaEmision = cotizacion.fecha.slice(0, 10);
    setCotizacionActivaEdicion(cotizacion);
    setCliente(null);
    setClienteInicialEdicionId(cotizacion.clienteId);
    setClienteInicialEdicionNombre(cotizacion.clienteNombre);
    setClienteBusqueda("");
    setClienteBusquedaConsultada("");
    setTipoDocumentoBusqueda("DNI");
    setClientes([]);
    setLineas(
      cotizacion.detalles.map((linea) => ({
        ...linea,
        tipo: linea.tipo === "SERVICIO" ? "SERVICIO" : "PRODUCTO",
        nombreVisible: String(
          linea.nombreVisible ?? linea.descripcion ?? "Repuesto",
        ),
        precioUnitario: String(linea.precioUnitario ?? "0"),
        cantidad: String(linea.cantidad ?? "1"),
        descuento: String(linea.descuento ?? "0"),
        afectacionIgv:
          linea.afectacionIgv === "EXONERADO" ||
          linea.afectacionIgv === "INAFECTO"
            ? linea.afectacionIgv
            : "GRAVADO",
      })) as LineaGestion[],
    );
    setFechaEmisionCotizacion(fechaEmision);
    setVigenteHasta(cotizacion.vigenteHasta ?? sumarDias(fechaEmision, 15));
    setObservacion(cotizacion.observacion ?? "");
    setBusquedaProducto("");
    claveInicialCotizacion.current = claveDatosCotizacion({
      clienteId: cotizacion.clienteId,
      clienteBusqueda: "",
      lineas: cotizacion.detalles.map((linea) => ({
        ...linea,
        tipo: linea.tipo === "SERVICIO" ? "SERVICIO" : "PRODUCTO",
        nombreVisible: String(
          linea.nombreVisible ?? linea.descripcion ?? "Repuesto",
        ),
        precioUnitario: String(linea.precioUnitario ?? "0"),
        cantidad: String(linea.cantidad ?? "1"),
        descuento: String(linea.descuento ?? "0"),
        afectacionIgv:
          linea.afectacionIgv === "EXONERADO" ||
          linea.afectacionIgv === "INAFECTO"
            ? linea.afectacionIgv
            : "GRAVADO",
      })),
      observacion: cotizacion.observacion ?? "",
      fechaEmision,
      vigenteHasta: cotizacion.vigenteHasta ?? sumarDias(fechaEmision, 15),
    });
    setMostrarFormularioCliente(false);
    setConfirmarDescarteCotizacion(false);
    setError("");
    setMostrarFormulario(true);
  }

  async function guardarEImprimirCotizacion() {
    // Primero se validan los datos; luego se pide la impresora en el mismo clic (gesto del usuario). Si falla, no se guarda.
    if (!validarGestion()) return;
    if (soloEmitir) {
      // Celular y tablet: no se imprime; la cotización se emite y se imprime luego desde el listado.
      const guardada = await guardarGestion();
      if (guardada)
        alertas.exito(
          `Cotización ${guardada.codigo} emitida. Puedes imprimirla desde el listado.`,
        );
      return;
    }
    let preparada;
    try {
      preparada = await imprimirAlGuardar.preparar("TICKET");
    } catch (problema) {
      setError(mensajeErrorImpresion(problema));
      return;
    }
    const clienteNombreImpresion = cliente
      ? nombreCliente(cliente)
      : clienteInicialEdicionNombre;
    const guardada = await guardarGestion();
    if (guardada)
      await imprimirAlGuardar.imprimir(
        () => documentoDeCotizacion(guardada, clienteNombreImpresion),
        preparada,
      );
  }

  const listadoVistaProps = {
    busqueda,
    setBusqueda,
    desde: filtroVigenciaDesde,
    setDesde: setFiltroVigenciaDesde,
    hasta: filtroVigenciaHasta,
    setHasta: setFiltroVigenciaHasta,
    cotizaciones: cotizacionesFiltradas,
    cargando,
    estadoVisible: estadoVisibleCotizacion,
    documentoCompletado: documentoCotizacionCompletado,
    mensajeWhatsApp: (cotizacion: Cotizacion) =>
      crearMensajeWhatsApp(cotizacion, dinero),
    documentoImprimible: (cotizacion: Cotizacion) => () =>
      documentoDeCotizacion(cotizacion),
    prepararDocumento: abrirVentaCotizacion,
    puedeCrear,
    editar: editarCotizacion,
  };

  const modales = (
    <>
      {altaRepuesto.dialogo}
      {confirmarDescarteCotizacion && (
        <ConfirmarDescarteFormulario
          elemento={
            cotizacionActivaEdicion
              ? "los cambios de la cotización"
              : "la cotización"
          }
          detalle={
            cotizacionActivaEdicion
              ? "Si sales ahora, se perderán los cambios que ingresaste. La cotización original seguirá disponible. ¿Quieres descartarlos?"
              : undefined
          }
          accion={
            cotizacionActivaEdicion
              ? "Descartar cambios"
              : "Descartar cotización"
          }
          onSeguirEditando={() => setConfirmarDescarteCotizacion(false)}
          onDescartar={descartarCotizacion}
        />
      )}
      {mostrarFormularioCliente &&
        createPortal(
          <FormularioCliente
            numeroDocumentoInicial={
              /^\d+$/.test(clienteBusqueda.trim()) ? clienteBusqueda.trim() : ""
            }
            onGuardar={registrarYSeleccionarCliente}
            onCancelar={() => setMostrarFormularioCliente(false)}
          />,
          document.body,
        )}
    </>
  );

  // En edición el formulario es hijo directo del contenido, igual que en Órdenes de servicio, para compartir su maquetación.
  if (mostrarFormulario)
    return (
      <>
        {error && <NotificacionFlotante mensaje={error} />}
        <CotizacionEditor
          productos={productos}
          buscandoProductos={buscandoProductos}
          productosRecientes={productosRecientes}
          onAgregarProductoReciente={(item) =>
            void agregarProductoReciente(item)
          }
          busquedaProducto={busquedaProducto}
          onBusquedaProductoChange={setBusquedaProducto}
          onAgregarProducto={agregarProducto}
          onCrearRepuesto={() => void altaRepuesto.abrir()}
          dinero={dinero}
          fechaEmision={fechaEmisionCotizacion}
          consultandoSerie={consultandoSerieCotizacion}
          errorConsultaSerie={errorConsultaSerieCotizacion}
          codigoPrevisualizado={codigoCotizacionPrevisualizado}
          cliente={cliente}
          clienteInicialId={clienteInicialEdicionId}
          clienteInicialNombre={clienteInicialEdicionNombre}
          nombreCliente={nombreCliente}
          tipoDocumentoBusqueda={tipoDocumentoBusqueda}
          onTipoDocumentoBusquedaChange={cambiarTipoDocumentoBusqueda}
          clienteBusqueda={clienteBusqueda}
          onClienteBusquedaChange={cambiarBusquedaClienteCotizacion}
          clienteBusquedaConsultada={clienteBusquedaConsultada}
          onBuscarCliente={ejecutarBusquedaCliente}
          onKeyDownBusquedaCliente={manejarEnterBusquedaCliente}
          buscandoClientes={buscandoClientes}
          clientes={clientes}
          onSeleccionarCliente={seleccionarClienteParaCotizacion}
          onLimpiarCliente={limpiarClienteParaCotizacion}
          onAgregarCliente={() => {
            setError("");
            setMostrarFormularioCliente(true);
          }}
          vigenteHasta={vigenteHasta}
          onVigenteHastaChange={setVigenteHasta}
          lineas={lineas}
          onAgregarServicio={agregarServicioCotizacion}
          onActualizarLinea={actualizarLineaCotizacion}
          onEliminarLinea={eliminarLineaCotizacion}
          observacion={observacion}
          onObservacionChange={setObservacion}
          totales={totales}
          onCerrar={cerrarFormularioGestion}
          onGuardar={() => void guardarEImprimirCotizacion()}
          guardando={guardando}
          editando={Boolean(cotizacionActivaEdicion)}
          soloEmitir={soloEmitir}
        />
        {modales}
      </>
    );

  return (
    <section className="flex min-h-0 min-w-0 w-full flex-1 flex-col gap-[18px] text-[#173653] [&_button]:!cursor-pointer [&_:is(button,input,select,textarea):focus-visible]:outline-[3px] [&_:is(button,input,select,textarea):focus-visible]:outline-offset-2">
      {error && <NotificacionFlotante mensaje={error} />}
      <GestionListadoVista {...listadoVistaProps} />
      {puedeCrear && (
        <RegistrarAccionPrincipal
          etiqueta="Crear cotización"
          onClick={nuevaGestion}
        />
      )}
      {modales}
    </section>
  );
}
