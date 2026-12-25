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
  Play,
  Video,
} from 'lucide-react';
import { sanitizePdfViewUrl } from '../lib/pdfUtils';
import { sanitizeStudentExternalUrl } from '../lib/urlUtils';
import { isVideoFileName, isExternalVideoRedirectUrl } from '../lib/mediaOptimizer';
import { EditableButtonControl } from './EditableButtonLabel';

let pdfClientPromise: Promise<typeof import('../lib/pdfjsClient')> | null = null;

async function loadPdfClient() {
  if (!pdfClientPromise) {
    pdfClientPromise = import('../lib/pdfjsClient');
  }
  return pdfClientPromise;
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
  buttonIdPrefix?: string;
  sectionName?: string;
  pdfId?: string;
}

const previewCache = new Map<string, string>();
const inFlightPreviews = new Map<string, Promise<string | null>>();
const failedPreviewKeys = new Set<string>();
const studentPrefetchTimestamps = new Map<string, number>();
const STUDENT_PREFETCH_TTL_MS = 5 * 60 * 1000;
const MAX_INITIAL_STUDENT_PREFETCH = 2;
let initialStudentPrefetchCount = 0;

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
  const { loadPdfDocumentCrossBrowser } = await loadPdfClient();
  let activeTask: { destroy: () => Promise<void> } | null = null;
  let loadedDoc: import('pdfjs-dist').PDFDocumentProxy | null = null;
  const canvas = document.createElement('canvas');
  try {
    const res = await loadPdfDocumentCrossBrowser({
      url: pdfUrl,
      minimal: true,
    });
    activeTask = res.task;

    if (res.detectedKind === 'image' && res.imageUrl) {
      return res.imageUrl;
    }

    const doc = res.doc;
    loadedDoc = doc;
    const page = await doc.getPage(1);
    const unscaled = page.getViewport({ scale: 1 });
    if (!unscaled.width || !unscaled.height) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetWidth = 340 * dpr;
    const scale = targetWidth / unscaled.width;
    const viewport = page.getViewport({ scale });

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
    canvas.width = 0;
    canvas.height = 0;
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
  buttonIdPrefix,
  sectionName,
  pdfId,
}: PdfCardProps) {
  const cleanLabel = title || 'Untitled Document';
  const effectiveKey = cacheKey || `${fileName || ''}::${cleanLabel}`;
  const resolvedSection = sectionName || 'Documents';
  const resolvedPdfId = pdfId || (cacheKey ? cacheKey.split(':')[0] : cleanLabel);
  const resolvedPrefix =
    buttonIdPrefix ||
    `pdf_${(resolvedPdfId || cleanLabel).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 120)}`;
  const rawSafeExternalUrl = sanitizeStudentExternalUrl(externalUrl, isAdmin);
  const safeExternalUrl =
    !isAdmin && isExternalVideoRedirectUrl(rawSafeExternalUrl) ? '' : rawSafeExternalUrl;
  const isVideoCard = isVideoFileName(fileName) || isVideoFileName(cacheKey);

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

  // Fetch & render Page 1 thumbnail once per unique PDF and cache it globally (Admin only; skip videos)
  useEffect(() => {
    if (!isAdmin || isVideoCard || !isVisible || previewSrc || previewFailed || !resolveUrlRef.current) return;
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
  }, [isAdmin, isVideoCard, isVisible, previewSrc, previewFailed, effectiveKey, fileName]);

  const triggerStudentPrefetch = () => {
    if (isAdmin || isVideoCard || !resolveUrlRef.current) return;
    const now = Date.now();
    const lastPrefetchedAt = studentPrefetchTimestamps.get(effectiveKey);
    if (lastPrefetchedAt && now - lastPrefetchedAt < STUDENT_PREFETCH_TTL_MS) {
      return;
    }
    studentPrefetchTimestamps.set(effectiveKey, now);
    void resolveUrlRef.current()
      .then((res) => {
        if (!res) studentPrefetchTimestamps.delete(effectiveKey);
      })
      .catch(() => {
        studentPrefetchTimestamps.delete(effectiveKey);
      });
  };

  // Gently pre-warm Supabase session / first 2 student PDFs once the browser is idle (skip videos)
  useEffect(() => {
    if (isAdmin || isVideoCard || !resolveUrlRef.current) return;
    if (initialStudentPrefetchCount >= MAX_INITIAL_STUDENT_PREFETCH) return;
    const now = Date.now();
    const lastPrefetchedAt = studentPrefetchTimestamps.get(effectiveKey);
    if (lastPrefetchedAt && now - lastPrefetchedAt < STUDENT_PREFETCH_TTL_MS) {
      return;
    }

    initialStudentPrefetchCount += 1;
    let cancelled = false;
    const run = () => {
      if (cancelled || !resolveUrlRef.current) return;
      const runNow = Date.now();
      const seen = studentPrefetchTimestamps.get(effectiveKey);
      if (seen && runNow - seen < STUDENT_PREFETCH_TTL_MS) return;
      studentPrefetchTimestamps.set(effectiveKey, runNow);
      void resolveUrlRef.current()
        .then((res) => {
          if (!res) studentPrefetchTimestamps.delete(effectiveKey);
        })
        .catch(() => {
          studentPrefetchTimestamps.delete(effectiveKey);
        });
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(run, { timeout: 1500 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(run, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [isAdmin, effectiveKey]);

  if (!isAdmin) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        onMouseEnter={triggerStudentPrefetch}
        onPointerEnter={triggerStudentPrefetch}
        onTouchStart={triggerStudentPrefetch}
        onFocus={triggerStudentPrefetch}
        className="w-full rounded-xl bg-[#161F4D] border border-[#253066] hover:border-[#3B82F6]/60 px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-sm transition-colors select-none"
      >
        <div className="flex-1 min-w-0">
          <h3 className="text-[13.5px] sm:text-[14px] font-semibold text-white leading-snug line-clamp-2 break-words text-left">
            {cleanLabel}
          </h3>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {safeExternalUrl && (
            <EditableButtonControl
              buttonId={`${resolvedPrefix}__open_link`}
              section={resolvedSection}
              pdfId={resolvedPdfId}
              defaultLabel="Open Link"
            >
              {(label) => (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-[11.5px] font-semibold text-white hover:bg-white/20 whitespace-nowrap transition-colors"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </a>
              )}
            </EditableButtonControl>
          )}
          <EditableButtonControl
            buttonId={`${resolvedPrefix}__view`}
            section={resolvedSection}
            pdfId={resolvedPdfId}
            defaultLabel={isVideoCard ? 'WATCH' : 'VIEW'}
          >
            {(label) => (
              <button
                type="button"
                onClick={onView}
                onMouseEnter={triggerStudentPrefetch}
                onPointerEnter={triggerStudentPrefetch}
                onTouchStart={triggerStudentPrefetch}
                onFocus={triggerStudentPrefetch}
                aria-label={`${label} ${cleanLabel}`}
                className="inline-flex items-center justify-center gap-1.5 min-w-[82px] px-3.5 py-1.5 rounded-lg bg-white text-[#0A2463] text-[12px] font-extrabold tracking-wide uppercase hover:bg-slate-100 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
              >
                {isVideoCard ? (
                  <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
                ) : (
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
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
        {isVideoCard ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#0E1535] text-white">
            <div className="w-12 h-12 rounded-full bg-[#7C3AED] flex items-center justify-center shadow-lg">
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-violet-200">
              <Video className="w-3 h-3" />
              Video (In-App)
            </span>
          </div>
        ) : previewSrc ? (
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
          <EditableButtonControl
            buttonId={`${resolvedPrefix}__open_link`}
            section={resolvedSection}
            pdfId={resolvedPdfId}
            defaultLabel="Open Link"
            wrapperClassName="mt-1 inline-flex items-center gap-1 max-w-full"
          >
            {(label) => (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-[11px] font-semibold text-[#7C3AED] hover:bg-violet-100 max-w-full truncate"
              >
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span className="truncate">{label}</span>
              </a>
            )}
          </EditableButtonControl>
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
            <EditableButtonControl
              buttonId={`${resolvedPrefix}__view`}
              section={resolvedSection}
              pdfId={resolvedPdfId}
              defaultLabel="View"
              wrapperClassName="flex items-center gap-1 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onView}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer truncate"
                >
                  <Eye className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {onEdit && (
              <EditableButtonControl
                buttonId={`${resolvedPrefix}__edit`}
                section={resolvedSection}
                pdfId={resolvedPdfId}
                defaultLabel="Edit"
                wrapperClassName="flex items-center gap-1 min-w-0"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer truncate"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            )}

            {onDownload && (
              <EditableButtonControl
                buttonId={`${resolvedPrefix}__download`}
                section={resolvedSection}
                pdfId={resolvedPdfId}
                defaultLabel="Download"
                wrapperClassName="flex items-center gap-1 min-w-0"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={onDownload}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11.5px] font-semibold text-white cursor-pointer hover:brightness-105 truncate"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            )}

            {onDelete && (
              <EditableButtonControl
                buttonId={`${resolvedPrefix}__delete`}
                section={resolvedSection}
                pdfId={resolvedPdfId}
                defaultLabel="Delete"
                wrapperClassName="flex items-center gap-1 min-w-0"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={deleting}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50 truncate"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{deleting ? 'Deleting...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            )}
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-0.5">
          <EditableButtonControl
            buttonId={`${resolvedPrefix}__view`}
            section={resolvedSection}
            pdfId={resolvedPdfId}
            defaultLabel="View"
          >
            {(label) => (
              <button
                type="button"
                onClick={onView}
                className="inline-flex items-center justify-center gap-1.5 px-6 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_3px_10px_rgba(124,58,237,0.26)]"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      )}
    </div>
  );
}

const PdfCard = memo(PdfCardBase);
export default PdfCard;
