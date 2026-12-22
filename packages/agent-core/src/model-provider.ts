export type ReviewModelKind = "claude" | "openai" | "local" | "mock";

export type ReviewSeverity = "info" | "low" | "medium" | "high" | "critical";

export interface ReviewFile {
  readonly path: string;
  readonly content: string;
  readonly language?: string;
}

export interface ReviewFinding {
  readonly id: string;
  readonly severity: ReviewSeverity;
  readonly category: string;
  readonly message: string;
  readonly filePath?: string;
  readonly line?: number;
  readonly recommendation?: string;
}

export interface ReviewModelRequest {
  readonly prompt: string;
  readonly context?: string;
  readonly files: readonly ReviewFile[];
}

export interface ReviewModelResponse {
  readonly summary: string;
  readonly findings?: readonly ReviewFinding[];
  readonly raw?: unknown;
}

export interface ReviewModelProvider {
  readonly id: string;
  readonly kind: ReviewModelKind;
  readonly model: string;
  readonly review: (request: ReviewModelRequest) => Promise<ReviewModelResponse>;
}

export interface ReviewModelProviderConfig {
  readonly kind?: ReviewModelKind;
  readonly model?: string;
  readonly mockResponse?: ReviewModelResponse;
}

export type ReviewModelProviderAdapter = (config: Required<Pick<ReviewModelProviderConfig, "kind" | "model">>) => ReviewModelProvider;

export type ReviewModelProviderAdapters = Partial<Record<Exclude<ReviewModelKind, "mock">, ReviewModelProviderAdapter>>;

const DEFAULT_MODELS: Record<ReviewModelKind, string> = {
  claude: "claude-3-5-sonnet-latest",
  openai: "gpt-4.1",
  local: "local-review-model",
  mock: "mock-review-model",
};

export function createStaticReviewModelProvider(
  response: ReviewModelResponse,
  config: ReviewModelProviderConfig = {},
): ReviewModelProvider {
  const kind = config.kind ?? "mock";
  const model = config.model ?? DEFAULT_MODELS[kind];

  return {
    id: `${kind}:${model}`,
    kind,
    model,
    review: async () => response,
  };
}

export function createReviewModelProvider(
  config: ReviewModelProviderConfig = {},
  adapters: ReviewModelProviderAdapters = {},
): ReviewModelProvider {
  const kind = config.kind ?? "claude";
  const model = config.model ?? DEFAULT_MODELS[kind];

  if (kind === "mock") {
    return createStaticReviewModelProvider(config.mockResponse ?? { summary: "Mock review completed.", findings: [] }, { kind, model });
  }

  const adapter = adapters[kind];
  if (adapter) {
    return adapter({ kind, model });
  }

  return createStaticReviewModelProvider(
    {
      summary: `${kind} model provider '${model}' is configured without a live adapter; no findings generated.`,
      findings: [],
    },
    { kind, model },
  );
}
