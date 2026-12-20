import { type SupabaseClient } from '@supabase/supabase-js';
import { isCurrentSessionAdmin } from './blockedStudents';

export interface PdfValidationResult {
  valid: boolean;
  error?: string;
}

const MAX_PDF_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB

/**
 * Validates that an uploaded file is a genuine, non-empty PDF document
 * by checking extension/MIME type, size bounds, and %PDF- magic header bytes.
 */
export async function validatePdfFile(file: File | null | undefined): Promise<PdfValidationResult> {
  if (!file) {
    return { valid: false, error: 'Please select a valid PDF file.' };
  }

  const lowerName = (file.name || '').toLowerCase();
  const isPdfType =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    lowerName.endsWith('.pdf');

  if (!isPdfType) {
    return {
      valid: false,
      error: 'Only PDF files (.pdf) are allowed here. Please select a valid PDF file.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected PDF file is empty or corrupted. Please choose another PDF.',
    };
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      error: 'PDF file is too large (maximum 150 MB).',
    };
  }

  try {
    const headerSlice = await file.slice(0, 1024).arrayBuffer();
    const bytes = new Uint8Array(headerSlice);
    const headerText = new TextDecoder('latin1').decode(bytes);
    if (!headerText.includes('%PDF-')) {
      return {
        valid: false,
        error: 'The selected file appears corrupted or invalid (missing PDF header). Please upload a valid PDF.',
      };
    }
  } catch {
    return {
      valid: false,
      error: 'Unable to read the selected PDF file. Please try again.',
    };
  }

  return { valid: true };
}

/**
 * Sanitizes URLs allowed into the in-app PDF viewer (supports HTTPS/HTTP, blob:, and opaque in-memory pdfmem: tokens).
 */
export function sanitizePdfViewUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:') || /^pdfmem:\/\/[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

interface PdfMemoryEntry {
  bytes: Uint8Array;
  mimeType: string;
  isImage: boolean;
  cacheKey?: string;
}

const pdfMemoryStore = new Map<string, PdfMemoryEntry>();
const MAX_PDF_MEMORY_ENTRIES = 24;
let pdfMemoryCounter = 0;

