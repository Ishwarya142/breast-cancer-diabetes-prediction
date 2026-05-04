import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../lib/api";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Separator } from "../components/ui/separator";
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Loader2,
  CalendarClock,
  Trash2,
  Activity,
  ShieldCheck,
  HeartPulse,
  Gauge,
  AlertCircle,
  GitCompareArrows,
} from "lucide-react";
import { toast } from "sonner";
import ModeToggle from "../components/ModeToggle";
import ShapBarChart from "../components/ShapBarChart";
import ShapWaterfall from "../components/ShapWaterfall";
import ProbabilityGauge from "../components/ProbabilityGauge";
import { RiskBadge } from "../components/RiskBadge";
import ScanUpload from "../components/ScanUpload";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../components/ui/alert-dialog";

const fmt = (iso) => {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
};

const DISEASE_VISUAL = {
  diabetes: { Icon: Activity, accent: "#475E54" },
  cancer: { Icon: ShieldCheck, accent: "#C27365" },
  heart: { Icon: HeartPulse, accent: "#0F172A" },
  hypertension: { Icon: Gauge, accent: "#D9A05B" },
};

export default function Results() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pred, setPred] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("doctor");
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    api
      .get(`/predictions/${id}`)
      .then((r) => setPred(r.data))
      .catch(() => toast.error("Could not load prediction"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!pred) return;
    const cached = pred.reports?.[mode]?.text;
    if (cached) {
      setReport(cached);
      return;
    }
    setReport(null);
    setReportLoading(true);
    api
      .post("/generate-report", { prediction_id: id, mode })
      .then((r) => {
        setReport(r.data.report);
        setPred((prev) => ({
          ...prev,
          reports: {
            ...(prev?.reports || {}),
            [mode]: { text: r.data.report, generated_at: r.data.generated_at },
          },
        }));
      })
      .catch((err) => {
        toast.error(err.response?.data?.detail || "Report generation failed");
      })
      .finally(() => setReportLoading(false));
  }, [pred?.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDelete = async () => {
    try {
      await api.delete(`/predictions/${id}`);
      toast.success("Assessment deleted");
      navigate("/");
    } catch {
      toast.error("Could not delete");
    }
  };

  const onScanUploaded = (scan) => {
    setPred((p) => ({ ...p, scans: [...(p?.scans || []), scan] }));
  };

  if (loading) {
    return (
      <div className="grid place-items-center py-32 text-clinic-ink/55" data-testid="results-loading">
        <Loader2 className="h-7 w-7 animate-spin" />
      </div>
    );
  }
  if (!pred) {
    return (
      <Card className="border-dashed p-12 text-center" data-testid="results-not-found">
        <AlertCircle className="mx-auto h-10 w-10 text-clinic-ink/30" />
        <p className="mt-4 font-heading text-lg">Prediction not found</p>
        <Button asChild className="mt-6" data-testid="goto-dashboard">
          <Link to="/">Back to dashboard</Link>
        </Button>
      </Card>
    );
  }

  const visual = DISEASE_VISUAL[pred.disease] || DISEASE_VISUAL.diabetes;
  const Icon = visual.Icon;

  const finalValue =
    Number(pred.base_value) +
    (pred.shap || []).slice(0, 6).reduce((acc, s) => acc + Number(s.impact), 0);

  return (
    <div className="space-y-8" data-testid="results-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center text-sm text-clinic-ink/65 hover:text-clinic-ink"
          data-testid="back-link"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to dashboard
        </Link>
        <div className="flex items-center gap-3">
          <ModeToggle mode={mode} onChange={setMode} />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="text-clinic-ink/65 hover:text-clinic-ink"
            data-testid="results-compare-link"
          >
            <Link to={`/compare?a=${pred.id}`}>
              <GitCompareArrows className="mr-1.5 h-4 w-4" /> Compare
            </Link>
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-clinic-ink/55 hover:text-destructive"
                data-testid="delete-trigger"
              >
                <Trash2 className="mr-1.5 h-4 w-4" /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this assessment?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes the prediction and any cached
                  reports.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel data-testid="delete-cancel">Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete} data-testid="delete-confirm">
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Card className="overflow-hidden border-clinic-ink/10 bg-white p-7" data-testid="results-header">
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div
              className="grid h-12 w-12 place-items-center rounded-xl text-white"
              style={{ background: visual.accent }}
            >
              <Icon className="h-6 w-6" strokeWidth={2.1} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-clinic-stone px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-clinic-ink/65">
                  {pred.disease}
                </span>
                <RiskBadge level={pred.risk_level} />
              </div>
              <h1 className="mt-2 font-heading text-2xl font-medium tracking-tight text-clinic-ink sm:text-3xl">
                {pred.patient_name || "Unnamed patient"}
              </h1>
              <p className="mt-1 inline-flex items-center text-xs text-clinic-ink/55">
                <CalendarClock className="mr-1 h-3.5 w-3.5" /> {fmt(pred.created_at)}
                {pred.patient_age ? ` · ${pred.patient_age} y/o` : ""}
                {pred.patient_sex ? ` · ${pred.patient_sex}` : ""}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:gap-6">
            <Stat label="Probability" value={`${Math.round(pred.probability * 100)}%`} accent={visual.accent} />
            <Stat label="Prediction" value={pred.prediction} accent="#0F172A" />
            <Stat label="Model accuracy" value={`${Math.round(pred.model_accuracy * 100)}%`} accent="#475E54" />
          </div>
        </div>
      </Card>

      <AnimatePresence mode="wait">
        {mode === "doctor" ? (
          <motion.div
            key="doctor"
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
            data-testid="doctor-view"
          >
            <DoctorView
              pred={pred}
              report={report}
              reportLoading={reportLoading}
              finalValue={finalValue}
              onScanUploaded={onScanUploaded}
            />
          </motion.div>
        ) : (
          <motion.div
            key="patient"
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
            data-testid="patient-view"
          >
            <PatientView pred={pred} report={report} reportLoading={reportLoading} />
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-center text-xs text-clinic-ink/45">
        For decision support only. Not a substitute for professional medical advice.
      </p>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.2em] text-clinic-ink/55">
        {label}
      </div>
      <div className="mt-1 font-heading text-2xl font-semibold sm:text-3xl" style={{ color: accent }}>
        {value}
      </div>
    </div>
  );
}

