import { readdir, readFile, stat } from "node:fs/promises";
import { relative, resolve } from "node:path";

export interface CodeReviewConfig {
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly focusAreas: readonly string[];
  readonly maxFiles: number;
  readonly raw?: string;
}

export interface RepoContextFile {
  readonly path: string;
  readonly sizeBytes: number;
}

export interface RepoReviewContext {
  readonly repoRoot: string;
  readonly config: CodeReviewConfig;
  readonly files: readonly RepoContextFile[];
  readonly markdown: string;
}

export interface BuildRepoReviewContextOptions {
  readonly maxFiles?: number;
}

const DEFAULT_EXCLUDES = new Set([".git", "node_modules", "dist", "coverage", ".sisyphus"]);

function parseList(lines: readonly string[], startIndex: number): readonly string[] {
  const values: string[] = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (!trimmed.startsWith("- ")) {
      break;
    }
    values.push(trimmed.slice(2).trim());
  }
  return values;
}

function parseCodeReviewConfig(raw: string | undefined, fallbackMaxFiles: number): CodeReviewConfig {
  const lines = raw?.split(/\r?\n/) ?? [];
  const includeIndex = lines.findIndex((line) => line.trim() === "include:");
  const excludeIndex = lines.findIndex((line) => line.trim() === "exclude:");
  const focusIndex = lines.findIndex((line) => line.trim() === "focusAreas:" || line.trim() === "focus:");
  const maxFilesLine = lines.find((line) => line.trim().startsWith("maxFiles:"));
  const maxFiles = maxFilesLine ? Number.parseInt(maxFilesLine.split(":")[1], 10) : fallbackMaxFiles;

  return {
    include: includeIndex >= 0 ? parseList(lines, includeIndex) : [],
    exclude: excludeIndex >= 0 ? parseList(lines, excludeIndex) : [],
    focusAreas: focusIndex >= 0 ? parseList(lines, focusIndex) : [],
    maxFiles: Number.isFinite(maxFiles) && maxFiles > 0 ? maxFiles : fallbackMaxFiles,
    raw,
  };
}

function shouldSkipDirectory(name: string): boolean {
  return DEFAULT_EXCLUDES.has(name);
}

async function walkFiles(root: string, current: string, maxFiles: number, files: RepoContextFile[]): Promise<void> {
  if (files.length >= maxFiles) {
    return;
  }

  const entries = await readdir(current, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (files.length >= maxFiles) {
      return;
    }

    const absolutePath = resolve(current, entry.name);
    if (entry.isDirectory()) {
      if (!shouldSkipDirectory(entry.name)) {
        await walkFiles(root, absolutePath, maxFiles, files);
      }
      continue;
    }

    if (entry.isFile()) {
      const fileStats = await stat(absolutePath);
      files.push({ path: relative(root, absolutePath), sizeBytes: fileStats.size });
    }
  }
}

async function readConfig(repoRoot: string): Promise<string | undefined> {
  try {
    return await readFile(resolve(repoRoot, ".codereview.yml"), "utf8");
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { readonly code?: unknown }).code === "ENOENT") {
      return undefined;
    }

    throw error;
  }
}

function renderMarkdown(context: Omit<RepoReviewContext, "markdown">): string {
  const lines = ["# Repository Review Context", "", `Root: ${context.repoRoot}`, "", "## Files"];
  lines.push(...(context.files.length > 0 ? context.files.map((file) => `- ${file.path} (${file.sizeBytes} bytes)`) : ["No files found."]));
  lines.push("", "## Config", `Max files: ${context.config.maxFiles}`);
  if (context.config.include.length > 0) {
    lines.push(`Include: ${context.config.include.join(", ")}`);
  }
  if (context.config.exclude.length > 0) {
    lines.push(`Exclude: ${context.config.exclude.join(", ")}`);
  }
  if (context.config.focusAreas.length > 0) {
    lines.push(`Focus areas: ${context.config.focusAreas.join(", ")}`);
  }

  return lines.join("\n");
}

export async function buildRepoReviewContext(
  repoRoot: string,
  options: BuildRepoReviewContextOptions = {},
): Promise<RepoReviewContext> {
  const root = resolve(repoRoot);
  const config = parseCodeReviewConfig(await readConfig(root), options.maxFiles ?? 50);
  const files: RepoContextFile[] = [];
  await walkFiles(root, root, config.maxFiles, files);
  const context = { repoRoot: root, config, files };

  return {
    ...context,
    markdown: renderMarkdown(context),
  };
}
