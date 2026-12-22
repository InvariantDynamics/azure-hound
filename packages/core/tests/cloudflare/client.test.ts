import { describe, expect, it, vi } from "vitest";
import {
  createCloudflareAuthHeaders,
  validateCloudflareAuthConfig,
} from "../../src/providers/cloudflare/auth.js";
import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";
import {
  CloudflareError,
  CloudflareAuthError,
  CloudflareRateLimitError,
  CloudflareNotFoundError,
} from "../../src/providers/cloudflare/errors.js";

describe("CloudflareAuth", () => {
  describe("createCloudflareAuthHeaders", () => {
    it("returns Authorization header with Bearer token", () => {
      const headers = createCloudflareAuthHeaders({ apiToken: "test-token" });
      expect(headers.Authorization).toBe("Bearer test-token");
      expect(headers["Content-Type"]).toBe("application/json");
    });
  });

  describe("validateCloudflareAuthConfig", () => {
    it("does not throw for valid token", () => {
      expect(() => validateCloudflareAuthConfig({ apiToken: "valid" })).not.toThrow();
    });

    it("throws for empty token", () => {
      expect(() => validateCloudflareAuthConfig({ apiToken: "" })).toThrow("Cloudflare API token is required");
    });

    it("throws for whitespace-only token", () => {
      expect(() => validateCloudflareAuthConfig({ apiToken: "   " })).toThrow("Cloudflare API token is required");
    });
  });
});

describe("CloudflareClient", () => {
  function mockFetch(responses: Array<() => Response>): typeof fetch {
    let callIndex = 0;
    return vi.fn(async () => {
      const response = responses[callIndex]();
      callIndex = Math.min(callIndex + 1, responses.length - 1);
      return response;
    }) as unknown as typeof fetch;
  }

  function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    });
  }

  describe("get", () => {
    it("performs authenticated GET and returns parsed result", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: { id: "abc", name: "Test" },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "my-token" },
        fetchImpl,
      });

      const result = await client.get<{ id: string; name: string }>("/zones/abc");
      expect(result).toEqual({ id: "abc", name: "Test" });

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toBe("https://api.cloudflare.com/client/v4/zones/abc");
      expect(calls[0][1].headers).toMatchObject({
        Authorization: "Bearer my-token",
        "Content-Type": "application/json",
      });
    });

    it("throws CloudflareNotFoundError for 404", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(404, {
            success: false,
            errors: [{ code: 7000, message: "Not found" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "my-token" },
        fetchImpl,
      });

      await expect(client.get("/zones/missing")).rejects.toBeInstanceOf(CloudflareNotFoundError);
    });

    it("throws CloudflareAuthError for 401", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(401, {
            success: false,
            errors: [{ code: 10000, message: "Invalid token" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "bad-token" },
        fetchImpl,
      });

      await expect(client.get("/zones")).rejects.toBeInstanceOf(CloudflareAuthError);
    });

    it("throws CloudflareAuthError for 403", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(403, {
            success: false,
            errors: [{ code: 10000, message: "Forbidden" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      await expect(client.get("/zones")).rejects.toBeInstanceOf(CloudflareAuthError);
    });

    it("throws CloudflareError for 500", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(500, {
            success: false,
            errors: [{ code: 9999, message: "Internal error" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const error = await client.get("/zones").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CloudflareError);
      expect((error as CloudflareError).statusCode).toBe(500);
    });

    it("throws CloudflareError for invalid JSON", async () => {
      const fetchImpl = mockFetch([
        () =>
          new Response("not json", {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      await expect(client.get("/zones")).rejects.toBeInstanceOf(CloudflareError);
    });
  });

  describe("paginate", () => {
    it("yields items from a single page", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "1" }, { id: "2" }],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 2, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const items: Array<{ id: string }> = [];
      for await (const item of client.paginate<{ id: string }>("/zones")) {
        items.push(item);
      }

      expect(items).toHaveLength(2);
      expect(items.map((i) => i.id)).toEqual(["1", "2"]);
    });

    it("accumulates multiple pages deterministically", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "a" }],
            result_info: { page: 1, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "b" }],
            result_info: { page: 2, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const items: Array<{ id: string }> = [];
      for await (const item of client.paginate<{ id: string }>("/zones", 1)) {
        items.push(item);
      }

      expect(items).toHaveLength(2);
      expect(items.map((i) => i.id)).toEqual(["a", "b"]);

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0][0]).toContain("page=1");
      expect(calls[1][0]).toContain("page=2");
    });

    it("handles query params in path correctly", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "1" }],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const items: Array<{ id: string }> = [];
      for await (const item of client.paginate<{ id: string }>("/zones?name=example.com")) {
        items.push(item);
      }

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls[0][0]).toContain("?name=example.com&");
    });
  });

  describe("listAll", () => {
    it("returns accumulated array from all pages", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "1" }],
            result_info: { page: 1, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "2" }],
            result_info: { page: 2, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const items = await client.listAll<{ id: string }>("/zones", 1);
      expect(items).toHaveLength(2);
    });
  });

  describe("rate limit handling", () => {
    it("retries on 429 and succeeds", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(
            429,
            {
              success: false,
              errors: [{ code: 429, message: "Rate limited" }],
              messages: [],
              result: null,
            },
            { "Retry-After": "1" },
          ),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: { id: "ok" },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      const result = await client.get<{ id: string }>("/zones");
      expect(result).toEqual({ id: "ok" });

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(2);
    });

    it("retries up to 3 times then throws CloudflareRateLimitError", async () => {
      const responses = Array.from({ length: 4 }, () => () =>
        jsonResponse(
          429,
          {
            success: false,
            errors: [{ code: 429, message: "Rate limited" }],
            messages: [],
            result: null,
          },
          { "Retry-After": "0" },
        ),
      );
      const fetchImpl = mockFetch(responses);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      await expect(client.get("/zones")).rejects.toBeInstanceOf(CloudflareRateLimitError);

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(4);
    });

    it("uses exponential backoff when Retry-After is absent", async () => {
      const before = Date.now();
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(429, {
            success: false,
            errors: [{ code: 429, message: "Rate limited" }],
            messages: [],
            result: null,
          }),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: { id: "ok" },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      await client.get<{ id: string }>("/zones");
      const after = Date.now();
      expect(after - before).toBeGreaterThanOrEqual(900);
    });
  });

  describe("custom baseUrl", () => {
    it("uses provided base URL", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: {},
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        baseUrl: "https://custom.example.com/api",
        fetchImpl,
      });

      await client.get("/zones");

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls[0][0]).toBe("https://custom.example.com/api/zones");
    });
  });

  describe("error properties", () => {
    it("exposes statusCode and responseBody on errors", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(404, {
            success: false,
            errors: [{ code: 7000, message: "Not found" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "token" },
        fetchImpl,
      });

      try {
        await client.get("/zones/missing");
        expect.fail("should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(CloudflareNotFoundError);
        expect((error as CloudflareError).statusCode).toBe(404);
        expect((error as CloudflareError).responseBody).toMatchObject({
          success: false,
        });
      }
    });
  });
});
