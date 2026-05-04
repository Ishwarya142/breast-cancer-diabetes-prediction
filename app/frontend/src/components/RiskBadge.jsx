export function RiskBadge({ level }) {
  const map = {
    low: { bg: "#475E54", label: "Low Risk" },
    moderate: { bg: "#D9A05B", label: "Moderate Risk" },
    high: { bg: "#C27365", label: "High Risk" },
  };
  const cfg = map[level] || map.low;
  return (
    <span
      data-testid={`risk-badge-${level}`}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.15em] text-white"
      style={{ backgroundColor: cfg.bg }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
      {cfg.label}
    </span>
  );
}
