import { memo, useEffect, useRef, useState, type DragEvent } from 'react';
import {
  Eye,
  Pencil,
  Download,
  Trash2,
  FileText,
  ExternalLink,
  ArrowLeft,
  ArrowRight,
  GripVertical,
} from 'lucide-react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { sanitizePdfViewUrl } from '../lib/pdfUtils';
import { sanitizeExternalUrl } from '../lib/urlUtils';

let pdfJsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((mod) => {
      if (typeof window !== 'undefined' && !mod.GlobalWorkerOptions.workerSrc) {
        mod.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      }
      return mod;
    });
  }
  return pdfJsPromise;
}

export interface PdfCardProps {
  title: string;
  fileName?: string | null;
  cacheKey?: string;
  resolveUrl?: () => Promise<string | null>;
  isAdmin: boolean;
  onView: () => void;
  onEdit?: () => void;
  onDownload?: () => void;
  onDelete?: () => void;
  deleting?: boolean;
  statusBadge?: 'published' | 'draft';
  onTogglePublish?: () => void;
  publishingToggle?: boolean;
  notePreview?: string;
  externalUrl?: string;
  showReorderControls?: boolean;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  draggable?: boolean;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: () => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
  isDropTarget?: boolean;
}

const previewCache = new Map<string, string>();
const inFlightPreviews = new Map<string, Promise<string | null>>();
const failedPreviewKeys = new Set<string>();

// Limit simultaneous offscreen PDF renders so scrolling/opening stays smooth
const MAX_CONCURRENT_RENDERS = 3;
let activeRenderCount = 0;
const renderWaitQueue: Array<() => void> = [];

function acquireRenderSlot(): Promise<void> {
  if (activeRenderCount < MAX_CONCURRENT_RENDERS) {
    activeRenderCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    renderWaitQueue.push(() => {
      activeRenderCount += 1;
      resolve();
    });
  });
}

function releaseRenderSlot(): void {
  activeRenderCount = Math.max(0, activeRenderCount - 1);
  const next = renderWaitQueue.shift();
  if (next) next();
}

function isImageFileName(fileName?: string | null): boolean {
  if (!fileName) return false;
  return /\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/i.test(fileName.trim());
}

async function renderPdfFirstPageThumbnail(pdfUrl: string): Promise<string | null> {
  await acquireRenderSlot();
  const { getDocument } = await loadPdfJs();
  let activeTask: ReturnType<typeof getDocument> | null = null;
  let loadedDoc: Awaited<ReturnType<typeof getDocument>['promise']> | null = null;
  try {
    let doc;
    try {
      const task = getDocument({
        url: pdfUrl,
        useWorkerFetch: false,
        disableAutoFetch: true,
      });
      activeTask = task;
      doc = await task.promise;
    } catch {
      const response = await fetch(pdfUrl);
      if (!response.ok) return null;
      const buffer = await response.arrayBuffer();
      try {
        const dataTask = getDocument({ data: buffer.slice(0) });
        activeTask = dataTask;
        doc = await dataTask.promise;
      } catch {
        const fallbackTask = getDocument({
          data: buffer,
          disableWorker: true,
        } as Parameters<typeof getDocument>[0]);
        activeTask = fallbackTask;
        doc = await fallbackTask.promise;
      }
    }

    loadedDoc = doc;
    const page = await doc.getPage(1);
    const unscaled = page.getViewport({ scale: 1 });
    if (!unscaled.width || !unscaled.height) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetWidth = 340 * dpr;
    const scale = targetWidth / unscaled.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/webp', 0.85);
    } catch {
      dataUrl = '';
    }
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      dataUrl = canvas.toDataURL('image/png');
    }
    return dataUrl || null;
  } catch {
    return null;
  } finally {
    if (loadedDoc) {
      try {
        await loadedDoc.cleanup();
      } catch {
        // Ignore cleanup failure
      }
    }
    if (activeTask) {
      try {
        await activeTask.destroy();
      } catch {
        // Ignore task destroy failure
      }
    }
    releaseRenderSlot();
  }
}

async function getOrGeneratePreview(
  effectiveKey: string,
  fileName: string | null | undefined,
  resolveUrl: () => Promise<string | null>
): Promise<string | null> {
  const cached = previewCache.get(effectiveKey);
  if (cached) return cached;
  if (failedPreviewKeys.has(effectiveKey)) return null;

  const existingPromise = inFlightPreviews.get(effectiveKey);
  if (existingPromise) return existingPromise;

  const work = (async () => {
    try {
      const rawUrl = await resolveUrl();
      const safeUrl = sanitizePdfViewUrl(rawUrl);
      if (!safeUrl) {
        failedPreviewKeys.add(effectiveKey);
        return null;
      }

      if (isImageFileName(fileName) || isImageFileName(safeUrl)) {
        previewCache.set(effectiveKey, safeUrl);
        return safeUrl;
      }

      const dataUrl = await renderPdfFirstPageThumbnail(safeUrl);
      if (dataUrl) {
        previewCache.set(effectiveKey, dataUrl);
        return dataUrl;
      }
      failedPreviewKeys.add(effectiveKey);
      return null;
    } catch {
      failedPreviewKeys.add(effectiveKey);
      return null;
    } finally {
      inFlightPreviews.delete(effectiveKey);
    }
  })();

  inFlightPreviews.set(effectiveKey, work);
  return work;
}

