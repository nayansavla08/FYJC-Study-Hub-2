import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';

export interface MediaUploadProgress {
  stage: 'preparing' | 'optimizing' | 'uploading' | 'saving';
  percent: number;
  label: string;
}

export interface OptimizedImageResult {
  file: File;
  didOptimize: boolean;
  originalBytes: number;
  optimizedBytes: number;
}

export interface VideoUploadResult {
  ok: boolean;
  filePath?: string;
  fileName?: string;
  bucket?: string;
  mimeType?: string;
  fileSize?: number;
  didOptimize?: boolean;
  error?: string;
}

const VIDEO_EXT_RE = /\.(mp4|m4v|webm|mov|mkv|avi|3gp|ogv|mpeg|mpg)(\?|$)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp)(\?|$)/i;
const EXTERNAL_VIDEO_URL_RE =
  /(youtube\.com|youtu\.be|drive\.google\.com|docs\.google\.com\/file|vimeo\.com|dailymotion\.com|dropbox\.com|mega\.nz|\.(mp4|m4v|webm|mov|mkv|avi|3gp)(\?|$))/i;

const AUTO_OPTIMIZE_VIDEO_MIN_BYTES = 10 * 1024 * 1024; // 10 MB -> auto optimize to crisp 720p H.264 +faststart
const SUPABASE_DIRECT_UPLOAD_SAFE_BYTES = 45 * 1024 * 1024; // 45 MB
const DIRECT_CHUNK_PART_BYTES = 38 * 1024 * 1024; // 38 MB safe part size
const AUTO_OPTIMIZE_IMAGE_MIN_BYTES = 350 * 1024; // 350 KB
const MAX_IMAGE_EDGE_PX = 1920;

export function isVideoFileName(fileName?: string | null): boolean {
  if (!fileName) return false;
  const lower = fileName.trim().toLowerCase();
  if (!lower) return false;
  if (lower.endsWith('.gcmanifest.json')) return true;
  return VIDEO_EXT_RE.test(lower);
}

export function isVideoFile(file?: File | null): boolean {
  if (!file) return false;
  if (file.type && file.type.toLowerCase().startsWith('video/')) return true;
  return isVideoFileName(file.name);
}

export function isVideoFilePath(
  filePath?: string | null,
  fileName?: string | null
): boolean {
  return isVideoFileName(filePath) || isVideoFileName(fileName);
}

export function isExternalVideoRedirectUrl(url?: string | null): boolean {
  if (!url) return false;
  return EXTERNAL_VIDEO_URL_RE.test(url.trim());
}

export function isOptimizableImageFile(file?: File | null): boolean {
  if (!file) return false;
  const t = (file.type || '').toLowerCase();
  if (t === 'image/gif' || t === 'image/svg+xml') return false;
  if (t === 'image/jpeg' || t === 'image/jpg' || t === 'image/png' || t === 'image/webp' || t === 'image/bmp') {
    return true;
  }
  return IMAGE_EXT_RE.test((file.name || '').trim());
}

export function stripMediaExtension(name: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return '';
  return cleaned
    .replace(/\.gcmanifest\.json$/i, '')
    .replace(/\.(pdf|mp4|m4v|webm|mov|mkv|avi|3gp|ogv|mpeg|mpg)$/i, '')
    .trim();
}

export function normalizeVideoMimeType(
  fileName?: string | null,
  fallbackType?: string | null
): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.ogv')) return 'video/ogg';
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v') || lower.endsWith('.gcmanifest.json')) {
    return 'video/mp4';
  }
  const t = (fallbackType || '').toLowerCase();
  if (t === 'video/mp4' || t === 'video/webm' || t === 'video/ogg') {
    return t;
  }
  return 'video/mp4';
}

/**
 * Automatically resizes oversized raw images (e.g. phone photos) while keeping crisp quality.
 * Never enlarges small images and never increases file size.
 */
