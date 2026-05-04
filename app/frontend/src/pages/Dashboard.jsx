import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { RiskBadge } from "../components/RiskBadge";
import {
  ArrowUpRight,
  Plus,
  FlaskConical,
  Activity,
  ShieldCheck,
  HeartPulse,
  Gauge,
  Sparkles,
  GitCompareArrows,
} from "lucide-react";

const fmt = (iso) => {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
};

function firstName(full) {
  if (!full) return "Doctor";
  const HONORIFICS = new Set(["dr", "dr.", "mr", "mr.", "mrs", "mrs.", "ms", "ms.", "prof", "prof."]);
  const parts = full.trim().split(/\s+/);
  for (const p of parts) {
    if (!HONORIFICS.has(p.toLowerCase())) return p;
  }
  return parts[parts.length - 1] || "Doctor";
}

export default function Dashboard() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/predictions")
      .then((r) => setItems(r.data.items || []))
      .finally(() => setLoading(false));
  }, []);

  const totals = {
    total: items.length,
    high: items.filter((x) => x.risk_level === "high").length,
    moderate: items.filter((x) => x.risk_level === "moderate").length,
    low: items.filter((x) => x.risk_level === "low").length,
  };

  return (
    <div className="space-y-10" data-testid="dashboard-page">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative overflow-hidden rounded-3xl border border-clinic-ink/10 bg-gradient-to-br from-clinic-ink via-clinic-ink to-[#1c2942] p-10 text-white sm:p-12"
        data-testid="dashboard-hero"
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-25"
          style={{ background: "radial-gradient(circle, #C27365 0%, transparent 65%)" }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-32 h-[26rem] w-[26rem] rounded-full opacity-20"
          style={{ background: "radial-gradient(circle, #475E54 0%, transparent 65%)" }}
          aria-hidden
        />
        <div className="pointer-events-none absolute inset-0 hero-grid opacity-20" aria-hidden />

        <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white/75">
              Welcome, {firstName(user?.name)}
            </span>
            <h1 className="mt-5 font-heading text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl">
              Run your next clinical assessment.
            </h1>
            <p className="mt-4 max-w-lg text-base text-white/70">
              Predict diabetes, breast cancer, heart disease, or hypertension
              risk with explainable AI — and instantly generate a doctor-grade
              or patient-friendly report.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                className="bg-white text-clinic-ink hover:bg-white/90"
                data-testid="hero-new-assessment"
              >
                <Link to="/predict">
                  <Plus className="mr-1.5 h-4 w-4" /> New assessment
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/25 bg-white/0 text-white hover:bg-white/10 hover:text-white"
                data-testid="hero-jump-compare"
              >
                <Link to="/compare">
                  <GitCompareArrows className="mr-1.5 h-4 w-4" /> Compare two assessments
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:max-w-md">
            {[
              { k: "total", label: "Assessments", color: "#FFFFFF" },
              { k: "high", label: "High risk", color: "#C27365" },
              { k: "moderate", label: "Moderate", color: "#D9A05B" },
              { k: "low", label: "Low risk", color: "#7C9385" },
            ].map((s) => (
              <div
                key={s.k}
                className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
                data-testid={`stat-${s.k}`}
              >
                <div className="font-heading text-3xl font-semibold" style={{ color: s.color }}>
                  {totals[s.k]}
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-white/60">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Disease cards */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" data-testid="disease-cards">
        <DiseaseCard to="/predict?disease=diabetes" title="Diabetes" description="Pima-Indians-style features. RandomForest + SHAP." icon={Activity} accent="#475E54" testId="disease-card-diabetes" />
        <DiseaseCard to="/predict?disease=cancer" title="Breast cancer" description="Wisconsin diagnostic mean cytology features." icon={ShieldCheck} accent="#C27365" testId="disease-card-cancer" />
        <DiseaseCard to="/predict?disease=heart" title="Heart disease" description="Cleveland-style cardiac risk factors." icon={HeartPulse} accent="#0F172A" testId="disease-card-heart" />
        <DiseaseCard to="/predict?disease=hypertension" title="Hypertension" description="Lifestyle + vitals composite." icon={Gauge} accent="#D9A05B" testId="disease-card-hypertension" />
      </section>

      {/* History */}
      <section data-testid="history-section">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              History
            </p>
            <h2 className="mt-1 font-heading text-2xl font-medium tracking-tight text-clinic-ink">
              Recent assessments
            </h2>
          </div>
          <Button
            asChild
            variant="ghost"
            className="text-clinic-ink/70 hover:text-clinic-ink"
          >
            <Link to="/predict" data-testid="history-new-link">
              <Plus className="mr-1.5 h-4 w-4" /> New
            </Link>
          </Button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-clinic-ink/10 bg-white p-10 text-center text-sm text-clinic-ink/55">
            Loading…
          </div>
        ) : items.length === 0 ? (
          <Card className="border-dashed border-clinic-ink/15 bg-white p-12 text-center" data-testid="history-empty">
            <FlaskConical className="mx-auto h-10 w-10 text-clinic-ink/30" />
            <p className="mt-4 font-heading text-lg text-clinic-ink">
              No assessments yet
            </p>
            <p className="mt-1 text-sm text-clinic-ink/55">
              Start with a quick risk prediction to see SHAP explanations and
              an AI-generated report.
            </p>
            <Button
              asChild
              className="mt-6 bg-clinic-ink text-white hover:bg-clinic-ink/90"
              data-testid="empty-cta"
            >
              <Link to="/predict">Run first assessment</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="history-list">
            {items.map((it) => (
              <Link
                key={it.id}
                to={`/results/${it.id}`}
                data-testid={`history-item-${it.id}`}
                className="group block rounded-2xl border border-clinic-ink/10 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-clinic-ink/25 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-clinic-stone px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-clinic-ink/65">
                        {it.disease}
                      </span>
                      <RiskBadge level={it.risk_level} />
                    </div>
                    <p className="mt-3 truncate font-heading text-base font-medium text-clinic-ink">
                      {it.patient_name || "Unnamed patient"}
                    </p>
                    <p className="text-xs text-clinic-ink/55">
                      {fmt(it.created_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div
                      className="font-heading text-2xl font-semibold"
                      style={{
                        color:
                          it.risk_level === "high"
                            ? "#C27365"
                            : it.risk_level === "moderate"
                            ? "#D9A05B"
                            : "#475E54",
                      }}
                    >
                      {Math.round((it.probability || 0) * 100)}%
                    </div>
                    <div className="mt-1 inline-flex items-center text-[11px] uppercase tracking-[0.18em] text-clinic-ink/45 group-hover:text-clinic-ink">
                      View <ArrowUpRight className="ml-1 h-3 w-3" />
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function DiseaseCard({ to, title, description, icon: Icon, accent, testId }) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className="group relative overflow-hidden rounded-2xl border border-clinic-ink/10 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-clinic-ink/25 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
    >
      <div
        className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-10 transition-opacity group-hover:opacity-20"
        style={{ background: accent }}
        aria-hidden
      />
      <div
        className="grid h-11 w-11 place-items-center rounded-xl text-white"
        style={{ background: accent }}
      >
        <Icon className="h-5 w-5" strokeWidth={2.1} />
      </div>
      <h3 className="mt-4 font-heading text-lg font-medium text-clinic-ink">
        {title}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-clinic-ink/65">
        {description}
      </p>
      <div className="mt-4 inline-flex items-center text-xs font-medium uppercase tracking-[0.18em] text-clinic-ink/55 group-hover:text-clinic-ink">
        Start assessment <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
      </div>
    </Link>
  );
}
