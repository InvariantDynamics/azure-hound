import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRepoReviewContext } from "../src/repo-context.js";

describe("repo review context builder", () => {
  it("reads .codereview.yml and includes file structure", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "agent-core-repo-context-"));
    await mkdir(resolve(root, "src"), { recursive: true });
    await writeFile(
      resolve(root, ".codereview.yml"),
      ["include:", "  - src/**/*.ts", "exclude:", "  - dist/**", "focusAreas:", "  - security", "maxFiles: 10"].join("\n"),
    );
    await writeFile(resolve(root, "src/index.ts"), "export const value = 1;\n");
    await writeFile(resolve(root, "README.md"), "# Fixture\n");

    const context = await buildRepoReviewContext(root);

    expect(context.config.include).toEqual(["src/**/*.ts"]);
    expect(context.config.exclude).toEqual(["dist/**"]);
    expect(context.config.focusAreas).toEqual(["security"]);
    expect(context.files.map((file) => file.path)).toContain("src/index.ts");
    expect(context.markdown).toContain("Repository Review Context");
  });
});
