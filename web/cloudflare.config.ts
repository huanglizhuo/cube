import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hypercube4d",
    compatibilityDate: "2026-12-23",
    domains: ["cube.clothpath.com"],
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
});