function registerPdfMemoryBytes(
  bytes: Uint8Array,
  mimeType: string,
  isImage: boolean,
  cacheKey?: string
): string {
  if (cacheKey) {
    for (const [token, entry] of pdfMemoryStore.entries()) {
      if (entry.cacheKey === cacheKey) {
        pdfMemoryStore.delete(token);
      }
    }
  }
  while (pdfMemoryStore.size >= MAX_PDF_MEMORY_ENTRIES) {
    const oldest = pdfMemoryStore.keys().next().value;
    if (!oldest) break;
    pdfMemoryStore.delete(oldest);
  }
  pdfMemoryCounter += 1;
  const token = `pdfmem://doc_${Date.now().toString(36)}_${pdfMemoryCounter}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  pdfMemoryStore.set(token, {
    bytes,
    mimeType: mimeType || (isImage ? 'image/png' : 'application/pdf'),
    isImage,
    cacheKey,
  });
  return token;
}

export function getPdfMemoryEntry(
  rawUrl: string | null | undefined
): { bytes: Uint8Array; mimeType: string; isImage: boolean } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const entry = pdfMemoryStore.get(rawUrl.trim());
  if (!entry) return null;
  return {
    bytes: entry.bytes,
    mimeType: entry.mimeType,
    isImage: entry.isImage,
  };
}

interface CachedResolvedUrl {
  url: string;
  bucket?: string;
  isImage?: boolean;
  isBlob: boolean;
  viewOnly?: boolean;
  expiresAt: number;
}

const resolvedUrlCache = new Map<string, CachedResolvedUrl>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;
let streamProxyUnavailable = false;

interface ResolvedPdfViewResult {
  url: string | null;
  bucket?: string;
  isImage?: boolean;
  error?: string;
}

const inFlightResolveRequests = new Map<string, Promise<ResolvedPdfViewResult>>();

function setUrlCacheEntry(key: string, entry: CachedResolvedUrl): void {
  if (resolvedUrlCache.size >= MAX_CACHE_ENTRIES && !resolvedUrlCache.has(key)) {
    const oldestKey = resolvedUrlCache.keys().next().value;
    if (oldestKey) {
      const evicted = resolvedUrlCache.get(oldestKey);
      if (evicted?.url?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(evicted.url);
        } catch {
          // Ignore
        }
      } else if (evicted?.url?.startsWith('pdfmem://')) {
        pdfMemoryStore.delete(evicted.url);
      }
      resolvedUrlCache.delete(oldestKey);
    }
  }
  resolvedUrlCache.set(key, entry);
}

export function clearCachedPdfUrl(filePath?: string): void {
  if (!filePath) {
    for (const entry of resolvedUrlCache.values()) {
      if (entry.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // Ignore
        }
      }
    }
    resolvedUrlCache.clear();
    pdfMemoryStore.clear();
    inFlightResolveRequests.clear();
    return;
  }
  const norm = filePath.trim().replace(/^\/+/, '');
  for (const [key, entry] of resolvedUrlCache.entries()) {
    if (key.endsWith(`::${filePath}`) || (norm && key.endsWith(`::${norm}`))) {
      if (entry.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // Ignore
        }
      } else if (entry.url.startsWith('pdfmem://')) {
        pdfMemoryStore.delete(entry.url);
      }
      resolvedUrlCache.delete(key);
    }
  }
}

let inFlightSessionRefresh: Promise<boolean> | null = null;

async function ensureFreshSessionForStorage(client: SupabaseClient): Promise<boolean> {
  if (inFlightSessionRefresh) {
    return inFlightSessionRefresh;
  }

  inFlightSessionRefresh = (async () => {
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const { data, error } = await client.auth.getSession();
        const session = data?.session;
        const expMs = session?.expires_at ? session.expires_at * 1000 : 0;
        const isExpiringSoon = expMs > 0 && expMs - Date.now() < 120_000;

        if (!error && session?.access_token && !isExpiringSoon) {
          return true;
        }

        const refreshed = await client.auth.refreshSession().catch(() => null);
        if (refreshed?.data?.session?.access_token && !refreshed.error) {
          return true;
        }

        if (attempt === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 250));
        }
      }
      const finalCheck = await client.auth.getSession().catch(() => null);
      return Boolean(finalCheck?.data?.session?.access_token);
    } catch {
      return false;
    } finally {
      inFlightSessionRefresh = null;
    }
  })();

  return inFlightSessionRefresh;
}

function isImagePath(pathOrName: string): boolean {
  return /\.(png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)(\?|$)/i.test((pathOrName || '').trim());
}

export function detectImageMimeFromBytes(
  bytes: Uint8Array,
  pathHint?: string
): string | null {
  if (bytes.byteLength >= 4) {
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return 'image/png';
    }
  }
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  const headLen = Math.min(bytes.byteLength, 1024);
  const headText = new TextDecoder('latin1').decode(bytes.subarray(0, headLen));
  if (headText.startsWith('GIF87a') || headText.startsWith('GIF89a')) {
    return 'image/gif';
  }
  if (
    bytes.byteLength >= 12 &&
    headText.slice(0, 4) === 'RIFF' &&
    headText.slice(8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (headText.startsWith('BM')) {
    return 'image/bmp';
  }
  if (
    bytes.byteLength >= 12 &&
    headText.slice(4, 8) === 'ftyp' &&
    /avif|avis/i.test(headText.slice(8, 16))
  ) {
    return 'image/avif';
  }
  const trimmedLower = headText.trimStart().toLowerCase();
  if (
    trimmedLower.startsWith('<svg') ||
    (trimmedLower.startsWith('<?xml') && trimmedLower.includes('<svg'))
  ) {
    return 'image/svg+xml';
  }

  if (pathHint) {
    const extMatch = pathHint.trim().toLowerCase().match(/\.(png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)(\?|$)/);
    if (extMatch) {
      const ext = extMatch[1];
      if (ext === 'png') return 'image/png';
      if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return 'image/jpeg';
      if (ext === 'gif') return 'image/gif';
      if (ext === 'webp') return 'image/webp';
      if (ext === 'bmp') return 'image/bmp';
      if (ext === 'svg') return 'image/svg+xml';
      if (ext === 'avif') return 'image/avif';
      if (ext === 'ico') return 'image/x-icon';
    }
  }
  return null;
}

function isPdfPath(pathOrName: string): boolean {
  return /\.pdf(\?|$)/i.test((pathOrName || '').trim());
}

async function classifyBlob(
  blob: Blob,
  pathHint: string
): Promise<{ valid: boolean; normalizedBlob: Blob; isImage: boolean }> {
  if (!blob || blob.size <= 0) {
    return { valid: false, normalizedBlob: blob, isImage: false };
  }

  try {
    const slice = await blob.slice(0, 1024).arrayBuffer();
    const bytes = new Uint8Array(slice);
    const headText = new TextDecoder('latin1').decode(bytes);
    const trimmed = headText.trimStart().toLowerCase();

    // Reject HTML/JSON API error responses masquerading as blobs
    if (
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('{"error"') ||
      trimmed.startsWith('{"statuscode"') ||
      trimmed.startsWith('{"message"')
    ) {
      return { valid: false, normalizedBlob: blob, isImage: false };
    }

    if (headText.includes('%PDF-')) {
      const normalizedBlob =
        blob.type === 'application/pdf'
          ? blob
          : new Blob([blob], { type: 'application/pdf' });
      return { valid: true, normalizedBlob, isImage: false };
    }

    const detectedImgMime = detectImageMimeFromBytes(bytes, pathHint);
    if (detectedImgMime || blob.type.startsWith('image/')) {
      const targetMime =
        detectedImgMime || (blob.type.startsWith('image/') ? blob.type : 'image/png');
      const normalizedBlob =
        blob.type === targetMime ? blob : new Blob([blob], { type: targetMime });
      return { valid: true, normalizedBlob, isImage: true };
    }

    // If explicitly a .pdf without %PDF- in first 1024 bytes, reject as corrupted/invalid
    if (isPdfPath(pathHint)) {
      return { valid: false, normalizedBlob: blob, isImage: false };
    }

    return {
      valid: true,
      normalizedBlob: blob,
      isImage: isImagePath(pathHint),
    };
  } catch {
    return {
      valid: !isPdfPath(pathHint),
      normalizedBlob: blob,
      isImage: isImagePath(pathHint),
    };
  }
}

async function probeUrlAccessible(url: string, expectPdf: boolean): Promise<boolean> {
  try {
    // Use GET with small byte range rather than HEAD so CORS/CDN/Safari proxies match real fetch behavior
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-1023' },
    });
    if (!resp.ok && resp.status !== 206) {
      return false;
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      contentType.includes('application/json')
    ) {
      return false;
    }

    const buf = await resp.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.byteLength === 0) return false;

    const headText = new TextDecoder('latin1').decode(
      bytes.subarray(0, Math.min(bytes.byteLength, 1024))
    );
    const trimmed = headText.trimStart().toLowerCase();
    if (
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('{"error"') ||
      trimmed.startsWith('{"statuscode"')
    ) {
      return false;
    }

    if (expectPdf && bytes.byteLength >= 5 && !headText.includes('%PDF-')) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function parseSupabaseStorageInput(
  rawInput: string,
  candidateBuckets: string[]
): {
  directExternalUrl?: string;
  bucketHints: string[];
  pathVariants: string[];
} {
  const trimmed = (rawInput || '').trim();
  const bucketHints: string[] = [];
  const pathVariants: string[] = [];

  const addPathVariant = (candidate: string) => {
    const clean = candidate.trim().replace(/^\/+/, '');
    if (!clean) return;
    if (!pathVariants.includes(clean)) {
      pathVariants.push(clean);
    }
    try {
      const decoded = decodeURIComponent(clean).replace(/^\/+/, '');
      if (decoded && !pathVariants.includes(decoded)) {
        // Put decoded form ahead of percent-encoded form so Supabase SDK won't double-encode %20
        pathVariants.unshift(decoded);
      }
    } catch {
      // Ignore malformed URI sequences
    }
  };

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const match = parsed.pathname.match(
        /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/
      );
      if (match) {
        const urlBucket = decodeURIComponent(match[1]);
        const urlPath = match[2];
        if (urlBucket) bucketHints.push(urlBucket);
        addPathVariant(urlPath);
        return {
          directExternalUrl: parsed.toString(),
          bucketHints,
          pathVariants,
        };
      }
      return {
        directExternalUrl: parsed.toString(),
        bucketHints: [],
        pathVariants: [],
      };
    } catch {
      // Fall through to path parsing
    }
  }

  let clean = trimmed.replace(/^\/+/, '');
  addPathVariant(clean);

  // Strip accidental bucket-name prefix if stored as "fyfc-files/evs-project/doc.pdf"
  for (const b of candidateBuckets) {
    const bTrim = (b || '').trim();
    if (bTrim && clean.startsWith(`${bTrim}/`)) {
      if (!bucketHints.includes(bTrim)) {
        bucketHints.push(bTrim);
      }
      addPathVariant(clean.slice(bTrim.length + 1));
    }
  }

  // Strip accidental "public/" prefix
  if (clean.startsWith('public/')) {
    addPathVariant(clean.slice('public/'.length));
  }

  return { bucketHints, pathVariants };
}

/**
 * Reliably resolves a playable/readable URL for any file stored in Supabase Storage:
 * 1. Refreshes expired auth session if needed so long-idle student sessions never fail silently.
 * 2. Normalizes stored path variants (handles bucket prefixes, leading slashes, %20 encoding, full storage URLs).
 * 3. Uses authenticated `storage.download()` -> verified `blob:` URL (guaranteed across CORS/iOS/Android/Safari),
 *    or verified signed/public URL when not forcing blob mode.
 */
export async function resolveReliableStorageViewUrl(params: {
  client: SupabaseClient;
  filePath: string;
  candidateBuckets: string[];
  bypassCache?: boolean;
  preferBlob?: boolean;
  viewOnly?: boolean;
}): Promise<{
  url: string | null;
  bucket?: string;
  isImage?: boolean;
  error?: string;
}> {
  const {
    client,
    filePath,
    candidateBuckets,
    bypassCache = false,
    preferBlob = false,
    viewOnly,
  } = params;

  const isViewOnly =
    viewOnly !== undefined ? viewOnly : !(await isCurrentSessionAdmin());

  const trimmedInput = (filePath || '').trim();
  if (!trimmedInput) {
    return { url: null, error: 'Missing file path.' };
  }

  const baseBuckets = Array.from(
    new Set(candidateBuckets.map((b) => (b || '').trim()).filter(Boolean))
  );
  const parsed = parseSupabaseStorageInput(trimmedInput, baseBuckets);
  const buckets = Array.from(new Set([...parsed.bucketHints, ...baseBuckets]));
  const primaryPath = parsed.pathVariants[0] || trimmedInput.replace(/^\/+/, '');
  const cacheKey = `${isViewOnly ? 'vo' : 'adm'}::${buckets[0] || 'default'}::${primaryPath}`;

  if (!bypassCache && !preferBlob) {
    const cached = resolvedUrlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      if (!isViewOnly || (cached.url.startsWith('pdfmem://') && Boolean(getPdfMemoryEntry(cached.url)))) {
        return {
          url: cached.url,
          bucket: cached.bucket,
          isImage: cached.isImage,
        };
      }
    }
  }

  const requestDedupKey = `${cacheKey}::${bypassCache ? '1' : '0'}::${preferBlob ? '1' : '0'}`;
  const existingRequest = inFlightResolveRequests.get(requestDedupKey);
  if (existingRequest) {
    return existingRequest;
  }

  const runResolve = async (): Promise<ResolvedPdfViewResult> => {
    // If this is a non-Supabase external HTTPS URL, verify and return it (when not view-only storage object)
    if (!isViewOnly && parsed.directExternalUrl && parsed.pathVariants.length === 0) {
      const ok = await probeUrlAccessible(parsed.directExternalUrl, isPdfPath(trimmedInput));
      if (ok) {
        setUrlCacheEntry(cacheKey, {
          url: parsed.directExternalUrl,
          isImage: isImagePath(trimmedInput),
          isBlob: false,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return {
          url: parsed.directExternalUrl,
          isImage: isImagePath(trimmedInput),
        };
      }
    }

    await ensureFreshSessionForStorage(client);

    const tryStreamProxyMemory = async (): Promise<{
      url: string;
      bucket: string;
      isImage: boolean;
    } | null> => {
      if (streamProxyUnavailable) return null;
      try {
        const { data: sessionData } = await client.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return null;

        for (const bucket of buckets) {
          for (const pathVariant of parsed.pathVariants) {
            try {
              const controller =
                typeof AbortController !== 'undefined' ? new AbortController() : null;
              const timeoutId = controller
                ? setTimeout(() => controller.abort(), 2500)
                : null;
              let resp: Response;
              try {
                resp = await fetch('/api/classroom/stream-chunk', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({ bucket, path: pathVariant }),
                  signal: controller?.signal,
                });
              } finally {
                if (timeoutId !== null) clearTimeout(timeoutId);
              }
              const respContentType = (resp.headers.get('content-type') || '').toLowerCase();
              if (
                resp.status === 404 ||
                resp.status === 405 ||
                resp.status === 503 ||
                respContentType.includes('text/html')
              ) {
                streamProxyUnavailable = true;
                return null;
              }
              if (!resp.ok) continue;
              const blob = await resp.blob();
              if (!blob || blob.size <= 0) continue;
              const checked = await classifyBlob(blob, pathVariant);
              if (!checked.valid) continue;
              const arrBuf = await checked.normalizedBlob.arrayBuffer();
              const memToken = registerPdfMemoryBytes(
                new Uint8Array(arrBuf),
                checked.normalizedBlob.type || (checked.isImage ? 'image/png' : 'application/pdf'),
                checked.isImage,
                cacheKey
              );
              setUrlCacheEntry(cacheKey, {
                url: memToken,
                bucket,
                isImage: checked.isImage,
                isBlob: false,
                viewOnly: true,
                expiresAt: Date.now() + CACHE_TTL_MS,
              });
              return { url: memToken, bucket, isImage: checked.isImage };
            } catch {
              // Try next variant / fallback
            }
          }
        }
      } catch {
        // Fallback below
      }
      return null;
    };

    const tryAuthenticatedDownload = async (asMemoryToken: boolean): Promise<{
      url: string;
      bucket: string;
      isImage: boolean;
    } | null> => {
      for (const bucket of buckets) {
        for (const pathVariant of parsed.pathVariants) {
          try {
            const { data: blob, error: dlErr } = await client.storage
              .from(bucket)
              .download(pathVariant);
            if (!dlErr && blob && blob.size > 0) {
              const checked = await classifyBlob(blob, pathVariant);
              if (!checked.valid) continue;
              if (asMemoryToken) {
                const arrBuf = await checked.normalizedBlob.arrayBuffer();
                const memToken = registerPdfMemoryBytes(
                  new Uint8Array(arrBuf),
                  checked.normalizedBlob.type || (checked.isImage ? 'image/png' : 'application/pdf'),
                  checked.isImage,
                  cacheKey
                );
                setUrlCacheEntry(cacheKey, {
                  url: memToken,
                  bucket,
                  isImage: checked.isImage,
                  isBlob: false,
                  viewOnly: true,
                  expiresAt: Date.now() + CACHE_TTL_MS,
                });
                return { url: memToken, bucket, isImage: checked.isImage };
              }
              const objectUrl = URL.createObjectURL(checked.normalizedBlob);
              setUrlCacheEntry(cacheKey, {
                url: objectUrl,
                bucket,
                isImage: checked.isImage,
                isBlob: true,
                expiresAt: Date.now() + CACHE_TTL_MS,
              });
              return { url: objectUrl, bucket, isImage: checked.isImage };
            }
          } catch {
            // Try next pathVariant / bucket
          }
        }
      }
      return null;
    };

    const tryShortLivedSignedDownloadMemory = async (): Promise<{
      url: string;
      bucket: string;
      isImage: boolean;
    } | null> => {
      for (const bucket of buckets) {
        for (const pathVariant of parsed.pathVariants) {
          try {
            const { data: signedData } = await client.storage
              .from(bucket)
              .createSignedUrl(pathVariant, 90);
            if (!signedData?.signedUrl) continue;
            const resp = await fetch(signedData.signedUrl, { cache: 'no-store' });
            if (!resp.ok) continue;
            const blob = await resp.blob();
            if (!blob || blob.size <= 0) continue;
            const checked = await classifyBlob(blob, pathVariant);
            if (!checked.valid) continue;
            const arrBuf = await checked.normalizedBlob.arrayBuffer();
            const memToken = registerPdfMemoryBytes(
              new Uint8Array(arrBuf),
              checked.normalizedBlob.type || (checked.isImage ? 'image/png' : 'application/pdf'),
              checked.isImage,
              cacheKey
            );
            setUrlCacheEntry(cacheKey, {
              url: memToken,
              bucket,
              isImage: checked.isImage,
              isBlob: false,
              viewOnly: true,
              expiresAt: Date.now() + CACHE_TTL_MS,
            });
            return { url: memToken, bucket, isImage: checked.isImage };
          } catch {
            // Try next pathVariant / bucket
          }
        }
      }
      return null;
    };

    // STRICT VIEW-ONLY STUDENT PATH:
    // Never expose signed URLs, public URLs, or persistent blob URLs to students.
    // Always stream opaque bytes into in-memory pdfmem:// store for PDF.js / Canvas rendering only.
    if (isViewOnly) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (attempt > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 350));
          await ensureFreshSessionForStorage(client);
        }
        if (!preferBlob) {
          const streamed = await tryStreamProxyMemory();
          if (streamed) return streamed;
        }
        const memDownload = await tryAuthenticatedDownload(true);
        if (memDownload) return memDownload;
        if (preferBlob) {
          const streamed = await tryStreamProxyMemory();
          if (streamed) return streamed;
        }
        const shortSignedMem = await tryShortLivedSignedDownloadMemory();
        if (shortSignedMem) return shortSignedMem;
      }
      return {
        url: null,
        error: 'Unable to open PDF. Please try again or contact Admin.',
      };
    }

  // Admin path: preferBlob forces authenticated binary download first
  if (preferBlob) {
    const blobRes = await tryAuthenticatedDownload(false);
    if (blobRes) return blobRes;
  }

  if (!preferBlob) {
    const expectPdf = isPdfPath(primaryPath);
    for (const bucket of buckets) {
      for (const pathVariant of parsed.pathVariants) {
        try {
          const { data: signedData } = await client.storage
            .from(bucket)
            .createSignedUrl(pathVariant, 3600);
          if (signedData?.signedUrl) {
            const accessible = await probeUrlAccessible(signedData.signedUrl, expectPdf);
            if (accessible) {
              const isImg = isImagePath(pathVariant);
              setUrlCacheEntry(cacheKey, {
                url: signedData.signedUrl,
                bucket,
                isImage: isImg,
                isBlob: false,
                expiresAt: Date.now() + CACHE_TTL_MS,
              });
              return { url: signedData.signedUrl, bucket, isImage: isImg };
            }
          }
        } catch {
          // Continue to authenticated binary download
        }
      }
    }

    const blobRes = await tryAuthenticatedDownload(false);
    if (blobRes) return blobRes;
  }

  // Admin-only public URL fallback
  const expectPdf = isPdfPath(primaryPath);
  for (const bucket of buckets) {
    for (const pathVariant of parsed.pathVariants) {
      try {
        const { data: pubData } = client.storage.from(bucket).getPublicUrl(pathVariant);
        if (pubData?.publicUrl) {
          const accessible = await probeUrlAccessible(pubData.publicUrl, expectPdf);
          if (accessible) {
            const isImg = isImagePath(pathVariant);
            setUrlCacheEntry(cacheKey, {
              url: pubData.publicUrl,
              bucket,
              isImage: isImg,
              isBlob: false,
              expiresAt: Date.now() + CACHE_TTL_MS,
            });
            return { url: pubData.publicUrl, bucket, isImage: isImg };
          }
        }
      } catch {
        // Try next candidate
      }
    }
  }

  if (parsed.directExternalUrl) {
    const ok = await probeUrlAccessible(parsed.directExternalUrl, isPdfPath(trimmedInput));
    if (ok) {
      return {
        url: parsed.directExternalUrl,
        isImage: isImagePath(trimmedInput),
      };
    }
  }

    return {
      url: null,
      error: 'Unable to open PDF. Please try again or contact Admin.',
    };
  };

  const promise = runResolve().finally(() => {
    inFlightResolveRequests.delete(requestDedupKey);
  });
  inFlightResolveRequests.set(requestDedupKey, promise);
  return promise;
}
