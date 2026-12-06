import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { numeroCantidad } from "../utilidades/cantidad";
import { useNavigate } from "react-router-dom";
import { ErrorApi } from "../services/api-cliente";
import { tamanioTablaInicial } from "../components/ui/listado-maestro/paginacion-responsive";
import { useCatalogoRecientes, type CatalogoReciente, MAX_RESULTADOS_CATALOGO, MIN_CARACTERES_BUSQUEDA_CATALOGO } from "../components/catalogo/use-catalogo-recientes";
import { servicioMovimientosStock, type PaginaMovimientosStock, type ProductoParaAjuste } from "../services/inventario/movimientos-stock.service";
import { validarLineas, type LineaAjuste, type TipoAjuste } from "../components/inventario/lineas-ajuste";

export const MOTIVOS_AJUSTE = [
  { codigo: "INVENTARIO_FISICO", nombre: "Conteo de inventario" },
  { codigo: "MERMA", nombre: "Merma" },
  { codigo: "DANIO", nombre: "Producto dañado" },
  { codigo: "PERDIDA", nombre: "Pérdida" },
  { codigo: "DEVOLUCION", nombre: "Devolución" },
  { codigo: "CORRECCION", nombre: "Corrección de registro" },
  { codigo: "OTRO", nombre: "Otro motivo" },
] as const;

export const motivoVisible = (codigo: string | null) => MOTIVOS_AJUSTE.find((motivo) => motivo.codigo === codigo)?.nombre ?? codigo ?? "—";

