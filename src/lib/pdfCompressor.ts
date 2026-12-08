import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';

export interface PdfCompressionResult {
  ok: boolean;
  file: File;
  didShrink: boolean;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPercent: number;
  imagesCompressed: number;
  alreadyOptimized?: boolean;
  error?: string;
}

export interface PdfCompressionOptions {
  /** JPEG quality for embedded raster images inside PDF (0.1 - 1.0). Default: 0.70 */
  imageQuality?: number;
  /** Cap oversized high-DPI scans above this dimension on longest edge (px). Default: 1800 */
  maxImageDimension?: number;
  /** Strip author/creator/producer/XMP metadata. Default: true */
  stripMetadata?: boolean;
}

const DEFAULT_IMAGE_QUALITY = 0.7;
const DEFAULT_MAX_IMAGE_DIM = 1800;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb >= 100 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}

export function formatCompressionSummary(result: {
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  didShrink: boolean;
}): string {
  const before = formatFileSize(result.originalBytes);
  const after = formatFileSize(result.compressedBytes);
  if (!result.didShrink || result.savedPercent <= 0) {
    return `Already optimized: ${before} (0% smaller, original kept crisp)`;
  }
  return `Before: ${before} -> After: ${after} | Saved: ${result.savedPercent}%`;
}

function toExactArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(u8.byteLength);
  copy.set(u8);
  return copy.buffer;
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  const limit = Math.min(bytes.length, 1024);
  const slice = new TextDecoder('latin1').decode(bytes.subarray(0, limit));
  return slice.includes('%PDF-');
}

function getNumericDictValue(
  dict: PDFRawStream['dict'],
  key: string
): number | null {
  const val = dict.get(PDFName.of(key));
  if (val instanceof PDFNumber) {
    return val.asNumber();
  }
  return null;
}

function isSimpleRgbOrGrayColorSpace(dict: PDFRawStream['dict']): 'rgb' | 'gray' | null {
  const cs = dict.get(PDFName.of('ColorSpace'));
  if (!cs) return null;
  if (cs === PDFName.of('DeviceRGB')) return 'rgb';
  if (cs === PDFName.of('DeviceGray')) return 'gray';
  return null;
}

function hasAnyFilterName(
  dict: PDFRawStream['dict'],
  expectedName: string
): boolean {
  const filter = dict.get(PDFName.of('Filter'));
  if (!filter) return false;
  if (filter === PDFName.of(expectedName)) return true;
  if ('asArray' in filter && typeof filter.asArray === 'function') {
    const arr = filter.asArray();
    return arr.length === 1 && arr[0] === PDFName.of(expectedName);
  }
  return false;
}

async function inflateDeflateBytes(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  const tryFormat = async (format: 'deflate' | 'deflate-raw'): Promise<Uint8Array | null> => {
    try {
      const ds = new DecompressionStream(format);
      const stream = new Blob([toExactArrayBuffer(compressed)]).stream().pipeThrough(ds);
      const buf = await new Response(stream).arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      return null;
    }
  };
  return (await tryFormat('deflate')) ?? (await tryFormat('deflate-raw'));
}

async function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Uint8Array | null> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    } catch {
      resolve(null);
    }
  });
  if (!blob || blob.size === 0) return null;
  const ab = await blob.arrayBuffer();
  return new Uint8Array(ab);
}

