import type { ModeloMototaxi } from "../../services/mototaxis.service";

/** Datos de una mototaxi física, tal como los exige la boleta o factura. `vin` es la SERIE. */
export type FichaUnidad = {
  vin: string;
  numeroMotor: string;
  anioModelo: string;
  color: string;
  categoriaVehicular: string;
  formulaRodante: string;
  combustible: string;
  torque: string;
  carroceria: string;
};

export const MAX_UNIDADES_COMPRA = 100;

export const CAMPOS_FICHA: {
  campo: keyof FichaUnidad;
  etiqueta: string;
  maximo: number;
  ejemplo: string;
}[] = [
  {
    campo: "vin",
    etiqueta: "Serie",
    maximo: 40,
    ejemplo: "Ej. MCG523LR8VADE0204",
  },
  {
    campo: "numeroMotor",
    etiqueta: "Motor",
    maximo: 100,
    ejemplo: "Ej. RXR26C4664",
  },
  { campo: "anioModelo", etiqueta: "Año", maximo: 4, ejemplo: "Ej. 2027" },
  { campo: "color", etiqueta: "Color", maximo: 60, ejemplo: "Ej. AZUL" },
  {
    campo: "categoriaVehicular",
    etiqueta: "Categoría",
    maximo: 10,
    ejemplo: "Ej. L5",
  },
  {
    campo: "formulaRodante",
    etiqueta: "Fórmula rodante",
    maximo: 20,
    ejemplo: "Ej. 3X2",
  },
  {
    campo: "combustible",
    etiqueta: "Combustible",
    maximo: 60,
    ejemplo: "Ej. GLP/GASOLINA",
  },
  { campo: "torque", etiqueta: "Torque", maximo: 40, ejemplo: "Ej. HT" },
  {
    campo: "carroceria",
    etiqueta: "Carrocería",
    maximo: 120,
    ejemplo: "Ej. TRIMOTO PASAJEROS Y FIBRA CLASICA",
  },
];

const mayusculas = (valor: string | null | undefined) =>
  (valor ?? "").toLocaleUpperCase("es-PE");

export function fichaInicial(
  modelo?: Partial<
    Pick<ModeloMototaxi, "categoriaVehicular" | "combustible" | "carroceria">
  >,
): FichaUnidad {
  return {
    vin: "",
    numeroMotor: "",
    anioModelo: "",
    color: "",
    categoriaVehicular: mayusculas(modelo?.categoriaVehicular),
    formulaRodante: "3X2",
    combustible: mayusculas(modelo?.combustible),
    torque: "",
    carroceria: mayusculas(modelo?.carroceria),
  };
}

/** Agrega las fichas que falten copiando lo común de la última. Nunca borra: si la cantidad baja, lo escrito se conserva. */
export function completarFichas(
  fichas: FichaUnidad[],
  cantidad: number,
  modelo?: ModeloMototaxi,
): FichaUnidad[] {
  const total = Number.isInteger(cantidad)
    ? Math.min(cantidad, MAX_UNIDADES_COMPRA)
    : 0;
  if (fichas.length >= total) return fichas;
  const base = fichas.at(-1) ?? fichaInicial(modelo);
  return [
    ...fichas,
    ...Array.from({ length: total - fichas.length }, () => ({
      ...base,
      vin: "",
      numeroMotor: "",
    })),
  ];
}

/** Devuelve el primer problema de las fichas o "" si están completas y sin series ni motores repetidos. */
export function problemaFichas(fichas: FichaUnidad[]): string {
  const vistos = new Set<string>();
  for (const ficha of fichas) {
    const faltante = CAMPOS_FICHA.find(({ campo }) => !ficha[campo].trim());
    if (faltante)
      return `Completa la ficha de cada mototaxi: falta ${faltante.etiqueta.toLocaleLowerCase("es-PE")}${ficha.vin.trim() ? ` en la serie ${ficha.vin.trim()}` : ""}.`;
    const anio = Number(ficha.anioModelo);
    if (!Number.isInteger(anio) || anio < 1990 || anio > 2100)
      return `Revisa el año de la serie ${ficha.vin.trim()}.`;
    for (const [nombre, valor] of [
      ["La serie", ficha.vin],
      ["El motor", ficha.numeroMotor],
    ]) {
      const clave = `${nombre}:${valor.replace(/\s/g, "").toLocaleUpperCase("es-PE")}`;
      if (vistos.has(clave))
        return `${nombre} ${valor.trim()} está en más de una mototaxi.`;
      vistos.add(clave);
    }
  }
  return "";
}

export const datosFicha = (ficha: FichaUnidad) => ({
  ...ficha,
  anioModelo: Number(ficha.anioModelo),
});
