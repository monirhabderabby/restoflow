'use client';

import { CameraIcon, Loader2Icon, XIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { StaffAvatar } from '@/components/shared/staff-avatar';
import { Button } from '@/components/ui/button';
import { useEdgeStore } from '@/lib/edgestore';

const MAX_BYTES = 1024 * 1024;

/** Uploads straight to EdgeStore (staffAvatars); only the returned URL goes to our API. */
export function ImageUpload({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const { edgestore } = useEdgeStore();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) return setError('Choose an image file.');
    if (file.size > MAX_BYTES) return setError('Photo must be 1 MB or smaller.');
    setProgress(0);
    try {
      const res = await edgestore.staffAvatars.upload({ file, onProgressChange: setProgress });
      onChange(res.url);
    } catch {
      setError('Upload failed. Please try again.');
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <StaffAvatar name={name || '?'} url={value} size="lg" />
        {progress !== null && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/80" aria-live="polite">
            <Loader2Icon className="size-5 animate-spin" aria-hidden />
            <span className="sr-only">Uploading {Math.round(progress)}%</span>
          </span>
        )}
      </div>
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={progress !== null}>
            <CameraIcon aria-hidden /> {value ? 'Change photo' : 'Upload photo'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} disabled={progress !== null}>
              <XIcon aria-hidden /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-ink-faint">JPG or PNG · up to 1 MB</p>
        {error && (
          <p role="alert" className="text-xs text-chili">
            {error}
          </p>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Staff photo"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
