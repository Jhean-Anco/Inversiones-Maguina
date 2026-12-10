import { ChevronDown, Pencil, Power } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { monedaInventario } from "../../components/inventario/dialogo-catalogo";
import { FormularioServicio } from "../../components/servicios/formulario-servicio";
import { RegistrarAccionPrincipal } from "../../components/ui/accion-principal/accion-principal";
import { BotonAccion } from "../../components/ui/boton-accion";
import { ListadoMaestro } from "../../components/ui/listado-maestro/listado-maestro";
import { NotificacionFlotante } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import {
  servicioServiciosCatalogo,
  type ServicioCatalogo,
} from "../../services/inventario/servicios-catalogo.service";
import { inventarioMototaxisClasses as c } from "../inventario-mototaxis-page/inventario-mototaxis-page-classes";
import { ventasClasses as v } from "../ventas-page/ventas-classes";
import "../mototaxis-page/mototaxis-listado.css";

// Colores fijos de estado (iguales en todos los catálogos).
const tonosEstado = {
  activo: {
    caja: "border-[#b3d8c4] bg-[#e4f3ec] text-[#1b5e40]",
    punto: "bg-[#1b5e40]",
  },
  inactivo: {
    caja: "border-[#dbe3e9] bg-[#f3f6f9] text-[#52697d]",
    punto: "bg-[#52697d]",
  },
};
const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es-PE");

