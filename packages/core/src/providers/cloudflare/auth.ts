export interface CloudflareAuthConfig {
  readonly apiToken: string;
}

export function createCloudflareAuthHeaders(config: CloudflareAuthConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${config.apiToken}`,
    "Content-Type": "application/json",
  };
}

export function validateCloudflareAuthConfig(config: CloudflareAuthConfig): void {
  if (!config.apiToken || config.apiToken.trim().length === 0) {
    throw new Error("Cloudflare API token is required");
  }
}
