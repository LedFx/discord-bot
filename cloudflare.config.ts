import { defineConfig } from "cf/config";
import * as entrypoint from "./worker.js" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "ledfx-discord",
    entrypoint,
    compatibilityDate: "2026-12-01",
    workersDev: true,
    previewUrls: false,
    // Nothing about a request is logged. "enabled" covers logs only, not traces.
    observability: { enabled: false, traces: { enabled: false } },
  },
});
