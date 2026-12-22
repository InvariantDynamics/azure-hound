import type { ProviderId } from "./provider.js";

export type PortalCategory = string;

export interface PortalEntry {
  key: string;
  title: string;
  provider: ProviderId;
  category: PortalCategory;
  urlTemplate: string;
  persona: string;
  requiredRoles: string[];
  requiredPimRoles: string[];
  tags: string[];
}
