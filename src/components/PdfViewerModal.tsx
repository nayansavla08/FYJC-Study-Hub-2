import { memo, useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Loader2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Download,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  loadPdfDocumentCrossBrowser,
  type PDFDocumentProxy,
} from '../lib/pdfjsClient';
import { stripPdfExtension } from '../lib/subjectResources';
import { detectImageMimeFromBytes, getPdfMemoryEntry, sanitizePdfViewUrl } from '../lib/pdfUtils';
import { EditableButtonControl } from './EditableButtonLabel';
import ProtectedCanvasImage from './ProtectedCanvasImage';
import SecurityWatermark from './SecurityWatermark';
import {
  detectClientDeviceAndBrowser,
  reportSecurityAlert,
  setSecurityPageContext,
  startStudentPdfViewLog,
} from '../lib/securityAlerts';

interface PdfViewerModalProps {
  title: string;
  url: string;
  fileName?: string | null;
  isAdmin?: boolean;
  hideDownload?: boolean;
  onRetryUrl?: () => Promise<string | null>;
  onDownload?: () => Promise<void> | void;
  onClose: () => void;
}

interface PdfCanvasPageProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
  defaultAspectRatio: number;
  scrollRoot: HTMLDivElement | null;
  isAdmin: boolean;
  onProtectedAttempt?: () => void;
  onRegisterNode?: (pageNumber: number, node: HTMLDivElement | null) => void;
}

const PdfCanvasPage = memo(function PdfCanvasPage({
  pdfDoc,
  pageNumber,
  targetWidth,
  defaultAspectRatio,
  scrollRoot,
  isAdmin,
  onProtectedAttempt,
  onRegisterNode,
}: PdfCanvasPageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasBitmapRef = useRef(false);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [rendered, setRendered] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(defaultAspectRatio);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node;
      onRegisterNode?.(pageNumber, node);
    },
    [onRegisterNode, pageNumber]
  );

  // Windowed lazy observation so large multi-page PDFs scroll smoothly across mobile, tablet & desktop
  useEffect(() => {
    const node = wrapperRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsNearViewport(entry.isIntersecting);
        }
      },
      {
        root: scrollRoot,
        rootMargin: '750px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollRoot]);

  // Clear offscreen canvas bitmap when leaving the viewport window or on unmount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!isNearViewport) {
      hasBitmapRef.current = false;
      setRendered(false);
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }, [isNearViewport]);

  useEffect(() => {
    return () => {
      const canvas = canvasRef.current;
      hasBitmapRef.current = false;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (!isNearViewport) {
      return;
    }

    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    const renderPage = async () => {
      if (!hasBitmapRef.current) {
        setRendered(false);
      }
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const targetCanvas = canvasRef.current;
        if (!targetCanvas) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        if (unscaledViewport.width > 0 && unscaledViewport.height > 0) {
          setAspectRatio(unscaledViewport.height / unscaledViewport.width);
        }

        const safeWidth = Math.max(240, targetWidth);
        const cssScale = safeWidth / unscaledViewport.width;
        const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssViewport = page.getViewport({ scale: cssScale });

        // Cap canvas bitmap area (~4MP) so iOS Safari / Android WebViews never crash or render blank pages
        const MAX_CANVAS_PIXELS = 4_000_000;
        const rawPixelsAtDpr =
          Math.max(1, cssViewport.width * baseDpr) *
          Math.max(1, cssViewport.height * baseDpr);
        const pixelCapRatio =
          rawPixelsAtDpr > MAX_CANVAS_PIXELS
            ? Math.sqrt(MAX_CANVAS_PIXELS / rawPixelsAtDpr)
            : 1;
        const effectiveDpr = Math.max(1, baseDpr * pixelCapRatio);
        const renderViewport = page.getViewport({ scale: cssScale * effectiveDpr });

        const nextWidth = Math.max(1, Math.floor(renderViewport.width));
        const nextHeight = Math.max(1, Math.floor(renderViewport.height));
        const nextCssWidth = `${Math.floor(cssViewport.width)}px`;
        const nextCssHeight = `${Math.floor(cssViewport.height)}px`;

        // Double-buffer into a scratch canvas when re-rendering zoom so the user never sees a blank flash
        const shouldDoubleBuffer = hasBitmapRef.current;
        const drawCanvas = shouldDoubleBuffer
          ? document.createElement('canvas')
          : targetCanvas;

        drawCanvas.width = nextWidth;
        drawCanvas.height = nextHeight;
        if (!shouldDoubleBuffer) {
          drawCanvas.style.width = nextCssWidth;
          drawCanvas.style.height = nextCssHeight;
        }

        const ctx = drawCanvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);

        const task = page.render({
          canvas: drawCanvas,
          canvasContext: ctx,
          viewport: renderViewport,
        });
        renderTask = task;
        await task.promise;

        if (!cancelled) {
          if (shouldDoubleBuffer) {
            targetCanvas.width = nextWidth;
            targetCanvas.height = nextHeight;
            targetCanvas.style.width = nextCssWidth;
            targetCanvas.style.height = nextCssHeight;
            const targetCtx = targetCanvas.getContext('2d');
            if (targetCtx) {
              targetCtx.drawImage(drawCanvas, 0, 0);
            }
            drawCanvas.width = 0;
            drawCanvas.height = 0;
          }
          hasBitmapRef.current = true;
          setRendered(true);
        } else if (shouldDoubleBuffer) {
          drawCanvas.width = 0;
          drawCanvas.height = 0;
        }
      } catch {
        // Ignore cancelled renders on zoom/scroll/unmount
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation errors
      }
    };
  }, [pdfDoc, pageNumber, targetWidth, isNearViewport]);

  const safeWidthPx = Math.max(240, Math.floor(targetWidth));
  const placeholderHeightPx = Math.max(220, Math.round(safeWidthPx * aspectRatio));

  return (
    <div
      ref={setRefs}
      data-page-number={pageNumber}
      onContextMenu={(e) => {
        if (!isAdmin) {
          e.preventDefault();
          onProtectedAttempt?.();
        }
      }}
      onDragStart={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      className={`relative mx-auto bg-white shadow-md rounded-sm overflow-hidden border border-slate-200/80 ${
        !isAdmin ? 'student-pdf-protected' : ''
      }`}
      style={{
        width: `${safeWidthPx}px`,
        minHeight: rendered ? undefined : `${placeholderHeightPx}px`,
      }}
    >
      {!rendered && (
        <div
          className="w-full flex flex-col items-center justify-center gap-1.5 bg-white text-slate-400 text-[12px]"
          style={{ height: `${placeholderHeightPx}px` }}
        >
          <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED]" />
          <span>Page {pageNumber}</span>
        </div>
      )}
      <canvas
        ref={canvasRef}
        draggable={false}
        className={`block select-none ${rendered ? 'opacity-100' : 'opacity-0 h-0'} ${
          !isAdmin ? 'pointer-events-none student-pdf-protected' : ''
        }`}
      />
      {!isAdmin && (
        <div
          aria-hidden="true"
          onContextMenu={(e) => {
            e.preventDefault();
            onProtectedAttempt?.();
          }}
          onDragStart={(e) => e.preventDefault()}
          className="absolute inset-0 z-[1] student-pdf-protected"
        />
      )}
    </div>
  );
});

