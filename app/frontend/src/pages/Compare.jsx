import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Legend, CartesianGrid,
} from "recharts";
import { api } from "../lib/api";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { RiskBadge } from "../components/RiskBadge";
import { GitCompareArrows, ArrowLeft, Loader2, AlertCircle } from "lucide-react";

const fmt = (iso) => {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
};

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const [history, setHistory] = useState([]);
  const [aId, setAId] = useState(params.get("a") || "");
  const [bId, setBId] = useState(params.get("b") || "");
  const [pair, setPair] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/predictions").then((r) => setHistory(r.data.items || []));
  }, []);

  useEffect(() => {
    if (!aId || !bId || aId === bId) {
      setPair(null);
      return;
    }
    setLoading(true);
    api
      .get(`/compare?a=${aId}&b=${bId}`)
      .then((r) => setPair(r.data))
      .catch(() => setPair(null))
      .finally(() => setLoading(false));
    setParams({ a: aId, b: bId });
  }, [aId, bId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chartData = useMemo(() => {
    if (!pair) return [];
    const a = pair.a;
    const b = pair.b;
    if (a.disease !== b.disease) return [];
    const featuresMap = new Map();
    a.shap.forEach((s) => featuresMap.set(s.feature, { feature: s.feature, a_impact: s.impact, a_value: s.value }));
    b.shap.forEach((s) => {
      const prev = featuresMap.get(s.feature) || { feature: s.feature };
      prev.b_impact = s.impact;
      prev.b_value = s.value;
      featuresMap.set(s.feature, prev);
    });
    return Array.from(featuresMap.values())
      .map((r) => ({
        feature: r.feature,
        A: Number((r.a_impact ?? 0).toFixed(4)),
        B: Number((r.b_impact ?? 0).toFixed(4)),
      }))
      .sort((x, y) => Math.abs(y.A) + Math.abs(y.B) - Math.abs(x.A) - Math.abs(x.B))
      .slice(0, 8);
  }, [pair]);

  const sameDisease = pair && pair.a.disease === pair.b.disease;

  return (
    <div className="space-y-8" data-testid="compare-page">
      <div>
        <Link
          to="/"
          className="inline-flex items-center text-sm text-clinic-ink/65 hover:text-clinic-ink"
          data-testid="back-link"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to dashboard
        </Link>
        <div className="mt-5 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-clinic-ink text-white">
            <GitCompareArrows className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              Longitudinal view
            </p>
            <h1 className="font-heading text-3xl font-medium tracking-tight text-clinic-ink sm:text-4xl">
              Compare two assessments
            </h1>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-clinic-ink/65">
          Pick two of the patient&apos;s past assessments to see how risk shifted
          and which features moved the model.
        </p>
      </div>

      {/* Pickers */}
      <Card className="border-clinic-ink/10 bg-white p-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <PredictionPicker
            label="Assessment A"
            value={aId}
            onChange={setAId}
            options={history}
            disabledId={bId}
            testid="picker-a"
          />
          <PredictionPicker
            label="Assessment B"
            value={bId}
            onChange={setBId}
            options={history}
            disabledId={aId}
            testid="picker-b"
          />
        </div>
      </Card>

      {/* Empty / loading / mismatched states */}
      {!aId || !bId ? (
        <EmptyState text="Select two assessments to compare." />
      ) : aId === bId ? (
        <EmptyState text="Pick two different assessments." />
      ) : loading ? (
        <Card className="grid place-items-center border-clinic-ink/10 bg-white p-16 text-clinic-ink/55">
          <Loader2 className="h-6 w-6 animate-spin" />
        </Card>
      ) : !pair ? (
        <EmptyState text="Could not load this pair." />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-6"
          data-testid="compare-result"
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <PredictionCard label="A" pred={pair.a} testid="compare-card-a" />
            <PredictionCard label="B" pred={pair.b} testid="compare-card-b" />
          </div>

          {!sameDisease ? (
            <Card className="border-clinic-ink/10 bg-white p-6 text-sm text-clinic-ink/65" data-testid="diff-disease-warn">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 text-clinic-accent" />
                <p>
                  These two assessments are for <b>different diseases</b>{" "}
                  ({pair.a.disease} vs {pair.b.disease}). Risk levels can be
                  compared but SHAP feature contributions cannot — different
                  feature spaces.
                </p>
              </div>
            </Card>
          ) : (
            <Card className="border-clinic-ink/10 bg-white p-6" data-testid="compare-shap-card">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
                    Feature impact comparison
                  </p>
                  <h3 className="mt-1 font-heading text-lg font-medium text-clinic-ink">
                    SHAP per feature, A vs B
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-clinic-ink/55">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0F172A]" /> A</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#C27365]" /> B</span>
                </div>
              </div>
              <div className="h-[360px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid stroke="#E7E5E4" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "#78716C" }} tickLine={false} axisLine={{ stroke: "#E7E5E4" }} />
                    <YAxis type="category" dataKey="feature" width={140} tick={{ fontSize: 12, fill: "#0F172A" }} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(15,23,42,0.04)" }}
                      contentStyle={{ borderRadius: 10, border: "1px solid #E7E5E4", fontSize: 12, fontFamily: "IBM Plex Sans, sans-serif" }}
                    />
                    <Legend />
                    <Bar dataKey="A" fill="#0F172A" radius={[4, 4, 4, 4]} />
                    <Bar dataKey="B" fill="#C27365" radius={[4, 4, 4, 4]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </motion.div>
      )}
    </div>
  );
}

function PredictionPicker({ label, value, onChange, options, disabledId, testid }) {
  return (
    <div className="space-y-1.5" data-testid={testid}>
      <p className="text-[11px] uppercase tracking-[0.18em] text-clinic-ink/55">
        {label}
      </p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="bg-white" data-testid={`${testid}-trigger`}>
          <SelectValue placeholder="Pick an assessment" />
        </SelectTrigger>
        <SelectContent>
          {options.length === 0 ? (
            <div className="px-3 py-2 text-sm text-clinic-ink/55">No history yet</div>
          ) : (
            options.map((o) => (
              <SelectItem
                key={o.id}
                value={o.id}
                disabled={o.id === disabledId}
                data-testid={`${testid}-opt-${o.id}`}
              >
                <span className="inline-flex items-center gap-2">
                  <span className="rounded-md bg-clinic-stone px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-clinic-ink/65">
                    {o.disease}
                  </span>
                  <span className="truncate">
                    {o.patient_name || "Unnamed"} · {fmt(o.created_at)}
                  </span>
                </span>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

function PredictionCard({ label, pred, testid }) {
  const accent =
    pred.risk_level === "high"
      ? "#C27365"
      : pred.risk_level === "moderate"
      ? "#D9A05B"
      : "#475E54";
  return (
    <Card className="border-clinic-ink/10 bg-white p-6" data-testid={testid}>
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-clinic-ink px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-white">
          {label}
        </span>
        <RiskBadge level={pred.risk_level} />
      </div>
      <p className="mt-4 text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
        {pred.disease}
      </p>
      <h3 className="font-heading text-xl font-medium text-clinic-ink">
        {pred.patient_name || "Unnamed patient"}
      </h3>
      <p className="text-xs text-clinic-ink/55">{fmt(pred.created_at)}</p>
      <div className="mt-5 flex items-baseline gap-3">
        <div className="font-heading text-4xl font-semibold" style={{ color: accent }}>
          {Math.round(pred.probability * 100)}%
        </div>
        <div className="text-sm text-clinic-ink/65">probability · {pred.prediction}</div>
      </div>
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="mt-4 px-0 text-clinic-ink/65 hover:bg-transparent hover:text-clinic-ink"
      >
        <Link to={`/results/${pred.id}`}>Open assessment →</Link>
      </Button>
    </Card>
  );
}

function EmptyState({ text }) {
  return (
    <Card className="border-dashed border-clinic-ink/15 bg-white p-12 text-center text-sm text-clinic-ink/55" data-testid="compare-empty">
      {text}
    </Card>
  );
}
