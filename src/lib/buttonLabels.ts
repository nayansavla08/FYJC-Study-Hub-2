import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';

export interface ButtonLabelRecord {
  button_id: string;
  section: string;
  pdf_id: string | null;
  button_name: string;
  updated_at: string;
}

export type ButtonLabelsMap = Record<string, ButtonLabelRecord>;

export const MAX_BUTTON_LABEL_LENGTH = 80;
const LOCAL_BUTTON_LABELS_KEY = 'fyjc_button_labels_v1';
const BUTTON_LABELS_EVENT = 'fyjc-button-labels-changed';
const BUTTON_LABELS_CHANNEL = 'fyjc_button_labels_updates';

let memoryLabelsMap: ButtonLabelsMap | null = null;
let inFlightLabelsFetch: Promise<{ ok: boolean; labels: ButtonLabelsMap; tableMissing?: boolean }> | null =
  null;

export function sanitizeButtonLabelInput(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_BUTTON_LABEL_LENGTH);
}

export function sanitizeButtonId(raw: string): string {
  return raw.trim().slice(0, 240);
}

export function sanitizeButtonSection(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 120);
  return clean || 'General';
}

export function sanitizePdfId(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().slice(0, 160);
  return clean || null;
}

function normalizeButtonLabelRecord(row: unknown): ButtonLabelRecord | null {
  if (!row || typeof row !== 'object') return null;
  const rec = row as Record<string, unknown>;
  const buttonId = typeof rec.button_id === 'string' ? sanitizeButtonId(rec.button_id) : '';
  const buttonName =
    typeof rec.button_name === 'string' ? sanitizeButtonLabelInput(rec.button_name) : '';
  if (!buttonId || !buttonName) return null;
  const section =
    typeof rec.section === 'string' ? sanitizeButtonSection(rec.section) : 'General';
  const pdfId = typeof rec.pdf_id === 'string' ? sanitizePdfId(rec.pdf_id) : null;
  const updatedAt =
    typeof rec.updated_at === 'string' && rec.updated_at.trim()
      ? rec.updated_at.trim()
      : new Date().toISOString();
  return {
    button_id: buttonId,
    section,
    pdf_id: pdfId,
    button_name: buttonName,
    updated_at: updatedAt,
  };
}

function normalizeLabelsMap(raw: unknown): ButtonLabelsMap {
  const map: ButtonLabelsMap = {};
  if (!raw || typeof raw !== 'object') return map;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const normalized = normalizeButtonLabelRecord(item);
      if (normalized) {
        map[normalized.button_id] = normalized;
      }
    }
    return map;
  }
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (val && typeof val === 'object') {
      const candidate = normalizeButtonLabelRecord({
        ...(val as Record<string, unknown>),
        button_id: (val as Record<string, unknown>).button_id ?? key,
      });
      if (candidate) {
        map[candidate.button_id] = candidate;
      }
    }
  }
  return map;
}

export function readLocalButtonLabels(): ButtonLabelsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_BUTTON_LABELS_KEY);
    if (!raw) return {};
    return normalizeLabelsMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function getInstantButtonLabels(): ButtonLabelsMap {
  if (memoryLabelsMap) return memoryLabelsMap;
  const local = readLocalButtonLabels();
  memoryLabelsMap = local;
  return local;
}

