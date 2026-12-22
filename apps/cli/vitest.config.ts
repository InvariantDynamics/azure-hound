import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@threat-hound/contracts": resolve(
        __dirname,
        "../../packages/contracts/src/index.ts"
      ),
      "@threat-hound/core": resolve(__dirname, "../../packages/core/src/index.ts"),
      "@threat-hound/data": resolve(__dirname, "../../packages/data/src/index.ts"),
      "@threat-hound/agent-core": resolve(
        __dirname,
        "../../packages/agent-core/src/index.ts"
      ),
      "@threat-hound/mig-client": resolve(
        __dirname,
        "../../packages/mig-client/src/index.ts"
      ),
    },
  },
});
