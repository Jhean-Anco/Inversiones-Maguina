# Prueba de estrés de API

## Alcance

`scripts/load/stress.js` ejecuta una mezcla de lecturas autenticadas contra la API. El único `POST` es el inicio de sesión, una vez por usuario virtual. No crea ventas, cobros, clientes, productos, documentos fiscales ni archivos y no consulta servicios externos. La prueba sirve para observar concurrencia y latencia de API bajo lecturas; no valida escrituras concurrentes ni representa carga del navegador.

| Caso | Ruta | Peso | Qué observa |
| --- | --- | ---: | --- |
| L-01 | `GET /health` | 1 | API y consulta simple a PostgreSQL |
| L-02 | `GET /inventario/productos?pagina=1&porPagina=20` | 3 | Listado de inventario |
| L-03 | `GET /ingresos?pagina=1&porPagina=20` | 3 | Listado de ventas |
| L-04 | `GET /reportes/ingresos/dashboard` | 1 | Consulta agregada de reportes |
| L-05 | `GET /finanzas/resumen` | 1 | Resumen financiero |

Los casos requieren permisos de lectura para los módulos indicados. Cada usuario virtual inicia sesión con una cuenta de prueba y mantiene su cookie durante la ejecución. No reutilices cuentas personales ni credenciales productivas.

## Límites de seguridad

- Solo se permite declarar el destino como `staging` o `isolated`; staging exige HTTPS. Revisa `BASE_URL` antes de ejecutar.
- Por defecto la carga llega a 10 iteraciones/segundo y 20 usuarios virtuales durante cinco minutos. Los topes del guion son 500 iteraciones/segundo y 200 usuarios virtuales; acuerda valores menores o iguales a la capacidad del entorno.
- El guion hace ramp-up, sostiene el máximo solicitado y luego reduce la carga. Cada iteración espera entre 0.2 y 1 segundo. `MAX_RPS` limita el ritmo de iteraciones; una iteración incluye una lectura. Los inicios de sesión y el preflight son solicitudes adicionales.
- Antes de subir límites, confirma que la base de datos, API y servicios de monitoreo son descartables o están autorizados para la prueba. Nunca configures credenciales productivas ni un destino productivo.
- Detén la ejecución si aparecen errores de negocio, degradación visible, reinicios, saturación sostenida de CPU/memoria/conexiones, o impacto a usuarios. Los umbrales SLO de latencia y errores deben acordarse para el entorno; este guion reporta métricas y no inventa objetivos de aprobación.

## Ejecución

Requisitos: k6 instalado en el equipo generador, una API de staging o un entorno aislado, una cuenta de prueba de solo lectura y autorización del propietario del entorno. Proporciona `LOAD_TEST_USER`, `LOAD_TEST_PASSWORD`, `BASE_URL`, `LOAD_TEST_ENV`, `MAX_VUS`, `MAX_RPS` y `DURATION` mediante el gestor de secretos o el mecanismo local protegido habitual. No guardes credenciales en este repositorio ni en archivos de resultados.

En PowerShell, después de definir esas variables en una sesión segura:

```powershell
k6 run --summary-export .\load-summary.json .\scripts\load\stress.js
```

El `setup` comprueba primero `/health` y que PostgreSQL responda; si falla, aborta antes de la carga. Ejemplo de límites conservadores para el primer recorrido autorizado: `MAX_VUS=5`, `MAX_RPS=2`, `DURATION=1m`. Luego aumenta los límites por etapas revisando latencias, errores, solicitudes descartadas y telemetría del servidor entre cada ejecución.

## Métricas e interpretación

k6 informa solicitudes por segundo, duración de solicitudes (avg, mediana, p90, p95, p99 y máximo), errores HTTP, fallos de inicio de sesión, iteraciones descartadas y concurrencia. Correlaciona el resumen con CPU/memoria de API y PostgreSQL, conexiones/pool, consultas lentas, locks, disco y reinicios. Una respuesta HTTP 2xx solo confirma la respuesta del endpoint; no demuestra consistencia de escrituras o capacidad para operaciones transaccionales.

## Estado de esta prueba

