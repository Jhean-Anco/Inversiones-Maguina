import type { ReactNode } from "react";
import { Dialogo } from "../ui/dialogo/dialogo";

const formatoSoles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const formatoFecha = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" });

export const monedaInventario = (valor: string | number | null | undefined) =>
  valor == null || valor === "" ? "—" : formatoSoles.format(Number(valor));

export function fechaInventario(valor: string | null | undefined) {
  if (!valor) return "—";
  return formatoFecha.format(new Date(valor.length === 10 ? `${valor}T12:00:00-05:00` : valor));
}

export function estadoPrecio(precio: { vigenteDesde?: string | null; vigenteHasta?: string | null; activo?: boolean }, ahora: number) {
  if (precio.activo === false) return "Inactivo";
  if (precio.vigenteHasta && Date.parse(precio.vigenteHasta) <= ahora) return "Finalizado";
  if (precio.vigenteDesde && Date.parse(precio.vigenteDesde) > ahora) return "Programado";
  return "Vigente";
}

type Props = {
  titulo: string;
  articulo: string;
  codigo: string;
  alCerrar: () => void;
  guardando?: boolean;
  pantallaCompletaMovil?: boolean;
  acciones?: ReactNode;
  children: ReactNode;
};

export function DialogoCatalogo({ titulo, articulo, codigo, alCerrar, guardando, pantallaCompletaMovil, acciones, children }: Props) {
  return (
    <Dialogo
      titulo={titulo}
      ancho="lg"
      pantallaCompletaMovil={pantallaCompletaMovil}
      cerrable={!guardando}
      onCerrar={alCerrar}
      icono={<img src="/logo.webp" alt="" className="size-11 shrink-0 rounded-lg bg-white object-contain p-1" />}
      subtitulo={<><span className="block text-xl font-bold text-[#0b2545] break-words">{articulo}</span>{codigo && <span className="mt-1 block font-mono text-xs">{codigo}</span>}</>}
      pie={acciones}
    >
      {children}
    </Dialogo>
  );
}
