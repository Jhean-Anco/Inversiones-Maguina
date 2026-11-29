import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const baseUrl = (__ENV.BASE_URL || "").replace(/\/$/, "");
const maxVus = Number(__ENV.MAX_VUS || 20);
const maxRps = Number(__ENV.MAX_RPS || 10);
const testDuration = __ENV.DURATION || "5m";
const smoke = __ENV.PROFILE === "smoke";
const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 7)}-01`;
const errorRate = new Rate("http_errors");
const loginFailures = new Counter("login_failures");
const operationLatency = new Trend("business_operation_duration", true);

if (!baseUrl) throw new Error("Define BASE_URL apuntando a un entorno de pruebas autorizado.");
if (__ENV.LOAD_TEST_ENV !== "staging" && __ENV.LOAD_TEST_ENV !== "isolated") {
  throw new Error("Define LOAD_TEST_ENV=staging o isolated; producción no es un destino válido.");
}
if (!Number.isInteger(maxVus) || maxVus < 1 || maxVus > 200) {
  throw new Error("MAX_VUS debe ser un entero entre 1 y 200.");
}
if (!Number.isInteger(maxRps) || maxRps < 1 || maxRps > 500) {
  throw new Error("MAX_RPS debe ser un entero entre 1 y 500.");
}
if (!/^\d+[smh]$/.test(testDuration)) throw new Error("DURATION debe tener formato como 30s, 5m o 1h.");
if (!/^https:\/\//i.test(baseUrl) && __ENV.LOAD_TEST_ENV !== "isolated") {
  throw new Error("Los entornos staging deben usar HTTPS.");
}
if (!__ENV.LOAD_TEST_USER || !__ENV.LOAD_TEST_PASSWORD) {
  throw new Error("Define LOAD_TEST_USER y LOAD_TEST_PASSWORD para una cuenta descartable de pruebas.");
}

const stages = smoke
  ? [{ target: 1, duration: "10s" }, { target: 0, duration: "5s" }]
  : [
      { target: Math.max(1, Math.ceil(maxRps * 0.1)), duration: "30s" },
      { target: Math.max(1, Math.ceil(maxRps * 0.25)), duration: "1m" },
      { target: Math.max(1, Math.ceil(maxRps * 0.5)), duration: "1m" },
      { target: maxRps, duration: "30s" },
      { target: maxRps, duration: testDuration },
      { target: 0, duration: "30s" },
    ];

export const options = {
  scenarios: {
    authenticated_read_mix: {
      executor: "ramping-arrival-rate",
      startRate: 1,
      timeUnit: "1s",
      preAllocatedVUs: Math.min(maxVus, Math.max(1, Math.ceil(maxVus / 2))),
      maxVUs: maxVus,
      stages,
    },
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: smoke ? { http_errors: ["rate==0"], login_failures: ["count==0"] } : {},
};

const readOperations = [
  { name: "health", path: "/health", weight: 1, authenticated: false },
  { name: "products", path: "/inventario/productos?pagina=1&porPagina=20", weight: 3 },
  { name: "sales", path: "/ingresos?tipoVenta=REPUESTOS&pagina=1&porPagina=20", weight: 3 },
  { name: "revenue_dashboard", path: `/reportes/ingresos/dashboard?desde=${monthStart}&hasta=${today}&mesDesde=${monthStart}`, weight: 1 },
  { name: "finance_summary", path: "/finanzas/cuentas/resumen", weight: 1 },
];

let loggedIn = false;
let sessionCookie = "";

function selectOperation() {
  const totalWeight = readOperations.reduce((sum, operation) => sum + operation.weight, 0);
  let choice = Math.random() * totalWeight;
  for (const operation of readOperations) {
    choice -= operation.weight;
    if (choice < 0) return operation;
  }
  return readOperations[0];
}

function login() {
  const response = http.post(
    `${baseUrl}/autenticacion/iniciar-sesion`,
    JSON.stringify({ usuario: __ENV.LOAD_TEST_USER, contrasena: __ENV.LOAD_TEST_PASSWORD }),
    { headers: { "Content-Type": "application/json" }, tags: { operation: "login" } },
  );
  const ok = check(response, {
    "login returns 200": (result) => result.status === 200,
    "login returns a user": (result) => {
      try { return Boolean(result.json("usuario")); } catch { return false; }
    },
  });
  const cookies = response.cookies.magina_sesion || [];
  if (cookies.length) sessionCookie = cookies[0].value;
  else if (ok) {
    check(response, { "login sets session cookie": () => false });
    loginFailures.add(1);
    return false;
  }
  if (!ok) loginFailures.add(1);
  errorRate.add(!ok, { operation: "login" });
  return ok;
}

export function setup() {
  const response = http.get(`${baseUrl}/health`, { tags: { operation: "preflight_health" } });
  const healthy = check(response, {
    "preflight health returns 200": (result) => result.status === 200,
    "preflight confirms database": (result) => {
      try { return result.json("baseDatos") === "ok"; } catch { return false; }
    },
  });
  if (!healthy) throw new Error("Preflight falló; se detuvo la carga antes de iniciar.");
}

export default function () {
  if (!loggedIn) {
    const authenticated = login();
    loggedIn = true;
    if (!authenticated) return;
  }

  const operation = selectOperation();
  const response = http.get(`${baseUrl}${operation.path}`, {
    headers: { Cookie: `magina_sesion=${sessionCookie}` },
    tags: { operation: operation.name },
    timeout: "15s",
  });
  const ok = check(response, {
    [`${operation.name} returns 2xx`]: (result) => result.status >= 200 && result.status < 300,
  });
  errorRate.add(!ok, { operation: operation.name });
  operationLatency.add(response.timings.duration, { operation: operation.name });
  sleep(0.2 + Math.random() * 0.8);
}