export default function PdfViewerModal({
  title,
  url,
  fileName = null,
  isAdmin = false,
  hideDownload = false,
  onRetryUrl,
  onDownload,
  onClose,
}: PdfViewerModalProps) {
  const modalBoxRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageNodeMapRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const onRetryUrlRef = useRef(onRetryUrl);
  onRetryUrlRef.current = onRetryUrl;
  const prevUrlPropRef = useRef(url);
  const detectedBlobUrlRef = useRef<string | null>(null);
  const adminImgRef = useRef<HTMLImageElement | null>(null);
  const loadedImageSrcRef = useRef<string | null>(null);
  const pdfLogReadyRef = useRef<Promise<void>>(Promise.resolve());

  const [activeUrl, setActiveUrl] = useState(url);
  const [resolvedDownloadUrl, setResolvedDownloadUrl] = useState(url);
  const [detectedImageUrl, setDetectedImageUrl] = useState<string | null>(null);
  const [adminMemImageUrl, setAdminMemImageUrl] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [retrying, setRetrying] = useState(false);

  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 800;
    return Math.max(260, Math.min(840, window.innerWidth - 40));
  });
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [loadingStage, setLoadingStage] = useState<'loading' | 'opening'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<number>(1.414);
  const [isPrintingBlank, setIsPrintingBlank] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [protectedNotice, setProtectedNotice] = useState(false);
  const protectedTimerRef = useRef<number | null>(null);

  const triggerProtectedNotice = useCallback(() => {
    if (isAdmin) return;
    setProtectedNotice(true);
    if (protectedTimerRef.current !== null) {
      window.clearTimeout(protectedTimerRef.current);
    }
    protectedTimerRef.current = window.setTimeout(() => {
      setProtectedNotice(false);
      protectedTimerRef.current = null;
    }, 2400);
  }, [isAdmin]);

  useEffect(() => {
    return () => {
      if (protectedTimerRef.current !== null) {
        window.clearTimeout(protectedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (detectedBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(detectedBlobUrlRef.current);
        } catch {
          // Ignore
        }
        detectedBlobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (prevUrlPropRef.current === url) {
      return;
    }
    prevUrlPropRef.current = url;
    if (detectedBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(detectedBlobUrlRef.current);
      } catch {
        // Ignore
      }
      detectedBlobUrlRef.current = null;
    }
    loadedImageSrcRef.current = null;
    setActiveUrl(url);
    setResolvedDownloadUrl(url);
    setDetectedImageUrl(null);
    setAdminMemImageUrl(null);
    setCurrentPage(1);
    setZoomFactor(1);
    setLoadError(null);
    setIsLoading(true);
    setLoadingStage('loading');
    setRetryNonce((prev) => prev + 1);
  }, [url]);

  const safeTitle = isAdmin ? title : stripPdfExtension(title) || 'Document';
  const safeDirectUrl = sanitizePdfViewUrl(activeUrl) || '';
  const memEntry = safeDirectUrl ? getPdfMemoryEntry(safeDirectUrl) : null;
  const imageSrcUrl = detectedImageUrl || safeDirectUrl;
  const IMAGE_EXT_REGEX = /\.(png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)(\?|$)/i;
  const isImageFile =
    Boolean(detectedImageUrl) ||
    Boolean(memEntry?.isImage) ||
    IMAGE_EXT_REGEX.test(safeDirectUrl) ||
    IMAGE_EXT_REGEX.test(resolvedDownloadUrl || '') ||
    IMAGE_EXT_REGEX.test(fileName || '') ||
    IMAGE_EXT_REGEX.test(title || '');

  // Convert pdfmem:// bytes to a properly typed transient blob URL when Admin views an image
  useEffect(() => {
    if (!isAdmin || !isImageFile || !imageSrcUrl || !imageSrcUrl.startsWith('pdfmem://')) {
      setAdminMemImageUrl(null);
      return;
    }
    const mem = getPdfMemoryEntry(imageSrcUrl);
    if (!mem?.bytes?.byteLength) {
      setAdminMemImageUrl(null);
      return;
    }
    const detectedMime = detectImageMimeFromBytes(mem.bytes, fileName || title);
    const targetMime =
      detectedMime || (mem.mimeType?.startsWith('image/') ? mem.mimeType : 'image/png');
    const copy = new Uint8Array(mem.bytes.byteLength);
    copy.set(mem.bytes);
    const objUrl = URL.createObjectURL(new Blob([copy], { type: targetMime }));
    setAdminMemImageUrl(objUrl);
    return () => {
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // Ignore
      }
    };
  }, [isAdmin, isImageFile, imageSrcUrl, fileName, title]);

  const resolvedAdminImgSrc =
    isAdmin && imageSrcUrl.startsWith('pdfmem://') ? adminMemImageUrl || '' : imageSrcUrl;

  // Prevent stuck loading spinner when an image is already decoded/cached by the browser
  useEffect(() => {
    if (!isAdmin || !isImageFile || !resolvedAdminImgSrc) return;
    const img = adminImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      loadedImageSrcRef.current = resolvedAdminImgSrc;
      setIsLoading(false);
    }
  }, [isAdmin, isImageFile, resolvedAdminImgSrc]);

  const isNonPreviewableFile =
    !isImageFile &&
    (/\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
      resolvedDownloadUrl || safeDirectUrl
    ) ||
      /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
        fileName || ''
      ) ||
      /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
        title || ''
      ));

  // Sync fullscreen state when user presses Escape in browser native fullscreen
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = modalBoxRef.current;
    if (!el) {
      setIsFullscreen((prev) => !prev);
      return;
    }

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore fullscreen exit failure
      }
      setIsFullscreen(false);
      return;
    }

    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to CSS fullscreen on iOS Safari / restricted WebViews
      }
    }
    setIsFullscreen((prev) => !prev);
  }, []);

  // Measure viewer container width for crisp responsive PDF page fitting
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const available = el.clientWidth;
      if (available > 0) {
        const padded = Math.max(260, available - 24);
        setContainerWidth(Math.min(isFullscreen ? 1040 : 840, padded));
      }
    };

    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [isFullscreen]);

  // Escape key close for all users (when not in native fullscreen) + Student-only strict Print, Save, Copy, Drag & Right-Click Protection
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);

    if (isAdmin) {
      return () => {
        window.removeEventListener('keydown', handleEsc);
      };
    }

    document.body.classList.add('student-pdf-secure-print');
    const resetContext = setSecurityPageContext(`PDF Viewer: ${safeTitle}`);

    const handleKeyDown = (e: KeyboardEvent) => {
      const rawKey = typeof e.key === 'string' ? e.key : '';
      const key = rawKey.toLowerCase();
      const code = typeof e.code === 'string' ? e.code : '';
      const hasModifier = e.ctrlKey || e.metaKey;
      const isPrintScreenKey = rawKey === 'PrintScreen' || code === 'PrintScreen';
      const isMacScreenshotChord =
        e.metaKey && e.shiftKey && !e.altKey && (key === '3' || key === '4' || key === '5');
      const isWinSnipChord = e.metaKey && e.shiftKey && !e.altKey && key === 's';
      const isDevToolsShortcut =
        rawKey === 'F12' ||
        code === 'F12' ||
        (e.ctrlKey &&
          e.shiftKey &&
          !e.altKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 's')) ||
        (e.metaKey &&
          e.altKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 'u'));
      const isBlockedShortcut =
        (hasModifier &&
          (key === 'p' ||
            key === 's' ||
            key === 'u' ||
            key === 'c' ||
            key === 'x' ||
            key === 'a')) ||
        isPrintScreenKey ||
        isMacScreenshotChord ||
        isWinSnipChord ||
        isDevToolsShortcut;

      if (isBlockedShortcut) {
        if (!isMacScreenshotChord && !isWinSnipChord) {
          e.preventDefault();
          e.stopPropagation();
        }
        triggerProtectedNotice();
        if (isPrintScreenKey) {
          reportSecurityAlert({
            eventType: 'print_screen',
            severity: 'high',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: 'PrintScreen key pressed while viewing PDF',
          });
        } else if (isMacScreenshotChord || isWinSnipChord) {
          reportSecurityAlert({
            eventType: 'screenshot_shortcut',
            severity: 'high',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: isMacScreenshotChord
              ? `macOS screenshot shortcut (Cmd+Shift+${key})`
              : 'Screen snip shortcut (Win/Cmd+Shift+S)',
          });
        } else if (isDevToolsShortcut) {
          reportSecurityAlert({
            eventType: 'devtools_shortcut',
            severity: 'medium',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: `Inspect/DevTools shortcut (${rawKey || key}) while viewing PDF`,
          });
        } else if (key === 'p') {
          reportSecurityAlert({
            eventType: 'print_attempt',
            severity: 'high',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: 'Print shortcut (Ctrl/Cmd+P) blocked on PDF',
          });
        } else if (key === 's') {
          reportSecurityAlert({
            eventType: 'save_shortcut',
            severity: 'medium',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: 'Save shortcut (Ctrl/Cmd+S) blocked on PDF',
          });
        } else if (key === 'c' || key === 'x') {
          reportSecurityAlert({
            eventType: 'copy_attempt',
            severity: 'low',
            pageContext: `PDF Viewer: ${safeTitle}`,
            details: `Copy/Cut shortcut blocked on PDF`,
          });
        }
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      triggerProtectedNotice();
      reportSecurityAlert({
        eventType: 'context_menu',
        severity: 'low',
        pageContext: `PDF Viewer: ${safeTitle}`,
        details: 'Right-click blocked while viewing PDF',
      });
    };

    const handleClipboardBlock = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      triggerProtectedNotice();
      reportSecurityAlert({
        eventType: 'copy_attempt',
        severity: 'low',
        pageContext: `PDF Viewer: ${safeTitle}`,
        details: `${e.type === 'cut' ? 'Cut' : 'Copy'} blocked while viewing PDF`,
      });
    };

    const handleSelectOrDragBlock = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleBeforePrint = () => {
      setIsPrintingBlank(true);
      reportSecurityAlert({
        eventType: 'print_attempt',
        severity: 'high',
        pageContext: `PDF Viewer: ${safeTitle}`,
        details: 'Browser print dialog triggered on PDF',
      });
    };

    const handleAfterPrint = () => {
      setIsPrintingBlank(false);
    };

    // Silent PDF View Logging + Mobile/Suspicious Capture Signal Detection
    const deviceInfo = detectClientDeviceAndBrowser();
    const isTouchOrMobile =
      deviceInfo.deviceType === 'Mobile' || deviceInfo.deviceType === 'Tablet';
    const openedAtMs = Date.now();
    const resolvedPdfId = (fileName || safeTitle || url || 'document').trim().slice(0, 240);
    const viewLog = startStudentPdfViewLog(safeTitle, `PDF Viewer: ${safeTitle}`, {
      pdfId: resolvedPdfId,
      isAdmin: false,
    });
    pdfLogReadyRef.current = viewLog.ready;
    const captureSwitchTimestamps: number[] = [];
    let lastFocusAlertAt = 0;

    const recordMobileOrFocusEvent = (
      source: 'visibilitychange' | 'window_blur' | 'pagehide'
    ) => {
      const now = Date.now();
      if (source === 'visibilitychange') {
        viewLog.updateDuration(Math.round((now - openedAtMs) / 1000), false);
      } else if (source === 'pagehide') {
        viewLog.updateDuration(Math.round((now - openedAtMs) / 1000), true);
      }

      // Deduplicate blur + visibilitychange + pagehide firing together for the same app switch
      if (now - lastFocusAlertAt < 3_000) {
        return;
      }
      lastFocusAlertAt = now;

      const recent = captureSwitchTimestamps.filter((ts) => now - ts < 30_000);
      recent.push(now);
      captureSwitchTimestamps.length = 0;
      captureSwitchTimestamps.push(...recent);
      const rapidCount = captureSwitchTimestamps.length;
      const isRapid = rapidCount >= 2;
      const deviceTag = `${deviceInfo.deviceType} • ${deviceInfo.browserName}`;

      const detailText = isRapid
        ? `Rapid app-switching while PDF open (${rapidCount} events in 30s) • ${source} • ${deviceTag}`
        : `PDF open during ${source} • ${deviceTag}`;

      reportSecurityAlert({
        eventType: 'possible_mobile_capture',
        severity: isRapid ? 'high' : isTouchOrMobile ? 'medium' : 'low',
        pageContext: `PDF Viewer: ${safeTitle}`,
        details: detailText,
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        recordMobileOrFocusEvent('visibilitychange');
      }
    };

    const handleWindowBlur = () => {
      recordMobileOrFocusEvent('window_blur');
    };

    const handlePageHide = () => {
      recordMobileOrFocusEvent('pagehide');
    };

    // Heartbeat duration update every 2 minutes (exact duration also saved on hide/close)
    const durationTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        viewLog.updateDuration(Math.round((Date.now() - openedAtMs) / 1000), false);
      }
    }, 120_000);

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('contextmenu', handleContextMenu, { capture: true });
    window.addEventListener('copy', handleClipboardBlock, { capture: true });
    window.addEventListener('cut', handleClipboardBlock, { capture: true });
    window.addEventListener('selectstart', handleSelectOrDragBlock, { capture: true });
    window.addEventListener('dragstart', handleSelectOrDragBlock, { capture: true });
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(durationTimer);
      viewLog.close();
      resetContext();
      window.removeEventListener('keydown', handleEsc);
      document.body.classList.remove('student-pdf-secure-print');
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      window.removeEventListener('copy', handleClipboardBlock, { capture: true });
      window.removeEventListener('cut', handleClipboardBlock, { capture: true });
      window.removeEventListener('selectstart', handleSelectOrDragBlock, { capture: true });
      window.removeEventListener('dragstart', handleSelectOrDragBlock, { capture: true });
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isAdmin, onClose, safeTitle, fileName, url, triggerProtectedNotice]);

  // Load PDF document in-app via cross-browser legacy pdfjsClient + silent authenticated blob auto-recovery
  useEffect(() => {
    let cancelled = false;
    let activeTask: { destroy: () => Promise<void> } | null = null;
    let loadedDoc: PDFDocumentProxy | null = null;

    setPdfDoc(null);
    setNumPages(0);
    setCurrentPage(1);
    setLoadError(null);

    if (isImageFile && (detectedImageUrl || safeDirectUrl)) {
      const currentImgSrc = detectedImageUrl || safeDirectUrl;
      if (loadedImageSrcRef.current === currentImgSrc) {
        setIsLoading(false);
      } else {
        setIsLoading(true);
      }
      return;
    }

    const loadPdf = async () => {
      setIsLoading(true);
      setLoadError(null);
      setLoadingStage(safeDirectUrl ? 'opening' : 'loading');

      // Wait briefly for the PDF view log write to complete before loading/displaying the PDF
      // so fast navigation or errors never cancel logging.
      if (!isAdmin) {
        try {
          await Promise.race([
            pdfLogReadyRef.current,
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ]);
        } catch {
          // Never block student from opening PDF even if logging hits a network hiccup
        }
        if (cancelled) return;
      }

      const MAX_AUTO_ATTEMPTS = 3;
      const RETRY_DELAYS_MS = [0, 450, 1000];

      const waitIfNotCancelled = async (ms: number): Promise<boolean> => {
        if (ms <= 0) return !cancelled;
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, ms);
        });
        return !cancelled;
      };

      const openFromUrl = async (targetUrl: string): Promise<boolean> => {
        setLoadingStage('opening');
        const result = await loadPdfDocumentCrossBrowser({
          url: targetUrl,
          isCancelled: () => cancelled,
          minimal: true,
        });
        if (cancelled) {
          void result.task.destroy();
          if (result.imageUrl) URL.revokeObjectURL(result.imageUrl);
          return false;
        }

        if (result.detectedKind === 'image') {
          if (result.imageUrl) {
            if (detectedBlobUrlRef.current && detectedBlobUrlRef.current !== result.imageUrl) {
              try {
                URL.revokeObjectURL(detectedBlobUrlRef.current);
              } catch {
                // Ignore
              }
            }
            detectedBlobUrlRef.current = result.imageUrl;
            setDetectedImageUrl(result.imageUrl);
          } else {
            setDetectedImageUrl(targetUrl);
          }
          return true;
        }

        const { doc, task } = result;
        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (vp.width > 0 && vp.height > 0) {
            setDefaultAspectRatio(vp.height / vp.width);
          }
        } catch {
          // Keep default A4 ratio
        }
        if (cancelled) {
          void task.destroy();
          return false;
        }
        activeTask = task;
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setIsLoading(false);
        return true;
      };

      let candidateUrl = safeDirectUrl;

      for (let attempt = 0; attempt < MAX_AUTO_ATTEMPTS; attempt += 1) {
        if (cancelled) return;

        if (attempt > 0) {
          setLoadingStage('loading');
          const alive = await waitIfNotCancelled(RETRY_DELAYS_MS[attempt] ?? 800);
          if (!alive) return;
        }

        // Wait for Signed URL / in-memory pdfmem:// bytes before ever invoking PDF.js canvas loader
        if (!candidateUrl && onRetryUrlRef.current) {
          try {
            const resolved = sanitizePdfViewUrl(await onRetryUrlRef.current());
            if (cancelled) return;
            if (resolved) {
              candidateUrl = resolved;
              setResolvedDownloadUrl(resolved);
            }
          } catch {
            if (cancelled) return;
          }
        }

        if (!candidateUrl) {
          continue;
        }

        // Sync activeUrl when detected as an image so ProtectedCanvasImage / <img> can mount directly
        const candidateMem = getPdfMemoryEntry(candidateUrl);
        if (
          candidateMem?.isImage ||
          IMAGE_EXT_REGEX.test(candidateUrl) ||
          IMAGE_EXT_REGEX.test(fileName || '') ||
          IMAGE_EXT_REGEX.test(title || '')
        ) {
          if (!cancelled) {
            setResolvedDownloadUrl(candidateUrl);
            setActiveUrl(candidateUrl);
          }
          return;
        }

        // Skip PDF.js canvas loader for non-PDF, non-image files (e.g., Word, Excel, PPT, ZIP)
        if (
          /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
            candidateUrl
          ) ||
          /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
            fileName || ''
          ) ||
          /\.(docx?|xlsx?|pptx?|csv|txt|rtf|odt|ods|odp|zip|rar|7z|mp3|wav|mp4|mov|webm)(\?|$)/i.test(
            title || ''
          )
        ) {
          if (!cancelled) {
            setResolvedDownloadUrl(candidateUrl);
            setIsLoading(false);
          }
          return;
        }

        try {
          const opened = await openFromUrl(candidateUrl);
          if (opened || cancelled) {
            return;
          }
        } catch {
          if (cancelled) return;
          // Clear stale URL so the next silent background retry fetches a fresh session-backed URL
          if (onRetryUrlRef.current) {
            candidateUrl = '';
          }
        }
      }

      if (!cancelled) {
        setIsLoading(false);
        setLoadError(
          isImageFile
            ? 'Unable to load image. Please try again or contact Admin.'
            : 'Unable to open PDF. Please try again or contact Admin.'
        );
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      try {
        if (loadedDoc) void loadedDoc.cleanup();
      } catch {
        // Ignore cleanup errors
      }
      try {
        if (activeTask) void activeTask.destroy();
      } catch {
        // Ignore destroy errors
      }
    };
  }, [safeDirectUrl, isImageFile, detectedImageUrl, fileName, title, retryNonce]);

  const handleRetry = useCallback(async () => {
    if (retrying) return;
    setRetrying(true);
    setLoadError(null);
    setIsLoading(true);
    try {
      if (onRetryUrlRef.current) {
        const freshUrl = await onRetryUrlRef.current();
        if (freshUrl) {
          setActiveUrl(freshUrl);
        }
      }
    } catch {
      // Fall through to retry current URL
    } finally {
      setRetrying(false);
      setRetryNonce((prev) => prev + 1);
    }
  }, [retrying]);

  const registerPageNode = useCallback(
    (pageNumber: number, node: HTMLDivElement | null) => {
      if (node) {
        pageNodeMapRef.current.set(pageNumber, node);
      } else {
        pageNodeMapRef.current.delete(pageNumber);
      }
    },
    []
  );

  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleScrollTrackPage = useCallback(() => {
    if (numPages <= 1 || scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container) return;

      const containerTop = container.getBoundingClientRect().top;
      const targetOffset = containerTop + container.clientHeight * 0.3;

      let closestPage = currentPage;
      let smallestDist = Number.POSITIVE_INFINITY;

      pageNodeMapRef.current.forEach((node, pageNum) => {
        const rect = node.getBoundingClientRect();
        const dist = Math.abs(rect.top - targetOffset);
        if (dist < smallestDist) {
          smallestDist = dist;
          closestPage = pageNum;
        }
      });

      if (closestPage !== currentPage) {
        setCurrentPage(closestPage);
      }
    });
  }, [currentPage, numPages]);

  const jumpToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(numPages, targetPage));
      setCurrentPage(clamped);
      const node = pageNodeMapRef.current.get(clamped);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [numPages]
  );

  const handleAdminDownload = useCallback(async () => {
    if (!isAdmin || downloading) return;
    if (onDownload) {
      setDownloading(true);
      try {
        await onDownload();
      } finally {
        setDownloading(false);
      }
      return;
    }
    const targetUrl = sanitizePdfViewUrl(resolvedDownloadUrl) || safeDirectUrl;
    if (!targetUrl) return;
    setDownloading(true);
    try {
      const mem = getPdfMemoryEntry(targetUrl);
      if (mem?.bytes) {
        const copy = new Uint8Array(mem.bytes.byteLength);
        copy.set(mem.bytes);
        const blob = new Blob([copy], { type: mem.mimeType || 'application/pdf' });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        const baseName = stripPdfExtension(safeTitle) || 'document';
        link.download = isImageFile || mem.isImage ? baseName : `${baseName}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return;
      }
      const response = await fetch(targetUrl);
      if (response.ok) {
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        const baseName = stripPdfExtension(safeTitle) || 'document';
        link.download = isImageFile ? baseName : `${baseName}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      }
    } finally {
      setDownloading(false);
    }
  }, [isAdmin, onDownload, resolvedDownloadUrl, safeDirectUrl, downloading, safeTitle, isImageFile]);

  const targetPageWidth = Math.round(containerWidth * zoomFactor);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={safeTitle}
      onContextMenu={(e) => {
        if (!isAdmin) {
          e.preventDefault();
          triggerProtectedNotice();
        }
      }}
      onDragStart={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/70 select-none ${
        isFullscreen ? 'p-0' : 'p-1.5 sm:p-4'
      } ${!isAdmin ? 'student-secure-print-hide student-pdf-protected' : ''}`}
    >
      {protectedNotice && !isAdmin && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-[60] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0F172A]/95 text-white border border-white/20 shadow-xl text-[12.5px] font-bold tracking-wide"
        >
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>This action is not allowed.</span>
        </div>
      )}
      <div
        ref={modalBoxRef}
        className={`relative bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl flex flex-col overflow-hidden ${
          isFullscreen
            ? 'w-screen h-screen rounded-none max-w-none'
            : 'w-[96vw] max-w-6xl h-[93vh] sm:h-[95vh] rounded-2xl'
        }`}
      >
        {/* Clean Responsive Toolbar: Title + Page Nav + Zoom + Full Screen + Admin Download + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[#E2E8F0] dark:border-[#232D61] shrink-0">
          <div className="min-w-0 flex items-center gap-2 pr-1 max-w-full sm:max-w-[36%]">
            <div className="text-[13.5px] sm:text-[14px] font-bold text-[#0F172A] dark:text-white truncate">
              {safeTitle}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {!isImageFile && numPages > 0 && (
              <>
                {/* Page Navigation */}
                <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B]">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => jumpToPage(currentPage - 1)}
                    aria-label="Previous page"
                    className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200 px-1 whitespace-nowrap tabular-nums">
                    <span className="hidden sm:inline">Page </span>
                    {currentPage} / {numPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= numPages}
                    onClick={() => jumpToPage(currentPage + 1)}
                    aria-label="Next page"
                    className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Zoom Controls (Available on both mobile & desktop) */}
                <div className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B]">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomFactor((prev) =>
                        Math.max(0.7, Number((prev - 0.15).toFixed(2)))
                      )
                    }
                    aria-label="Zoom out"
                    className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200 min-w-[34px] text-center tabular-nums">
                    {Math.round(zoomFactor * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomFactor((prev) =>
                        Math.min(1.8, Number((prev + 0.15).toFixed(2)))
                      )
                    }
                    aria-label="Zoom in"
                    className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            {/* Full Screen Toggle */}
            <EditableButtonControl
              buttonId={isFullscreen ? 'pdf_viewer__exit_full' : 'pdf_viewer__full_screen'}
              section="PDF Viewer"
              defaultLabel={isFullscreen ? 'Exit Full' : 'Full Screen'}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={label}
                  title={label}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {isAdmin && !hideDownload && (onDownload || resolvedDownloadUrl || safeDirectUrl) && (
              <EditableButtonControl
                buttonId="pdf_viewer__download"
                section="PDF Viewer"
                defaultLabel="Download"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => void handleAdminDownload()}
                    disabled={downloading}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {downloading ? 'Saving...' : label}
                    </span>
                  </button>
                )}
              </EditableButtonControl>
            )}

            <EditableButtonControl
              buttonId="pdf_viewer__close"
              section="PDF Viewer"
              defaultLabel="Close"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close file viewer"
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>

        {/* Scrollable Canvas / Image Body */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScrollTrackPage}
          onContextMenu={(e) => {
            if (!isAdmin) {
              e.preventDefault();
              triggerProtectedNotice();
            }
          }}
          className={`relative w-full flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain touch-scroll-smooth bg-slate-100 dark:bg-[#0B102B] ${
            !isAdmin ? 'student-pdf-protected' : ''
          }`}
        >
          {isPrintingBlank && !isAdmin ? (
            <div className="w-full h-full bg-white" />
          ) : (
            <>
              {isLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-start overflow-hidden bg-slate-100 dark:bg-[#0B102B] p-4 sm:p-6 gap-4">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#283470] px-3.5 py-1.5 shadow-sm text-[12.5px] font-semibold text-[#0F172A] dark:text-white">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C3AED]" />
                    <span>
                      {isImageFile
                        ? 'Loading Image...'
                        : loadingStage === 'opening'
                        ? 'Opening PDF...'
                        : 'Loading PDF...'}
                    </span>
                  </div>
                  <div className="w-full max-w-[790px] rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-sm p-6 sm:p-10 space-y-5 animate-pulse">
                    <div className="space-y-2.5">
                      <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-[#1E295A]" />
                      <div className="h-3 w-1/3 rounded bg-slate-200/80 dark:bg-[#1A2452]" />
                    </div>
                    <div className="h-px w-full bg-slate-200/80 dark:bg-[#232D61]" />
                    <div className="space-y-2.5">
                      <div className="h-3 w-full rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-11/12 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-4/5 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-full rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-5/6 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                    </div>
                    <div className="h-36 sm:h-48 w-full rounded-lg bg-slate-200/70 dark:bg-[#18224C]" />
                    <div className="space-y-2.5">
                      <div className="h-3 w-full rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-10/12 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-3/4 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                    </div>
                  </div>
                </div>
              )}

              {loadError ? (
                <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center gap-3 p-6 text-center text-[13.5px] font-medium text-[#64748B] dark:text-slate-300">
                  <AlertTriangle className="w-7 h-7 text-amber-500" />
                  <span>{loadError}</span>
                  <EditableButtonControl
                    buttonId="pdf_viewer__retry"
                    section="PDF Viewer"
                    defaultLabel="Retry"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={retrying}
                        onClick={() => void handleRetry()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        <RotateCcw
                          className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`}
                        />
                        <span>{retrying ? 'Retrying...' : label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              ) : isNonPreviewableFile ? (
                <div className="w-full h-full min-h-[380px] flex flex-col items-center justify-center gap-3 p-6 text-center text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                  <div className="text-[15px] font-bold">{safeTitle}</div>
                  <p className="text-[12.5px] text-[#64748B] dark:text-slate-300 max-w-sm">
                    This file format cannot be previewed directly inside the browser viewer. Download it to open on your device.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetUrl = sanitizePdfViewUrl(resolvedDownloadUrl) || safeDirectUrl;
                      if (!targetUrl && !onDownload) return;
                      if (isAdmin && onDownload) {
                        await onDownload();
                        return;
                      }
                      if (!targetUrl) return;
                      const mem = getPdfMemoryEntry(targetUrl);
                      if (mem?.bytes) {
                        const copy = new Uint8Array(mem.bytes.byteLength);
                        copy.set(mem.bytes);
                        const blob = new Blob([copy], {
                          type: mem.mimeType || 'application/octet-stream',
                        });
                        const objUrl = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = objUrl;
                        link.download = fileName || safeTitle || 'file';
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
                        return;
                      }
                      try {
                        const response = await fetch(targetUrl);
                        if (response.ok) {
                          const blob = await response.blob();
                          const objUrl = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = objUrl;
                          link.download = fileName || safeTitle || 'file';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
                          return;
                        }
                      } catch {
                        // Fall through
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    <span>Download File</span>
                  </button>
                </div>
              ) : isImageFile && imageSrcUrl ? (
                <div
                  onContextMenu={(e) => {
                    if (!isAdmin) {
                      e.preventDefault();
                      triggerProtectedNotice();
                    }
                  }}
                  onDragStart={(e) => {
                    if (!isAdmin) e.preventDefault();
                  }}
                  className={`relative w-full min-h-full flex items-center justify-center p-2 sm:p-4 ${
                    !isAdmin ? 'student-pdf-protected' : ''
                  }`}
                >
                  {isAdmin ? (
                    resolvedAdminImgSrc ? (
                      <img
                        ref={adminImgRef}
                        src={resolvedAdminImgSrc}
                        alt={safeTitle}
                        decoding="async"
                        draggable={false}
                        onLoad={() => {
                          loadedImageSrcRef.current = resolvedAdminImgSrc;
                          setIsLoading(false);
                        }}
                        onError={() => {
                          setIsLoading(false);
                          setLoadError(
                            'Unable to load image. Please try again or contact Admin.'
                          );
                        }}
                        className={`w-auto h-auto max-w-full object-contain rounded-lg shadow-md select-none ${
                          isFullscreen ? 'max-h-[92vh]' : 'max-h-[82vh]'
                        }`}
                      />
                    ) : null
                  ) : (
                    <ProtectedCanvasImage
                      sourceUrl={imageSrcUrl}
                      alt={safeTitle}
                      className={isFullscreen ? 'max-h-[92vh]' : 'max-h-[82vh]'}
                      onLoaded={() => {
                        loadedImageSrcRef.current = imageSrcUrl;
                        setIsLoading(false);
                      }}
                      onError={() => {
                        setIsLoading(false);
                        setLoadError(
                          'Unable to load image. Please try again or contact Admin.'
                        );
                      }}
                      onProtectedAttempt={triggerProtectedNotice}
                    />
                  )}
                </div>
              ) : pdfDoc && numPages > 0 ? (
                <div className="py-4 px-2 sm:px-4 space-y-4">
                  {Array.from({ length: numPages }, (_, idx) => (
                    <PdfCanvasPage
                      key={idx + 1}
                      pdfDoc={pdfDoc}
                      pageNumber={idx + 1}
                      targetWidth={targetPageWidth}
                      defaultAspectRatio={defaultAspectRatio}
                      scrollRoot={scrollContainerRef.current}
                      isAdmin={isAdmin}
                      onProtectedAttempt={triggerProtectedNotice}
                      onRegisterNode={registerPageNode}
                    />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
        {!isAdmin && !isLoading && !loadError && !isPrintingBlank && (
          <SecurityWatermark isAdmin={isAdmin} tone="light" />
        )}
      </div>
    </div>
  );
}
