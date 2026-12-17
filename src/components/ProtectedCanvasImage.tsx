import { useEffect, useRef } from 'react';
import { getPdfMemoryEntry } from '../lib/pdfUtils';

interface ProtectedCanvasImageProps {
  sourceUrl: string;
  alt: string;
  onLoaded?: () => void;
  onError?: () => void;
  onProtectedAttempt?: () => void;
  className?: string;
}

/**
 * Renders an image onto a non-downloadable HTML5 <canvas> from in-memory bytes or URL
 * so students have zero inspectable <img src> URL and cannot right-click Save/Copy Image.
 */
export default function ProtectedCanvasImage({
  sourceUrl,
  alt,
  onLoaded,
  onError,
  onProtectedAttempt,
  className = '',
}: ProtectedCanvasImageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onLoadedRef = useRef(onLoaded);
  const onErrorRef = useRef(onError);
  onLoadedRef.current = onLoaded;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;

    const drawFromBlob = async (blob: Blob) => {
      if (cancelled || !canvas) return;
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(blob);
          if (cancelled || !canvas) {
            bitmap.close();
            return;
          }
          canvas.width = Math.max(1, bitmap.width);
          canvas.height = Math.max(1, bitmap.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            bitmap.close();
            onErrorRef.current?.();
            return;
          }
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          onLoadedRef.current?.();
          return;
        } catch {
          // Fallback to transient self-revoking loader below
        }
      }

      const transientUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          URL.revokeObjectURL(transientUrl);
        } catch {
          // Ignore
        }
        if (cancelled || !canvas) return;
        canvas.width = Math.max(1, img.naturalWidth || img.width || 1);
        canvas.height = Math.max(1, img.naturalHeight || img.height || 1);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onErrorRef.current?.();
          return;
        }
        ctx.drawImage(img, 0, 0);
        onLoadedRef.current?.();
      };
      img.onerror = () => {
        try {
          URL.revokeObjectURL(transientUrl);
        } catch {
          // Ignore
        }
        if (!cancelled) onErrorRef.current?.();
      };
      img.src = transientUrl;
    };

    const run = async () => {
      try {
        const mem = getPdfMemoryEntry(sourceUrl);
        if (mem) {
          const blob = new Blob([mem.bytes.slice(0)], { type: mem.mimeType });
          await drawFromBlob(blob);
          return;
        }
        const resp = await fetch(sourceUrl);
        if (!resp.ok) {
          if (!cancelled) onErrorRef.current?.();
          return;
        }
        const blob = await resp.blob();
        await drawFromBlob(blob);
      } catch {
        if (!cancelled) onErrorRef.current?.();
      }
    };

    void run();

    return () => {
      cancelled = true;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [sourceUrl]);

  return (
    <div
      role="img"
      aria-label={alt}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onProtectedAttempt?.();
      }}
      onDragStart={(e) => e.preventDefault()}
      className="relative inline-flex items-center justify-center max-w-full max-h-full student-pdf-protected select-none"
    >
      <canvas
        ref={canvasRef}
        draggable={false}
        className={`max-w-full max-h-[82vh] object-contain rounded-lg shadow-md pointer-events-none select-none student-pdf-protected ${className}`}
      />
      <div
        aria-hidden="true"
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onProtectedAttempt?.();
        }}
        onDragStart={(e) => e.preventDefault()}
        className="absolute inset-0 z-[1] student-pdf-protected"
      />
    </div>
  );
}
