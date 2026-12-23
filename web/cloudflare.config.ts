import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hypercube4d",
    compatibilityDate: "2026-12-23",
    entrypoint: "./worker/index.ts",
    domains: ["cube.clothpath.com"],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      SAVES_DB: bindings.d1({ name: "hypercube4d-saves" }),
    },
  },
});
