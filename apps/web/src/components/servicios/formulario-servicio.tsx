import { Save } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Campo, Contador, TarjetaFormulario, clasesBoton } from "../catalogo/campos-catalogo";
import { Dialogo } from "../ui/dialogo/dialogo";
import { NotificacionFlotante } from "../ui/notificacion-flotante/notificacion-flotante";
import { useConfirmarCancelacionFormulario } from "../../hooks/use-confirmar-cancelacion-formulario";
import { servicioServiciosCatalogo, type AfectacionServicio, type ServicioCatalogo } from "../../services/inventario/servicios-catalogo.service";

type Props = {
  servicio?: ServicioCatalogo | null;
  /** Alta rápida desde un formulario: precarga el nombre buscado. */
  nombreInicial?: string;
  alCerrar: () => void;
  alGuardar: (servicio: ServicioCatalogo) => void;
};

/** Alta y edición de un servicio del catálogo (se usa en Catálogos › Servicios y en el alta rápida de los formularios). */
export function FormularioServicio({ servicio, nombreInicial = "", alCerrar, alGuardar }: Props) {
  const [nombre, setNombre] = useState(servicio?.nombre ?? nombreInicial.trim());
  const [descripcion, setDescripcion] = useState(servicio?.descripcion ?? "");
  const [precio, setPrecio] = useState(servicio ? Number(servicio.precio).toFixed(2) : "");
  const [afectacionIgv, setAfectacionIgv] = useState<AfectacionServicio>(servicio?.afectacionIgv ?? "GRAVADO");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const formulario = useRef<HTMLFormElement>(null);
  const cancelar = useConfirmarCancelacionFormulario(formulario, alCerrar, servicio ? "los cambios del servicio" : "el servicio", JSON.stringify([nombre, descripcion, precio, afectacionIgv]));

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardando) return;
    setError(""); setGuardando(true);
    const datos = { nombre: nombre.trim(), descripcion: descripcion.trim() || null, precio: Number(precio || 0).toFixed(2), afectacionIgv };
    try {
      alGuardar(servicio ? await servicioServiciosCatalogo.actualizar(servicio.id, datos) : await servicioServiciosCatalogo.crear(datos));
    } catch (problema) {
      setError(problema instanceof Error ? problema.message : "No se pudo guardar el servicio.");
    } finally { setGuardando(false); }
  }

  return <>
    {cancelar.dialogo}
    <Dialogo kicker="CATÁLOGO DE SERVICIOS" titulo={servicio ? "Editar servicio" : "Nuevo servicio"} subtitulo="Solo los datos marcados con * son obligatorios."
      ancho="md" cerrable={!guardando} onCerrar={cancelar.solicitarCancelacion}
      pie={<div className="flex w-full gap-2 sm:justify-end">
        <button type="button" className={`${clasesBoton.secundario} max-sm:!w-auto max-sm:flex-1`} disabled={guardando} onClick={cancelar.solicitarCancelacion}>Cancelar</button>
        <button type="submit" form="servicio-catalogo-form" className={`${clasesBoton.principal} max-sm:!w-auto max-sm:flex-[2]`} disabled={guardando}><Save className="size-4" aria-hidden="true" />{guardando ? "Guardando…" : servicio ? "Guardar cambios" : "Crear servicio"}</button>
      </div>}>
      <form id="servicio-catalogo-form" ref={formulario} className="grid gap-4 text-[#142b42]" aria-busy={guardando} onSubmit={(evento) => void guardar(evento)}>
        {error && <NotificacionFlotante mensaje={error} onCerrar={() => setError("")} />}
        <TarjetaFormulario paso={1} titulo="Datos del servicio" descripcion={servicio ? `Código ${servicio.codigo}` : "El código se asigna al guardar."} columnas={2}>
          <Campo id="servicio-nombre" etiqueta="Nombre del servicio" requerido completo>
            {(p) => <input {...p} required minLength={2} maxLength={240} placeholder="Ej. Cambio de aceite de motor" value={nombre} onChange={(e) => setNombre(e.target.value)} />}
          </Campo>
          <Campo id="servicio-precio" etiqueta="Precio sugerido (S/)" requerido ayuda="Se puede ajustar en cada venta, cotización u orden.">
            {(p) => <input {...p} type="number" required min="0" step="0.01" inputMode="decimal" placeholder="Ej. 25.00" value={precio} onChange={(e) => setPrecio(e.target.value)} />}
          </Campo>
          <Campo id="servicio-igv" etiqueta="Operación IGV" requerido tipo="select">
            {(p) => <select {...p} value={afectacionIgv} onChange={(e) => setAfectacionIgv(e.target.value as AfectacionServicio)}>
              <option value="GRAVADO">Gravado</option><option value="EXONERADO">Exonerado</option><option value="INAFECTO">Inafecto</option>
            </select>}
          </Campo>
          <Campo id="servicio-descripcion" etiqueta="Descripción" opcional completo tipo="area">
            {(p) => <textarea {...p} maxLength={500} placeholder="Ej. Incluye mano de obra y revisión de filtro; no incluye el aceite." value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />}
          </Campo>
          <div className="col-span-full -mt-2 grid"><Contador valor={descripcion} maximo={500} /></div>
        </TarjetaFormulario>
      </form>
    </Dialogo>
  </>;
}
