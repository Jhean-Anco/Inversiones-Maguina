import type { DocumentoImprimible } from "../impresion/tipos";
import { solicitarApiCacheada } from "./api-cliente";

export type DatosEmpresa = NonNullable<DocumentoImprimible["emisor"]>;

export const servicioEmpresa = {
  obtener: () => solicitarApiCacheada<{ empresa: DatosEmpresa | null }>("/empresa").then((respuesta) => respuesta.empresa),
};