function PdfCardBase({
  title,
  fileName,
  cacheKey,
  resolveUrl,
  isAdmin,
  onView,
  onEdit,
  onDownload,
  onDelete,
  deleting = false,
  statusBadge,
  onTogglePublish,
  publishingToggle = false,
  notePreview,
  externalUrl,
  showReorderControls = false,
  canMoveLeft = false,
  canMoveRight = false,
  onMoveLeft,
  onMoveRight,
  draggable = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  isDragging = false,
  isDropTarget = false,
}: PdfCardProps) {
  const cleanLabel = title || 'Untitled Document';
  const effectiveKey = cacheKey || `${fileName || ''}::${cleanLabel}`;
  const safeExternalUrl = sanitizeExternalUrl(externalUrl);

  const resolveUrlRef = useRef(resolveUrl);
  resolveUrlRef.current = resolveUrl;
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [previewSrc, setPreviewSrc] = useState<string | null>(
    () => previewCache.get(effectiveKey) ?? null
  );
  const [previewFailed, setPreviewFailed] = useState<boolean>(() =>
    failedPreviewKeys.has(effectiveKey)
  );
  const [isVisible, setIsVisible] = useState<boolean>(() =>
    Boolean(previewCache.get(effectiveKey))
  );

  // Sync state when effectiveKey changes across recycled cards (Admin preview only)
  useEffect(() => {
    if (!isAdmin) return;
    const cached = previewCache.get(effectiveKey) ?? null;
    setPreviewSrc(cached);
    setPreviewFailed(!cached && failedPreviewKeys.has(effectiveKey));
    if (cached) {
      setIsVisible(true);
    }
  }, [isAdmin, effectiveKey]);

  // Trigger preview load only when card enters or nears viewport (Admin preview only)
  useEffect(() => {
    if (!isAdmin || previewSrc || previewFailed || isVisible) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isAdmin, previewSrc, previewFailed, isVisible]);

  // Fetch & render Page 1 thumbnail once per unique PDF and cache it globally (Admin only)
  useEffect(() => {
    if (!isAdmin || !isVisible || previewSrc || previewFailed || !resolveUrlRef.current) return;
    let cancelled = false;

    void getOrGeneratePreview(effectiveKey, fileName, () =>
      resolveUrlRef.current ? resolveUrlRef.current() : Promise.resolve(null)
    ).then((result) => {
      if (cancelled) return;
      if (result) {
        setPreviewSrc(result);
        setPreviewFailed(false);
      } else {
        setPreviewFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, isVisible, previewSrc, previewFailed, effectiveKey, fileName]);

  if (!isAdmin) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="w-full rounded-xl bg-[#161F4D] border border-[#253066] hover:border-[#3B82F6]/60 px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-sm transition-colors select-none"
      >
        <div className="flex-1 min-w-0">
          <h3 className="text-[13.5px] sm:text-[14px] font-semibold text-white leading-snug line-clamp-2 break-words text-left">
            {cleanLabel}
          </h3>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {safeExternalUrl && (
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-[11.5px] font-semibold text-white hover:bg-white/20 whitespace-nowrap transition-colors"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span>Open Link</span>
            </a>
          )}
          <button
            type="button"
            onClick={onView}
            aria-label={`View ${cleanLabel}`}
            className="inline-flex items-center justify-center gap-1.5 min-w-[82px] px-3.5 py-1.5 rounded-lg bg-white text-[#0A2463] text-[12px] font-extrabold tracking-wide uppercase hover:bg-slate-100 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>VIEW</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      draggable={Boolean(isAdmin && draggable)}
      onDragStart={isAdmin ? onDragStart : undefined}
      onDragOver={isAdmin ? onDragOver : undefined}
      onDragLeave={isAdmin ? onDragLeave : undefined}
      onDrop={isAdmin ? onDrop : undefined}
      onDragEnd={isAdmin ? onDragEnd : undefined}
      onContextMenu={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      className={`w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border px-2.5 pt-2.5 pb-2.5 flex flex-col gap-2 shadow-sm hover:shadow-md transition-all ${
        isDropTarget
          ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/40 scale-[1.01]'
          : 'border-[#E2E8F0] dark:border-[#253066] hover:border-[#7C3AED]/40'
      } ${isDragging ? 'opacity-50' : ''} ${
        isAdmin && draggable ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Admin-only Reorder / Shuffle Bar */}
      {isAdmin && showReorderControls && (
        <div className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-lg bg-white/90 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-300 select-none">
            <GripVertical className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>Reorder</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onMoveLeft}
              disabled={!canMoveLeft}
              title="Move Left"
              aria-label={`Move ${cleanLabel} left`}
              className="w-6 h-6 rounded border border-[#CBD5E1] dark:border-[#2A356B] bg-white dark:bg-[#161F4D] text-[#334155] dark:text-slate-200 hover:border-[#7C3AED] hover:text-[#7C3AED] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onMoveRight}
              disabled={!canMoveRight}
              title="Move Right"
              aria-label={`Move ${cleanLabel} right`}
              className="w-6 h-6 rounded border border-[#CBD5E1] dark:border-[#2A356B] bg-white dark:bg-[#161F4D] text-[#334155] dark:text-slate-200 hover:border-[#7C3AED] hover:text-[#7C3AED] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 1. TOP: First-Page PDF Preview Thumbnail */}
      <div
        role="button"
        tabIndex={0}
        onClick={onView}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onView();
          }
        }}
        aria-label={`View ${cleanLabel}`}
        className="relative w-full h-[238px] sm:h-[256px] rounded-lg bg-white border border-[#E2E8F0] dark:border-[#2A356B] overflow-hidden shadow-inner cursor-pointer group flex items-center justify-center"
      >
        {previewSrc ? (
          <img
            src={previewSrc}
            alt={cleanLabel}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => {
              failedPreviewKeys.add(effectiveKey);
              previewCache.delete(effectiveKey);
              setPreviewSrc(null);
              setPreviewFailed(true);
            }}
            className="w-full h-full object-contain bg-white p-1 select-none pointer-events-none transition-transform duration-200 group-hover:scale-[1.01]"
          />
        ) : previewFailed || !resolveUrl ? (
          <div className="w-full h-full flex items-center justify-center bg-white">
            <FileText className="w-10 h-10 text-[#7C3AED]/60" />
          </div>
        ) : (
          <div
            className="w-full h-full bg-gradient-to-b from-slate-50 to-slate-100/90 animate-pulse"
            aria-hidden="true"
          />
        )}
      </div>

      {/* 2. BELOW PREVIEW: Single Document Title (+ optional note snippet, link & draft badge) */}
      <div className="w-full flex flex-col items-center justify-center px-1 dark:bg-white/95 dark:rounded-md dark:py-0.5">
        <h3 className="w-full text-center text-[14px] font-bold text-[#0A2463] leading-snug line-clamp-2 break-words">
          {cleanLabel}
        </h3>
        {notePreview && (
          <p className="w-full text-center text-[11px] font-medium text-[#475569] mt-0.5 line-clamp-2 break-words">
            {notePreview}
          </p>
        )}
        {safeExternalUrl && (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-[11px] font-semibold text-[#7C3AED] hover:bg-violet-100 max-w-full truncate"
          >
            <ExternalLink className="w-3 h-3 shrink-0" />
            <span className="truncate">Open Link</span>
          </a>
        )}
        {statusBadge && (
          <span
            className={`mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
              statusBadge === 'published'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {statusBadge === 'published' ? 'Published' : 'Draft (Unpublished)'}
          </span>
        )}
      </div>

      {/* 3. BELOW TITLE: View Button (Admin also gets ON/OFF Publish Toggle + Edit / Download / Delete) */}
      {isAdmin ? (
        <div className="space-y-1.5 pt-0.5">
          {onTogglePublish && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]">
              <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200">
                {publishingToggle
                  ? 'Updating...'
                  : statusBadge === 'published'
                  ? 'Publish: ON'
                  : 'Publish: OFF'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={statusBadge === 'published'}
                aria-label={`Toggle publish for ${cleanLabel}`}
                disabled={publishingToggle}
                onClick={onTogglePublish}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                  statusBadge === 'published'
                    ? 'bg-emerald-600'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                    statusBadge === 'published' ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onView}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>View</span>
            </button>

            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>Edit</span>
              </button>
            )}

            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer hover:brightness-105"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}

            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                disabled={deleting}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-0.5">
          <button
            type="button"
            onClick={onView}
            className="inline-flex items-center justify-center gap-1.5 px-6 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_3px_10px_rgba(124,58,237,0.26)]"
            style={{
              background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
            }}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
        </div>
      )}
    </div>
  );
}

const PdfCard = memo(PdfCardBase);
export default PdfCard;
