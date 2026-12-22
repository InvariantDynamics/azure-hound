import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import type { GenerateRiskAssessmentMutation } from "../../../../lib/risk-assessment";
import { GENERATE_RISK_ASSESSMENT_MUTATION } from "../../../../lib/risk-assessment";

export async function POST(request: NextRequest) {
  let subscriptionId: string | undefined;

  try {
    const body = (await request.json()) as { subscriptionId?: string } | null;
    if (body?.subscriptionId && body.subscriptionId.trim() !== "") {
      subscriptionId = body.subscriptionId;
    }
  } catch {
    subscriptionId = undefined;
  }

  try {
    const data = await graphQL<GenerateRiskAssessmentMutation>(GENERATE_RISK_ASSESSMENT_MUTATION, {
      subscriptionId,
    });

    return NextResponse.json({ snapshot: data.generateRiskAssessment }, { status: 201 });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Assessment generation failed", detail },
      { status: isBackendUnavailable(error) ? 503 : 500 },
    );
  }
}
