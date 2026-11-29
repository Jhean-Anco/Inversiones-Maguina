# 10. Variables de entorno

**Propósito:** inventario de variables descubiertas en `.env.example`, accesos de aplicación y Compose. **Estado:** verificación estática; nombres de CI/Dokploy se indican por separado. Nunca guardar secretos reales aquí.

| Variable | Aplicación | Obligatoria | Predeterminado observado | Ambiente | Sensibilidad |
|---|---|---:|---|---|---|
| `NODE_ENV` | API | no | según runtime | todos | interna |
| `DATABASE_URL` | API/database | sí | ninguno | todos | secreto |
| `DATABASE_POOL_MAX` | database | no | 10 (Compose prod: 10) | todos | interna |
| `DATABASE_IDLE_TIMEOUT_SECONDS` | database | no | 20 | todos | interna |
| `PORT` | API | no | 3000 | servidor | interna |
| `LIMITE_SOLICITUDES_MINUTO` | API | no | 600 | servidor | interna; limite general por IP, separado del contador de inicio de sesion |
| `FRONTEND_ORIGIN` | API | sí | ninguno | servidor | configuración |
| `TRUST_PROXY` | API | no | false | servidor | configuración |
| `AUTENTICACION_SECRETO` | API | sí | ninguno | servidor | secreto |
| `AUTENTICACION_DURACION_SEGUNDOS` | API | no | 28800 | servidor | interna |
| `AUTENTICACION_DURACION_RECORDAR_SEGUNDOS` | API | no | 2592000 | servidor | interna |
| `NUBEFACT_RUTA`, `NUBEFACT_TOKEN` | API | sí al iniciar | ninguno | servidor | token secreto; URL restringida |
| `NUBEFACT_TIMEOUT_MS` | API | no | 20000 | servidor | interna |
| `NUBEFACT_SEGUIMIENTO_ACTIVO` | API | no | `true` (`false` con `NODE_ENV=test`) | servidor | interna; activa la consulta automática de pendientes |
| `NUBEFACT_SEGUIMIENTO_INTERVALO_MS` | API | no | 10000 | servidor | interna; frecuencia del ciclo |
| `NUBEFACT_SEGUIMIENTO_ESPERAS_SEGUNDOS` | API | no | `15,30,60,120,300,600` | servidor | interna; espera creciente por documento, el último valor es el tope |
| `NUBEFACT_SEGUIMIENTO_HORIZONTE_HORAS` | API | no | 48 | servidor | interna; al superarlo el seguimiento queda `AGOTADO` (revisión manual) |
| `NUBEFACT_SEGUIMIENTO_LOTE` | API | no | 20 | servidor | interna; documentos consultados por ciclo |
| `NUBEFACT_CONSULTA_INMEDIATA_ESPERAS_MS` | API | no | `1000,2000,3000` | servidor | interna; consultas tras emitir (máximo 8 s en total); `0` las desactiva |
| `REGIMEN_TRIBUTARIO` | API | no | código: NRUS si vacío; ejemplo/Compose: RER | servidor | configuración; discrepancia por validar |
| `DESCUENTO_MAXIMO_PORCENTAJE` | API | no | 0 | servidor | configuración |
| `EMPRESA_RUC`, `EMPRESA_RAZON_SOCIAL`, `EMPRESA_DIRECCION`, `EMPRESA_TELEFONO`, `EMPRESA_MENSAJE_PIE` | API | no | vacío | servidor | datos públicos del emisor para tickets y A4; se usan solo si `configuracion_empresa` está vacía; si se define alguno de RUC, razón social o dirección, los tres son obligatorios y el RUC se valida al iniciar |
| `APIS_PERU_TOKEN` | API | no | vacío | servidor | secreto |
| `UPLOADS_DIR` | API | no | `storage` | servidor | ruta interna |
| `VITE_API_URL` | web/build | no | vacío; ejemplo usa localhost:3000 | build/navegador | público; nunca incluir secreto |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | PostgreSQL/Compose | dependen del perfil | magina, postgres, puertos perfil | local/servidor | contraseña secreta |
| `API_BASE_URL`, `E2E_BASE_URL`, `CI` | pruebas | según suite | base E2E: localhost:4173 | CI/pruebas | configuración |
| `PATH` | runner de pruebas | entorno del sistema | heredado del proceso | pruebas/host | no secreto |
| `MAGINA_BUILD_SHA` | salud API | no | `local` | build/runtime | identificador público |
| `BUILD_SHA`, `DEPLOY_SHA`, `GHCR_OWNER`, `GHCR_API_IMAGE`, `GHCR_WEB_IMAGE`, `GHCR_OPS_IMAGE` | Docker/deploy | perfil producción | algunos nombres de imagen tienen default | despliegue | no secreto |
| `DOKPLOY_URL`, `DOKPLOY_API_KEY`, `DOKPLOY_COMPOSE_ID`, `DOKPLOY_ENV_UPDATE_ATOMIC_VERIFIED`, `PRODUCTION_DEPLOY_ENABLED` | workflow | condicional | no aplica | GitHub | API key secreta; otros config |

Solo las variables `VITE_*` pasan al bundle del navegador. No declarar exhaustividad de variables de acciones de terceros fuera del repositorio. `REGIMEN_TRIBUTARIO` tiene valor de ejemplo `RER`, pero la función muestra fallback `NRUS`; Compose prod establece `RER`: resolver explícitamente al configurar. `POSTGRES_PORT` solo aparece para exposición local; no es entrada del contenedor productivo.

**Fuentes:** `configuracion-entorno.ts`, clientes, Vite, Compose, Dockerfiles y workflow. **Pendiente:** control automático de deriva entre inventario, código y YAML.