function DoctorView({ pred, report, reportLoading, finalValue, onScanUploaded }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      <Card className="md:col-span-2 border-clinic-ink/10 bg-white p-6" data-testid="doctor-shap-card">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              Feature impact
            </p>
            <h3 className="mt-1 font-heading text-lg font-medium text-clinic-ink">
              SHAP attributions
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-clinic-ink/55">
            <LegendDot color="#C27365" /> Increases risk
            <LegendDot color="#475E54" /> Decreases risk
          </div>
        </div>
        <ShapBarChart shap={pred.shap} />
        <p className="mt-3 text-[11px] text-clinic-ink/45">
          Baseline E[f(x)] = {pred.base_value.toFixed(3)} · positive class probability
        </p>
      </Card>

      <Card className="border-clinic-ink/10 bg-white p-6" data-testid="doctor-gauge-card">
        <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
          Risk score
        </p>
        <ProbabilityGauge probability={pred.probability} riskLevel={pred.risk_level} />
        <div className="mt-2 flex justify-center">
          <RiskBadge level={pred.risk_level} />
        </div>
      </Card>

      <Card className="border-clinic-ink/10 bg-white p-6" data-testid="doctor-inputs-card">
        <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
          Patient inputs
        </p>
        <div className="mt-3 space-y-2 font-mono text-[12px]">
          {Object.entries(pred.inputs).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-clinic-ink/5 py-1.5 last:border-0">
              <span className="text-clinic-ink/65">{k}</span>
              <span className="text-clinic-ink">{v}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Waterfall */}
      <Card className="md:col-span-4 border-clinic-ink/10 bg-white p-6" data-testid="doctor-waterfall-card">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              Decision path
            </p>
            <h3 className="mt-1 font-heading text-lg font-medium text-clinic-ink">
              SHAP waterfall — baseline → final probability
            </h3>
          </div>
        </div>
        <ShapWaterfall
          baseValue={pred.base_value}
          finalValue={finalValue}
          shap={pred.shap}
        />
      </Card>

      {/* AI report */}
      <Card className="md:col-span-4 border-clinic-ink/10 bg-white p-7" data-testid="doctor-report-card">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              AI clinical note
            </p>
            <h3 className="mt-1 font-heading text-lg font-medium text-clinic-ink">
              Doctor-mode report
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-clinic-ink px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white">
            <Sparkles className="h-3 w-3" /> Claude Sonnet 4.5
          </span>
        </div>
        <Separator className="my-4" />
        {reportLoading ? (
          <div className="flex items-center gap-2 text-sm text-clinic-ink/55" data-testid="report-loading">
            <Loader2 className="h-4 w-4 animate-spin" /> Generating clinical note…
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-clinic-ink/85" data-testid="doctor-report-text">
            {report || "No report yet."}
          </p>
        )}
      </Card>

      {/* Scans */}
      <Card className="md:col-span-4 border-clinic-ink/10 bg-white p-7" data-testid="doctor-scans-card">
        <ScanUpload
          predictionId={pred.id}
          scans={pred.scans || []}
          onUploaded={onScanUploaded}
        />
      </Card>
    </div>
  );
}

