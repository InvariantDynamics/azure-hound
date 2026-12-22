import type { Pool, PoolClient } from "pg";

type Executor = Pool | PoolClient;

export type PortalRegistrySeedEntry = {
  id: string;
  key: string;
  title: string;
  provider: string;
  category: string;
  urlTemplate: string;
  persona?: string | null;
  requiredRoles?: string[];
  requiredPimRoles?: string[];
  tags?: string[];
};

export const PORTAL_REGISTRY_SEED_ENTRIES: PortalRegistrySeedEntry[] = [
  {
    id: "portal-seed-azure-portal",
    key: "azure.portal.security",
    title: "Azure Portal",
    provider: "azure",
    category: "portal",
    urlTemplate: "https://portal.azure.com",
    tags: ["azure", "portal"],
  },
  {
    id: "portal-seed-azure-defender",
    key: "azure.defender.portal",
    title: "Microsoft Defender",
    provider: "azure",
    category: "security",
    urlTemplate: "https://defender.microsoft.com",
    tags: ["azure", "defender"],
  },
  {
    id: "portal-seed-azure-pim",
    key: "azure.pim.portal",
    title: "Microsoft PIM",
    provider: "azure",
    category: "identity",
    urlTemplate: "https://pim.microsoft.com",
    tags: ["azure", "pim"],
  },
  {
    id: "portal-seed-cloudflare-dashboard",
    key: "cloudflare.dashboard",
    title: "Cloudflare Dashboard",
    provider: "cloudflare",
    category: "portal",
    urlTemplate: "https://dash.cloudflare.com",
    tags: ["cloudflare", "dashboard"],
  },
  {
    id: "portal-seed-cloudflare-one-dashboard",
    key: "cloudflare.one.dashboard",
    title: "Cloudflare One Dashboard",
    provider: "cloudflare",
    category: "security",
    urlTemplate: "https://one.dash.cloudflare.com",
    tags: ["cloudflare", "one"],
  },
];

export async function seedPortalRegistryEntries(executor: Executor): Promise<void> {
  for (const entry of PORTAL_REGISTRY_SEED_ENTRIES) {
    await executor.query(
      `
        INSERT INTO portal_entries (
          id,
          key,
          title,
          provider,
          category,
          url_template,
          persona,
          required_roles,
          required_pim_roles,
          tags
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb)
        ON CONFLICT (key) DO UPDATE SET
          title = EXCLUDED.title,
          provider = EXCLUDED.provider,
          category = EXCLUDED.category,
          url_template = EXCLUDED.url_template,
          persona = EXCLUDED.persona,
          required_roles = EXCLUDED.required_roles,
          required_pim_roles = EXCLUDED.required_pim_roles,
          tags = EXCLUDED.tags,
          updated_at = NOW()
      `,
      [
        entry.id,
        entry.key.toLowerCase(),
        entry.title,
        entry.provider.toLowerCase(),
        entry.category.toLowerCase(),
        entry.urlTemplate,
        entry.persona ?? null,
        JSON.stringify(entry.requiredRoles ?? []),
        JSON.stringify(entry.requiredPimRoles ?? []),
        JSON.stringify(entry.tags ?? []),
      ],
    );
  }
}
