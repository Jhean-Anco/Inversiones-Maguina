import "./ficha-unidad-campos.css";
import {
  CAMPOS_FICHA,
  type FichaUnidad,
} from "../../domain/mototaxis/ficha-unidad";

type Props = {
  titulo: string;
  ficha: FichaUnidad;
  alCambiar: (cambios: Partial<FichaUnidad>) => void;
  /** Marca en rojo los datos vacíos, después de intentar guardar. */
  marcarFaltantes?: boolean;
};

/** Los nueve datos de una mototaxi física que aparecen en el comprobante. Quien guarda los valida y avisa con las alertas del sistema. */
export function FichaUnidadCampos({
  titulo,
  ficha,
  alCambiar,
  marcarFaltantes = false,
}: Props) {
  return (
    <fieldset className="ficha-unidad">
      <legend>{titulo}</legend>
      <div className="ficha-unidad-campos">
        {CAMPOS_FICHA.map(({ campo, etiqueta, maximo, ejemplo }) => (
          <label className={`os-campo es-${campo}`} key={campo}>
            {etiqueta} *
            <input
              aria-label={`${etiqueta} de ${titulo}`}
              aria-required="true"
              aria-invalid={marcarFaltantes && !ficha[campo].trim()}
              autoComplete="off"
              maxLength={maximo}
              placeholder={ejemplo}
              inputMode={campo === "anioModelo" ? "numeric" : undefined}
              value={ficha[campo]}
              onChange={(evento) =>
                alCambiar({
                  [campo]:
                    campo === "anioModelo"
                      ? evento.target.value.replace(/\D/g, "")
                      : evento.target.value.toLocaleUpperCase("es-PE"),
                })
              }
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
