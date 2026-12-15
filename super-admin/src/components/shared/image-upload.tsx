"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { useEdgeStore } from "@/lib/edgestore";
import { cn } from "@/lib/utils";

type Props = {
  value: string | null;
  onChange: (url: string | null) => void;
  invalid?: boolean;
};

/** Uploads straight to EdgeStore (tenantLogos); only the returned URL goes to our API. */
export function ImageUpload({ value, onChange, invalid }: Props) {
  const { edgestore } = useEdgeStore();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/"))
      return setError("Choose an image file.");
    if (file.size > 2 * 1024 * 1024)
      return setError("Image must be 2 MB or smaller.");
    setProgress(0);
    try {
      const res = await edgestore.tenantLogos.upload({
        file,
        onProgressChange: setProgress,
      });
      onChange(res.url);
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload logo"
        onClick={() => input.current?.click()}
        onKeyDown={(e) =>
          (e.key === "Enter" || e.key === " ") && input.current?.click()
        }
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void upload(e.dataTransfer.files[0]);
        }}
        className={cn(
          "relative flex h-40 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-surface-sunken transition-colors",
          drag && "border-saffron bg-saffron/10",
          invalid && !value && "border-chili",
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Logo preview"
            className="size-full bg-white object-contain p-3"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-sm text-ink-muted">
            <ImagePlus className="size-7" strokeWidth={1.75} />
            <span>Drop a logo or click to upload</span>
            <span className="text-xs text-ink-faint">
              PNG, JPG or SVG · up to 2 MB
            </span>
          </div>
        )}
        {progress !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80">
            <Loader2 className="size-5 animate-spin" />
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-border">
              <div
                className="h-full bg-saffron transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
        {value && progress === null && (
          <button
            type="button"
            aria-label="Remove logo"
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            className="absolute right-2 top-2 rounded-full bg-card p-1 shadow"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && <p className="mt-1.5 text-xs text-chili">{error}</p>}
    </div>
  );
}
