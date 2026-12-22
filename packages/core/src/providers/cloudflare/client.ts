import type { CloudflareAuthConfig } from "./auth.js";
import { createCloudflareAuthHeaders, validateCloudflareAuthConfig } from "./auth.js";
import {
  CloudflareError,
  CloudflareAuthError,
  CloudflareRateLimitError,
  CloudflareNotFoundError,
} from "./errors.js";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
const DEFAULT_PER_PAGE = 50;
const MAX_RETRIES = 3;
const MAX_RETRY_DELAY_MS = 30_000;

export interface CloudflareClientConfig {
  readonly auth: CloudflareAuthConfig;
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

interface CloudflareApiResponse<T> {
  success: boolean;
  errors: Array<{ code: number; message: string }>;
  messages: string[];
  result: T;
  result_info?: {
    page: number;
    per_page: number;
    total_pages: number;
    count: number;
    total_count: number;
    cursor?: string;
  };
}

export class CloudflareClient {
  readonly #auth: CloudflareAuthConfig;
  readonly #baseUrl: string;
  readonly #fetch: typeof fetch;

  constructor(config: CloudflareClientConfig) {
    validateCloudflareAuthConfig(config.auth);
    this.#auth = config.auth;
    this.#baseUrl = config.baseUrl ?? CLOUDFLARE_API_BASE;
    this.#fetch = config.fetchImpl ?? globalThis.fetch;
  }

  async get<T>(path: string): Promise<T> {
    const url = this.#resolveUrl(path);
    const response = await this.#fetchWithRetry(url, {
      method: "GET",
      headers: createCloudflareAuthHeaders(this.#auth),
    });

    return this.#parseResponse<T>(response);
  }

  async *paginate<T>(path: string, perPage: number = DEFAULT_PER_PAGE): AsyncGenerator<T, void, unknown> {
    let page = 1;
    let totalPages = 1;

    do {
      const paginatedPath = `${path}${path.includes("?") ? "&" : "?"}page=${page}&per_page=${perPage}`;
      const url = this.#resolveUrl(paginatedPath);
      const response = await this.#fetchWithRetry(url, {
        method: "GET",
        headers: createCloudflareAuthHeaders(this.#auth),
      });

      const body = await this.#parseResponseBody<CloudflareApiResponse<T[]>>(response);

      if (!body.success) {
        throw this.#mapError(response.status, body);
      }

      for (const item of body.result) {
        yield item;
      }

      const info = body.result_info;
      if (info) {
        totalPages = info.total_pages;
      }

      page++;
    } while (page <= totalPages);
  }

  async listAll<T>(path: string, perPage: number = DEFAULT_PER_PAGE): Promise<T[]> {
    const results: T[] = [];
    for await (const item of this.paginate<T>(path, perPage)) {
      results.push(item);
    }
    return results;
  }

  async #fetchWithRetry(url: string, init: RequestInit, attempt: number = 1): Promise<Response> {
    const response = await this.#fetch(url, init);

    if (response.status === 429) {
      if (attempt > MAX_RETRIES) {
        throw new CloudflareRateLimitError(
          `Rate limit exceeded after ${MAX_RETRIES} retries`,
          response.status,
          await this.#safeParseBody(response),
          0,
        );
      }

      const retryAfter = response.headers.get("Retry-After");
      const delayMs = retryAfter
        ? Math.min(parseInt(retryAfter, 10) * 1000, MAX_RETRY_DELAY_MS)
        : Math.min(1000 * Math.pow(2, attempt - 1), MAX_RETRY_DELAY_MS);

      await this.#sleep(delayMs);
      return this.#fetchWithRetry(url, init, attempt + 1);
    }

    return response;
  }

  async #parseResponse<T>(response: Response): Promise<T> {
    const body = await this.#parseResponseBody<CloudflareApiResponse<T>>(response);

    if (!body.success || (response.status >= 400 && response.status < 600)) {
      throw this.#mapError(response.status, body);
    }

    return body.result;
  }

  async #parseResponseBody<T>(response: Response): Promise<T> {
    const text = await response.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new CloudflareError(
        `Invalid JSON response: ${text.slice(0, 200)}`,
        response.status,
        text,
      );
    }
  }

  async #safeParseBody(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return await response.text();
    }
  }

  #mapError(status: number, body: CloudflareApiResponse<unknown>): CloudflareError {
    const message = body.errors?.map((e) => e.message).join(", ") ?? "Unknown Cloudflare API error";

    if (status === 401 || status === 403) {
      return new CloudflareAuthError(message, status, body);
    }
    if (status === 404) {
      return new CloudflareNotFoundError(message, status, body);
    }
    if (status === 429) {
      return new CloudflareRateLimitError(message, status, body, 0);
    }

    return new CloudflareError(message, status, body);
  }

  #resolveUrl(path: string): string {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${this.#baseUrl}${normalizedPath}`;
  }

  #sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export function createCloudflareClient(config: CloudflareClientConfig): CloudflareClient {
  return new CloudflareClient(config);
}
