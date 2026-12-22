import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@threat-hound/contracts": resolve(__dirname, "../contracts/src/index.ts"),
      "@threat-hound/mig-client": resolve(__dirname, "../mig-client/src/index.ts"),
    },
  },
});
