import path from "node:path";
import { getPool, SecurityRepository } from "@threat-hound/data";
import type { SecurityFinding } from "@threat-hound/contracts";
import { writeSecurityRemediationBundle } from "./remediation-bundle.js";
import { loadWorkspaceEnv } from "./load-env.mjs";

loadWorkspaceEnv(import.meta.url);

async function main(): Promise<void> {
  const pool = getPool();

  try {
    const rows = await SecurityRepository.listSecurityFindings(pool, {
      limit: Number(process.env.SECURITY_REMEDIATION_LIMIT ?? 5000),
    });

    if (rows.length === 0) {
      throw new Error("No security findings are available. Run the local audit before exporting remediations.");
    }

    const findings = rows.map(
      (row): SecurityFinding => ({
        id: row.id,
        subscriptionId: row.subscription_id,
        resourceId: row.resource_id,
        resourceGroup: row.resource_group,
        resourceName: row.resource_name,
        category: row.category,
        source: row.source,
        severity: row.severity,
        status: row.status,
        title: row.title,
        description: row.description,
        recommendation: row.recommendation,
        metadata: row.metadata ?? {},
        observedAt: row.observed_at?.toISOString() ?? new Date().toISOString(),
      }),
    );

    const tenantResult = await pool.query(`SELECT name FROM tenants ORDER BY created_at DESC, id ASC LIMIT 1`);
    const bundle = await writeSecurityRemediationBundle(findings, {
      outputRoot: path.resolve(process.cwd(), "audit-output"),
      tenantName: String(tenantResult.rows[0]?.name ?? "unknown"),
    });

    console.log(`Remediation bundle: ${bundle.directory}`);
    console.log(`Summary: ${bundle.summaryPath}`);
    console.log(`CSV: ${bundle.csvPath}`);
    console.log(`JSON: ${bundle.jsonPath}`);
    console.log(`Playbooks: ${bundle.playbookDirectory}`);
    console.log(`Items: ${bundle.totalCount}`);
    console.log(`Ready: ${bundle.readyCount}`);
    console.log(`ResearchRequired: ${bundle.researchRequiredCount}`);
    console.log(`High priority: ${bundle.highPriorityCount}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
