import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@threat-hound/agent-core": resolve(
        __dirname,
        "../../packages/agent-core/src/index.ts",
      ),
      "@threat-hound/contracts": resolve(
        __dirname,
        "../../packages/contracts/src/index.ts",
      ),
    },
  },
});
