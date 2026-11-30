import { Plus, Search, Wrench } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { clasesBoton } from "../catalogo/campos-catalogo";
import { monedaInventario } from "../inventario/dialogo-catalogo";
import { Dialogo } from "../ui/dialogo/dialogo";
import { servicioServiciosCatalogo, type ServicioCatalogo, type ServicioElegido } from "../../services/inventario/servicios-catalogo.service";
import { FormularioServicio } from "./formulario-servicio";

export type { ServicioElegido };

type Props = {
  /** Agrega la línea con los datos del servicio del catálogo. */
  alElegir: (servicio: ServicioElegido) => void;
  /** Agrega una línea de servicio vacía, escrita a mano (comportamiento anterior). */
  alLibre: () => void;
};

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es-PE");
const MAX_RESULTADOS = 30;

/**
 * Selector de servicios del catálogo para ventas, cotizaciones, órdenes y notas de venta.
 * Devuelve `{ abrir, dialogo }`: se pasa `onClick={abrir}` al botón «Agregar servicio» y se renderiza `{dialogo}`.
 * Si no hay coincidencias ofrece «Crear servicio «X»» (alta rápida) y siempre permite un servicio libre.
 */
export function useSelectorServicio({ alElegir, alLibre }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [servicios, setServicios] = useState<ServicioCatalogo[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errorCarga, setErrorCarga] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [creando, setCreando] = useState(false);

  async function cargar() {
    setCargando(true); setErrorCarga("");
    try { setServicios(await servicioServiciosCatalogo.listar({ estado: "ACTIVOS" })); }
    catch (problema) { setErrorCarga(problema instanceof Error ? problema.message : "No se pudo cargar el catálogo de servicios."); }
    finally { setCargando(false); }
  }

  function abrir() {
    setBusqueda(""); setAbierto(true);
    // Se recarga en cada apertura para incluir los servicios creados desde otras pantallas.
    void cargar();
  }

  const cerrar = () => { setAbierto(false); setCreando(false); };
  const elegir = (servicio: ServicioCatalogo) => {
    cerrar();
    alElegir({ descripcion: servicio.nombre, precio: Number(servicio.precio).toFixed(2), afectacionIgv: servicio.afectacionIgv });
  };

  const resultados = useMemo(() => {
    const termino = normalizar(busqueda.trim());
    return (servicios ?? []).filter((item) => !termino || normalizar(`${item.nombre} ${item.codigo} ${item.descripcion ?? ""}`).includes(termino)).slice(0, MAX_RESULTADOS);
  }, [servicios, busqueda]);
  const consulta = busqueda.trim();

  const dialogo = !abierto ? null : creando
    ? <FormularioServicio nombreInicial={consulta} alCerrar={() => setCreando(false)} alGuardar={(creado) => { setServicios((actuales) => [...(actuales ?? []), creado]); elegir(creado); }} />
    : <Dialogo kicker="CATÁLOGO DE SERVICIOS" titulo="Agregar servicio" subtitulo="Elige un servicio del catálogo o agrega uno escrito a mano." ancho="md" onCerrar={cerrar}
      pie={<div className="flex w-full gap-2 sm:justify-end">
        <button type="button" className={`${clasesBoton.secundario} max-sm:!w-auto max-sm:flex-1`} onClick={cerrar}>Cancelar</button>
        <button type="button" className={`${clasesBoton.secundario} max-sm:!w-auto max-sm:flex-[2]`} onClick={() => { cerrar(); alLibre(); }}><Plus className="size-4" aria-hidden="true" />Servicio sin catálogo</button>
      </div>}>
      <div className="grid gap-3 text-[#142b42]">
        <label className="relative block">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#52697d]" />
          <input type="search" autoFocus autoComplete="off" aria-label="Buscar servicio del catálogo" placeholder="Buscar servicio por nombre o código…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            className="box-border h-[46px] w-full rounded-[10px] border border-[#c5d1db] bg-white pl-9 pr-3 text-[14px] outline-none focus:border-[#2878b9] focus:shadow-[0_0_0_3px_#2878b933]"
            onKeyDown={(e) => { if (e.key === "Enter" && resultados.length === 1) { e.preventDefault(); elegir(resultados[0]); } }} />
        </label>
        {cargando && !servicios ? <p role="status" className="m-0 text-sm text-[#52697d]">Cargando servicios…</p>
          : errorCarga && !servicios ? <div className="grid justify-items-start gap-2"><p role="alert" className="m-0 text-sm text-[#9b2c2c]">{errorCarga}</p><button type="button" className={clasesBoton.secundario} onClick={() => void cargar()}>Reintentar</button></div>
          : resultados.length ? <ul className="m-0 grid list-none gap-1.5 p-0" aria-label="Servicios del catálogo">
            {resultados.map((item) => <li key={item.id}>
              <button type="button" onClick={() => elegir(item)} className="flex w-full items-center gap-3 rounded-[10px] border border-[#dbe3e9] bg-white px-3 py-2.5 text-left hover:border-[#8eacc9] hover:bg-[#f5f9fd] focus-visible:border-[#2878b9] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_#2878b933]">
                <Wrench aria-hidden="true" className="size-4 shrink-0 text-[#52697d]" />
                <span className="grid min-w-0 flex-1"><strong className="truncate text-[14px] text-[#142b42]">{item.nombre}</strong>{item.descripcion && <small className="truncate text-[11px] text-[#6d8093]">{item.descripcion}</small>}</span>
                <span className="shrink-0 text-[14px] font-bold text-[#0b2545] [font-variant-numeric:tabular-nums]">{monedaInventario(item.precio)}</span>
              </button>
            </li>)}
          </ul>
          : <div className="grid justify-items-start gap-2 rounded-[10px] border border-dashed border-[#c5d1db] bg-[#f8fafc] p-3">
            <strong className="text-[14px]">{consulta ? `No encontramos «${consulta}» en el catálogo` : "Aún no hay servicios en el catálogo"}</strong>
            {consulta && consulta.length >= 2 && <button type="button" className="os-crear-repuesto inline-flex h-[38px] items-center gap-2 rounded-[10px] border-0 bg-[#0b2545] px-4 text-[13px] font-bold text-white" onClick={() => setCreando(true)}><Plus className="size-4" aria-hidden="true" />Crear servicio «{consulta}»</button>}
          </div>}
      </div>
    </Dialogo>;

  return { abrir, dialogo };
}

/** Botón «Agregar servicio» con el selector del catálogo integrado. `alAgregar()` sin datos = servicio libre. */
export function BotonAgregarServicio({ className, alAgregar, children }: { className: string; alAgregar: (datos?: ServicioElegido) => void; children: ReactNode }) {
  const selector = useSelectorServicio({ alElegir: (datos) => alAgregar(datos), alLibre: () => alAgregar() });
  return <>
    <button type="button" className={className} onClick={selector.abrir}>{children}</button>
    {selector.dialogo}
  </>;
}
