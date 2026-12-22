type ScoreBarProps = {
  value: number;
  max?: number;
  color?: "brand" | "critical" | "high" | "medium" | "low";
};

function getAutoColor(pct: number): "low" | "medium" | "high" | "critical" {
  if (pct >= 80) return "low";
  if (pct >= 60) return "medium";
  if (pct >= 40) return "high";
  return "critical";
}

export function ScoreBar({ value, max = 100, color }: ScoreBarProps) {
  const pct = Math.min(Math.max((value / max) * 100, 0), 100);
  const resolvedColor = color ?? getAutoColor(pct);

  return (
    <div className="score-bar-track">
      <div
        className={`score-bar-fill score-bar-${resolvedColor}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
