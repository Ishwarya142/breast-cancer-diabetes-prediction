import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Cell,
  ResponsiveContainer,
  ReferenceLine,
  Tooltip,
} from "recharts";

export default function ShapBarChart({ shap, max = 8 }) {
  const data = (shap || [])
    .slice(0, max)
    .map((s) => ({
      feature: s.feature,
      impact: Number(s.impact.toFixed(4)),
      value: s.value,
      direction: s.direction,
    }))
    .reverse(); // so largest impact ends on top after horizontal layout

  if (data.length === 0) {
    return (
      <div
        data-testid="shap-empty"
        className="rounded-xl border border-dashed border-clinic-ink/15 p-8 text-center text-sm text-clinic-ink/55"
      >
        No SHAP data available.
      </div>
    );
  }

  return (
    <div className="h-[340px] w-full" data-testid="shap-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={data}
          margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
        >
          <XAxis
            type="number"
            tick={{ fontSize: 11, fill: "#78716C" }}
            tickLine={false}
            axisLine={{ stroke: "#E7E5E4" }}
          />
          <YAxis
            dataKey="feature"
            type="category"
            width={140}
            tick={{ fontSize: 12, fill: "#0F172A" }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine x={0} stroke="#0F172A" strokeOpacity={0.25} />
          <Tooltip
            cursor={{ fill: "rgba(15,23,42,0.04)" }}
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #E7E5E4",
              fontSize: 12,
              fontFamily: "IBM Plex Sans, sans-serif",
            }}
            formatter={(v, _n, p) => [
              `${v >= 0 ? "+" : ""}${v}`,
              p.payload.direction === "increases_risk"
                ? "Pushes toward Positive"
                : "Pushes toward Negative",
            ]}
            labelFormatter={(l, p) =>
              p && p[0]
                ? `${l} (input = ${p[0].payload.value})`
                : l
            }
          />
          <Bar dataKey="impact" radius={[6, 6, 6, 6]}>
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={d.impact >= 0 ? "#C27365" : "#475E54"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