function writeLocalButtonLabels(map: ButtonLabelsMap): void {
  memoryLabelsMap = map;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_BUTTON_LABELS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastButtonLabelsChange(): void {
  inFlightLabelsFetch = null;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BUTTON_LABELS_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(BUTTON_LABELS_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

function isMissingButtonLabelsTableError(message?: string, code?: string): boolean {
  const lower = (message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('button_labels') && (lower.includes('schema cache') || lower.includes('does not exist'))
  );
}

export function resolveButtonLabelText(
  labels: ButtonLabelsMap,
  buttonId: string,
  defaultLabel: string
): string {
  const cleanId = sanitizeButtonId(buttonId);
  if (!cleanId) return defaultLabel;
  const rec = labels[cleanId];
  if (rec && rec.button_name.trim()) {
    return rec.button_name;
  }
  return defaultLabel;
}

export async function fetchButtonLabels(): Promise<{
  ok: boolean;
  labels: ButtonLabelsMap;
  tableMissing?: boolean;
}> {
  if (!supabase) {
    return { ok: true, labels: getInstantButtonLabels() };
  }

  if (inFlightLabelsFetch) {
    return inFlightLabelsFetch;
  }

  inFlightLabelsFetch = (async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user) {
        return { ok: true, labels: getInstantButtonLabels() };
      }

      const { data, error } = await supabase
        .from('button_labels')
        .select('button_id, section, pdf_id, button_name, updated_at');

      if (error) {
        if (isMissingButtonLabelsTableError(error.message, (error as { code?: string }).code)) {
          return { ok: true, labels: getInstantButtonLabels(), tableMissing: true };
        }
        return { ok: false, labels: getInstantButtonLabels() };
      }

      const normalized = normalizeLabelsMap(data || []);
      writeLocalButtonLabels(normalized);
      return { ok: true, labels: normalized };
    } catch {
      return { ok: false, labels: getInstantButtonLabels() };
    }
  })();

  try {
    return await inFlightLabelsFetch;
  } finally {
    inFlightLabelsFetch = null;
  }
}

export interface SaveButtonLabelPayload {
  buttonId: string;
  section: string;
  pdfId?: string | null;
  buttonName: string;
}

export async function saveButtonLabel(
  payload: SaveButtonLabelPayload
): Promise<{
  ok: boolean;
  labels: ButtonLabelsMap;
  record?: ButtonLabelRecord;
  error?: string;
}> {
  const buttonId = sanitizeButtonId(payload.buttonId);
  const buttonName = sanitizeButtonLabelInput(payload.buttonName);
  const section = sanitizeButtonSection(payload.section);
  const pdfId = sanitizePdfId(payload.pdfId);

  if (!buttonId) {
    return { ok: false, labels: getInstantButtonLabels(), error: 'Invalid button identifier.' };
  }
  if (!buttonName) {
    return { ok: false, labels: getInstantButtonLabels(), error: 'Button name cannot be empty.' };
  }

  const nowIso = new Date().toISOString();
  const nextRecord: ButtonLabelRecord = {
    button_id: buttonId,
    section,
    pdf_id: pdfId,
    button_name: buttonName,
    updated_at: nowIso,
  };

  const prevLabels = { ...getInstantButtonLabels() };
  const optimisticLabels: ButtonLabelsMap = {
    ...prevLabels,
    [buttonId]: nextRecord,
  };

  // Instant UI + local persistence update
  writeLocalButtonLabels(optimisticLabels);
  broadcastButtonLabelsChange();

  if (!supabase) {
    return { ok: true, labels: optimisticLabels, record: nextRecord };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      writeLocalButtonLabels(prevLabels);
      broadcastButtonLabelsChange();
      return {
        ok: false,
        labels: prevLabels,
        error: 'Admin session expired. Please log in again.',
      };
    }

    const { data, error } = await supabase
      .from('button_labels')
      .upsert(
        [
          {
            button_id: buttonId,
            section,
            pdf_id: pdfId,
            button_name: buttonName,
            updated_at: nowIso,
          },
        ],
        { onConflict: 'button_id' }
      )
      .select('button_id, section, pdf_id, button_name, updated_at')
      .maybeSingle();

    if (error) {
      const code = (error as { code?: string }).code;
      if (isMissingButtonLabelsTableError(error.message, code)) {
        return {
          ok: true,
          labels: optimisticLabels,
          record: nextRecord,
          error:
            'Saved locally for this browser. Run the button_labels SQL migration in Supabase to sync for all students.',
        };
      }
      writeLocalButtonLabels(prevLabels);
      broadcastButtonLabelsChange();
      return {
        ok: false,
        labels: prevLabels,
        error: sanitizeErrorMessage(error.message, 'Unable to save button name.'),
      };
    }

    const savedRec = normalizeButtonLabelRecord(data) || nextRecord;
    const syncedLabels: ButtonLabelsMap = {
      ...getInstantButtonLabels(),
      [savedRec.button_id]: savedRec,
    };
    writeLocalButtonLabels(syncedLabels);
    broadcastButtonLabelsChange();

    return { ok: true, labels: syncedLabels, record: savedRec };
  } catch (err) {
    writeLocalButtonLabels(prevLabels);
    broadcastButtonLabelsChange();
    return {
      ok: false,
      labels: prevLabels,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save button name.'
      ),
    };
  }
}

