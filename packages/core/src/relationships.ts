import type { TopologyEdge } from "@azure-inventory/contracts";
import { isArmId, normalizeArmId, parseArmId } from "./arm.js";

const ARM_ID_REGEX = /\/subscriptions\/[0-9a-f-]+(?:\/[^\s"'\\]+)+/gi;

function collectStringValues(input: unknown, values: string[]): void {
  if (input == null) {
    return;
  }

  if (typeof input === "string") {
    values.push(input);
    return;
  }

  if (Array.isArray(input)) {
    for (const item of input) {
      collectStringValues(item, values);
    }
    return;
  }

  if (typeof input === "object") {
    for (const value of Object.values(input)) {
      collectStringValues(value, values);
    }
  }
}

export function extractArmReferences(resourceId: string, properties: unknown): string[] {
  const source = normalizeArmId(resourceId);
  const values: string[] = [];
  collectStringValues(properties, values);

  const refs = new Set<string>();

  for (const value of values) {
    const matches = value.match(ARM_ID_REGEX);
    if (!matches) {
      continue;
    }

    for (const match of matches) {
      const normalized = normalizeArmId(match);
      if (normalized !== source && isArmId(normalized)) {
        refs.add(normalized);
      }
    }
  }

  return [...refs];
}

export function buildHierarchyEdges(
  tenantId: string,
  subscriptionId: string,
  resourceGroup: string | null,
  resourceId: string,
): TopologyEdge[] {
  const normalizedSubscription = subscriptionId.toLowerCase();
  const normalizedTenant = tenantId.toLowerCase();
  const normalizedResourceId = normalizeArmId(resourceId);
  const rgNode = resourceGroup?.toLowerCase();

  const edges: TopologyEdge[] = [
    {
      id: `${normalizedTenant}->${normalizedSubscription}:contains`,
      from: `tenant:${normalizedTenant}`,
      to: `subscription:${normalizedSubscription}`,
      type: "CONTAINS",
    },
  ];

  if (rgNode) {
    edges.push(
      {
        id: `subscription:${normalizedSubscription}->rg:${normalizedSubscription}/${rgNode}:contains`,
        from: `subscription:${normalizedSubscription}`,
        to: `rg:${normalizedSubscription}/${rgNode}`,
        type: "CONTAINS",
      },
      {
        id: `rg:${normalizedSubscription}/${rgNode}->${normalizedResourceId}:contains`,
        from: `rg:${normalizedSubscription}/${rgNode}`,
        to: normalizedResourceId,
        type: "CONTAINS",
      },
    );
  } else {
    edges.push({
      id: `subscription:${normalizedSubscription}->${normalizedResourceId}:contains`,
      from: `subscription:${normalizedSubscription}`,
      to: normalizedResourceId,
      type: "CONTAINS",
    });
  }

  return edges;
}

export function buildReferenceEdges(resourceId: string, properties: unknown): TopologyEdge[] {
  const source = normalizeArmId(resourceId);
  return extractArmReferences(source, properties).map((reference) => ({
    id: `${source}->${reference}:references`,
    from: source,
    to: reference,
    type: isNetworkRelationship(reference) ? "CONNECTED_TO" : "REFERENCES",
  }));
}

function isNetworkRelationship(targetId: string): boolean {
  const parsed = parseArmId(targetId);
  if (!parsed?.providerNamespace || !parsed.resourceType) {
    return false;
  }

  return (
    parsed.providerNamespace === "microsoft.network" &&
    ["virtualnetworks", "subnets", "networkinterfaces", "loadbalancers"].includes(parsed.resourceType)
  );
}
