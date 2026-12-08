import { supabase } from './supabase';
import { resolveStorageBucket, stripPdfExtension } from './subjectResources';
import { getHubFileViewUrl, downloadHubFile } from './hubContent';
import { sanitizeErrorMessage } from './errorUtils';
import { isCurrentSessionBlockedStudent } from './blockedStudents';
import { validatePdfFile } from './pdfUtils';
import { compressPdfSmart, type PdfCompressionResult } from './pdfCompressor';
import { sanitizeExternalUrl } from './urlUtils';

export interface TabTextBlock {
  id: string;
  tabId: string;
  heading: string;
  content: string;
  linkUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TabPdfItem {
  id: string;
  tabId: string;
  title: string;
  linkUrl?: string;
  filePath: string;
  fileName: string;
  storageBucket?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomTabContentStore {
  textBlocks: TabTextBlock[];
  pdfItems: TabPdfItem[];
  updatedAt?: string;
}

const LOCAL_STORE_KEY = 'fyjc_custom_tab_contents_v1';
const CONTENT_EVENT = 'fyjc-custom-tab-contents-changed';
const CONTENT_BROADCAST_CHANNEL = 'fyjc_custom_tab_contents_updates';
const STORAGE_FOLDER = 'config';
const STORAGE_FILE = 'custom_tab_contents.json';
const STORAGE_PATH = `${STORAGE_FOLDER}/${STORAGE_FILE}`;

function emptyStore(): CustomTabContentStore {
  return {
    textBlocks: [],
    pdfItems: [],
  };
}

function normalizeStore(raw: unknown): CustomTabContentStore {
  if (!raw || typeof raw !== 'object') return emptyStore();
  const rec = raw as {
    textBlocks?: unknown;
    pdfItems?: unknown;
    updatedAt?: unknown;
  };

  const textBlocks: TabTextBlock[] = [];
  if (Array.isArray(rec.textBlocks)) {
    for (const item of rec.textBlocks) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      const tabId = typeof r.tabId === 'string' && r.tabId.trim() ? r.tabId.trim() : '';
      const heading = typeof r.heading === 'string' ? r.heading : '';
      const content = typeof r.content === 'string' ? r.content : '';
      const linkUrl = typeof r.linkUrl === 'string' ? sanitizeExternalUrl(r.linkUrl) : '';
      if (!id || !tabId || (!heading.trim() && !content.trim() && !linkUrl)) continue;
      const nowIso = new Date().toISOString();
      textBlocks.push({
        id,
        tabId,
        heading,
        content,
        ...(linkUrl ? { linkUrl } : {}),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : nowIso,
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : nowIso,
      });
    }
  }

  const pdfItems: TabPdfItem[] = [];
  if (Array.isArray(rec.pdfItems)) {
    for (const item of rec.pdfItems) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      const tabId = typeof r.tabId === 'string' && r.tabId.trim() ? r.tabId.trim() : '';
      const filePath = typeof r.filePath === 'string' && r.filePath.trim() ? r.filePath.trim() : '';
      if (!id || !tabId || !filePath) continue;
      const nowIso = new Date().toISOString();
      const rawTitle = typeof r.title === 'string' ? r.title : '';
      const fileName = typeof r.fileName === 'string' && r.fileName.trim() ? r.fileName : 'document.pdf';
      const linkUrl = typeof r.linkUrl === 'string' ? sanitizeExternalUrl(r.linkUrl) : '';
      pdfItems.push({
        id,
        tabId,
        title: stripPdfExtension(rawTitle) || stripPdfExtension(fileName) || 'Document',
        ...(linkUrl ? { linkUrl } : {}),
        filePath,
        fileName,
        storageBucket: typeof r.storageBucket === 'string' ? r.storageBucket : undefined,
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : nowIso,
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : nowIso,
      });
    }
  }

  return {
    textBlocks,
    pdfItems,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : undefined,
  };
}

