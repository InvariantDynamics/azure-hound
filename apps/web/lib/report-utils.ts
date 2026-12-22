export function toCsv(rows: string[][]): string {
  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function escapeMarkdownCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/`/g, "\\`")
    .replace(/\r?\n/g, "<br />");
}

export function escapeMarkdownText(value: unknown): string {
  return String(value ?? "")
    .replace(/`/g, "\\`")
    .replace(/\r?\n/g, "\n");
}
