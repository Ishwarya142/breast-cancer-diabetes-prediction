import { motion } from "framer-motion";
import { Stethoscope, HeartHandshake } from "lucide-react";

export default function ModeToggle({ mode, onChange }) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-full border border-clinic-ink/10 bg-clinic-stone/70 p-1 shadow-sm"
      data-testid="mode-toggle"
    >
      {[
        { id: "doctor", label: "Doctor", icon: Stethoscope },
        { id: "patient", label: "Patient", icon: HeartHandshake },
      ].map((opt) => {
        const active = mode === opt.id;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            data-testid={`mode-toggle-${opt.id}`}
            className="relative z-10 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors"
            style={{
              color: active ? "#fff" : "#0F172A",
            }}
          >
            {active && (
              <motion.span
                layoutId="mode-toggle-pill"
                className="absolute inset-0 -z-10 rounded-full"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                style={{
                  background: opt.id === "doctor" ? "#0F172A" : "#475E54",
                }}
              />
            )}
            <Icon className="h-4 w-4" strokeWidth={2.1} />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
