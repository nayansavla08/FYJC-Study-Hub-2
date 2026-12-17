import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';

const PDF_ORDER_SENTINEL_PREFIX = '__pdf_order__';
const LOCAL_PDF_ORDER_KEY = 'fyjc_pdf_order_v1';
const PDF_ORDER_EVENT = 'fyjc-pdf-order-changed';
const PDF_ORDER_CHANNEL = 'fyjc_pdf_order_updates';

const memoryPdfOrderCache = new Map<string, string[]>();

async function ensureSession(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (!error && data?.session?.user && data?.session?.access_token) {
      const exp = data.session.expires_at ? data.session.expires_at * 1000 : 0;
      if (!exp || exp - Date.now() > 30_000) return true;
    }
    const { data: refreshed, error: rErr } = await supabase.auth.refreshSession();
    return !rErr && Boolean(refreshed?.session?.user && refreshed?.session?.access_token);
  } catch {
    return false;
  }
}

function readLocalOrderMap(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PDF_ORDER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

function writeLocalOrder(scopeKey: string, order: string[]): void {
  memoryPdfOrderCache.set(scopeKey, order);
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalOrderMap();
    map[scopeKey] = order;
    window.localStorage.setItem(LOCAL_PDF_ORDER_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getInstantPdfOrder(scopeKey: string): string[] {
  if (!scopeKey) return [];
  const inMem = memoryPdfOrderCache.get(scopeKey);
  if (inMem) return inMem;
  const local = readLocalOrderMap()[scopeKey];
  if (Array.isArray(local)) {
    const clean = local
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    memoryPdfOrderCache.set(scopeKey, clean);
    return clean;
  }
  return [];
}

function broadcastOrderChange(scopeKey: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PDF_ORDER_EVENT, { detail: { scopeKey } }));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(PDF_ORDER_CHANNEL);
      ch.postMessage({ scopeKey, ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

export async function fetchPdfOrder(scopeKey: string): Promise<string[]> {
  if (!scopeKey) return [];
  if (!supabase) {
    return getInstantPdfOrder(scopeKey);
  }
  if (!(await ensureSession())) {
    return getInstantPdfOrder(scopeKey);
  }

  try {
    const { data, error } = await supabase
      .from('exam_portions')
      .select('instructions, updated_at')
      .eq('subject_id', `${PDF_ORDER_SENTINEL_PREFIX}${scopeKey}`)
      .order('updated_at', { ascending: false })
      .limit(1);

    const latest = Array.isArray(data) ? data[0] : null;
    if (!error && latest && typeof latest.instructions === 'string') {
      const parsed = JSON.parse(latest.instructions) as { order?: unknown };
      if (Array.isArray(parsed?.order)) {
        const clean = parsed.order
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v) => v.trim());
        writeLocalOrder(scopeKey, clean);
        return clean;
      }
    }
  } catch {
    // Return cached/empty array on miss
  }
  return memoryPdfOrderCache.get(scopeKey) ?? [];
}

export async function savePdfOrder(
  scopeKey: string,
  orderedKeys: string[]
): Promise<{ ok: boolean; error?: string }> {
  const cleanOrder = Array.from(
    new Set(
      orderedKeys
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim())
    )
  );

  if (!supabase) {
    writeLocalOrder(scopeKey, cleanOrder);
    broadcastOrderChange(scopeKey);
    return { ok: true };
  }

  if (!(await ensureSession())) {
    return {
      ok: false,
      error: 'Your session has expired. Please log out and sign in again.',
    };
  }

  try {
    const sentinelKey = `${PDF_ORDER_SENTINEL_PREFIX}${scopeKey}`;
    const payload = JSON.stringify({
      order: cleanOrder,
      updatedAt: new Date().toISOString(),
    });

    const { data: authData } = await supabase.auth.getUser();
    const { data: existingRows, error: selectErr } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', sentinelKey)
      .order('updated_at', { ascending: false });

    if (selectErr) {
      return {
        ok: false,
        error: sanitizeErrorMessage(selectErr.message, 'Unable to save PDF order.'),
      };
    }

    const rows = Array.isArray(existingRows) ? existingRows : [];
    const primaryId = rows[0]?.id as string | undefined;

    if (primaryId) {
      const { error: upErr } = await supabase
        .from('exam_portions')
        .update({
          instructions: payload,
          updated_at: new Date().toISOString(),
        })
        .eq('id', primaryId);
      if (upErr) {
        return {
          ok: false,
          error: sanitizeErrorMessage(upErr.message, 'Unable to save PDF order.'),
        };
      }
      if (rows.length > 1) {
        const extraIds = rows
          .slice(1)
          .map((r) => String(r.id || ''))
          .filter(Boolean);
        if (extraIds.length > 0) {
          await supabase.from('exam_portions').delete().in('id', extraIds);
        }
      }
    } else {
      const { error: insErr } = await supabase.from('exam_portions').insert([
        {
          subject_id: sentinelKey,
          title: scopeKey,
          instructions: payload,
          created_by: authData?.user?.id || null,
        },
      ]);
      if (insErr) {
        return {
          ok: false,
          error: sanitizeErrorMessage(insErr.message, 'Unable to save PDF order.'),
        };
      }
    }

    writeLocalOrder(scopeKey, cleanOrder);
    broadcastOrderChange(scopeKey);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save PDF order.'
      ),
    };
  }
}

