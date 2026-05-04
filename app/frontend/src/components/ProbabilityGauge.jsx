import {
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  ResponsiveContainer,
} from "recharts";

export default function ProbabilityGauge({ probability, riskLevel }) {
  const value = Math.round(probability * 100);
  const color =
    riskLevel === "high"
      ? "#C27365"
      : riskLevel === "moderate"
      ? "#D9A05B"
      : "#475E54";

  const data = [{ name: "risk", value, fill: color }];

  return (
    <div className="relative h-48 w-full" data-testid="probability-gauge">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          cx="50%"
          cy="55%"
          innerRadius="78%"
          outerRadius="100%"
          barSize={14}
          data={data}
          startAngle={210}
          endAngle={-30}
        >
          <PolarAngleAxis
            type="number"
            domain={[0, 100]}
            angleAxisId={0}
            tick={false}
          />
          <RadialBar
            background={{ fill: "#F5F5F4" }}
            dataKey="value"
            cornerRadius={20}
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-4">
        <div
          className="font-heading text-5xl font-semibold tracking-tight"
          style={{ color }}
        >
          {value}
          <span className="text-2xl">%</span>
        </div>
        <div className="mt-1 text-xs uppercase tracking-[0.2em] text-clinic-ink/55">
          probability
        </div>
      </div>
    </div>
  );
}
