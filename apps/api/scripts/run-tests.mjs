import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const category = process.argv[2] ?? "unit";
const coverage = process.argv.includes("--coverage");
/** Umbral de cobertura (90% como mínimo obligatorio). Puede elevarse por métrica o globalmente. */
const umbralCobertura = (metrica) => {
  const valor = Number(process.env[`COVERAGE_MIN_${metrica}`] ?? process.env.COVERAGE_MIN ?? "90");
  if (!Number.isFinite(valor) || valor < 90 || valor > 100) {
    throw new Error(`El umbral de cobertura para ${metrica} debe estar entre 90 y 100%.`);
  }
  return valor;
};
const suffixes = {
  unit: [".spec.ts"],
  integration: [".integration.spec.ts"],
  api: [".api.spec.ts"],
  security: [".security.spec.ts"],
  all: [".spec.ts", ".api.spec.ts", ".security.spec.ts"],
  // Unitarias + integración con PostgreSQL, sin exigir una API HTTP levantada (útil en local).
  local: [".spec.ts"],
};

if (!Object.hasOwn(suffixes, category)) {
  console.error(`Categoría de pruebas desconocida: ${category}`);
  process.exit(2);
}

async function archivosRecursivos(directorio) {
  const entradas = await readdir(directorio, { withFileTypes: true });
  const grupos = await Promise.all(
    entradas.map((entrada) => {
      const ruta = join(directorio, entrada.name);
      return entrada.isDirectory()
        ? archivosRecursivos(ruta)
        : entrada.isFile()
          ? [ruta]
          : [];
    }),
  );
  return grupos.flat();
}

const archivos = (await archivosRecursivos(join(packageRoot, "src")))
  .filter((ruta) => suffixes[category].some((sufijo) => ruta.endsWith(sufijo)))
  .filter(
    (ruta) =>
      category === "all" ||
      (category === "local" ? !/\.(?:api|security)\.spec\.ts$/.test(ruta) : category !== "unit" || !/\.(?:integration|api|security)\.spec\.ts$/.test(ruta)),
  )
  .sort((a, b) => a.localeCompare(b));

if (!archivos.length) {
  console.error(`No hay pruebas de categoría "${category}". No se considera una aprobación.`);
  process.exit(2);
}

let carpetaTemporalIntegracion;
const entorno = {
  NODE_ENV: "test",
  FRONTEND_ORIGIN: "http://localhost:5173",
  AUTENTICACION_SECRETO: "ci-only-random-secret-value-with-more-than-32-chars",
  NUBEFACT_RUTA: "https://example.invalid/api",
  NUBEFACT_TOKEN: "ci-only-fake-token",
  // Dotenv must not hydrate company identity from a developer's local .env during tests.
  EMPRESA_RUC: "",
  EMPRESA_RAZON_SOCIAL: "",
  EMPRESA_DIRECCION: "",
  PATH: process.env.PATH ?? "",
};
for (const nombre of ["SystemRoot", "WINDIR", "TEMP", "TMP", "PATHEXT", "ComSpec"]) {
  if (process.env[nombre]) entorno[nombre] = process.env[nombre];
}

if (category === "integration" || category === "all" || category === "local") {
  const valor = process.env.DATABASE_URL;
  if (!valor) {
    console.error("Define DATABASE_URL con una instancia PostgreSQL local desechable *_test.");
    process.exit(2);
  }
  const url = new URL(valor);
  const hostPermitido = ["localhost", "127.0.0.1", "::1", "[::1]", "db"].includes(url.hostname);
  if (
    !hostPermitido ||
    url.pathname !== "/magina_test" ||
    url.username !== "ci" ||
    url.password !== "ci-only-password" ||
    !["postgres:", "postgresql:"].includes(url.protocol)
  ) {
    console.error("Se rechazó DATABASE_URL: se exige PostgreSQL local con las credenciales ficticias de magina_test.");
    process.exit(2);
  }
  entorno.DATABASE_URL = valor;
  carpetaTemporalIntegracion = await mkdtemp(join(tmpdir(), "magina-integration-"));
  entorno.UPLOADS_DIR = join(carpetaTemporalIntegracion, "uploads");
} else {
  entorno.DATABASE_URL = "postgres://ci:ci-only@127.0.0.1:5432/magina_test";
}