export function subscribePdfOrder(
  scopeKey: string,
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined' || !scopeKey) return () => {};
  let timer: number | null = null;
  const trigger = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onUpdate();
    }, 140);
  };

  const handleEvent = (ev: Event) => {
    const ce = ev as CustomEvent<{ scopeKey?: string }>;
    if (!ce.detail?.scopeKey || ce.detail.scopeKey === scopeKey) trigger();
  };

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(PDF_ORDER_CHANNEL);
      ch.onmessage = (ev) => {
        const d = ev.data as { scopeKey?: string } | null;
        if (!d?.scopeKey || d.scopeKey === scopeKey) trigger();
      };
    } catch {
      ch = null;
    }
  }

  let active = true;
  let rt: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    void ensureSession().then((authed) => {
      if (!active || !authed || !supabase) return;
      rt = supabase
        .channel(`pdf-order-${scopeKey.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Math.random().toString(36).slice(2, 7)}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'exam_portions',
            filter: `subject_id=eq.${PDF_ORDER_SENTINEL_PREFIX}${scopeKey}`,
          },
          trigger
        )
        .subscribe();
    });
  }

  window.addEventListener(PDF_ORDER_EVENT, handleEvent as EventListener);
  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(PDF_ORDER_EVENT, handleEvent as EventListener);
    if (ch) {
      try {
        ch.close();
      } catch {
        // Ignore
      }
    }
    if (rt && supabase) {
      void supabase.removeChannel(rt);
    }
  };
}

export function applySavedOrder<T>(
  items: T[],
  orderedKeys: string[],
  getKey: (item: T) => string
): T[] {
  if (!Array.isArray(orderedKeys) || orderedKeys.length === 0 || items.length <= 1) {
    return items;
  }
  const indexMap = new Map<string, number>();
  orderedKeys.forEach((k, idx) => indexMap.set(k, idx));

  const ordered: Array<{ item: T; orderIdx: number; origIdx: number }> = items.map(
    (item, origIdx) => {
      const k = getKey(item);
      const foundIdx = indexMap.get(k);
      return {
        item,
        orderIdx: foundIdx !== undefined ? foundIdx : Number.MAX_SAFE_INTEGER,
        origIdx,
      };
    }
  );

  ordered.sort((a, b) => {
    if (a.orderIdx !== b.orderIdx) return a.orderIdx - b.orderIdx;
    return a.origIdx - b.origIdx;
  });

  return ordered.map((entry) => entry.item);
}

export function reorderKeysByStep(
  keys: string[],
  index: number,
  direction: -1 | 1
): string[] {
  const target = index + direction;
  if (index < 0 || index >= keys.length || target < 0 || target >= keys.length) {
    return keys;
  }
  const next = [...keys];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function reorderKeysByIndex(
  keys: string[],
  fromIndex: number,
  toIndex: number
): string[] {
  if (
    fromIndex < 0 ||
    fromIndex >= keys.length ||
    toIndex < 0 ||
    toIndex >= keys.length ||
    fromIndex === toIndex
  ) {
    return keys;
  }
  const next = [...keys];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Deterministic fallback order for Sample Practice Papers when no Admin custom order is saved yet:
 * Practice / Sample Question Papers always appear ABOVE Solution / Answer Keys, and older items
 * (or lower numbered items) appear first so newly uploaded Solutions never jump above Practice Paper 1.
 */
export function sortSamplePapersDefault<
  T extends { title?: string; fileName?: string; createdAt?: string; id?: string }
>(papers: T[]): T[] {
  if (papers.length <= 1) return papers;

  const isSolutionLike = (item: T): boolean => {
    const label = `${item.title || ''} ${item.fileName || ''}`.trim();
    return /\b(solution|solutions|answer|answers|marking\s*scheme|key)\b/i.test(label);
  };

  const extractNumber = (item: T): number => {
    const label = `${item.title || ''} ${item.fileName || ''}`.trim();
    const match = label.match(/\b(?:paper|set|part|test|sample|solution)?\s*[-_#]?(\d+)\b/i);
    if (match && match[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    return Number.MAX_SAFE_INTEGER;
  };

  const toTime = (item: T): number => {
    const ts = item.createdAt ? Date.parse(item.createdAt) : Number.NaN;
    return Number.isFinite(ts) ? ts : 0;
  };

  return [...papers].sort((a, b) => {
    const solA = isSolutionLike(a) ? 1 : 0;
    const solB = isSolutionLike(b) ? 1 : 0;
    if (solA !== solB) return solA - solB;

    const numA = extractNumber(a);
    const numB = extractNumber(b);
    if (numA !== numB) return numA - numB;

    const timeA = toTime(a);
    const timeB = toTime(b);
    if (timeA !== timeB) return timeA - timeB;

    return String(a.title || a.id || '').localeCompare(String(b.title || b.id || ''));
  });
}