export async function optimizeImageForWeb(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<OptimizedImageResult> {
  const originalBytes = file.size;
  if (
    typeof document === 'undefined' ||
    !isOptimizableImageFile(file) ||
    originalBytes <= AUTO_OPTIMIZE_IMAGE_MIN_BYTES
  ) {
    return {
      file,
      didOptimize: false,
      originalBytes,
      optimizedBytes: originalBytes,
    };
  }

  const maxDim = options?.maxDimension ?? MAX_IMAGE_EDGE_PX;
  const quality = options?.quality ?? 0.82;

  let drawable: ImageBitmap | HTMLImageElement | null = null;
  let objectUrl: string | null = null;

  try {
    let srcW = 0;
    let srcH = 0;
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      drawable = bmp;
      srcW = bmp.width;
      srcH = bmp.height;
    } else {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl as string;
      });
      drawable = img;
      srcW = img.naturalWidth;
      srcH = img.naturalHeight;
    }

    if (srcW <= 0 || srcH <= 0) {
      return { file, didOptimize: false, originalBytes, optimizedBytes: originalBytes };
    }

    const longest = Math.max(srcW, srcH);
    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, didOptimize: false, originalBytes, optimizedBytes: originalBytes };
    }

    const isPngWithPossibleAlpha = (file.type || '').toLowerCase() === 'image/png';
    const outMime = isPngWithPossibleAlpha ? 'image/webp' : 'image/jpeg';
    const outExt = outMime === 'image/webp' ? '.webp' : '.jpg';

    if (outMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(drawable, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), outMime, quality);
      } catch {
        resolve(null);
      }
    });

    if (!blob || blob.size <= 0 || blob.size >= originalBytes * 0.94) {
      return { file, didOptimize: false, originalBytes, optimizedBytes: originalBytes };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const optimizedFile = new File([blob], `${baseName}${outExt}`, {
      type: outMime,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      didOptimize: true,
      originalBytes,
      optimizedBytes: optimizedFile.size,
    };
  } catch {
    return { file, didOptimize: false, originalBytes, optimizedBytes: originalBytes };
  } finally {
    if (drawable && 'close' in drawable && typeof drawable.close === 'function') {
      try {
        drawable.close();
      } catch {
        // ignore
      }
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function sanitizeVideoStorageName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || `video_${Date.now()}.mp4`;
}

/**
 * Checks whether a video needs automatic optimization (resize/re-encode to crisp 720p H.264 +faststart).
 * - Non-MP4 containers (.mov, .mkv, .avi, .webm, .3gp, .m4v) ALWAYS optimize so iOS/Android/Desktop play smoothly.
 * - Any video larger than 10 MB optimizes automatically for instant zero-buffer mobile playback.
 */
export function shouldOptimizeVideoFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  const isStandardMp4 =
    lower.endsWith('.mp4') &&
    (!file.type || file.type.toLowerCase() === 'video/mp4');
  if (!isStandardMp4) return true;
  return file.size > AUTO_OPTIMIZE_VIDEO_MIN_BYTES;
}

/**
 * Safe client-side fallback video compressor used ONLY when server FFmpeg is unreachable
 * and the file exceeds Supabase's direct upload limit. Preserves crisp aspect ratio (max 1280×720)
 * and fails open cleanly to the original file if unsupported.
 */
async function tryBrowserVideoCompressFallback(
  file: File,
  onProgress?: (progress: MediaUploadProgress) => void
): Promise<File> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    file.size <= SUPABASE_DIRECT_UPLOAD_SAFE_BYTES
  ) {
    return file;
  }

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  const chosenMime = preferredMimes.find((m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  });
  if (!chosenMime) return file;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 15_000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('decode error'));
      };
    });

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0 || duration > 1800) {
      return file;
    }

    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const scale = Math.min(1, 1280 / Math.max(srcW, srcH));
    const targetW = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    const canvasStream = (canvas as HTMLCanvasElement & {
      captureStream?: (fps?: number) => MediaStream;
    }).captureStream?.(30);
    if (!canvasStream) return file;

    const capturedVideoEl = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
    };
    const audioTracks = capturedVideoEl.captureStream?.()?.getAudioTracks() || [];
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const targetBytes = 38 * 1024 * 1024;
    const rawBps = Math.floor((targetBytes * 8) / Math.max(5, duration) - 96_000);
    const videoBitsPerSecond = Math.max(450_000, Math.min(1_800_000, rawBps));

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosenMime,
      videoBitsPerSecond,
      audioBitsPerSecond: 96_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime.split(';')[0] }));
      recorder.onerror = () => reject(new Error('record error'));
    });

    let rafId = 0;
    const drawFrame = () => {
      if (video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const pct = Math.min(95, Math.round((video.currentTime / duration) * 100));
      onProgress?.({
        stage: 'optimizing',
        percent: Math.max(5, Math.round(pct * 0.65)),
        label: `Resizing & optimizing video (${pct}%)...`,
      });
      rafId = window.requestAnimationFrame(drawFrame);
    };

    recorder.start(500);
    video.currentTime = 0;
    await video.play();
    drawFrame();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
      window.setTimeout(resolve, Math.min(duration * 1000 + 8000, 120_000));
    });

    window.cancelAnimationFrame(rafId);
    if (recorder.state !== 'inactive') recorder.stop();
    const outBlob = await donePromise;

    if (outBlob.size > 0 && outBlob.size < file.size * 0.92) {
      const ext = chosenMime.includes('mp4') ? '.mp4' : '.webm';
      const base = file.name.replace(/\.[^.]+$/, '') || 'video';
      return new File([outBlob], `${base}${ext}`, {
        type: outBlob.type || (ext === '.mp4' ? 'video/mp4' : 'video/webm'),
        lastModified: Date.now(),
      });
    }
    return file;
  } catch {
    return file;
  } finally {
    video.pause();
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Universal permanent video upload pipeline:
 * 1. Automatically optimizes videos (>10 MB or non-MP4 formats like MOV/MKV/AVI/WebM)
 *    via server FFmpeg into crisp 720p H.264/AAC MP4 with `+faststart` (instant zero-buffer playback on mobile & desktop).
 * 2. Uploads compact MP4s directly in <1 second with zero quality loss.
 * 3. If server optimizer is unavailable/busy, gracefully compresses in browser if needed
 *    or uploads via multi-part chunked manifest (`.gcmanifest.json`) so ANY video succeeds reliably!
 */
export async function uploadVideoWithAutoOptimize(params: {
  folder: string;
  bucket: string;
  file: File;
  onProgress?: (progress: MediaUploadProgress) => void;
}): Promise<VideoUploadResult> {
  if (!supabase) {
    return { ok: false, error: 'Storage is currently unavailable.' };
  }

  const ts = Date.now();
  const safeName = sanitizeVideoStorageName(params.file.name);
  const cleanFolder = params.folder.replace(/^\/+|\/+$/g, '');
  const normalizedMp4Name = safeName.replace(/\.[^.]+$/, '') + '.mp4';
  const basePath = `${cleanFolder}/${ts}_${safeName}`;
  const optimizedTargetPath = `${cleanFolder}/${ts}_${normalizedMp4Name}`;
  const initialMime = normalizeVideoMimeType(params.file.name, params.file.type);

  const needsOptimization = shouldOptimizeVideoFile(params.file);

  // 1. Server-side FFmpeg 720p H.264 +faststart optimization (best crisp quality & universal mobile playback)
  if (needsOptimization) {
    const { data: sessionData } = await supabase.auth.getSession();
    const initialToken = sessionData?.session?.access_token || '';

    const getFreshToken = async (): Promise<string> => {
      if (!supabase) return initialToken;
      try {
        const { data: sess } = await supabase.auth.getSession();
        if (sess?.session?.access_token) return sess.session.access_token;
        const { data: refreshed } = await supabase.auth.refreshSession();
        return refreshed?.session?.access_token || initialToken;
      } catch {
        return initialToken;
      }
    };

    if (initialToken) {
      try {
        params.onProgress?.({
          stage: 'preparing',
          percent: 4,
          label: 'Optimizing video quality for all devices...',
        });

        const initRes = await fetch('/api/classroom/optimize-init', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${initialToken}`,
          },
          body: JSON.stringify({
            fileName: params.file.name,
            fileSize: params.file.size,
          }),
        });

        if (initRes.ok) {
          const initData = (await initRes.json()) as {
            ok?: boolean;
            jobId?: string;
            chunkSize?: number;
          };

          if (initData.ok && initData.jobId) {
            const jobId = initData.jobId;
            const chunkSize = initData.chunkSize || 16 * 1024 * 1024;
            const totalChunks = Math.ceil(params.file.size / chunkSize);
            let abortedToFallback = false;

            for (let i = 0; i < totalChunks; i++) {
              const start = i * chunkSize;
              const end = Math.min(params.file.size, start + chunkSize);
              const slice = params.file.slice(start, end);

              let chunkOk = false;
              for (let attempt = 0; attempt < 3; attempt++) {
                try {
                  const tok = await getFreshToken();
                  const chunkRes = await fetch(
                    `/api/classroom/optimize-chunk?jobId=${encodeURIComponent(jobId)}&index=${i}`,
                    {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/octet-stream',
                        Authorization: `Bearer ${tok}`,
                      },
                      body: slice,
                    }
                  );
                  if (chunkRes.ok) {
                    chunkOk = true;
                    break;
                  }
                  if (chunkRes.status === 404 || chunkRes.status === 429) {
                    abortedToFallback = true;
                    break;
                  }
                  if (chunkRes.status === 401 && attempt < 2 && supabase) {
                    await supabase.auth.refreshSession().catch(() => null);
                  }
                } catch {
                  // Retry transient drop
                }
                if (attempt < 2) {
                  await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
                }
              }

              if (abortedToFallback || !chunkOk) {
                abortedToFallback = true;
                break;
              }

              params.onProgress?.({
                stage: 'uploading',
                percent: Math.round(5 + ((i + 1) / totalChunks) * 40),
                label: `Uploading video for auto-optimization (${i + 1}/${totalChunks})...`,
              });
            }

            if (!abortedToFallback) {
              let startOk = false;
              for (let attempt = 0; attempt < 3; attempt++) {
                try {
                  const startToken = await getFreshToken();
                  const startRes = await fetch('/api/classroom/optimize-start', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${startToken}`,
                    },
                    body: JSON.stringify({
                      jobId,
                      bucket: params.bucket,
                      targetPath: optimizedTargetPath,
                    }),
                  });
                  if (startRes.ok) {
                    startOk = true;
                    break;
                  }
                  if (startRes.status === 400 || startRes.status === 404 || startRes.status === 429) {
                    break;
                  }
                } catch {
                  // Retry transient error
                }
                if (attempt < 2) {
                  await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
                }
              }

              if (startOk) {
                const maxWaitMs = 20 * 60 * 1000;
                const startedAt = Date.now();
                let failures = 0;
                let lastPct = 45;
                let pollToken = await getFreshToken();

                while (Date.now() - startedAt < maxWaitMs) {
                  await new Promise((r) => setTimeout(r, failures > 0 ? 4500 : 3500));
                  try {
                    const statusRes = await fetch(
                      `/api/classroom/optimize-status/${encodeURIComponent(jobId)}`,
                      { headers: { Authorization: `Bearer ${pollToken}` } }
                    );
                    if (statusRes.status === 404 || statusRes.status === 429) break;
                    if (statusRes.status === 401 && supabase) {
                      pollToken = await getFreshToken();
                      failures += 1;
                      if (failures >= 4) break;
                      continue;
                    }
                    if (!statusRes.ok) {
                      failures += 1;
                      if (failures >= 8) break;
                      continue;
                    }

                    failures = 0;
                    const statusJson = (await statusRes.json()) as {
                      status?: string;
                      stage?: string;
                      progressPct?: number;
                      message?: string;
                      filePath?: string;
                      bucket?: string;
                      fileSize?: number;
                    };

                    lastPct = Math.min(
                      97,
                      Math.round(45 + ((statusJson.progressPct || 0) / 100) * 52)
                    );
                    params.onProgress?.({
                      stage: statusJson.stage === 'saving' ? 'saving' : 'optimizing',
                      percent: lastPct,
                      label: statusJson.message || 'Optimizing video to crisp 720p HD...',
                    });

                    if (statusJson.status === 'ready' && statusJson.filePath) {
                      const displayFileName =
                        params.file.name.replace(/\.[^.]+$/, '') + '.mp4';
                      return {
                        ok: true,
                        filePath: statusJson.filePath,
                        fileName: displayFileName,
                        bucket: statusJson.bucket || params.bucket,
                        mimeType: 'video/mp4',
                        fileSize: statusJson.fileSize || params.file.size,
                        didOptimize: true,
                      };
                    }
                    if (statusJson.status === 'error') {
                      break;
                    }
                  } catch {
                    failures += 1;
                    if (failures >= 10) break;
                  }
                }
              }
            }
          }
        }
      } catch {
        // Gracefully fall through to direct / browser-compressed upload
      }
    }
  }

  // 2. Direct upload fallback (with browser-side compression if oversized)
  let uploadFile = params.file;
  if (uploadFile.size > SUPABASE_DIRECT_UPLOAD_SAFE_BYTES) {
    uploadFile = await tryBrowserVideoCompressFallback(uploadFile, params.onProgress);
  }

  const effectiveMime = normalizeVideoMimeType(uploadFile.name, uploadFile.type || initialMime);
  const effectiveSafeName = sanitizeVideoStorageName(uploadFile.name);
  const effectiveBasePath = `${cleanFolder}/${ts}_${effectiveSafeName}`;

  if (uploadFile.size <= SUPABASE_DIRECT_UPLOAD_SAFE_BYTES) {
    params.onProgress?.({
      stage: 'uploading',
      percent: 55,
      label: 'Uploading video securely...',
    });

    const { error: upErr } = await supabase.storage
      .from(params.bucket)
      .upload(effectiveBasePath, uploadFile, {
        contentType: effectiveMime,
        cacheControl: '3600',
        upsert: false,
      });

    if (upErr) {
      return {
        ok: false,
        error: sanitizeErrorMessage(upErr.message, 'Unable to upload video file.'),
      };
    }

    params.onProgress?.({
      stage: 'saving',
      percent: 96,
      label: 'Saving video...',
    });

    return {
      ok: true,
      filePath: effectiveBasePath,
      fileName: uploadFile.name || effectiveSafeName,
      bucket: params.bucket,
      mimeType: effectiveMime,
      fileSize: uploadFile.size,
      didOptimize: uploadFile !== params.file,
    };
  }

  // 3. Reliable multi-part chunked upload (<40 MB parts + manifest) for extra-large videos
  const totalParts = Math.ceil(uploadFile.size / DIRECT_CHUNK_PART_BYTES);
  const parts: string[] = [];

  for (let i = 0; i < totalParts; i++) {
    const start = i * DIRECT_CHUNK_PART_BYTES;
    const end = Math.min(uploadFile.size, start + DIRECT_CHUNK_PART_BYTES);
    const partBlob = uploadFile.slice(start, end);
    const partPath = `${effectiveBasePath}.part${String(i).padStart(3, '0')}`;

    params.onProgress?.({
      stage: 'uploading',
      percent: Math.round(15 + (i / totalParts) * 75),
      label: `Uploading video part ${i + 1} of ${totalParts}...`,
    });

    let lastPartErr: string | null = null;
    let uploadedPart = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error: partErr } = await supabase.storage
        .from(params.bucket)
        .upload(partPath, partBlob, {
          contentType: 'application/octet-stream',
          cacheControl: '3600',
          upsert: true,
        });
      if (!partErr) {
        uploadedPart = true;
        break;
      }
      lastPartErr = partErr.message;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }
    }

    if (!uploadedPart) {
      if (parts.length > 0) {
        void supabase.storage.from(params.bucket).remove(parts);
      }
      return {
        ok: false,
        error: sanitizeErrorMessage(lastPartErr, 'Unable to upload video file parts.'),
      };
    }
    parts.push(partPath);
  }

  const manifestPath = `${effectiveBasePath}.gcmanifest.json`;
  const manifestBlob = new Blob(
    [
      JSON.stringify({
        __gc_chunked: true,
        mimeType: effectiveMime,
        totalSize: uploadFile.size,
        parts,
      }),
    ],
    { type: 'application/json' }
  );

  let manifestOk = false;
  let manifestErrMsg: string | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error: manifestErr } = await supabase.storage
      .from(params.bucket)
      .upload(manifestPath, manifestBlob, {
        contentType: 'application/json',
        cacheControl: '3600',
        upsert: true,
      });
    if (!manifestErr) {
      manifestOk = true;
      break;
    }
    manifestErrMsg = manifestErr.message;
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  if (!manifestOk) {
    void supabase.storage.from(params.bucket).remove(parts);
    return {
      ok: false,
      error: sanitizeErrorMessage(manifestErrMsg, 'Unable to save video manifest.'),
    };
  }

  params.onProgress?.({
    stage: 'saving',
    percent: 96,
    label: 'Saving video...',
  });

  return {
    ok: true,
    filePath: manifestPath,
    fileName: uploadFile.name || effectiveSafeName,
    bucket: params.bucket,
    mimeType: effectiveMime,
    fileSize: uploadFile.size,
    didOptimize: uploadFile !== params.file,
  };
}
