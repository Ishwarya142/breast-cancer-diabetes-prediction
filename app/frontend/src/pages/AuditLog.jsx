import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { api } from "../lib/api";
import { Card } from "../components/ui/card";
import { Loader2, ScrollText, ArrowLeft, FlaskConical, FileText, Image as ImageIcon, GitCompareArrows, Trash2, LogIn, UserPlus, Eye } from "lucide-react";

const ACTION_META = {
  user_registered: { label: "Account created", icon: UserPlus, color: "#475E54" },
  user_login: { label: "Signed in", icon: LogIn, color: "#475E54" },
  prediction_created: { label: "Assessment created", icon: FlaskConical, color: "#0F172A" },
  prediction_viewed: { label: "Assessment viewed", icon: Eye, color: "#78716C" },
  prediction_deleted: { label: "Assessment deleted", icon: Trash2, color: "#C27365" },
  report_generated: { label: "AI report generated", icon: FileText, color: "#475E54" },
  scan_uploaded: { label: "Scan uploaded", icon: ImageIcon, color: "#D9A05B" },
  predictions_compared: { label: "Two assessments compared", icon: GitCompareArrows, color: "#0F172A" },
};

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

export default function AuditLog() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/audit-logs?limit=200")
      .then((r) => setItems(r.data.items || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-8" data-testid="audit-page">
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
            <ScrollText className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
              Compliance
            </p>
            <h1 className="font-heading text-3xl font-medium tracking-tight text-clinic-ink sm:text-4xl">
              Audit log
            </h1>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-clinic-ink/65">
          Every assessment, view, scan upload, and AI report generation is
          recorded here for clinical traceability.
        </p>
      </div>

      <Card className="border-clinic-ink/10 bg-white p-0" data-testid="audit-card">
        {loading ? (
          <div className="grid place-items-center py-16 text-clinic-ink/55">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-clinic-ink/55" data-testid="audit-empty">
            No activity yet.
          </div>
        ) : (
          <ol className="divide-y divide-clinic-ink/5" data-testid="audit-list">
            {items.map((row, idx) => {
              const meta = ACTION_META[row.action] || {
                label: row.action,
                icon: ScrollText,
                color: "#78716C",
              };
              const Icon = meta.icon;
              return (
                <motion.li
                  key={row.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx, 12) * 0.02 }}
                  className="flex items-start justify-between gap-4 px-6 py-4"
                  data-testid={`audit-row-${row.id}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white"
                      style={{ background: meta.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-medium text-clinic-ink">{meta.label}</p>
                      <p className="text-xs text-clinic-ink/55">
                        {row.target_type
                          ? `${row.target_type} · ${row.target_id?.slice(0, 8)}…`
                          : "—"}
                      </p>
                      {row.metadata && Object.keys(row.metadata).length > 0 && (
                        <pre className="mt-2 overflow-x-auto rounded-md bg-clinic-stone px-3 py-2 font-mono text-[11px] leading-relaxed text-clinic-ink/75">
                          {Object.entries(row.metadata)
                            .map(([k, v]) => `${k}: ${typeof v === "number" ? Number(v).toFixed(3) : v}`)
                            .join("\n")}
                        </pre>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-right text-xs text-clinic-ink/55">
                    {fmt(row.timestamp)}
                  </span>
                </motion.li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
