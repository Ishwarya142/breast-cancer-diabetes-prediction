import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Activity, ShieldCheck, Loader2, Sparkles, ArrowLeft, HeartPulse, Gauge } from "lucide-react";
import { toast } from "sonner";

const DISEASE_META = {
  diabetes: {
    title: "Diabetes risk",
    description: "Pima Indians–style structured inputs.",
    icon: Activity,
    accent: "#475E54",
  },
  cancer: {
    title: "Breast cancer risk",
    description: "Wisconsin diagnostic mean features.",
    icon: ShieldCheck,
    accent: "#C27365",
  },
  heart: {
    title: "Heart disease risk",
    description: "Cleveland-style cardiac features.",
    icon: HeartPulse,
    accent: "#0F172A",
  },
  hypertension: {
    title: "Hypertension risk",
    description: "Lifestyle + vitals composite signals.",
    icon: Gauge,
    accent: "#D9A05B",
  },
};

const VALID_DISEASES = Object.keys(DISEASE_META);

export default function Predict() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const raw = params.get("disease") || "diabetes";
  const disease = VALID_DISEASES.includes(raw) ? raw : "diabetes";

  const [schema, setSchema] = useState(null);
  const [values, setValues] = useState({});
  const [meta, setMeta] = useState({
    patient_name: "",
    patient_age: "",
    patient_sex: "",
    notes: "",
  });
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoadingSchema(true);
    api
      .get(`/schema/${disease}`)
      .then((r) => {
        setSchema(r.data);
        const defaults = {};
        r.data.fields.forEach((f) => {
          defaults[f.name] = f.default;
        });
        setValues(defaults);
      })
      .catch(() => toast.error("Could not load form schema"))
      .finally(() => setLoadingSchema(false));
  }, [disease]);

  const onChangeDisease = (newDisease) => setParams({ disease: newDisease });

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const numeric = {};
      schema.fields.forEach((f) => {
        const v = values[f.name];
        numeric[f.name] = v === "" || v === null || v === undefined ? f.default : Number(v);
      });
      const body = {
        disease,
        data: numeric,
        patient_name: meta.patient_name || null,
        patient_age: meta.patient_age ? Number(meta.patient_age) : null,
        patient_sex: meta.patient_sex || null,
        notes: meta.notes || null,
      };
      const r = await api.post("/predict", body);
      toast.success("Prediction generated");
      navigate(`/results/${r.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Prediction failed");
    } finally {
      setSubmitting(false);
    }
  };

  const accent = DISEASE_META[disease].accent;
  const Icon = DISEASE_META[disease].icon;

  return (
    <div className="space-y-8" data-testid="predict-page">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center text-sm text-clinic-ink/65 hover:text-clinic-ink"
          data-testid="back-link"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to dashboard
        </Link>
      </div>

      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        <div className="space-y-6 lg:col-span-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              New assessment
            </p>
            <h1 className="mt-2 font-heading text-3xl font-medium leading-tight tracking-tight text-clinic-ink sm:text-4xl">
              Run an explainable {DISEASE_META[disease].title.toLowerCase()} assessment.
            </h1>
            <p className="mt-3 text-sm text-clinic-ink/65">
              Pick a disease, fill in the structured clinical inputs. Defaults
              reflect typical adult values — adjust to match the patient.
            </p>
          </div>

          <Tabs value={disease} onValueChange={onChangeDisease}>
            <TabsList className="grid w-full grid-cols-2 gap-1 bg-clinic-stone p-1 sm:grid-cols-4">
              <TabsTrigger value="diabetes" data-testid="tab-diabetes" className="data-[state=active]:bg-white data-[state=active]:text-clinic-ink">
                <Activity className="mr-1.5 h-4 w-4" /> Diabetes
              </TabsTrigger>
              <TabsTrigger value="cancer" data-testid="tab-cancer" className="data-[state=active]:bg-white data-[state=active]:text-clinic-ink">
                <ShieldCheck className="mr-1.5 h-4 w-4" /> Cancer
              </TabsTrigger>
              <TabsTrigger value="heart" data-testid="tab-heart" className="data-[state=active]:bg-white data-[state=active]:text-clinic-ink">
                <HeartPulse className="mr-1.5 h-4 w-4" /> Heart
              </TabsTrigger>
              <TabsTrigger value="hypertension" data-testid="tab-hypertension" className="data-[state=active]:bg-white data-[state=active]:text-clinic-ink">
                <Gauge className="mr-1.5 h-4 w-4" /> HTN
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Card className="border-clinic-ink/10 bg-white p-6">
            <p className="text-xs uppercase tracking-[0.18em] text-clinic-ink/55">
              Patient context (optional)
            </p>
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="patient_name">Patient name</Label>
                <Input
                  id="patient_name"
                  placeholder="Anonymous"
                  value={meta.patient_name}
                  onChange={(e) => setMeta({ ...meta, patient_name: e.target.value })}
                  data-testid="input-patient_name"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="patient_age">Age</Label>
                  <Input
                    id="patient_age"
                    type="number"
                    min={0}
                    max={120}
                    value={meta.patient_age}
                    onChange={(e) => setMeta({ ...meta, patient_age: e.target.value })}
                    data-testid="input-patient_age"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Sex</Label>
                  <Select
                    value={meta.patient_sex}
                    onValueChange={(v) => setMeta({ ...meta, patient_sex: v })}
                  >
                    <SelectTrigger data-testid="select-patient_sex">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  rows={3}
                  placeholder="Symptoms, history, anything to remember..."
                  value={meta.notes}
                  onChange={(e) => setMeta({ ...meta, notes: e.target.value })}
                  data-testid="input-notes"
                />
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-8">
          <Card className="border-clinic-ink/10 bg-white p-7 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <div
                className="grid h-10 w-10 place-items-center rounded-xl text-white"
                style={{ background: accent }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-heading text-lg font-medium text-clinic-ink">
                  {DISEASE_META[disease].title}
                </p>
                <p className="text-sm text-clinic-ink/55">
                  {DISEASE_META[disease].description}
                </p>
              </div>
            </div>

            {loadingSchema ? (
              <div className="grid place-items-center py-20 text-clinic-ink/55">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-6" data-testid="predict-form">
                <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
                  {schema.fields.map((f) => (
                    <FieldInput
                      key={f.name}
                      field={f}
                      value={values[f.name]}
                      onChange={(v) =>
                        setValues((prev) => ({ ...prev, [f.name]: v }))
                      }
                    />
                  ))}
                </div>

                <div className="flex flex-col gap-4 border-t border-clinic-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-clinic-ink/55">
                    Inputs validated client-side &amp; server-side. Predictions
                    are decision support, not diagnoses.
                  </p>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="bg-clinic-ink text-white hover:bg-clinic-ink/90"
                    data-testid="predict-submit-button"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="mr-1.5 h-4 w-4" /> Run assessment
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      </motion.section>
    </div>
  );
}

function FieldInput({ field, value, onChange }) {
  const id = `field-${field.name}`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-clinic-ink">
          {field.label}
        </Label>
        <span className="text-[10px] uppercase tracking-[0.18em] text-clinic-ink/45">
          {field.unit}
        </span>
      </div>
      <Input
        id={id}
        type="number"
        step={field.step}
        min={field.min}
        max={field.max}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="bg-white"
        data-testid={`input-${field.name}`}
      />
      <p className="text-[11px] text-clinic-ink/45">
        Range: {field.min} – {field.max}
      </p>
    </div>
  );
}
