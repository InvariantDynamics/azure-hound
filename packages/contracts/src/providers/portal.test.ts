import { describe, expect, it } from "vitest";

import type { PortalCategory, PortalEntry } from "./portal.js";

type Expect<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

describe("portal contracts", () => {
  it("accepts portal entry assignments", () => {
    const portal = {
      key: "azure.portal",
      title: "Azure Portal",
      provider: "azure",
      category: "management",
      urlTemplate: "https://portal.azure.com/#@{tenantId}",
      persona: "operator",
      requiredRoles: ["Reader"],
      requiredPimRoles: ["Contributor"],
      tags: ["azure", "portal"],
    } satisfies PortalEntry;

    expect(portal.provider).toBe("azure");
    expect(portal.tags).toContain("portal");
  });

  it("keeps the portal category type open for current registry scope", () => {
    const category: PortalCategory = "management";

    type PortalEntryKeys = Expect<
      Equal<
        keyof PortalEntry,
        | "key"
        | "title"
        | "provider"
        | "category"
        | "urlTemplate"
        | "persona"
        | "requiredRoles"
        | "requiredPimRoles"
        | "tags"
      >
    >;
    const portalEntryKeys: PortalEntryKeys = true;

    expect(category).toBe("management");
    expect(portalEntryKeys).toBe(true);
  });
});
