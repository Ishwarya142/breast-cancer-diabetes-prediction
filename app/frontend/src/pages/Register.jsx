import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../lib/auth";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import { Activity, ArrowRight, Loader2 } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "doctor",
  });
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setLoading(true);
    try {
      await register(form);
      toast.success("Account created");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not create account");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-5" data-testid="register-page">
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
            Create your account
          </h1>
          <p className="mt-2 text-sm text-clinic-ink/65">
            Start running explainable risk assessments in seconds.
          </p>

          <form onSubmit={onSubmit} className="mt-8 space-y-5" data-testid="register-form">
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                required
                placeholder="Dr. Maya Patel"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="bg-white"
                data-testid="register-name-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                placeholder="you@clinic.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="bg-white"
                data-testid="register-email-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="bg-white"
                data-testid="register-password-input"
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={form.role}
                onValueChange={(v) => setForm({ ...form, role: v })}
              >
                <SelectTrigger className="bg-white" data-testid="register-role-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="doctor" data-testid="role-doctor">Clinician / Doctor</SelectItem>
                  <SelectItem value="patient" data-testid="role-patient">Patient / Researcher</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-clinic-ink text-white hover:bg-clinic-ink/90"
              data-testid="register-submit-button"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Create account <ArrowRight className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-8 text-sm text-clinic-ink/65">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-medium text-clinic-sage hover:underline"
              data-testid="link-login"
            >
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>

      <div className="relative hidden overflow-hidden bg-clinic-sage lg:col-span-3 lg:block">
        <div className="absolute inset-0 hero-grid opacity-25" aria-hidden />
        <div
          className="absolute -bottom-40 -right-32 h-[30rem] w-[30rem] rounded-full opacity-30"
          style={{
            background: "radial-gradient(circle, #C27365 0%, transparent 65%)",
          }}
          aria-hidden
        />

        <div className="relative flex h-full flex-col justify-between p-14 text-white">
          <span className="w-fit rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white/85">
            Built for clinicians
          </span>

          <div className="max-w-xl">
            <h2 className="font-heading text-5xl font-medium leading-[1.05] tracking-tight">
              SHAP-powered transparency. No black-box predictions.
            </h2>
            <p className="mt-6 text-base text-white/80">
              Every prediction surfaces the exact features that pushed the model
              toward — or away from — a positive result. Toggle between Doctor
              and Patient explanation modes in a single click.
            </p>
          </div>

          <p className="text-xs text-white/55">
            Decision support only. Not a substitute for clinical judgement.
          </p>
        </div>
      </div>
    </div>
  );
}
