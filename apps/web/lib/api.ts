const GRAPHQL_ENDPOINT = `${process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/graphql`;

const UNAVAILABLE_STATUS_CODES = new Set([502, 503, 504]);

export class BackendUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "BackendUnavailableError";
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export function isBackendUnavailable(error: unknown): error is BackendUnavailableError {
  return error instanceof BackendUnavailableError;
}

async function readResponseError(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        error?: string;
        detail?: string;
      };
      return [payload.error, payload.detail].filter(Boolean).join(": ");
    }

    const text = await response.text();
    return text.trim();
  } catch {
    return "";
  }
}

export async function graphQL<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };

  const authMode = (process.env.API_AUTH_MODE ?? "entra").toLowerCase();
  if (authMode === "header") {
    headers["x-user-id"] = "ui-user";
    headers["x-user-email"] = "ops@example.com";
    headers["x-user-roles"] = "admin,analyst,viewer";
  } else if (process.env.API_BEARER_TOKEN) {
    headers.authorization = `Bearer ${process.env.API_BEARER_TOKEN}`;
  }

  let response: Response;
  try {
    response = await fetch(GRAPHQL_ENDPOINT, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unable to reach API backend";
    throw new BackendUnavailableError(`API backend unavailable: ${detail}`, { cause: error });
  }

  if (!response.ok) {
    const detail = await readResponseError(response);
    const message = detail || `GraphQL request failed: ${response.status}`;

    if (UNAVAILABLE_STATUS_CODES.has(response.status)) {
      throw new BackendUnavailableError(message);
    }

    throw new Error(message);
  }

  const payload = (await response.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };

  if (payload.errors?.length) {
    throw new Error(payload.errors.map((error) => error.message).join("; "));
  }

  if (!payload.data) {
    throw new Error("GraphQL response missing data");
  }

  return payload.data;
}
