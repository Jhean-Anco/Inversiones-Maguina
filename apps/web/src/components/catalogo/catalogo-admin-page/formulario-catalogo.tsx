import { ChevronDown } from "lucide-react";
import type { FormEvent } from "react";
import { cn } from "../../../lib/utils";
import type { RegistroCatalogo, UsoMarca } from "../../../services/inventario/catalogos.service";
import { catalogAdminClasses as ui } from "./catalogo-admin-classes";

const LIMITE_NOMBRE = 100;
const usos: { valor: UsoMarca; opcion: string; etiqueta: string; ayuda: string }[] = [
  { valor: "REPUESTOS", opcion: "Repuestos", etiqueta: "Repuestos", ayuda: "Solo aparecerá al registrar repuestos." },
  { valor: "MOTOTAXIS", opcion: "Mototaxis", etiqueta: "Mototaxis", ayuda: "Solo aparecerá al registrar modelos de mototaxi." },
  { valor: "AMBOS", opcion: "Ambos", etiqueta: "Repuestos y mototaxis", ayuda: "Aparecerá en repuestos y en modelos de mototaxi." },
];
export const etiquetaUso = (uso?: UsoMarca | null) => usos.find((item) => item.valor === (uso ?? "AMBOS"))?.etiqueta ?? "Repuestos y mototaxis";

type Props = {
  esMarca: boolean;
  ejemplo: string;
  nombre: string;
  uso: UsoMarca | "";
  original: RegistroCatalogo | null;
  duplicado: RegistroCatalogo | null;
  alCambiarNombre: (nombre: string) => void;
  alCambiarUso: (uso: UsoMarca | "") => void;
  alGuardar: (evento: FormEvent<HTMLFormElement>) => void;
};

/** Alta y edición de categorías y marcas con la base visual de los formularios `os-*`. */
export function FormularioCatalogo({ esMarca, ejemplo, nombre, uso, original, duplicado, alCambiarNombre, alCambiarUso, alGuardar }: Props) {
  const singular = esMarca ? "marca" : "categoría";
  const ayudaUso = usos.find((item) => item.valor === uso)?.ayuda ?? "Elige dónde se podrá seleccionar la marca.";
  const ayudaNombre = duplicado
    ? `Ya existe una ${singular} llamada «${duplicado.nombre}»${duplicado.activo ? "" : " (inactiva)"}.`
    : esMarca ? "Así se mostrará al registrar productos." : "Agrupa los repuestos del inventario.";

  return <form id="catalogo-form" className={ui.formulario} onSubmit={alGuardar}>
    {original && <dl className={ui.datosActuales} aria-label={`Datos actuales de la ${singular}`}>
      <div><dt>Nombre actual</dt><dd title={original.nombre}>{original.nombre}</dd></div>
      <div><dt>Estado</dt><dd>
        <span className={cn(ui.status, original.activo ? ui.statusActive : ui.statusInactive, "!mx-0")}>
          <i className={cn("h-[7px] w-[7px] rounded-full", original.activo ? ui.dotActive : ui.dotInactive)} aria-hidden="true" />{original.activo ? "Activa" : "Inactiva"}
        </span>
      </dd></div>
      {esMarca && <div className="col-span-2"><dt>Se usa en</dt><dd>{etiquetaUso(original.uso)}</dd></div>}
    </dl>}

    <label className={ui.campo}>
      <span>Nombre <b aria-hidden="true">*</b></span>
      <input className={cn(ui.input, duplicado && ui.inputError)} autoFocus value={nombre} onChange={(evento) => alCambiarNombre(evento.target.value)}
        maxLength={LIMITE_NOMBRE} minLength={2} required placeholder={ejemplo} aria-invalid={Boolean(duplicado)} aria-describedby="catalogo-nombre-ayuda" />
      <span className={ui.ayudaFila}>
        <small id="catalogo-nombre-ayuda" className={duplicado ? ui.ayudaError : undefined}>{ayudaNombre}</small>
        <small className="tabular-nums">{nombre.length}/{LIMITE_NOMBRE}</small>
      </span>
    </label>

    {esMarca && <label className={ui.campo}>
      <span>Se usa en <b aria-hidden="true">*</b></span>
      <span className={ui.selectWrap}>
        <select className={ui.select} value={uso} onChange={(evento) => alCambiarUso(evento.target.value as UsoMarca | "")} required>
          <option value="">Elige el tipo de producto</option>
          {usos.map((item) => <option key={item.valor} value={item.valor}>{item.opcion}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
      <span className={ui.ayudaFila}><small>{ayudaUso}</small></span>
    </label>}
  </form>;
}