function PatientView({ pred, report, reportLoading }) {
  const top = (pred.shap || []).slice(0, 3);

  const headline =
    pred.risk_level === "high"
      ? "Your screening result suggests a higher risk."
      : pred.risk_level === "moderate"
      ? "Your screening result is in the moderate range."
      : "Your screening result is in the low range.";

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2" data-testid="patient-grid">
      <Card className="rounded-2xl border-clinic-ink/10 bg-white p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)]" data-testid="patient-headline-card">
        <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
          Your result, in plain language
        </p>
        <h2 className="mt-3 font-heading text-3xl font-medium leading-tight tracking-tight text-clinic-ink">
          {headline}
        </h2>
        <div className="mt-6 flex items-center gap-4">
          <ProbabilityGauge probability={pred.probability} riskLevel={pred.risk_level} />
          <div className="space-y-2">
            <RiskBadge level={pred.risk_level} />
            <p className="text-sm text-clinic-ink/65">
              This is a screening signal, not a diagnosis. Please review with a
              qualified clinician.
            </p>
          </div>
        </div>
      </Card>

      <Card className="rounded-2xl border-clinic-ink/10 bg-clinic-paper p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)]" data-testid="patient-explanation-card">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-clinic-sage px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white">
            <Sparkles className="h-3 w-3" /> Patient summary
          </span>
        </div>
        {reportLoading ? (
          <div className="flex items-center gap-2 text-sm text-clinic-ink/55" data-testid="report-loading">
            <Loader2 className="h-4 w-4 animate-spin" /> Writing a friendly summary…
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-clinic-ink/85" data-testid="patient-report-text">
            {report || "No summary yet."}
          </p>
        )}
      </Card>

      <Card className="rounded-2xl border-clinic-ink/10 bg-white p-10 md:col-span-2" data-testid="patient-factors-card">
        <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
          What had the biggest effect on your result
        </p>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {top.map((s, i) => (
            <div
              key={s.feature}
              className="rounded-xl border border-clinic-ink/10 p-5"
              data-testid={`patient-factor-${i}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    background: s.direction === "increases_risk" ? "#C27365" : "#475E54",
                  }}
                />
                <p className="text-[11px] uppercase tracking-[0.18em] text-clinic-ink/55">
                  {s.direction === "increases_risk" ? "Pushed risk up" : "Pulled risk down"}
                </p>
              </div>
              <p className="mt-3 font-heading text-lg font-medium text-clinic-ink">
                {humanizeFeature(s.feature)}
              </p>
              <p className="mt-1 text-sm text-clinic-ink/65">
                Your value: <span className="font-mono text-clinic-ink">{s.value}</span>
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="rounded-2xl border-clinic-ink/10 bg-clinic-ink p-10 text-white md:col-span-2" data-testid="patient-cta-card">
        <p className="text-[11px] uppercase tracking-[0.2em] text-white/60">
          Suggested next steps
        </p>
        <h3 className="mt-2 font-heading text-2xl font-medium tracking-tight">
          Talk to a clinician about your result.
        </h3>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/predict"
            className="inline-flex items-center rounded-md bg-white px-5 py-2.5 text-sm font-medium text-clinic-ink hover:bg-white/90"
            data-testid="patient-new-cta"
          >
            Run another check <ArrowRight className="ml-1.5 h-4 w-4" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center rounded-md border border-white/25 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
            data-testid="patient-dashboard-cta"
          >
            Back to dashboard
          </Link>
        </div>
      </Card>
    </div>
  );
}

function humanizeFeature(name) {
  const map = {
    Glucose: "Blood glucose level",
    BMI: "Body mass index (BMI)",
    Age: "Age",
    Insulin: "Insulin level",
    BloodPressure: "Blood pressure",
    Pregnancies: "Number of pregnancies",
    SkinThickness: "Skin thickness",
    DiabetesPedigreeFunction: "Family history score",
    radius_mean: "Tumor radius",
    texture_mean: "Tumor texture",
    perimeter_mean: "Tumor perimeter",
    area_mean: "Tumor area",
    smoothness_mean: "Tumor smoothness",
    compactness_mean: "Tumor compactness",
    concavity_mean: "Tumor concavity",
    concave_points_mean: "Concave points",
    symmetry_mean: "Tumor symmetry",
    fractal_dimension_mean: "Fractal dimension",
    Sex: "Sex",
    ChestPainType: "Chest pain type",
    RestingBP: "Resting blood pressure",
    Cholesterol: "Cholesterol",
    FastingBS: "Fasting blood sugar",
    MaxHR: "Max heart rate",
    ExerciseAngina: "Exercise-induced angina",
    Oldpeak: "ST depression (Oldpeak)",
    SystolicBP: "Systolic blood pressure",
    DiastolicBP: "Diastolic blood pressure",
    SaltIntake: "Salt intake",
    StressLevel: "Stress level",
    Smoking: "Smoking",
    FamilyHistory: "Family history",
    ExerciseMinutes: "Exercise minutes / week",
  };
  return map[name] || name;
}

function LegendDot({ color }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
    </span>
  );
}
