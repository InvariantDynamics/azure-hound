const ARM_PREFIX = "/subscriptions/";

export type ArmResourceParts = {
  subscriptionId: string;
  resourceGroup?: string;
  providerNamespace?: string;
  resourceType?: string;
  resourceName?: string;
};

export function normalizeArmId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return trimmed;
  }

  const prefixed = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return prefixed.replace(/\/+$/, "").toLowerCase();
}

export function isArmId(value: string): boolean {
  return normalizeArmId(value).startsWith(ARM_PREFIX);
}

export function parseArmId(resourceId: string): ArmResourceParts | null {
  const normalized = normalizeArmId(resourceId);
  if (!isArmId(normalized)) {
    return null;
  }

  const segments = normalized.split("/").filter(Boolean);
  const subscriptionIndex = segments.findIndex((segment) => segment === "subscriptions");
  if (subscriptionIndex === -1 || !segments[subscriptionIndex + 1]) {
    return null;
  }

  const subscriptionId = segments[subscriptionIndex + 1];
  const resourceGroupIndex = segments.findIndex((segment) => segment === "resourcegroups");
  const providersIndex = segments.findIndex((segment) => segment === "providers");

  const parts: ArmResourceParts = { subscriptionId };

  if (resourceGroupIndex !== -1 && segments[resourceGroupIndex + 1]) {
    parts.resourceGroup = segments[resourceGroupIndex + 1];
  }

  if (providersIndex !== -1 && segments[providersIndex + 1]) {
    parts.providerNamespace = segments[providersIndex + 1];
  }

  if (providersIndex !== -1 && segments.length > providersIndex + 3) {
    parts.resourceType = segments[providersIndex + 2];
    parts.resourceName = segments[providersIndex + 3];
  }

  return parts;
}
