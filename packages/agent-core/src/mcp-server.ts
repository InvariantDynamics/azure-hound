import { createInterface } from "node:readline";
import { callSafeMcpTool, listSafeMcpTools, type SafeMcpToolCall } from "./mcp-tools/index.js";
import { createMcpToolPolicyFromEnvironment, type McpToolPolicy } from "./tool-policy.js";

export interface JsonRpcRequest {
  readonly jsonrpc: "2.0";
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: unknown;
}

export interface JsonRpcSuccessResponse {
  readonly jsonrpc: "2.0";
  readonly id: string | number | null;
  readonly result: unknown;
}

export interface JsonRpcErrorResponse {
  readonly jsonrpc: "2.0";
  readonly id: string | number | null;
  readonly error: {
    readonly code: number;
    readonly message: string;
  };
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

export interface McpServerOptions {
  readonly repoRoot: string;
  readonly serverName?: string;
  readonly serverVersion?: string;
  readonly toolPolicy?: McpToolPolicy;
}

export interface McpServer {
  readonly handleRequest: (request: unknown) => Promise<JsonRpcResponse | undefined>;
}

const JSON_RPC_VERSION = "2.0";
const MCP_PROTOCOL_VERSION = "2024-11-05";

function isJsonRpcRequest(request: unknown): request is JsonRpcRequest {
  return (
    typeof request === "object" &&
    request !== null &&
    (request as { readonly jsonrpc?: unknown }).jsonrpc === JSON_RPC_VERSION &&
    typeof (request as { readonly method?: unknown }).method === "string"
  );
}

function requestId(request: unknown): string | number | null {
  if (typeof request === "object" && request !== null && "id" in request) {
    const id = (request as { readonly id?: unknown }).id;
    return typeof id === "string" || typeof id === "number" || id === null ? id : null;
  }

  return null;
}

function success(id: string | number | null, result: unknown): JsonRpcSuccessResponse {
  return { jsonrpc: JSON_RPC_VERSION, id, result };
}

function failure(id: string | number | null, code: number, message: string): JsonRpcErrorResponse {
  return { jsonrpc: JSON_RPC_VERSION, id, error: { code, message } };
}

function parseToolCall(params: unknown): SafeMcpToolCall {
  if (typeof params !== "object" || params === null || typeof (params as { readonly name?: unknown }).name !== "string") {
    throw new Error("tools/call requires params.name.");
  }

  return {
    name: (params as { readonly name: string }).name,
    arguments: (params as { readonly arguments?: unknown }).arguments,
  };
}

export function createMcpServer(options: McpServerOptions): McpServer {
  const serverName = options.serverName ?? "threat-hound-agent-core";
  const serverVersion = options.serverVersion ?? "0.1.0";
  const toolPolicy = options.toolPolicy ?? createMcpToolPolicyFromEnvironment();

  return {
    async handleRequest(request: unknown): Promise<JsonRpcResponse | undefined> {
      if (!isJsonRpcRequest(request)) {
        return failure(requestId(request), -32600, "Invalid JSON-RPC request.");
      }

      if (!("id" in request)) {
        return undefined;
      }

      try {
        if (request.method === "initialize") {
          return success(request.id ?? null, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: serverName, version: serverVersion },
          });
        }

        if (request.method === "tools/list") {
          return success(request.id ?? null, { tools: listSafeMcpTools(toolPolicy) });
        }

        if (request.method === "tools/call") {
          return success(request.id ?? null, await callSafeMcpTool(options.repoRoot, parseToolCall(request.params), toolPolicy));
        }

        return failure(request.id ?? null, -32601, `Method not found: ${request.method}`);
      } catch (error) {
        return failure(request.id ?? null, -32602, error instanceof Error ? error.message : "Invalid MCP request.");
      }
    },
  };
}

export async function startMcpStdioServer(server: McpServer): Promise<void> {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim().length === 0) {
      continue;
    }

    let request: unknown;
    try {
      request = JSON.parse(line) as unknown;
    } catch {
      process.stdout.write(`${JSON.stringify(failure(null, -32700, "Parse error."))}\n`);
      continue;
    }

    const response = await server.handleRequest(request);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startMcpStdioServer(createMcpServer({ repoRoot: process.cwd() })).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
