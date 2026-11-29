import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

/** Un id por build: va dentro del bundle y en /version.json para que las pestañas abiertas detecten despliegues. */
const VERSION_APP = Date.now().toString(36);

function versionApp(): Plugin {
  return {
    name: "magina-version-app",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: VERSION_APP }) });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  // El .env raíz declara NODE_ENV=development para la API; el build web siempre debe usar React de producción.
  if (command === "build" && mode === "production") process.env.VITE_USER_NODE_ENV = "production";
  const env = loadEnv(mode, "../../", "");
  const apiUrl = env.VITE_API_URL?.trim() ?? "";
  if (apiUrl) {
    let url: URL;
    try { url = new URL(apiUrl); } catch { throw new Error("VITE_API_URL debe ser una URL válida o quedar vacío si web y API comparten origen."); }
    const localhostHttp = url.protocol === "http:" && /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(url.hostname);
    if (url.protocol !== "https:" && !localhostHttp) {
      throw new Error("VITE_API_URL debe usar HTTPS; HTTP solo se permite en loopback local.");
    }
  }
  return {
    envDir: "../../",
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    define: { __VERSION_APP__: JSON.stringify(command === "build" ? VERSION_APP : "dev") },
    plugins: [react(), tailwindcss(), versionApp()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (/react-dom|\/react\/|\\react\\|scheduler/.test(id)) return "vendor-react";
            if (/react-router|@remix-run/.test(id)) return "vendor-router";
          },
        },
      },
    },
  };
});