export async function resetButtonLabel(buttonIdInput: string): Promise<{
  ok: boolean;
  labels: ButtonLabelsMap;
  error?: string;
}> {
  const buttonId = sanitizeButtonId(buttonIdInput);
  if (!buttonId) {
    return { ok: false, labels: getInstantButtonLabels(), error: 'Invalid button identifier.' };
  }

  const prevLabels = { ...getInstantButtonLabels() };
  const nextLabels = { ...prevLabels };
  delete nextLabels[buttonId];

  writeLocalButtonLabels(nextLabels);
  broadcastButtonLabelsChange();

  if (!supabase) {
    return { ok: true, labels: nextLabels };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      writeLocalButtonLabels(prevLabels);
      broadcastButtonLabelsChange();
      return {
        ok: false,
        labels: prevLabels,
        error: 'Admin session expired. Please log in again.',
      };
    }

    const { error } = await supabase
      .from('button_labels')
      .delete()
      .eq('button_id', buttonId);

    if (error) {
      const code = (error as { code?: string }).code;
      if (isMissingButtonLabelsTableError(error.message, code)) {
        return { ok: true, labels: nextLabels };
      }
      writeLocalButtonLabels(prevLabels);
      broadcastButtonLabelsChange();
      return {
        ok: false,
        labels: prevLabels,
        error: sanitizeErrorMessage(error.message, 'Unable to reset button name.'),
      };
    }

    broadcastButtonLabelsChange();
    return { ok: true, labels: nextLabels };
  } catch (err) {
    writeLocalButtonLabels(prevLabels);
    broadcastButtonLabelsChange();
    return {
      ok: false,
      labels: prevLabels,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to reset button name.'
      ),
    };
  }
}

export function subscribeButtonLabels(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;
  let debounceTimer: number | null = null;
  let lastFocusSyncAt = 0;

  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (active) onUpdate();
    }, 80);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_BUTTON_LABELS_KEY) trigger();
  };

  const handleVisibilityOrFocus = () => {
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastFocusSyncAt < 3000) return;
    lastFocusSyncAt = now;
    trigger();
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BUTTON_LABELS_CHANNEL);
      channel.onmessage = () => trigger();
    } catch {
      channel = null;
    }
  }

  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  let authSub: { unsubscribe: () => void } | null = null;

  const attachRealtime = () => {
    if (!supabase || !active || rtChannel) return;
    const client = supabase;
    rtChannel = client
      .channel(`button-labels-live-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'button_labels',
        },
        () => {
          trigger();
        }
      )
      .subscribe();
  };

  if (supabase) {
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data?.session?.user) {
        attachRealtime();
      }
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_evt, session) => {
      if (!active) return;
      if (session?.user) {
        attachRealtime();
        trigger();
      }
    });
    authSub = authListener.subscription;
  }

  window.addEventListener(BUTTON_LABELS_EVENT, trigger);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);

  return () => {
    active = false;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    window.removeEventListener(BUTTON_LABELS_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleVisibilityOrFocus);
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close error
      }
    }
    if (authSub) {
      authSub.unsubscribe();
    }
    if (rtChannel && supabase) {
      void supabase.removeChannel(rtChannel);
    }
  };
}
