"use client";

import { useState } from "react";

type ExportButtonProps = {
  href: string;
  label: string;
  variant?: "ghost" | "primary";
  small?: boolean;
};

export function ExportButton({ href, label, variant = "ghost", small = false }: ExportButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  async function handleClick() {
    if (isLoading) return;

    setIsLoading(true);
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(await readExportError(response));
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = getFilename(
        response.headers.get("content-disposition"),
        href.split("?")[0]?.split("/").pop() || "export",
      );
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Export failed";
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
      className={[
        "btn",
        variant === "primary" ? "btn-primary" : "btn-ghost",
        small ? "btn-sm" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      {isLoading ? "Preparing..." : label}
    </button>
  );
}

function getFilename(contentDisposition: string | null, fallback: string): string {
  const match = contentDisposition?.match(/filename="?([^"]+)"?/i);
  return match?.[1] ?? fallback;
}

async function readExportError(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        error?: string;
        detail?: string;
      };
      return [payload.error, payload.detail].filter(Boolean).join(": ");
    }

    const text = await response.text();
    return text.trim() || `Export failed (${response.status})`;
  } catch {
    return `Export failed (${response.status})`;
  }
}