async function recompressJpegBytes(
  rawJpeg: Uint8Array,
  origWidth: number,
  origHeight: number,
  maxDim: number,
  quality: number
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (typeof document === 'undefined') return null;
  const jpegBlob = new Blob([toExactArrayBuffer(rawJpeg)], { type: 'image/jpeg' });

  let drawable: ImageBitmap | HTMLImageElement | null = null;
  let naturalW = origWidth;
  let naturalH = origHeight;
  let objectUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(jpegBlob);
      drawable = bmp;
      naturalW = bmp.width || origWidth;
      naturalH = bmp.height || origHeight;
    } else {
      objectUrl = URL.createObjectURL(jpegBlob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl as string;
      });
      drawable = img;
      naturalW = img.naturalWidth || origWidth;
      naturalH = img.naturalHeight || origHeight;
    }

    if (naturalW <= 0 || naturalH <= 0) return null;

    let targetW = naturalW;
    let targetH = naturalH;
    const longest = Math.max(naturalW, naturalH);
    if (Number.isFinite(maxDim) && maxDim > 0 && longest > maxDim) {
      const ratio = maxDim / longest;
      targetW = Math.max(1, Math.round(naturalW * ratio));
      targetH = Math.max(1, Math.round(naturalH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(drawable, 0, 0, targetW, targetH);

    const encoded = await canvasToJpegBytes(canvas, quality);
    if (!encoded) return null;
    return { bytes: encoded, width: targetW, height: targetH };
  } catch {
    return null;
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

async function recompressFlateBitmap(
  rawFlate: Uint8Array,
  width: number,
  height: number,
  colorMode: 'rgb' | 'gray',
  maxDim: number,
  quality: number
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (typeof document === 'undefined') return null;
  const inflated = await inflateDeflateBytes(rawFlate);
  if (!inflated) return null;

  const channels = colorMode === 'rgb' ? 3 : 1;
  const expectedLen = width * height * channels;
  if (inflated.length !== expectedLen) {
    return null;
  }

  try {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = width;
    srcCanvas.height = height;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) return null;

    const imgData = srcCtx.createImageData(width, height);
    const out = imgData.data;
    const pixelCount = width * height;

    if (channels === 3) {
      for (let i = 0, p = 0, q = 0; i < pixelCount; i += 1, p += 3, q += 4) {
        out[q] = inflated[p];
        out[q + 1] = inflated[p + 1];
        out[q + 2] = inflated[p + 2];
        out[q + 3] = 255;
      }
    } else {
      for (let i = 0, q = 0; i < pixelCount; i += 1, q += 4) {
        const v = inflated[i];
        out[q] = v;
        out[q + 1] = v;
        out[q + 2] = v;
        out[q + 3] = 255;
      }
    }

    srcCtx.putImageData(imgData, 0, 0);

    let targetW = width;
    let targetH = height;
    const longest = Math.max(width, height);
    let outputCanvas = srcCanvas;

    if (Number.isFinite(maxDim) && maxDim > 0 && longest > maxDim) {
      const ratio = maxDim / longest;
      targetW = Math.max(1, Math.round(width * ratio));
      targetH = Math.max(1, Math.round(height * ratio));
      const scaled = document.createElement('canvas');
      scaled.width = targetW;
      scaled.height = targetH;
      const sCtx = scaled.getContext('2d');
      if (sCtx) {
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(0, 0, targetW, targetH);
        sCtx.drawImage(srcCanvas, 0, 0, targetW, targetH);
        outputCanvas = scaled;
      }
    }

    const encoded = await canvasToJpegBytes(outputCanvas, quality);
    if (!encoded) return null;
    return { bytes: encoded, width: targetW, height: targetH };
  } catch {
    return null;
  }
}

/**
 * Smart PDF Compressor (browser-safe, zero server cost):
 * 1. Keeps ALL vector text, fonts, and vector graphics 100% untouched (never rasterizes text).
 * 2. Strips unnecessary author/creator/producer/XMP metadata and page thumbnails.
 * 3. Compresses embedded raster images (DCTDecode / simple FlateDecode) to ~70% JPEG quality.
 * 4. Rebuilds PDF with compressed Object Streams (`useObjectStreams: true`).
 * 5. Verifies the output PDF opens cleanly with matching page count and never increases file size.
 */
export async function compressPdfSmart(
  input: File | Blob,
  fileName?: string,
  options?: PdfCompressionOptions
): Promise<PdfCompressionResult> {
  const resolvedName =
    fileName || (input instanceof File ? input.name : 'document.pdf') || 'document.pdf';
  const originalFile =
    input instanceof File
      ? input
      : new File([input], resolvedName, { type: 'application/pdf' });

  const imageQuality = options?.imageQuality ?? DEFAULT_IMAGE_QUALITY;
  const maxImageDimension = options?.maxImageDimension ?? DEFAULT_MAX_IMAGE_DIM;
  const stripMetadata = options?.stripMetadata ?? true;

  let originalBytes: Uint8Array;
  try {
    originalBytes = new Uint8Array(await originalFile.arrayBuffer());
  } catch {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalFile.size,
      compressedBytes: originalFile.size,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'Unable to read PDF bytes.',
    };
  }

  const originalSize = originalBytes.byteLength;
  if (originalSize <= 0 || !hasPdfHeader(originalBytes)) {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'Invalid or corrupted PDF header.',
    };
  }

  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(originalBytes, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isEncrypted = msg.toLowerCase().includes('encrypt');
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: isEncrypted
        ? 'PDF is encrypted/password-protected and cannot be re-encoded.'
        : 'Unable to parse PDF structure.',
    };
  }

  const originalPageCount = pdfDoc.getPageCount();
  if (originalPageCount <= 0) {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'PDF has zero pages.',
    };
  }

  // 1. Strip bloated metadata while leaving vector content intact
  if (stripMetadata) {
    try {
      pdfDoc.setTitle('');
      pdfDoc.setAuthor('');
      pdfDoc.setSubject('');
      pdfDoc.setKeywords([]);
      pdfDoc.setProducer('');
      pdfDoc.setCreator('');
      pdfDoc.catalog.delete(PDFName.of('Metadata'));
      for (const page of pdfDoc.getPages()) {
        page.node.delete(PDFName.of('Thumb'));
        page.node.delete(PDFName.of('PieceInfo'));
      }
    } catch {
      // Non-fatal
    }
  }

  // 2. Smart re-encode of embedded raster images (70% JPEG) while leaving text/vector untouched
  let imagesCompressed = 0;
  try {
    const indirectObjects = pdfDoc.context.enumerateIndirectObjects();
    for (const [ref, obj] of indirectObjects) {
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      if (dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;

      // Never touch stencil masks (keeps scanned BW signatures/text ultra sharp)
      const isMask = dict.get(PDFName.of('ImageMask'));
      if (isMask && String(isMask).toLowerCase() === 'true') continue;

      const width = getNumericDictValue(dict, 'Width');
      const height = getNumericDictValue(dict, 'Height');
      if (!width || !height || width < 48 || height < 48) continue;

      const bpc = getNumericDictValue(dict, 'BitsPerComponent');
      if (bpc !== null && bpc !== 8) continue;

      const hasSMask = Boolean(dict.get(PDFName.of('SMask')) || dict.get(PDFName.of('Mask')));
      const effectiveMaxDim = hasSMask ? Number.POSITIVE_INFINITY : maxImageDimension;
      const colorMode = isSimpleRgbOrGrayColorSpace(dict);
      const rawContents = obj.contents;
      if (!rawContents || rawContents.length < 1536) continue;

      let replacement: { bytes: Uint8Array; width: number; height: number } | null = null;

      if (hasAnyFilterName(dict, 'DCTDecode') && colorMode) {
        const candidate = await recompressJpegBytes(
          rawContents,
          width,
          height,
          effectiveMaxDim,
          imageQuality
        );
        if (candidate && candidate.bytes.length < rawContents.length * 0.94) {
          replacement = candidate;
        }
      } else if (
        hasAnyFilterName(dict, 'FlateDecode') &&
        colorMode &&
        !dict.get(PDFName.of('DecodeParms'))
      ) {
        const candidate = await recompressFlateBitmap(
          rawContents,
          width,
          height,
          colorMode,
          effectiveMaxDim,
          imageQuality
        );
        if (candidate && candidate.bytes.length < rawContents.length * 0.85) {
          replacement = candidate;
        }
      }

      if (replacement) {
        const nextDict = dict.clone(pdfDoc.context);
        nextDict.set(PDFName.of('Width'), PDFNumber.of(replacement.width));
        nextDict.set(PDFName.of('Height'), PDFNumber.of(replacement.height));
        nextDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
        nextDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
        nextDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
        nextDict.set(PDFName.of('Length'), PDFNumber.of(replacement.bytes.length));
        nextDict.delete(PDFName.of('DecodeParms'));
        nextDict.delete(PDFName.of('Decode'));
        nextDict.delete(PDFName.of('ColorTransform'));
        const newStream = PDFRawStream.of(nextDict, replacement.bytes);
        pdfDoc.context.assign(ref, newStream);
        imagesCompressed += 1;
      }
    }
  } catch {
    // Non-fatal: still benefit from object-stream & metadata compression below
  }

  // 3. Save with Object Streams
  let savedBytes: Uint8Array;
  try {
    savedBytes = await pdfDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
    });
  } catch {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'Failed while rebuilding compressed PDF.',
    };
  }

  // 4. Verify compressed output integrity (must load & match page count)
  if (!hasPdfHeader(savedBytes)) {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'Compressed output failed PDF header verification.',
    };
  }

  try {
    const verifyDoc = await PDFDocument.load(savedBytes, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    if (verifyDoc.getPageCount() !== originalPageCount) {
      return {
        ok: false,
        file: originalFile,
        didShrink: false,
        originalBytes: originalSize,
        compressedBytes: originalSize,
        savedBytes: 0,
        savedPercent: 0,
        imagesCompressed: 0,
        error: 'Compressed PDF page count verification mismatch.',
      };
    }
  } catch {
    return {
      ok: false,
      file: originalFile,
      didShrink: false,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
      error: 'Compressed output failed structural verification.',
    };
  }

  const compressedSize = savedBytes.byteLength;
  if (compressedSize >= originalSize) {
    // Keep original file if it is already maximally compressed
    return {
      ok: true,
      file: originalFile,
      didShrink: false,
      alreadyOptimized: true,
      originalBytes: originalSize,
      compressedBytes: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      imagesCompressed: 0,
    };
  }

  const savedDiff = originalSize - compressedSize;
  const savedPercent = Math.max(1, Math.round((savedDiff / originalSize) * 100));
  const compressedFile = new File([toExactArrayBuffer(savedBytes)], resolvedName, {
    type: 'application/pdf',
    lastModified: Date.now(),
  });

  return {
    ok: true,
    file: compressedFile,
    didShrink: true,
    originalBytes: originalSize,
    compressedBytes: compressedSize,
    savedBytes: savedDiff,
    savedPercent,
    imagesCompressed,
  };
}
