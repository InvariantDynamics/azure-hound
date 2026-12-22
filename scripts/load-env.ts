import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

export function loadWorkspaceEnv(metaUrl: string): void {
  let currentDir = path.dirname(fileURLToPath(metaUrl));

  while (true) {
    const envPath = path.join(currentDir, ".env");
    if (existsSync(envPath)) {
      config({ path: envPath });
      return;
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return;
    }

    currentDir = parentDir;
  }
}
