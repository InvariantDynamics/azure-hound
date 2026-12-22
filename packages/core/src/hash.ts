import { createHash } from "node:crypto";

export function sha256Json(value: unknown): string {
  const payload = JSON.stringify(value ?? null);
  return createHash("sha256").update(payload).digest("hex");
}
