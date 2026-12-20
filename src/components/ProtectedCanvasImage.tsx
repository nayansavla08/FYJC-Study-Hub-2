import { useEffect, useRef } from 'react';
import { detectImageMimeFromBytes, getPdfMemoryEntry } from '../lib/pdfUtils';

interface ProtectedCanvasImageProps {
  sourceUrl: string;
  alt: string;
  onLoaded?: () => void;
  onError?: () => void;
  onProtectedAttempt?: () => void;
  className?: string;
}

const MAX_IMAGE_CANVAS_EDGE = 2400;
const MAX_IMAGE_CANVAS_PIXELS = 4_500_000;

function computeSafeCanvasSize(width: number, height: number): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  let scale = 1;

  const maxEdge = Math.max(safeW, safeH);
  if (maxEdge > MAX_IMAGE_CANVAS_EDGE) {
    scale = Math.min(scale, MAX_IMAGE_CANVAS_EDGE / maxEdge);
  }

  const totalPixels = safeW * safeH;
  if (totalPixels > MAX_IMAGE_CANVAS_PIXELS) {
    scale = Math.min(scale, Math.sqrt(MAX_IMAGE_CANVAS_PIXELS / totalPixels));
  }

  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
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

    const drawSourceToCanvas = (
      source: CanvasImageSource,
      naturalW: number,
      naturalH: number
    ): boolean => {
      if (cancelled || !canvas) return false;
      const target = computeSafeCanvasSize(naturalW, naturalH);
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(source, 0, 0, target.width, target.height);
      return true;
    };

    const drawFromBlob = async (rawBlob: Blob, pathHint?: string) => {
      if (cancelled || !canvas) return;
      let blob = rawBlob;
      try {
        const headerBuf = await rawBlob.slice(0, 1024).arrayBuffer();
        const detectedMime = detectImageMimeFromBytes(new Uint8Array(headerBuf), pathHint);
        const targetMime =
          detectedMime || (rawBlob.type.startsWith('image/') ? rawBlob.type : 'image/png');
        if (rawBlob.type !== targetMime) {
          blob = new Blob([rawBlob], { type: targetMime });
        }
      } catch {
        // Keep original blob
      }

      if (cancelled || !canvas) return;

      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(blob);
          if (cancelled || !canvas) {
            bitmap.close();
            return;
          }
          const ok = drawSourceToCanvas(bitmap, bitmap.width, bitmap.height);
          bitmap.close();
          if (ok) {
            onLoadedRef.current?.();
            return;
          }
        } catch {
          // Fallback to transient self-revoking Image() loader below (iOS/Safari/WebView compatibility)
        }
      }

      const transientUrl = URL.createObjectURL(blob);
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          try {
            URL.revokeObjectURL(transientUrl);
          } catch {
            // Ignore
          }
          if (cancelled || !canvas) {
            resolve();
            return;
          }
          const ok = drawSourceToCanvas(
            img,
            img.naturalWidth || img.width || 1,
            img.naturalHeight || img.height || 1
          );
          if (ok) {
            onLoadedRef.current?.();
          } else {
            onErrorRef.current?.();
          }
          resolve();
        };
        img.onerror = () => {
          try {
            URL.revokeObjectURL(transientUrl);
          } catch {
            // Ignore
          }
          if (!cancelled) onErrorRef.current?.();
          resolve();
        };
        img.src = transientUrl;
      });
    };

    const drawFromDirectUrlFallback = async (url: string) => {
      if (cancelled || !canvas) return;
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => {
          if (cancelled || !canvas) {
            resolve();
            return;
          }
          try {
            const ok = drawSourceToCanvas(
              img,
              img.naturalWidth || img.width || 1,
              img.naturalHeight || img.height || 1
            );
            if (ok) {
              onLoadedRef.current?.();
            } else {
              onErrorRef.current?.();
            }
          } catch {
            onErrorRef.current?.();
          }
          resolve();
        };
        img.onerror = () => {
          if (!cancelled) onErrorRef.current?.();
          resolve();
        };
        img.src = url;
      });
    };

    const run = async () => {
      try {
        const mem = getPdfMemoryEntry(sourceUrl);
        if (mem) {
          const detectedMime = detectImageMimeFromBytes(mem.bytes);
          const targetMime =
            detectedMime || (mem.mimeType?.startsWith('image/') ? mem.mimeType : 'image/png');
          const bytesCopy = new Uint8Array(mem.bytes.byteLength);
          bytesCopy.set(mem.bytes);
          const blob = new Blob([bytesCopy], { type: targetMime });
          await drawFromBlob(blob);
          return;
        }
        try {
          const resp = await fetch(sourceUrl);
          if (resp.ok) {
            const blob = await resp.blob();
            await drawFromBlob(blob, sourceUrl);
            return;
          }
        } catch {
          // Fall through to Image() cross-origin fallback
        }
        await drawFromDirectUrlFallback(sourceUrl);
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
        className={`w-auto h-auto max-w-full max-h-[82vh] object-contain rounded-lg shadow-md pointer-events-none select-none student-pdf-protected ${className}`}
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
