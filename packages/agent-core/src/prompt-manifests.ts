import { readdir, readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

export type PromptVariableValue = string | number | boolean;

export interface PromptTemplateDefinition {
  readonly id: string;
  readonly title?: string;
  readonly markdown: string;
}

export interface PromptTemplate {
  readonly id: string;
  readonly title: string;
  readonly markdown: string;
  readonly source: "default" | "file";
}

export interface PromptManifest {
  readonly promptDirectory: string;
  readonly prompts: readonly PromptTemplate[];
}

export interface LoadPromptManifestOptions {
  readonly promptDirectory?: string;
  readonly variables?: Readonly<Record<string, PromptVariableValue>>;
  readonly defaults?: readonly PromptTemplateDefinition[];
}

export const DEFAULT_PROMPT_TEMPLATES: readonly PromptTemplateDefinition[] = [
  {
    id: "general-review",
    title: "General Review",
    markdown: [
      "# General Review",
      "",
      "Review {{projectName}} for correctness, maintainability, security risks, and missing tests.",
      "Prefer concrete findings with file and line references.",
    ].join("\n"),
  },
  {
    id: "security-review",
    title: "Security Review",
    markdown: [
      "# Security Review",
      "",
      "Review {{projectName}} for authentication, authorization, secret handling, injection, and unsafe defaults.",
      "Treat destructive actions and credential access as high-risk paths.",
    ].join("\n"),
  },
];

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}\}/g;

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { readonly code?: unknown }).code === code;
}

function titleFromId(id: string): string {
  return id
    .split(/[-_]+/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function extractTitle(id: string, markdown: string): string {
  const heading = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
  return heading && heading.length > 0 ? heading : titleFromId(id);
}

export function renderPromptTemplate(markdown: string, variables: Readonly<Record<string, PromptVariableValue>> = {}): string {
  return markdown.replace(VARIABLE_PATTERN, (match, variableName: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, variableName)) {
      return String(variables[variableName]);
    }

    return match;
  });
}

function toPromptTemplate(
  definition: PromptTemplateDefinition,
  source: PromptTemplate["source"],
  variables: Readonly<Record<string, PromptVariableValue>>,
): PromptTemplate {
  const markdown = renderPromptTemplate(definition.markdown, variables);
  return {
    id: definition.id,
    title: definition.title ?? extractTitle(definition.id, markdown),
    markdown,
    source,
  };
}

async function loadPromptFiles(
  promptDirectory: string,
  variables: Readonly<Record<string, PromptVariableValue>>,
): Promise<readonly PromptTemplate[]> {
  let entries;
  try {
    entries = await readdir(promptDirectory, { withFileTypes: true });
  } catch (error) {
    if (hasCode(error, "ENOENT")) {
      return [];
    }

    throw error;
  }

  const markdownFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const prompts: PromptTemplate[] = [];
  for (const fileName of markdownFiles) {
    const id = basename(fileName, ".md");
    if (id.length === 0) {
      continue;
    }

    const markdown = await readFile(resolve(promptDirectory, fileName), "utf8");
    prompts.push(toPromptTemplate({ id, markdown }, "file", variables));
  }

  return prompts;
}

export async function loadPromptManifestFromRepository(
  repoRoot: string,
  options: LoadPromptManifestOptions = {},
): Promise<PromptManifest> {
  const promptDirectory = resolve(options.promptDirectory ?? resolve(repoRoot, ".agent/prompts"));
  const variables = options.variables ?? {};
  const filePrompts = await loadPromptFiles(promptDirectory, variables);

  return {
    promptDirectory,
    prompts:
      filePrompts.length > 0
        ? filePrompts
        : (options.defaults ?? DEFAULT_PROMPT_TEMPLATES).map((definition) => toPromptTemplate(definition, "default", variables)),
  };
}
