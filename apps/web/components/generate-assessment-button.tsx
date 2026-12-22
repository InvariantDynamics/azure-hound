"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type GenerateAssessmentButtonProps = {
  subscriptionId?: string;
};

export function GenerateAssessmentButton({ subscriptionId }: GenerateAssessmentButtonProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  async function handleClick() {
    if (isLoading) {
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/assessments/risk", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ subscriptionId }),
      });

      if (!response.ok) {
        throw new Error(await readActionError(response));
      }

      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Assessment generation failed";
      window.alert(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isLoading}
      aria-busy={isLoading}
      className="btn btn-primary"
    >
      {isLoading ? "Generating..." : "Generate Snapshot"}
    </button>
  );
}

async function readActionError(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        error?: string;
        detail?: string;
      };
      return [payload.error, payload.detail].filter(Boolean).join(": ");
    }

    return (await response.text()).trim() || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}
