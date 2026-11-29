import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorApi } from "../../services/api-cliente";
import { servicioMototaxis, type CompraMototaxi, type MarcaMototaxi, type ModeloMototaxi, type ProveedorMototaxi } from "../../services/mototaxis.service";

export type SeccionMototaxis = "compras" | "movimientos";

export function useDatosMototaxis({ seccion, busquedaCompras }: { seccion: SeccionMototaxis; busquedaCompras: string }) {
  const navegar = useNavigate();
  const [marcas, setMarcas] = useState<MarcaMototaxi[]>([]);
  const [modelos, setModelos] = useState<ModeloMototaxi[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorMototaxi[]>([]);
  const [compras, setCompras] = useState<CompraMototaxi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const manejarError = useCallback((problema: unknown) => {
    if (problema instanceof ErrorApi && problema.estado === 401) {
      navegar("/login", { replace: true });
      return;
    }
    setError(problema instanceof Error ? problema.message : "No se pudo completar la operación.");
  }, [navegar]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      if (seccion === "compras") {
        const [marcasActuales, modelosActuales, proveedoresActuales, comprasActuales] = await Promise.all([
          servicioMototaxis.marcas(), servicioMototaxis.modelos(), servicioMototaxis.proveedores(), servicioMototaxis.compras(busquedaCompras),
        ]);
        setMarcas(marcasActuales); setModelos(modelosActuales); setProveedores(proveedoresActuales); setCompras(comprasActuales);
      }
    } catch (problema) {
      manejarError(problema);
    } finally {
      setCargando(false);
    }
  }, [busquedaCompras, manejarError, seccion]);

  useEffect(() => {
    const temporizador = window.setTimeout(() => void cargar(), busquedaCompras ? 250 : 0);
    return () => window.clearTimeout(temporizador);
  }, [busquedaCompras, cargar]);

  return {
    marcas, modelos, proveedores,
    compras, cargando, error, setError, manejarError, cargar,
    setMarcas, setModelos, setProveedores, setCompras,
  };
}