export function useMovimientosStock() {
  const navegar = useNavigate();
  const [paginaDatos, setPaginaDatos] = useState<PaginaMovimientosStock>(() => ({ items: [], total: 0, pagina: 1, porPagina: tamanioTablaInicial(), totalPaginas: 1 }));
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(tamanioTablaInicial);
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [productoBusqueda, setProductoBusqueda] = useState("");
  const [productosEncontrados, setProductosEncontrados] = useState<ProductoParaAjuste[]>([]);
  const [buscandoProductos, setBuscandoProductos] = useState(false);
  const [lineas, setLineas] = useState<LineaAjuste[]>([]);
  const [motivo, setMotivo] = useState<string>(MOTIVOS_AJUSTE[0].codigo);
  const [observacion, setObservacion] = useState("");
  const consultaActual = useRef(0);
  const catalogoRecienteRepuestos = useCatalogoRecientes("repuestos");

  const manejarError = useCallback((problema: unknown, alternativo: string) => {
    if (problema instanceof ErrorApi && problema.estado === 401) { navegar("/login", { replace: true }); return; }
    setError(problema instanceof Error ? problema.message : alternativo);
  }, [navegar]);

  const cargarPagina = useCallback(async () => {
    const consulta = ++consultaActual.current;
    setCargando(true);
    try {
      const resultado = await servicioMovimientosStock.listar(pagina, porPagina, busqueda, "AJUSTE");
      if (consulta !== consultaActual.current) return;
      setPaginaDatos(resultado);
      if (pagina > resultado.totalPaginas) setPagina(resultado.totalPaginas);
      setError("");
    } catch (problema) { if (consulta === consultaActual.current) manejarError(problema, "No se pudieron cargar los movimientos del inventario."); }
    finally { if (consulta === consultaActual.current) setCargando(false); }
  }, [pagina, porPagina, busqueda, manejarError]);

  useEffect(() => {
    const temporizador = window.setTimeout(() => { void cargarPagina(); }, busqueda ? 220 : 0);
    return () => window.clearTimeout(temporizador);
  }, [cargarPagina, busqueda]);

  useEffect(() => {
    const texto = productoBusqueda.trim();
    if (texto.length < MIN_CARACTERES_BUSQUEDA_CATALOGO) { setProductosEncontrados([]); setBuscandoProductos(false); return; }
    let vigente = true;
    setBuscandoProductos(true);
    const temporizador = window.setTimeout(() => {
      void servicioMovimientosStock.buscarProductos(texto).then((resultados) => { if (vigente) setProductosEncontrados(resultados.slice(0, MAX_RESULTADOS_CATALOGO)); })
        .catch((problema) => { if (vigente) manejarError(problema, "No se pudieron buscar productos."); })
        .finally(() => { if (vigente) setBuscandoProductos(false); });
    }, 200);
    return () => { vigente = false; window.clearTimeout(temporizador); };
  }, [productoBusqueda, manejarError]);

  function abrirNuevo() {
    setError(""); setProductoBusqueda(""); setProductosEncontrados([]); setLineas([]);
    setMotivo(MOTIVOS_AJUSTE[0].codigo); setObservacion(""); setModalAbierto(true);
  }
  function cerrarModal() { if (!guardando) { setModalAbierto(false); setError(""); } }
  function elegirProducto(producto: ProductoParaAjuste) {
    setProductoBusqueda(""); setProductosEncontrados([]); setError("");
    setLineas((actuales) => actuales.some((linea) => linea.id === producto.id)
      ? actuales.map((linea) => linea.id === producto.id ? { ...linea, cantidad: String(Number((numeroCantidad(linea.cantidad) + 1).toFixed(3))) } : linea)
      : [...actuales, {
      id: producto.id, nombre: producto.nombre, detalle: producto.marca, unidad: producto.unidad,
      actual: Number(producto.cantidadActual), saldoReferencia: producto.cantidadActual, tipo: "INGRESO", cantidad: "",
    }]);
    catalogoRecienteRepuestos.registrar({ id: producto.id, nombre: producto.nombre, codigo: producto.codigo, detalle: producto.marca });
  }
  async function elegirProductoReciente(reciente: CatalogoReciente) {
    try {
      const resultados = await servicioMovimientosStock.buscarProductos(reciente.codigo);
      const producto = resultados.find((actual) => actual.id === reciente.id);
      if (!producto) { setError("El producto ya no está disponible en el inventario."); return; }
      elegirProducto(producto);
    } catch (problema) { manejarError(problema, "No se pudo volver a cargar el producto."); }
  }
  function cambiarLinea(id: string, cambios: Partial<Pick<LineaAjuste, "tipo" | "cantidad">>) {
    setLineas((actuales) => actuales.map((linea) => linea.id === id ? { ...linea, ...cambios } : linea));
  }
  function quitarLinea(id: string) { setLineas((actuales) => actuales.filter((linea) => linea.id !== id)); }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault(); setError("");
    const problema = validarLineas(lineas, { enteros: false });
    if (problema) { setError(problema); return; }
    const datos = {
      lineas: lineas.map((linea) => ({
        productoId: linea.id, saldoEsperado: linea.saldoReferencia,
        ...(linea.tipo === "CONTEO" ? { cantidadContada: linea.cantidad.trim() } : { sentido: linea.tipo as Exclude<TipoAjuste, "CONTEO">, cantidad: linea.cantidad.trim() }),
      })),
      motivo, observacion: observacion.trim(),
    };
    setGuardando(true); setMensaje("");
    try {
      const resultado = await servicioMovimientosStock.crearAjustesLote(datos);
      const cantidadAjustes = resultado.ajustes.length;
      setMensaje(cantidadAjustes === 1 ? `Ajuste registrado. Saldo final: ${Number(resultado.ajustes[0].saldoFinal).toLocaleString("es-PE")} ${lineas[0].unidad}.` : `Ajuste registrado para ${cantidadAjustes} repuestos.`);
      setModalAbierto(false);
      if (pagina === 1) await cargarPagina();
      else setPagina(1);
    } catch (problema) { manejarError(problema, "No se pudo registrar el ajuste de inventario."); }
    finally { setGuardando(false); }
  }

  return {
    movimientos: paginaDatos.items, total: paginaDatos.total, pagina, porPagina, totalPaginas: paginaDatos.totalPaginas,
    desde: paginaDatos.total ? (pagina - 1) * porPagina + 1 : 0, hasta: Math.min(pagina * porPagina, paginaDatos.total),
    cargando, guardando, error, setError, mensaje, setMensaje, busqueda, setBusqueda,
    cambiarPagina: setPagina, cambiarPorPagina: (valor: number) => { if ([4, 6, 8, 10].includes(valor)) { setPorPagina(valor); setPagina(1); } },
    modalAbierto, abrirNuevo, cerrarModal, guardar, productoBusqueda, setProductoBusqueda,
    productosEncontrados, buscandoProductos, elegirProducto, productosRecientes: catalogoRecienteRepuestos.recientes, elegirProductoReciente,
    lineas, cambiarLinea, quitarLinea, motivo, setMotivo, observacion, setObservacion, motivoVisible,
  };
}

export type ModuloMovimientosStock = ReturnType<typeof useMovimientosStock>;
