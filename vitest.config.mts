import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// NB Windows : lancer les tests depuis « C:\… » (lettre de lecteur en majuscule). Un terminal ouvert
// sur « c:\… » fait charger « vitest » sous deux chemins et toutes les suites échouent
// (« Vitest failed to find the runner »). Sans effet sous Linux / Docker.
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
