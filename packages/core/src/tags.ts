export function normalizeTags(tags: Record<string, unknown> | null | undefined): Record<string, string> {
  if (!tags) {
    return {};
  }

  const normalized: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(tags)) {
    const key = rawKey.trim().toLowerCase();
    if (!key) {
      continue;
    }

    normalized[key] = rawValue == null ? "" : String(rawValue).trim();
  }

  return normalized;
}

export function parseCostTags(input: string | null | undefined): Record<string, string> {
  if (!input || !input.trim()) {
    return {};
  }

  const trimmed = input.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      return normalizeTags(parsed);
    } catch {
      return {};
    }
  }

  const pairs = trimmed.split(";");
  const mapped: Record<string, string> = {};
  for (const pair of pairs) {
    const [k, ...rest] = pair.split("=");
    if (!k || rest.length === 0) {
      continue;
    }
    mapped[k] = rest.join("=");
  }

  return normalizeTags(mapped);
}
