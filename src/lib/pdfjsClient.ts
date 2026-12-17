import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfLegacyWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getPdfMemoryEntry } from './pdfUtils';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfLegacyWorkerUrl;
}

export type { PDFDocumentProxy };

const PDFJS_ASSET_OPTIONS = {
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  wasmUrl: '/pdfjs/wasm/',
  useSystemFonts: true,
};

let mainThreadWorkerLoaded = false;

async function ensureMainThreadWorkerFallback(): Promise<void> {
  if (mainThreadWorkerLoaded) return;
  try {
    const workerMod = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
    const g = globalThis as typeof globalThis & { pdfjsWorker?: unknown };
    if (!g.pdfjsWorker && workerMod) {
      g.pdfjsWorker = workerMod;
    }
    mainThreadWorkerLoaded = Boolean(g.pdfjsWorker);
  } catch {
    // Ignore if already configured or unavailable
  }
}

function isMobileOrSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|CriOS|FxiOS/i.test(ua);
  return isIOS || isAndroid || isSafari;
}

export function detectBinaryFileKind(
  bytes: Uint8Array
): 'pdf' | 'image' | 'error-text' | 'unknown' {
  if (bytes.byteLength === 0) return 'unknown';

  const headLen = Math.min(bytes.byteLength, 1024);
  const headText = new TextDecoder('latin1').decode(bytes.subarray(0, headLen));
  if (headText.includes('%PDF-')) {
    return 'pdf';
  }

  // Detect PNG, JPEG, GIF, WEBP, BMP magic signatures
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image';
  }
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image';
  }
  if (headText.startsWith('GIF87a') || headText.startsWith('GIF89a') || headText.startsWith('BM')) {
    return 'image';
  }
  if (
    bytes.byteLength >= 12 &&
    headText.slice(0, 4) === 'RIFF' &&
    headText.slice(8, 12) === 'WEBP'
  ) {
    return 'image';
  }

  const trimmed = headText.trimStart().toLowerCase();
  if (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('{"error"') ||
    trimmed.startsWith('{"statuscode"') ||
    trimmed.startsWith('{"message"')
  ) {
    return 'error-text';
  }

  return 'unknown';
}

export interface LoadedPdfHandle {
  doc: PDFDocumentProxy;
  task: { destroy: () => Promise<void> };
  detectedKind: 'pdf' | 'image';
  imageUrl?: string;
  memoryBytes?: Uint8Array;
  memoryMimeType?: string;
}

/**
 * Loads a PDF across Chrome, Safari, iOS, Android WebView, and desktop browsers:
 * 1. Uses pdfjs-dist legacy build (safe on older Safari/Android engines).
 * 2. Disables HTTP Range/Streaming on network URLs to prevent 206/CORS failures on mobile proxies.
 * 3. Falls back to ArrayBuffer fetch -> genuine main-thread WorkerMessageHandler -> non-WASM mode.
 */
