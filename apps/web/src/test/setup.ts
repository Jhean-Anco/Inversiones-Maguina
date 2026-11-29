import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { vaciarCache } from "../lib/cache-api";

afterEach(() => {
  cleanup();
  vaciarCache();
  try { window.localStorage.clear(); } catch { /* almacenamiento no disponible */ }
});
