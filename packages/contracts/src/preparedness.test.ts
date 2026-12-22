import { describe, expect, it } from "vitest";
import {
  REVIEW_RATINGS,
  SOFTWARE_CAPABILITY_AREAS,
  TABLETOP_SCENARIO_TYPES,
} from "./preparedness.js";
import type {
  BusinessServiceRecoveryProfile,
  ResponseGameRunbook,
  SoftwareCapabilityAssessment,
  SoftwareSystemProfile,
  TabletopScenario,
} from "./preparedness.js";

describe("preparedness contracts", () => {
  it("defines stable review taxonomy constants", () => {
    expect(SOFTWARE_CAPABILITY_AREAS).toContain("backup-recovery");
    expect(SOFTWARE_CAPABILITY_AREAS).toContain("operational-resilience");
    expect(TABLETOP_SCENARIO_TYPES).toContain("ransomware");
    expect(REVIEW_RATINGS).toEqual(["not-reviewed", "weak", "partial", "managed", "validated"]);
  });

  it("models a software security and capability review profile", () => {
    const system: SoftwareSystemProfile = {
      id: "system-erp",
      name: "ERP",
      aliases: ["Finance System"],
      businessOwner: "CFO",
      technicalOwner: "Business Applications",
      businessProcesses: ["order-to-cash", "month-end-close"],
      criticality: "critical",
      dataClassification: "regulated",
      deploymentModel: "saas",
      identityProvider: "Entra ID",
      authMethod: "SSO + MFA",
      privilegedAdminModel: "named admins with approval",
      loggingSummary: "admin audit logs available",
      backupSummary: "vendor export and support-assisted restore",
      upstreamDependencies: ["entra-id"],
      downstreamDependencies: ["data-warehouse"],
      vendorSupportPath: "vendor-sev1",
      rto: "24h",
      rpo: "4h",
      manualWorkaround: "manual invoice queue",
      evidenceRefs: [
        {
          id: "ev-backup-1",
          title: "Vendor backup statement",
          boundary: "documented",
        },
      ],
    };

    const assessment: SoftwareCapabilityAssessment = {
      systemId: system.id,
      area: "backup-recovery",
      rating: "partial",
      summary: "Backup exists but restore evidence is incomplete.",
      gaps: ["No recent restore test"],
      evidenceRefs: ["ev-backup-1"],
      recommendedActions: ["Schedule restore validation"],
    };

    expect(system.criticality).toBe("critical");
    expect(assessment.area).toBe("backup-recovery");
  });

  it("models BCDR service profiles, tabletop scenarios, and response games", () => {
    const service: BusinessServiceRecoveryProfile = {
      id: "svc-order-to-cash",
      name: "Order to Cash",
      executiveOwner: "COO",
      criticality: "critical",
      systemIds: ["system-erp", "system-idp"],
      vendorDependencies: ["erp-vendor"],
      identityDependencies: ["entra-id"],
      dataStoreDependencies: ["erp-db"],
      targetRto: "24h",
      targetRpo: "4h",
      minimumViableMode: "manual order intake and delayed posting",
      openRisks: ["Vendor restore path not exercised"],
    };

    const scenario: TabletopScenario = {
      id: "tt-ransomware-1",
      type: "ransomware",
      title: "Ransomware affects finance close",
      objective: "Validate containment, recovery, and executive decision paths.",
      businessServices: [service.id],
      participatingRoles: ["security-ops", "it-ops", "finance", "executive"],
      assumptions: ["Synthetic evidence only"],
      injects: [
        {
          id: "inject-1",
          title: "Backup integrity concern",
          description: "Latest backup status is unclear.",
          expectedDecisions: ["Declare recovery priority"],
          expectedArtifacts: ["executive update", "restore validation request"],
          elapsedMinutes: 30,
        },
      ],
      successCriteria: ["Action owners assigned", "Recovery path selected"],
    };

    const runbook: ResponseGameRunbook = {
      id: "game-ransomware-1",
      scenarioId: scenario.id,
      caseType: "endpoint-alert",
      seedKinds: ["host", "hash", "user"],
      allowedMigProfiles: ["standard-enterprise"],
      allowedEvidenceBoundary: "self-attested",
      blockedActions: ["disable-account", "isolate-device"],
      reportOutputs: ["analyst-report", "leadership-summary"],
    };

    expect(service.systemIds).toContain("system-erp");
    expect(scenario.injects[0]?.expectedArtifacts).toContain("executive update");
    expect(runbook.blockedActions).toContain("isolate-device");
  });
});
