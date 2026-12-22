export class CloudflareError extends Error {
  readonly statusCode: number;
  readonly responseBody: unknown;

  constructor(message: string, statusCode: number, responseBody: unknown) {
    super(message);
    this.name = "CloudflareError";
    this.statusCode = statusCode;
    this.responseBody = responseBody;
  }
}

export class CloudflareAuthError extends CloudflareError {
  constructor(message: string, statusCode: number, responseBody: unknown) {
    super(message, statusCode, responseBody);
    this.name = "CloudflareAuthError";
  }
}

export class CloudflareRateLimitError extends CloudflareError {
  readonly retryAfterMs: number;

  constructor(message: string, statusCode: number, responseBody: unknown, retryAfterMs: number) {
    super(message, statusCode, responseBody);
    this.name = "CloudflareRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class CloudflareNotFoundError extends CloudflareError {
  constructor(message: string, statusCode: number, responseBody: unknown) {
    super(message, statusCode, responseBody);
    this.name = "CloudflareNotFoundError";
  }
}
