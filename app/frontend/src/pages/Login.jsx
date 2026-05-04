import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../lib/auth";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Activity, ArrowRight, Loader2 } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      toast.success("Welcome back");
      navigate("/");
    } catch (err) {
      toast.error(
        err.response?.data?.detail || "Unable to sign in. Check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-5" data-testid="login-page">
      {/* Left: form */}
      <div className="flex items-center justify-center bg-clinic-paper px-6 py-12 lg:col-span-2">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm"
        >
          <Link to="/" className="mb-10 flex items-center gap-2" data-testid="brand-link">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-clinic-ink text-white">
              <Activity className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="leading-tight">
              <div className="font-heading text-base font-semibold text-clinic-ink">
                Clinical Copilot
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-clinic-ink/55">
                AI Decision Support
              </div>
            </div>
          </Link>

          <h1 className="font-heading text-3xl font-semibold tracking-tight text-clinic-ink">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-clinic-ink/65">
            Sign in to access patient assessments and AI-generated reports.
          </p>

          <form onSubmit={onSubmit} className="mt-8 space-y-5" data-testid="login-form">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="dr.smith@hospital.org"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="bg-white"
                data-testid="login-email-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="bg-white"
                data-testid="login-password-input"
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-clinic-ink text-white hover:bg-clinic-ink/90"
              data-testid="login-submit-button"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Sign in <ArrowRight className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-8 text-sm text-clinic-ink/65">
            Don't have an account?{" "}
            <Link
              to="/register"
              className="font-medium text-clinic-sage hover:underline"
              data-testid="link-register"
            >
              Create one
            </Link>
          </p>
        </motion.div>
      </div>

      {/* Right: hero */}
      <div className="relative hidden overflow-hidden bg-clinic-ink lg:col-span-3 lg:block">
        <div
          className="absolute inset-0 hero-grid opacity-30"
          aria-hidden
        />
        <div
          className="absolute -right-24 -top-24 h-96 w-96 rounded-full opacity-30"
          style={{
            background:
              "radial-gradient(circle at 30% 30%, #C27365 0%, transparent 60%)",
          }}
          aria-hidden
        />
        <div
          className="absolute -bottom-32 -left-32 h-[28rem] w-[28rem] rounded-full opacity-20"
          style={{
            background:
              "radial-gradient(circle, #475E54 0%, transparent 65%)",
          }}
          aria-hidden
        />

        <div className="relative flex h-full flex-col justify-between p-14 text-white">
          <div>
            <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white/75">
              Decision Support · Explainable AI
            </span>
          </div>

          <div className="max-w-xl">
            <h2 className="font-heading text-5xl font-medium leading-[1.05] tracking-tight">
              Clinically grounded predictions, explained the way clinicians think.
            </h2>
            <p className="mt-6 text-base text-white/70">
              Diabetes and breast cancer risk assessment with per-feature SHAP
              attributions, and a one-tap toggle between technical and patient-friendly
              explanations.
            </p>

            <div className="mt-10 grid grid-cols-3 gap-6">
              {[
                ["2", "Disease models"],
                ["8–10", "Inputs per case"],
                ["<3s", "Report latency"],
              ].map(([n, l]) => (
                <div key={l}>
                  <div className="font-heading text-3xl font-semibold">{n}</div>
                  <div className="mt-1 text-xs uppercase tracking-[0.18em] text-white/55">
                    {l}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-white/45">
            For decision support only. Not a medical diagnosis.
          </p>
        </div>
      </div>
    </div>
  );
}
