import "./unidad-mototaxi-venta.css";
import { Bike, CheckCircle2, Plus, RefreshCw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { FichaUnidadCampos } from "../../components/mototaxis/ficha-unidad-campos";
import { NotificacionFlotante } from "../../components/ui/notificacion-flotante/notificacion-flotante";
import {
  datosFicha,
  fichaInicial,
  problemaFichas,
} from "../../domain/mototaxis/ficha-unidad";
import {
  servicioIngresos,
  type MototaxiParaIngreso,
  type UnidadVendible,
} from "../../services/ingresos.service";
import {
  hexColorMototaxi,
  servicioMototaxis,
} from "../../services/mototaxis.service";

type Props = {
  modelo: MototaxiParaIngreso;
  /** Boleta y factura: sin los datos de la mototaxi no se puede emitir. */
  fichaObligatoria: boolean;
  nombre: string;
  unidadId?: string;
  /** Series ya elegidas en otras líneas de la misma venta. */
  ocupadas: string[];
  onElegir: (unidadId: string | undefined) => void;
};

const datosVisibles = (unidad: UnidadVendible) =>
  [
    ["Motor", unidad.numeroMotor],
    ["Año", unidad.anioModelo],
    ["Categoría", unidad.categoriaVehicular],
    ["Fórmula rodante", unidad.formulaRodante],
    ["Combustible", unidad.combustible],
    ["Torque", unidad.torque],
    ["Carrocería", unidad.carroceria],
  ] as const;
const Color = ({ color }: { color: string }) => (
  <span className="venta-unidad-color">
    <i style={{ background: hexColorMototaxi(color) }} aria-hidden="true" />
    {color}
  </span>
);
const mensaje = (problema: unknown, alterno: string) =>
  problema instanceof Error ? problema.message : alterno;

/** Elige la mototaxi física que se vende; su ficha es la que sale en el comprobante. */
export function UnidadMototaxiVenta({
  modelo,
  fichaObligatoria,
  nombre,
  unidadId,
  ocupadas,
  onElegir,
}: Props) {
  const modeloId = modelo.mototaxiModeloId;
  const [unidades, setUnidades] = useState<UnidadVendible[] | null>(null);
  const [error, setError] = useState("");
  const [faltan, setFaltan] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [ficha, setFicha] = useState(() => fichaInicial(modelo));
  const [costo, setCosto] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    setUnidades(null);
    setError("");
    setFallo(false);
    void servicioIngresos
      .unidadesMototaxi(modeloId)
      .then((datos) => {
        if (vigente) setUnidades(datos);
      })
      .catch((problema) => {
        if (vigente) {
          setUnidades([]);
          setFallo(true);
          setError(
            mensaje(problema, "No se pudieron cargar las series disponibles."),
          );
        }
      });
    return () => {
      vigente = false;
    };
  }, [modeloId]);

  async function registrarFicha() {
    const problema = problemaFichas([ficha]);
    if (problema) {
      setFaltan(true);
      setError(problema);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      const creada = await servicioMototaxis.registrarFicha(modeloId, {
        ...datosFicha(ficha),
        costoAdquisicion: costo || undefined,
      });
      setUnidades(await servicioIngresos.unidadesMototaxi(modeloId));
      onElegir(creada.id);
      setRegistrando(false);
      setFaltan(false);
      setFicha(fichaInicial(modelo));
      setCosto("");
    } catch (problemaRegistro) {
      setError(mensaje(problemaRegistro, "No se pudo registrar la ficha."));
    } finally {
      setGuardando(false);
    }
  }

  const elegida = unidades?.find((unidad) => unidad.id === unidadId);
  const libres =
    unidades?.filter(
      (unidad) => unidad.id === unidadId || !ocupadas.includes(unidad.id),
    ) ?? [];
  // Con stock pero sin datos registrados (p. ej. ingresó por un ajuste): se piden aquí mismo.
  const sinRegistradas = unidades !== null && libres.length === 0;
  const mostrarFicha =
    !elegida && (registrando || (sinRegistradas && fichaObligatoria && !fallo));
  const porRegistrar = (unidades?.length ?? 0) < modelo.stockDisponible;
  return (
    <div className="venta-unidad">
      {error && (
        <NotificacionFlotante
          tipo={faltan ? "advertencia" : "error"}
          titulo={faltan ? "Faltan datos de la mototaxi" : undefined}
          mensaje={error}
          onCerrar={() => setError("")}
        />
      )}

      {!unidades && (
        <p className="venta-unidad-ayuda">Cargando mototaxis disponibles…</p>
      )}

      {elegida && (
        <div className="venta-unidad-elegida">
          <header>
            <span className="venta-unidad-lista">
              <CheckCircle2 aria-hidden="true" size={15} />
              Lista para vender
            </span>
            <strong>Serie {elegida.vin}</strong>
            <Color color={elegida.color} />
            <button type="button" onClick={() => onElegir(undefined)}>
              <RefreshCw aria-hidden="true" size={14} />
              Cambiar
            </button>
          </header>
          <dl>
            {datosVisibles(elegida).map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt>{etiqueta}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {!elegida && !registrando && libres.length > 0 && (
        <>
          <p className="venta-unidad-ayuda">
            <Bike aria-hidden="true" size={15} />
            Elige la mototaxi que vas a entregar{" "}
            <span className="os-contador">
              {libres.length}{" "}
              {libres.length === 1 ? "disponible" : "disponibles"}
            </span>
          </p>
          <div
            className="venta-unidad-opciones"
            role="group"
            aria-label={`Mototaxis disponibles de ${nombre}`}
          >
            {libres.map((unidad) => (
              <button
                type="button"
                key={unidad.id}
                aria-label={`Vender la serie ${unidad.vin}`}
                onClick={() => onElegir(unidad.id)}
              >
                <strong>{unidad.vin}</strong>
                <small>
                  Motor {unidad.numeroMotor} · {unidad.anioModelo}
                </small>
                <Color color={unidad.color} />
              </button>
            ))}
          </div>
        </>
      )}

      {!elegida && unidades && !mostrarFicha && porRegistrar && (
        <button
          type="button"
          className="venta-unidad-enlace"
          onClick={() => setRegistrando(true)}
        >
          <Plus aria-hidden="true" size={15} strokeWidth={2.4} />
          Registrar los datos de otra mototaxi en stock
        </button>
      )}

      {mostrarFicha && (
        <div
          className="venta-unidad-registro"
          onKeyDown={(evento) => {
            if (
              evento.key === "Enter" &&
              evento.target instanceof HTMLInputElement
            )
              evento.preventDefault();
          }}
        >
          <p className="venta-unidad-ayuda">
            <Bike aria-hidden="true" size={15} />
            Completa los datos de la mototaxi que vas a entregar: saldrán en el
            comprobante.
          </p>
          <FichaUnidadCampos
            titulo={nombre}
            ficha={ficha}
            marcarFaltantes={faltan}
            alCambiar={(cambios) =>
              setFicha((actual) => ({ ...actual, ...cambios }))
            }
          />
          <div className="venta-unidad-pie">
            <label className="os-campo">
              Costo de compra (S/)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={costo}
                placeholder="Vacío: última compra"
                onChange={(evento) => setCosto(evento.target.value)}
              />
            </label>
            {registrando && (
              <button
                type="button"
                className="os-cancelar"
                disabled={guardando}
                onClick={() => {
                  setRegistrando(false);
                  setFaltan(false);
                  setError("");
                }}
              >
                Cancelar registro
              </button>
            )}
            <button
              type="button"
              className="venta-unidad-guardar"
              disabled={guardando}
              onClick={() => void registrarFicha()}
            >
              <Save aria-hidden="true" size={16} />
              {guardando ? "Guardando datos…" : "Guardar y usar esta mototaxi"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