if (category === "api" || category === "security" || category === "all") {
  const valor = process.env.API_BASE_URL;
  if (!valor) {
    console.error("Define API_BASE_URL con la instancia local de API iniciada para pruebas.");
    process.exit(2);
  }
  let url;
  try {
    url = new URL(valor);
  } catch {
    console.error("Se rechazó API_BASE_URL: debe ser una URL HTTP local.");
    process.exit(2);
  }
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    console.error("Se rechazó API_BASE_URL: se permite únicamente un origen HTTP local sin ruta ni credenciales.");
    process.exit(2);
  }
  entorno.API_BASE_URL = url.origin;
}

console.log(
  `${category}: ${archivos.map((archivo) => relative(packageRoot, archivo)).join(", ")}`,
);

const argumentos = ["--import", "tsx"];
if (category === "integration" || category === "all" || category === "local") {
  // Several integration suites share the same disposable database and truncate common tables.
  argumentos.push("--test-concurrency=1");
}
if (coverage) {
  await mkdir(join(packageRoot, "coverage"), { recursive: true });
  argumentos.push(
    "--experimental-test-coverage",
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=lcov",
    "--test-reporter-destination=coverage/lcov.info",
    "--test-coverage-include=src/**/*.ts",
    "--test-coverage-exclude=src/**/*.spec.ts",
    `--test-coverage-lines=${umbralCobertura("LINES")}`,
    `--test-coverage-branches=${umbralCobertura("BRANCHES")}`,
    `--test-coverage-functions=${umbralCobertura("FUNCTIONS")}`,
  );
}
argumentos.push("--test");
argumentos.push(...archivos);

const ejecucion = spawn(process.execPath, argumentos, {
  cwd: packageRoot,
  stdio: "inherit",
  env: entorno,
});

ejecucion.once("error", (error) => {
  console.error(`No se pudo iniciar el ejecutor de pruebas: ${error.message}`);
  process.exitCode = 1;
});
ejecucion.once("exit", (codigo, senal) => {
  if (senal) console.error(`El ejecutor de pruebas terminó por la señal ${senal}.`);
  const limpiar = async () => {
    if (carpetaTemporalIntegracion) {
      await rm(carpetaTemporalIntegracion, { recursive: true, force: true });
    }
    process.exitCode = codigo ?? 1;
    if (coverage) {
      const archivosProduccion = (await archivosRecursivos(join(packageRoot, "src")))
        .filter((ruta) => ruta.endsWith(".ts") && !ruta.endsWith(".d.ts") && !/\.spec\.ts$/.test(ruta));
      const lcov = await readFile(join(packageRoot, "coverage", "lcov.info"), "utf8");
      const medidos = new Set([...lcov.matchAll(/^SF:(.+)$/gm)].map(([, ruta]) => ruta.replaceAll("\\", "/")));
      const faltantes = archivosProduccion.filter((ruta) => !medidos.has(relative(packageRoot, ruta).replaceAll("\\", "/")));
      console.log(`Archivos de producciÃ³n incluidos en cobertura: ${archivosProduccion.length - faltantes.length}/${archivosProduccion.length}.`);
      if (faltantes.length) {
        console.error(`La cobertura no instrumentÃ³ ${faltantes.length} archivos de producciÃ³n:`);
        for (const ruta of faltantes) console.error(`- ${relative(packageRoot, ruta)}`);
        process.exitCode = 1;
      }
    }
  };
  void limpiar().catch((error) => {
    console.error(`No se pudo limpiar el directorio temporal de integración: ${error.message}`);
    process.exitCode = 1;
  });
});
