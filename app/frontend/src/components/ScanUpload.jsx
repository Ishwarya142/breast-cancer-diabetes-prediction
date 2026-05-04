import { useEffect, useRef, useState } from "react";
import { api, API } from "../lib/api";
import { Button } from "./ui/button";
import { Loader2, Upload, Image as ImageIcon, Sparkles, AlertCircle } from "lucide-react";
import { toast } from "sonner";

/**
 * Scan upload UI for a given prediction.
 * - Uploads to /api/scans/upload (multipart)
 * - Renders the uploaded scan via /api/scans/{id}?auth=<token>
 * - Shows MOCK analysis from backend with explicit "MOCK" tag
 */
export default function ScanUpload({ predictionId, scans, onUploaded }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("clinical.token")
      : null;

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image (JPG / PNG / WebP)");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Max scan size is 10 MB");
      return;
    }

    const fd = new FormData();
    fd.append("file", file);
    fd.append("prediction_id", predictionId);
    setUploading(true);
    try {
      const r = await api.post("/scans/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Scan uploaded");
      onUploaded?.(r.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div data-testid="scan-upload" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-clinic-ink/55">
            Imaging
          </p>
          <h3 className="mt-1 font-heading text-lg font-medium text-clinic-ink">
            Scans &amp; reports
          </h3>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={onFile}
          data-testid="scan-file-input"
        />
        <Button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="bg-clinic-sage text-white hover:bg-clinic-sage/90"
          data-testid="scan-upload-button"
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Upload className="mr-1.5 h-4 w-4" /> Upload scan
            </>
          )}
        </Button>
      </div>

      {(!scans || scans.length === 0) ? (
        <div
          className="rounded-xl border border-dashed border-clinic-ink/15 bg-clinic-paper p-8 text-center"
          data-testid="scan-empty"
        >
          <ImageIcon className="mx-auto h-8 w-8 text-clinic-ink/30" />
          <p className="mt-3 text-sm text-clinic-ink/65">
            No scans uploaded yet. Drop a JPG/PNG mammogram, retinal photo, or
            chest X-ray for an automated screening read-out.
          </p>
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-clinic-stone px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-clinic-ink/65">
            <AlertCircle className="h-3 w-3" /> Mocked analysis · CNN integration in roadmap
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="scan-list">
          {scans.map((s) => (
            <div
              key={s.id}
              className="overflow-hidden rounded-xl border border-clinic-ink/10 bg-white"
              data-testid={`scan-${s.id}`}
            >
              <div className="aspect-video w-full overflow-hidden bg-clinic-stone">
                <img
                  src={`${API}/scans/${s.id}?auth=${token}`}
                  alt={s.filename || "scan"}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-clinic-ink">
                    {s.filename}
                  </p>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-clinic-stone px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-clinic-ink/65">
                    MOCK
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-clinic-ink/55">
                  <Sparkles className="h-3 w-3 text-clinic-sage" />
                  Confidence: <span className="font-medium text-clinic-ink">
                    {Math.round((s.analysis?.confidence ?? 0) * 100)}%
                  </span>
                </div>
                <ul className="list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-clinic-ink/75">
                  {(s.analysis?.findings || []).map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
                <p className="text-[10px] italic text-clinic-ink/45">
                  {s.analysis?.note}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
