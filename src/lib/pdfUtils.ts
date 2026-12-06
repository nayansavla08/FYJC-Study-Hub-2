import { type SupabaseClient } from '@supabase/supabase-js';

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
 * Sanitizes URLs allowed into the in-app PDF viewer (supports HTTPS/HTTP and blob: object URLs).
 */
export function sanitizePdfViewUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:')) {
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

const resolvedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export function clearCachedPdfUrl(filePath?: string): void {
  if (!filePath) {
    resolvedUrlCache.clear();
    return;
  }
  for (const key of resolvedUrlCache.keys()) {
    if (key.endsWith(`::${filePath}`)) {
      resolvedUrlCache.delete(key);
    }
  }
}

async function probeUrlAccessible(url: string): Promise<boolean> {
  try {
    const headResp = await fetch(url, { method: 'HEAD' });
    if (headResp.ok) return true;
    // Some CDNs/proxies disallow HEAD -> try lightweight 1-byte Range GET
    if (headResp.status === 405 || headResp.status === 501) {
      const rangeResp = await fetch(url, {
        headers: { Range: 'bytes=0-15' },
      });
      return rangeResp.ok || rangeResp.status === 206;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Reliably resolves a playable/readable URL for any file stored in Supabase Storage:
 * 1. Probes candidate buckets for an accessible signed URL (or verified public URL).
 * 2. Falls back to authenticated `storage.download()` -> local `blob:` URL so private buckets,
 *    iOS Safari, Android WebView, and cross-bucket legacy files always open reliably.
 */
export async function resolveReliableStorageViewUrl(params: {
  client: SupabaseClient;
  filePath: string;
  candidateBuckets: string[];
  bypassCache?: boolean;
}): Promise<{ url: string | null; bucket?: string; error?: string }> {
  const { client, filePath, candidateBuckets, bypassCache = false } = params;
  const cleanPath = (filePath || '').trim().replace(/^\/+/, '');
  if (!cleanPath) {
    return { url: null, error: 'Missing file path.' };
  }

  const buckets = Array.from(
    new Set(candidateBuckets.map((b) => (b || '').trim()).filter(Boolean))
  );
  const cacheKey = `${buckets[0] || 'default'}::${cleanPath}`;

  if (!bypassCache) {
    const cached = resolvedUrlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { url: cached.url, bucket: buckets[0] };
    }
  }

  for (const bucket of buckets) {
    // 1. Try Signed URL first (enforces Supabase Storage RLS for private buckets)
    try {
      const { data: signedData } = await client.storage
        .from(bucket)
        .createSignedUrl(cleanPath, 3600);
      if (signedData?.signedUrl) {
        const accessible = await probeUrlAccessible(signedData.signedUrl);
        if (accessible) {
          resolvedUrlCache.set(cacheKey, {
            url: signedData.signedUrl,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          return { url: signedData.signedUrl, bucket };
        }
      }
    } catch {
      // Continue to authenticated download
    }

    // 2. Authenticated direct binary download -> blob: URL (private buckets, strict CORS, WebView)
    try {
      const { data: blob, error: dlErr } = await client.storage
        .from(bucket)
        .download(cleanPath);
      if (!dlErr && blob && blob.size > 0) {
        const pdfBlob =
          cleanPath.toLowerCase().endsWith('.pdf') && blob.type !== 'application/pdf'
            ? new Blob([blob], { type: 'application/pdf' })
            : blob;
        const objectUrl = URL.createObjectURL(pdfBlob);
        resolvedUrlCache.set(cacheKey, {
          url: objectUrl,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return { url: objectUrl, bucket };
      }
    } catch {
      // Continue to legacy public bucket fallback if applicable
    }

    // 3. Legacy public URL fallback (only if project has not yet switched buckets to private)
    try {
      const { data: pubData } = client.storage.from(bucket).getPublicUrl(cleanPath);
      if (pubData?.publicUrl) {
        const accessible = await probeUrlAccessible(pubData.publicUrl);
        if (accessible) {
          resolvedUrlCache.set(cacheKey, {
            url: pubData.publicUrl,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          return { url: pubData.publicUrl, bucket };
        }
      }
    } catch {
      // Try next bucket
    }
  }

  return {
    url: null,
    error: 'Unable to open PDF. Please try again or contact Admin.',
  };
}