export function clearStaleCustomTabCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_STORE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function readLocalCustomTabStore(): CustomTabContentStore {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return emptyStore();
    return normalizeStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

function writeLocalCustomTabStore(store: CustomTabContentStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastStoreChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CONTENT_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(CONTENT_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

async function resolveReadBuckets(): Promise<string[]> {
  const resolved = await resolveStorageBucket();
  return Array.from(
    new Set([resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || `document_${Date.now()}.pdf`;
}

async function removeStorageObject(filePath: string, preferredBucket?: string): Promise<void> {
  if (!supabase || !filePath) return;
  const resolved = await resolveStorageBucket();
  const buckets = Array.from(
    new Set([preferredBucket, resolved.bucket, 'fyfc-files', 'papers'].filter(Boolean) as string[])
  );
  for (const bucket of buckets) {
    await supabase.storage.from(bucket).remove([filePath]);
  }
}

export async function fetchCustomTabStore(): Promise<{
  ok: boolean;
  store: CustomTabContentStore;
}> {
  if (await isCurrentSessionBlockedStudent()) {
    return { ok: false, store: emptyStore() };
  }
  if (!supabase) {
    return { ok: true, store: readLocalCustomTabStore() };
  }

  try {
    const buckets = await resolveReadBuckets();
    for (const bucket of buckets) {
      const { data: listed, error: listErr } = await supabase.storage
        .from(bucket)
        .list(STORAGE_FOLDER, {
          limit: 30,
          search: STORAGE_FILE,
        });

      if (listErr || !listed || !listed.some((obj) => obj.name === STORAGE_FILE)) {
        continue;
      }

      const { data: blob, error: dlErr } = await supabase.storage
        .from(bucket)
        .download(STORAGE_PATH);

      if (!dlErr && blob) {
        const text = await blob.text();
        const normalized = normalizeStore(JSON.parse(text));
        writeLocalCustomTabStore(normalized);
        return { ok: true, store: normalized };
      }

      const { data: pub } = supabase.storage.from(bucket).getPublicUrl(STORAGE_PATH);
      if (pub?.publicUrl) {
        const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
        if (resp.ok) {
          const parsed = (await resp.json()) as unknown;
          const normalized = normalizeStore(parsed);
          writeLocalCustomTabStore(normalized);
          return { ok: true, store: normalized };
        }
      }
    }
  } catch {
    // Graceful empty fallback when Supabase has no saved config yet
  }

  return { ok: true, store: emptyStore() };
}

async function persistCustomTabStore(
  nextStore: CustomTabContentStore
): Promise<{ ok: boolean; store: CustomTabContentStore; error?: string }> {
  const normalized = normalizeStore({
    ...nextStore,
    updatedAt: new Date().toISOString(),
  });

  writeLocalCustomTabStore(normalized);
  broadcastStoreChange();

  if (!supabase) {
    return { ok: true, store: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return { ok: true, store: normalized };
    }

    const resolved = await resolveStorageBucket();
    if (!resolved.bucket) {
      return {
        ok: false,
        store: normalized,
        error: resolved.error || 'Content storage is currently unavailable.',
      };
    }

    const blob = new Blob([JSON.stringify(normalized)], {
      type: 'application/json',
    });

    let { error } = await supabase.storage
      .from(resolved.bucket)
      .upload(STORAGE_PATH, blob, {
        contentType: 'application/json',
        upsert: true,
        cacheControl: '0',
      });

    if (error) {
      await supabase.storage.from(resolved.bucket).remove([STORAGE_PATH]);
      const retry = await supabase.storage
        .from(resolved.bucket)
        .upload(STORAGE_PATH, blob, {
          contentType: 'application/json',
          upsert: false,
          cacheControl: '0',
        });
      error = retry.error;
    }

    if (error) {
      return {
        ok: false,
        store: normalized,
        error: sanitizeErrorMessage(error.message, 'Unable to save content to server.'),
      };
    }

    broadcastStoreChange();
    return { ok: true, store: normalized };
  } catch (err) {
    return {
      ok: false,
      store: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save content.'
      ),
    };
  }
}

export async function addTabTextBlock(params: {
  tabId: string;
  heading: string;
  content: string;
  linkUrl?: string;
}): Promise<{ ok: boolean; store: CustomTabContentStore; error?: string }> {
  const latest = await fetchCustomTabStore();
  const nowIso = new Date().toISOString();
  const cleanLink = sanitizeExternalUrl(params.linkUrl);
  const block: TabTextBlock = {
    id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    tabId: params.tabId,
    heading: params.heading.trim(),
    content: params.content.trim(),
    ...(cleanLink ? { linkUrl: cleanLink } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return persistCustomTabStore({
    ...latest.store,
    textBlocks: [block, ...latest.store.textBlocks],
  });
}

export async function updateTabTextBlock(
  id: string,
  params: { heading: string; content: string; linkUrl?: string }
): Promise<{ ok: boolean; store: CustomTabContentStore; error?: string }> {
  const latest = await fetchCustomTabStore();
  const nowIso = new Date().toISOString();
  const cleanLink =
    params.linkUrl !== undefined ? sanitizeExternalUrl(params.linkUrl) : undefined;
  const textBlocks = latest.store.textBlocks.map((b) =>
    b.id === id
      ? {
          ...b,
          heading: params.heading.trim(),
          content: params.content.trim(),
          linkUrl: cleanLink !== undefined ? cleanLink || undefined : b.linkUrl,
          updatedAt: nowIso,
        }
      : b
  );
  return persistCustomTabStore({
    ...latest.store,
    textBlocks,
  });
}

export async function deleteTabTextBlock(
  id: string
): Promise<{ ok: boolean; store: CustomTabContentStore; error?: string }> {
  const latest = await fetchCustomTabStore();
  return persistCustomTabStore({
    ...latest.store,
    textBlocks: latest.store.textBlocks.filter((b) => b.id !== id),
  });
}

async function uploadTabPdfFile(
  tabId: string,
  file: File
): Promise<{
  ok: boolean;
  path?: string;
  fileName?: string;
  bucket?: string;
  compression?: PdfCompressionResult;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Service is currently unavailable.' };
  }
  const pdfCheck = await validatePdfFile(file);
  if (!pdfCheck.valid) {
    return { ok: false, error: pdfCheck.error || 'Please select a valid PDF file.' };
  }

  const resolved = await resolveStorageBucket();
  if (!resolved.bucket) {
    return { ok: false, error: resolved.error || 'File storage is currently unavailable.' };
  }

  const compression = await compressPdfSmart(file, file.name);
  const uploadFile = compression.ok ? compression.file : file;

  const safeFolder = tabId.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeName = sanitizeFileName(file.name);
  const path = `custom-tabs/${safeFolder}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage.from(resolved.bucket).upload(path, uploadFile, {
    contentType: 'application/pdf',
    upsert: false,
  });

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Upload failed.') };
  }

  return {
    ok: true,
    path,
    fileName: file.name || safeName,
    bucket: resolved.bucket,
    compression,
  };
}

export async function addTabPdfItem(params: {
  tabId: string;
  title: string;
  linkUrl?: string;
  file: File;
}): Promise<{
  ok: boolean;
  store: CustomTabContentStore;
  compression?: PdfCompressionResult;
  error?: string;
}> {
  const uploaded = await uploadTabPdfFile(params.tabId, params.file);
  if (!uploaded.ok || !uploaded.path) {
    return {
      ok: false,
      store: readLocalCustomTabStore(),
      error: uploaded.error || 'PDF upload failed.',
    };
  }

  const latest = await fetchCustomTabStore();
  const nowIso = new Date().toISOString();
  const cleanTitle =
    stripPdfExtension(params.title.trim()) ||
    stripPdfExtension(params.file.name) ||
    'Document';
  const cleanLink = sanitizeExternalUrl(params.linkUrl);

  const nextPdf: TabPdfItem = {
    id: `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    tabId: params.tabId,
    title: cleanTitle,
    ...(cleanLink ? { linkUrl: cleanLink } : {}),
    filePath: uploaded.path,
    fileName: uploaded.fileName || params.file.name,
    storageBucket: uploaded.bucket,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const saved = await persistCustomTabStore({
    ...latest.store,
    pdfItems: [nextPdf, ...latest.store.pdfItems],
  });

  if (!saved.ok) {
    await removeStorageObject(uploaded.path, uploaded.bucket);
  }
  return { ...saved, compression: uploaded.compression };
}

export async function updateTabPdfItem(
  item: TabPdfItem,
  params: { title: string; linkUrl?: string; file?: File | null }
): Promise<{
  ok: boolean;
  store: CustomTabContentStore;
  compression?: PdfCompressionResult;
  error?: string;
}> {
  const cleanTitle =
    stripPdfExtension(params.title.trim()) ||
    stripPdfExtension(item.fileName) ||
    item.title;
  if (!cleanTitle) {
    return {
      ok: false,
      store: readLocalCustomTabStore(),
      error: 'Please enter a PDF title.',
    };
  }

  let nextPath = item.filePath;
  let nextName = item.fileName;
  let nextBucket = item.storageBucket;
  let uploadedNew = false;
  let compression: PdfCompressionResult | undefined;

  if (params.file) {
    const uploaded = await uploadTabPdfFile(item.tabId, params.file);
    if (!uploaded.ok || !uploaded.path) {
      return {
        ok: false,
        store: readLocalCustomTabStore(),
        error: uploaded.error || 'PDF upload failed.',
      };
    }
    nextPath = uploaded.path;
    nextName = uploaded.fileName || params.file.name;
    nextBucket = uploaded.bucket;
    compression = uploaded.compression;
    uploadedNew = true;
  }

  const latest = await fetchCustomTabStore();
  const nowIso = new Date().toISOString();
  const cleanLink =
    params.linkUrl !== undefined ? sanitizeExternalUrl(params.linkUrl) : undefined;
  const pdfItems = latest.store.pdfItems.map((p) =>
    p.id === item.id
      ? {
          ...p,
          title: cleanTitle,
          linkUrl: cleanLink !== undefined ? cleanLink || undefined : p.linkUrl,
          filePath: nextPath,
          fileName: nextName,
          storageBucket: nextBucket,
          updatedAt: nowIso,
        }
      : p
  );

  const saved = await persistCustomTabStore({
    ...latest.store,
    pdfItems,
  });

  if (!saved.ok) {
    if (uploadedNew) {
      await removeStorageObject(nextPath, nextBucket);
    }
    return saved;
  }

  if (uploadedNew && item.filePath && item.filePath !== nextPath) {
    await removeStorageObject(item.filePath, item.storageBucket);
  }

  return { ...saved, compression };
}

export async function deleteTabPdfItem(
  item: TabPdfItem
): Promise<{ ok: boolean; store: CustomTabContentStore; error?: string }> {
  const latest = await fetchCustomTabStore();
  const saved = await persistCustomTabStore({
    ...latest.store,
    pdfItems: latest.store.pdfItems.filter((p) => p.id !== item.id),
  });
  if (saved.ok && item.filePath) {
    await removeStorageObject(item.filePath, item.storageBucket);
  }
  return saved;
}

export async function deleteAllContentForTabs(tabIds: string[]): Promise<void> {
  if (tabIds.length === 0) return;
  const targetSet = new Set(tabIds);
  const latest = await fetchCustomTabStore();
  const removedPdfs = latest.store.pdfItems.filter((p) => targetSet.has(p.tabId));
  const nextText = latest.store.textBlocks.filter((b) => !targetSet.has(b.tabId));
  const nextPdfs = latest.store.pdfItems.filter((p) => !targetSet.has(p.tabId));

  if (
    nextText.length === latest.store.textBlocks.length &&
    nextPdfs.length === latest.store.pdfItems.length
  ) {
    return;
  }

  const saved = await persistCustomTabStore({
    textBlocks: nextText,
    pdfItems: nextPdfs,
  });

  if (saved.ok) {
    for (const pdf of removedPdfs) {
      if (pdf.filePath) {
        await removeStorageObject(pdf.filePath, pdf.storageBucket);
      }
    }
  }
}

export function subscribeCustomTabStore(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      onUpdate();
    }, 120);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_STORE_KEY) {
      trigger();
    }
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CONTENT_BROADCAST_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  window.addEventListener(CONTENT_EVENT, trigger);
  window.addEventListener('storage', handleStorage);

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(CONTENT_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    }
  };
}

export { getHubFileViewUrl, downloadHubFile };
