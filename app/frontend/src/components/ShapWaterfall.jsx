import {
  ComposedChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

/**
 * SHAP-style waterfall: starts from the model baseline and walks left→right
 * adding each top feature's signed contribution toward the positive class.
 */
export default function ShapWaterfall({ baseValue, finalValue, shap, max = 6 }) {
  const top = (shap || []).slice(0, max);

  let running = Number(baseValue);
  const data = [
    {
      name: "E[f(x)]",
      base: 0,
      bar: running,
      impact: running,
      direction: "neutral",
      value: null,
    },
  ];

  top.forEach((s) => {
    const impact = Number(s.impact);
    const start = running;
    const end = running + impact;
    const bottom = Math.min(start, end);
    const top_ = Math.max(start, end);
    data.push({
      name: s.feature,
      base: bottom,
      bar: top_ - bottom,
      impact,
      direction: impact >= 0 ? "increases_risk" : "decreases_risk",
      value: s.value,
    });
    running = end;
  });

  data.push({
    name: "f(x)",
    base: 0,
    bar: Number(finalValue ?? running),
    impact: null,
    direction: "final",
    value: null,
  });

  return (
    <div className="h-[320px] w-full" data-testid="shap-waterfall">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 16, left: 8, bottom: 28 }}
        >
          <CartesianGrid stroke="#E7E5E4" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            interval={0}
            angle={-22}
            textAnchor="end"
            height={48}
            tick={{ fontSize: 11, fill: "#0F172A" }}
            tickLine={false}
            axisLine={{ stroke: "#E7E5E4" }}
          />
          <YAxis
            domain={[0, 1]}
            tick={{ fontSize: 11, fill: "#78716C" }}
            tickFormatter={(v) => v.toFixed(2)}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "rgba(15,23,42,0.04)" }}
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #E7E5E4",
              fontSize: 12,
              fontFamily: "IBM Plex Sans, sans-serif",
            }}
            formatter={(_v, _n, p) => {
              const r = p.payload;
              if (r.direction === "neutral") return [r.bar.toFixed(3), "Baseline"];
              if (r.direction === "final") return [r.bar.toFixed(3), "f(x)"];
              return [
                `${r.impact >= 0 ? "+" : ""}${r.impact.toFixed(3)}`,
                r.direction === "increases_risk" ? "Pushes ↑" : "Pulls ↓",
              ];
            }}
            labelFormatter={(l, p) => {
              const r = p && p[0]?.payload;
              if (!r || r.value == null) return l;
              return `${l} (input = ${r.value})`;
            }}
          />
          <ReferenceLine y={Number(baseValue)} stroke="#78716C" strokeDasharray="4 4" />
          <Bar dataKey="base" stackId="w" fill="transparent" />
          <Bar dataKey="bar" stackId="w" radius={[4, 4, 4, 4]}>
            {data.map((d, i) => {
              const c =
                d.direction === "neutral"
                  ? "#78716C"
                  : d.direction === "final"
                  ? "#0F172A"
                  : d.direction === "increases_risk"
                  ? "#C27365"
                  : "#475E54";
              return <Cell key={i} fill={c} />;
            })}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