/** Catálogos › Servicios: mano de obra con precio sugerido para ventas, cotizaciones y órdenes. */
export function ServiciosPage({ permisos }: { permisos: readonly string[] }) {
  const [servicios, setServicios] = useState<ServicioCatalogo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<"ACTIVOS" | "INACTIVOS">("ACTIVOS");
  const [formulario, setFormulario] = useState<{
    servicio: ServicioCatalogo | null;
  } | null>(null);
  const puedeCrear = permisos.includes("INVENTARIO.CREAR");
  const puedeEditar = permisos.includes("INVENTARIO.EDITAR");

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setServicios(await servicioServiciosCatalogo.listar({ estado: "TODOS" }));
      setError("");
    } catch (problema) {
      setError(
        problema instanceof Error
          ? problema.message
          : "No se pudo cargar el catálogo de servicios.",
      );
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const conteos = useMemo(
    () => ({
      activos: servicios.filter((item) => item.activo).length,
      inactivos: servicios.filter((item) => !item.activo).length,
    }),
    [servicios],
  );
  const visibles = useMemo(() => {
    const termino = normalizar(busqueda.trim());
    return servicios.filter(
      (item) =>
        item.activo === (estado === "ACTIVOS") &&
        (!termino ||
          normalizar(
            `${item.nombre} ${item.codigo} ${item.descripcion ?? ""}`,
          ).includes(termino)),
    );
  }, [servicios, busqueda, estado]);

  async function cambiarEstado(servicio: ServicioCatalogo) {
    if (
      !window.confirm(
        servicio.activo
          ? `¿Desactivar ${servicio.nombre}? Ya no aparecerá al agregar servicios.`
          : `¿Activar ${servicio.nombre}?`,
      )
    )
      return;
    try {
      const actualizado = await servicioServiciosCatalogo.actualizar(
        servicio.id,
        { activo: !servicio.activo },
      );
      setServicios((actuales) =>
        actuales.map((item) =>
          item.id === actualizado.id ? actualizado : item,
        ),
      );
      setMensaje(
        actualizado.activo ? "Servicio activado." : "Servicio desactivado.",
      );
    } catch (problema) {
      setError(
        problema instanceof Error
          ? problema.message
          : "No se pudo cambiar el estado del servicio.",
      );
    }
  }

  return (
    <section className={`${c.page} mototaxis-listado`}>
      {puedeCrear && (
        <RegistrarAccionPrincipal
          etiqueta="Nuevo servicio"
          onClick={() => {
            setError("");
            setFormulario({ servicio: null });
          }}
        />
      )}
      <div className={v.filtrosLinea}>
        <label
          className={`${v.search} ${v.buscadorLinea} listado-maestro-busqueda-icono`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, código o descripción"
            aria-label="Buscar servicio"
          />
        </label>
        <label className={`${v.selectField} ${v.selectLinea}`}>
          <select
            aria-label="Filtrar por estado"
            value={estado}
            onChange={(e) =>
              setEstado(e.target.value as "ACTIVOS" | "INACTIVOS")
            }
          >
            <option value="ACTIVOS">Activos ({conteos.activos})</option>
            <option value="INACTIVOS">Inactivos ({conteos.inactivos})</option>
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
      </div>
      <ListadoMaestro<ServicioCatalogo>
        variante="tabla"
        titulo="Servicios"
        registros={visibles}
        paginacion={{ modo: "local" }}
        resetKey={`${busqueda}|${estado}`}
        cargando={cargando}
        error={formulario ? undefined : error}
        claseCabecera={v.header}
        centrarCeldas={false}
        claseTabla={`${v.table} mototaxis-tabla`}
        claseContenedor={v.tableScroll}
        vacio={
          <div className={v.empty}>
            <strong>No hay servicios para mostrar</strong>
            <span>
              {busqueda.trim()
                ? "Prueba con otra búsqueda."
                : estado === "ACTIVOS"
                  ? "Registra el primer servicio del catálogo."
                  : "No hay servicios desactivados."}
            </span>
          </div>
        }
        encabezadoTabla={
          <tr>
            <th>Servicio</th>
            <th>Descripción</th>
            <th>Precio sugerido</th>
            <th>Estado</th>
            {puedeEditar && <th>Acciones</th>}
          </tr>
        }
        renderizarFila={(item) => {
          const tono = item.activo ? tonosEstado.activo : tonosEstado.inactivo;
          return (
            <tr key={item.id}>
              <td>
                <strong className={v.documentCode}>{item.nombre}</strong>
                <small className={v.minorText}>{item.codigo}</small>
              </td>
              <td className="max-w-[320px]">
                <span
                  className="line-clamp-2 !whitespace-normal text-[13px]"
                  title={item.descripcion ?? undefined}
                >
                  {item.descripcion?.trim() || (
                    <span className="text-[11px] text-[#6d8093]">
                      Sin descripción
                    </span>
                  )}
                </span>
              </td>
              <td>
                <span className={v.total}>{monedaInventario(item.precio)}</span>
              </td>
              <td>
                <span className={`${v.status} ${tono.caja}`}>
                  <i
                    className={`h-[7px] w-[7px] rounded-full ${tono.punto}`}
                    aria-hidden="true"
                  />
                  {item.activo ? "Activo" : "Inactivo"}
                </span>
              </td>
              {puedeEditar && (
                <td>
                  <div className={v.rowActions}>
                    <BotonAccion
                      etiqueta={`Editar ${item.nombre}`}
                      tono="informativa"
                      icono={<Pencil aria-hidden="true" />}
                      onClick={() => {
                        setError("");
                        setFormulario({ servicio: item });
                      }}
                    />
                    <BotonAccion
                      etiqueta={`${item.activo ? "Desactivar" : "Activar"} ${item.nombre}`}
                      tono={item.activo ? "peligro" : "positiva"}
                      icono={<Power aria-hidden="true" />}
                      onClick={() => void cambiarEstado(item)}
                    />
                  </div>
                </td>
              )}
            </tr>
          );
        }}
      />
      {formulario && (
        <FormularioServicio
          servicio={formulario.servicio}
          alCerrar={() => setFormulario(null)}
          alGuardar={(guardado) => {
            setServicios((actuales) =>
              [
                ...actuales.filter((item) => item.id !== guardado.id),
                guardado,
              ].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
            );
            setMensaje(
              formulario.servicio
                ? "Servicio actualizado."
                : `Servicio ${guardado.codigo} creado.`,
            );
            setFormulario(null);
          }}
        />
      )}
      {mensaje && (
        <NotificacionFlotante
          tipo="exito"
          mensaje={mensaje}
          onCerrar={() => setMensaje("")}
        />
      )}
    </section>
  );
}