- Guion preparado y ejecutado: sí, en un proyecto Docker aislado con PostgreSQL nuevo, red interna y credenciales ficticias para los proveedores externos.
- Versión: Grafana k6 0.55.0; API construida desde el checkout local. Fecha local: 27 de noviembre de 2026.
- Perfil principal: rampa a 10 iteraciones/segundo, cinco minutos sostenidos a ese ritmo, tope de 20 VUs y ramp-down. La meseta logró el ritmo de 10 iteraciones/segundo; k6 observó hasta 9 VUs activos (`vus_max` reservado: 11).
- Resultado principal: 3,763 iteraciones completas, 3,775 solicitudes HTTP incluyendo login y preflight, 1 iteración descartada durante el ramp-up, 0 respuestas HTTP fallidas y 100% de checks aprobados (3,787/3,787).
- Latencia HTTP: promedio 8.70 ms, p90 15.43 ms, p95 21.55 ms, p99 56.40 ms, máximo 597.23 ms. Para operaciones de lectura, el p95 fue 20.88 ms y el máximo 148.79 ms.
- Smoke: 14 solicitudes, 0 fallidas, 16/16 checks aprobados; p95 HTTP 55.83 ms.
- Evidencia JSON: `artifacts/load-tests/2026-11-27/stress-summary.json` y `artifacts/load-tests/2026-11-27/smoke-summary.json`.
- Límite de interpretación: la base contenía solo la cuenta sintética; las tablas de ventas e inventario no tenían volumen de negocio representativo. La prueba valida concurrencia y latencia de lecturas sobre esa base aislada, pero no determina capacidad productiva ni comprueba rutas de escritura. No se acordó un SLO numérico de latencia.
- El perfil no llegó al tope de 20 VUs activos: la API pudo sostener el ritmo solicitado con hasta 9 VUs observados. Para buscar saturación real hace falta cargar datos sintéticos representativos y acordar un nuevo límite de solicitudes/concurrencia para la infraestructura que se quiera medir.
- El proyecto efímero y su volumen de base de datos se eliminaron al terminar; los dos resúmenes JSON se conservaron.
- No se construyó la web para esta prueba de API. El intento inicial de levantar todos los servicios Compose detectó un error TypeScript en un test local sin seguimiento (`erp-aside.test.tsx`: import `vi` no usado); se continuó con la construcción exclusiva de API, migraciones y PostgreSQL.

## Perfil con límite de recursos

Para repetir la medición con un tope combinado de 6 GB y 2 CPU, usa `compose.test.yaml` junto con `compose.stress.yaml` y ejecuta k6 en un contenedor aparte:

| Contenedor | RAM máxima | CPU máxima |
| --- | ---: | ---: |
| PostgreSQL | 2 GB | 0.75 |
| API | 3 GB | 1 |
| k6 | 1 GB | 0.25 |

Durante migraciones, API y k6 todavía no corren: DB más migración tienen topes conjuntos de 5 GB y 2 CPU. Los límites son máximos permitidos, no recursos reservados. No se inicia el servicio web en este perfil porque la prueba mide la API.

### Resultado con topes 6 GB / 2 CPU

- Ejecutado el 27 de noviembre de 2026 en el entorno aislado descrito arriba, con Grafana k6 0.55.0, 20 VUs máximos configurados y 10 iteraciones/segundo sostenidas durante cinco minutos.
- El smoke bajo topes pasó 15/15 checks y no tuvo respuestas fallidas; con solo 1 VU configurado descartó 1 iteración. La ejecución principal usa 20 VUs máximos.
- Completó 3,765 iteraciones y 3,776 solicitudes HTTP; no hubo iteraciones descartadas, checks fallidos ni respuestas HTTP fallidas. k6 observó hasta 10 VUs activos.
- Latencia HTTP: promedio 8.17 ms, p90 11.06 ms, p95 12.42 ms, p99 16.40 ms y máximo 214.70 ms. Para las lecturas, p95 12.28 ms y máximo 70.09 ms.
- Muestreo de Docker (`docker stats`) cada ~12 segundos, 41 muestras por contenedor: API máximo 14.84% CPU y 83.58 MiB RAM; PostgreSQL 9.08% y 77.91 MiB; k6 3.11% y 18.84 MiB. El máximo combinado observado en una muestra fue 22.80% CPU y 179.84 MiB RAM. El muestreo puede no capturar picos entre muestras.
- Evidencia: `artifacts/load-tests/2026-11-27/stress-6gb-2cpu-summary.json`, `artifacts/load-tests/2026-11-27/smoke-6gb-2cpu-summary.json` y `artifacts/load-tests/2026-11-27/resource-usage-6gb-2cpu.csv`.
- La baja utilización es coherente con la base de prueba casi vacía. Estos resultados describen esa carga y ese conjunto de datos; no son una medida de capacidad productiva o de saturación.