export async function loadPdfDocumentCrossBrowser(params: {
  url: string;
  isCancelled?: () => boolean;
  minimal?: boolean;
}): Promise<LoadedPdfHandle> {
  const { url, isCancelled, minimal = false } = params;
  const disableWorkerRendering = isMobileOrSafariBrowser();

  const tryOpenTask = async (
    initParams: Parameters<typeof pdfjsLib.getDocument>[0]
  ): Promise<{ doc: PDFDocumentProxy; task: { destroy: () => Promise<void> } }> => {
    const task = pdfjsLib.getDocument(initParams);
    try {
      const doc = await task.promise;
      if (isCancelled?.()) {
        await task.destroy().catch(() => undefined);
        throw new Error('Cancelled');
      }
      return { doc, task };
    } catch (err) {
      await task.destroy().catch(() => undefined);
      throw err;
    }
  };

  // Attempt 0: Opaque in-memory pdfmem:// bytes (zero network or persistent blob URL exposure)
  if (url.startsWith('pdfmem://')) {
    const mem = getPdfMemoryEntry(url);
    if (!mem || mem.bytes.byteLength === 0) {
      throw new Error('Memory PDF entry unavailable');
    }
    const kind = detectBinaryFileKind(mem.bytes);
    if (kind === 'error-text') {
      throw new Error('Received error payload instead of PDF binary');
    }
    if (kind === 'image' || mem.isImage) {
      return {
        doc: null as unknown as PDFDocumentProxy,
        task: { destroy: async () => undefined },
        detectedKind: 'image',
        memoryBytes: mem.bytes,
        memoryMimeType: mem.mimeType,
      };
    }

    const copyPdfBytes = () => new Uint8Array(mem.bytes);

    try {
      const { doc, task } = await tryOpenTask({
        data: copyPdfBytes(),
        ...PDFJS_ASSET_OPTIONS,
        disableWorkerRendering,
        disableAutoFetch: minimal,
      });
      return { doc, task, detectedKind: 'pdf' };
    } catch {
      if (isCancelled?.()) throw new Error('Cancelled');
    }

    await ensureMainThreadWorkerFallback();
    try {
      const { doc, task } = await tryOpenTask({
        data: copyPdfBytes(),
        ...PDFJS_ASSET_OPTIONS,
        disableWorkerRendering: true,
        disableAutoFetch: minimal,
      });
      return { doc, task, detectedKind: 'pdf' };
    } catch {
      if (isCancelled?.()) throw new Error('Cancelled');
    }

    const { doc, task } = await tryOpenTask({
      data: copyPdfBytes(),
      ...PDFJS_ASSET_OPTIONS,
      useWasm: false,
      disableFontFace: true,
      disableWorkerRendering: true,
      disableAutoFetch: minimal,
    });
    return { doc, task, detectedKind: 'pdf' };
  }

  // Attempt 1: Load from URL (works best for blob: URLs without duplicating huge buffers in JS heap)
  if (!url.startsWith('blob:')) {
    // Non-blob HTTP(S) URL: disable Range & Stream to avoid CORS/206 partial failures on mobile Safari/Chrome
    try {
      const { doc, task } = await tryOpenTask({
        url,
        ...PDFJS_ASSET_OPTIONS,
        disableRange: true,
        disableStream: true,
        disableAutoFetch: minimal,
        disableWorkerRendering,
      });
      return { doc, task, detectedKind: 'pdf' };
    } catch {
      if (isCancelled?.()) throw new Error('Cancelled');
    }
  } else {
    try {
      const { doc, task } = await tryOpenTask({
        url,
        ...PDFJS_ASSET_OPTIONS,
        disableRange: true,
        disableStream: true,
        disableAutoFetch: minimal,
        disableWorkerRendering,
      });
      return { doc, task, detectedKind: 'pdf' };
    } catch {
      if (isCancelled?.()) throw new Error('Cancelled');
    }
  }

  // Attempt 2: Fetch full binary ArrayBuffer and inspect magic header
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  if (isCancelled?.()) throw new Error('Cancelled');

  const bytes = new Uint8Array(buffer);
  const kind = detectBinaryFileKind(bytes);
  if (kind === 'image') {
    const imageBlob = new Blob([buffer]);
    const imageUrl = URL.createObjectURL(imageBlob);
    return {
      doc: null as unknown as PDFDocumentProxy,
      task: { destroy: async () => undefined },
      detectedKind: 'image',
      imageUrl,
    };
  }
  if (kind === 'error-text') {
    throw new Error('Received error payload instead of PDF binary');
  }

  // Sub-attempt 2a: ArrayBuffer with standard worker (disableWorkerRendering for iOS/Android safety)
  try {
    const { doc, task } = await tryOpenTask({
      data: buffer.slice(0),
      ...PDFJS_ASSET_OPTIONS,
      disableWorkerRendering,
      disableAutoFetch: minimal,
    });
    return { doc, task, detectedKind: 'pdf' };
  } catch {
    if (isCancelled?.()) throw new Error('Cancelled');
  }

  // Sub-attempt 2b: Real main-thread WorkerMessageHandler fallback (replaces deprecated disableWorker: true in pdfjs-dist v6)
  await ensureMainThreadWorkerFallback();
  try {
    const { doc, task } = await tryOpenTask({
      data: buffer.slice(0),
      ...PDFJS_ASSET_OPTIONS,
      disableWorkerRendering: true,
      disableAutoFetch: minimal,
    });
    return { doc, task, detectedKind: 'pdf' };
  } catch {
    if (isCancelled?.()) throw new Error('Cancelled');
  }

  // Sub-attempt 2c: Non-WASM + system/primitive font fallback for restricted WebViews
  const { doc, task } = await tryOpenTask({
    data: buffer,
    ...PDFJS_ASSET_OPTIONS,
    useWasm: false,
    disableFontFace: true,
    disableWorkerRendering: true,
    disableAutoFetch: minimal,
  });
  return { doc, task, detectedKind: 'pdf' };
}
