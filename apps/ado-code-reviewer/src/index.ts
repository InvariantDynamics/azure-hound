import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  buildRepoReviewContext,
  createReviewModelProvider,
  runCodeReview,
  type ReviewFile,
  type ReviewModelKind,
} from "@threat-hound/agent-core";

export interface AdoReviewInput {
  readonly repoRoot: string;
  readonly filePaths: readonly string[];
  readonly prompt?: string;
  readonly modelKind?: ReviewModelKind;
  readonly reviewedAt?: string;
}

async function readReviewFiles(repoRoot: string, filePaths: readonly string[]): Promise<readonly ReviewFile[]> {
  const files: ReviewFile[] = [];
  for (const filePath of filePaths) {
    files.push({
      path: filePath,
      content: await readFile(resolve(repoRoot, filePath), "utf8"),
    });
  }

  return files;
}

export async function runAdoReview(input: AdoReviewInput) {
  const context = await buildRepoReviewContext(input.repoRoot);
  const files = await readReviewFiles(input.repoRoot, input.filePaths);
  const modelProvider = createReviewModelProvider({ kind: input.modelKind ?? "claude" });

  return runCodeReview({
    prompt: input.prompt ?? "Review Azure DevOps pull request changes for correctness, security, reliability, and missing tests.",
    context: context.markdown,
    files,
    modelProvider,
    reviewedAt: input.reviewedAt,
  });
}
