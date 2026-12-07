import { SUBJECTS, type SubjectItem } from '../constants/studyData';
import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export interface SubjectColorPreset {
  id: string;
  label: string;
  gradient: string;
  swatch: string;
}

export const SUBJECT_COLOR_PRESETS: SubjectColorPreset[] = [
  {
    id: 'blue',
    label: 'Royal Blue',
    gradient: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
    swatch: '#2563EB',
  },
  {
    id: 'emerald',
    label: 'Emerald Green',
    gradient: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
    swatch: '#059669',
  },
  {
    id: 'violet',
    label: 'Violet Purple',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)',
    swatch: '#7C3AED',
  },
  {
    id: 'orange',
    label: 'Sunset Orange',
    gradient: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
    swatch: '#EA580C',
  },
  {
    id: 'cyan',
    label: 'Ocean Cyan',
    gradient: 'linear-gradient(135deg, #0891B2 0%, #0E7490 100%)',
    swatch: '#0891B2',
  },
  {
    id: 'pink',
    label: 'Rose Pink',
    gradient: 'linear-gradient(135deg, #DB2777 0%, #BE185D 100%)',
    swatch: '#DB2777',
  },
  {
    id: 'indigo',
    label: 'Deep Indigo',
    gradient: 'linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)',
    swatch: '#4F46E5',
  },
  {
    id: 'amber',
    label: 'Golden Yellow',
    gradient: 'linear-gradient(135deg, #FACC15 0%, #EAB308 100%)',
    swatch: '#EAB308',
  },
];

export const SUBJECT_ICON_OPTIONS: Array<{ key: SubjectItem['iconKey']; label: string }> = [
  { key: 'bookkeeping', label: 'Ledger & Calculator' },
  { key: 'economics', label: 'Economics Chart' },
  { key: 'ocm', label: 'Business Briefcase' },
  { key: 'sp', label: 'Executive Document' },
  { key: 'mathematics', label: 'Mathematics Symbols' },
  { key: 'english', label: 'English Literature' },
  { key: 'it', label: 'Computer & Code' },
  { key: 'pe', label: 'Sports & Wellness' },
];

const SUBJECTS_SENTINEL_ID = '__subjects_catalog__';
const LOCAL_SUBJECTS_KEY = 'fyjc_subjects_catalog_v1';
const SUBJECTS_EVENT = 'fyjc-subjects-catalog-changed';
const SUBJECTS_CHANNEL = 'fyjc_subjects_catalog_updates';

const VALID_ICON_KEYS = new Set<SubjectItem['iconKey']>([
  'bookkeeping',
  'economics',
  'ocm',
  'sp',
  'mathematics',
  'english',
  'it',
  'pe',
]);

function cloneDefaultSubjects(): SubjectItem[] {
  return SUBJECTS.map((s) => ({
    ...s,
    chapters: s.chapters.map((c) => ({ ...c })),
  }));
}

function normalizeSubjectItems(raw: unknown): SubjectItem[] {
  if (!Array.isArray(raw)) return cloneDefaultSubjects();
  const out: SubjectItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim().replace(/\s+/g, ' ') : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const iconKeyRaw = typeof rec.iconKey === 'string' ? rec.iconKey.trim() : '';
    const iconKey: SubjectItem['iconKey'] = VALID_ICON_KEYS.has(iconKeyRaw as SubjectItem['iconKey'])
      ? (iconKeyRaw as SubjectItem['iconKey'])
      : 'bookkeeping';

    const gradient =
      typeof rec.gradient === 'string' && rec.gradient.trim().startsWith('linear-gradient')
        ? rec.gradient.trim()
        : SUBJECT_COLOR_PRESETS[0].gradient;

    const rawChapters = Array.isArray(rec.chapters) ? rec.chapters : [];
    const chapters = rawChapters
      .map((ch, idx) => {
        if (!ch || typeof ch !== 'object') return null;
        const c = ch as Record<string, unknown>;
        const cid = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `${id}-ch-${idx + 1}`;
        const ctitle = typeof c.title === 'string' && c.title.trim() ? c.title.trim() : '';
        return ctitle ? { id: cid, title: ctitle } : null;
      })
      .filter((x): x is { id: string; title: string } => Boolean(x));

    out.push({
      id,
      name,
      iconKey,
      gradient,
      chapters:
        chapters.length > 0
          ? chapters
          : [
              { id: `${id}-ch-1`, title: `${name} - Core Concepts` },
              { id: `${id}-ch-2`, title: `${name} - Practice & Revision` },
            ],
    });
  }

  return out.length > 0 ? out : cloneDefaultSubjects();
}

export function readLocalSubjectsCatalog(): SubjectItem[] {
  if (typeof window === 'undefined') return cloneDefaultSubjects();
  try {
    const raw = window.localStorage.getItem(LOCAL_SUBJECTS_KEY);
    if (!raw) return cloneDefaultSubjects();
    const parsed = JSON.parse(raw) as unknown;
    return normalizeSubjectItems(parsed);
  } catch {
    return cloneDefaultSubjects();
  }
}

function writeLocalSubjectsCatalog(subjects: SubjectItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastSubjectsChange(): void {
  invalidateCache('subjects_catalog');
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SUBJECTS_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(SUBJECTS_CHANNEL);
      ch.postMessage({ type: 'updated', ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

export async function fetchSubjectsCatalog(): Promise<SubjectItem[]> {
  const local = readLocalSubjectsCatalog();
  if (!supabase) return local;

  return cachedFetch('subjects_catalog', 60_000, async () => {
    if (!supabase) return local;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user) return local;

      const { data, error } = await supabase
        .from('exam_portions')
        .select('instructions')
        .eq('subject_id', SUBJECTS_SENTINEL_ID)
        .maybeSingle();

      if (!error && data && typeof data.instructions === 'string') {
        const parsed = JSON.parse(data.instructions) as { subjects?: unknown };
        if (Array.isArray(parsed?.subjects)) {
          const normalized = normalizeSubjectItems(parsed.subjects);
          writeLocalSubjectsCatalog(normalized);
          return normalized;
        }
      }
    } catch {
      // Fallback gracefully
    }
    return local;
  });
}

export async function saveSubjectsCatalog(
  subjects: SubjectItem[]
): Promise<{ ok: boolean; subjects: SubjectItem[]; error?: string }> {
  const normalized = normalizeSubjectItems(subjects);
  const seenNames = new Set<string>();
  for (const subj of normalized) {
    const clean = subj.name.trim().replace(/\s+/g, ' ');
    if (!clean) {
      return { ok: false, subjects: normalized, error: 'Subject name cannot be empty.' };
    }
    const lower = clean.toLowerCase();
    if (seenNames.has(lower)) {
      return {
        ok: false,
        subjects: normalized,
        error: `Duplicate subject "${clean}" is not allowed.`,
      };
    }
    seenNames.add(lower);
    subj.name = clean;
  }

  writeLocalSubjectsCatalog(normalized);
  if (!supabase) {
    broadcastSubjectsChange();
    return { ok: true, subjects: normalized };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return {
        ok: false,
        subjects: normalized,
        error: 'Session expired. Please log out and sign in again.',
      };
    }

    const payload = JSON.stringify({ subjects: normalized });
    const { data: existing } = await supabase
      .from('exam_portions')
      .select('id')
      .eq('subject_id', SUBJECTS_SENTINEL_ID)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from('exam_portions')
        .update({ instructions: payload, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) {
        return {
          ok: false,
          subjects: normalized,
          error: sanitizeErrorMessage(error.message, 'Unable to save subjects.'),
        };
      }
    } else {
      const { error } = await supabase.from('exam_portions').insert([
        {
          subject_id: SUBJECTS_SENTINEL_ID,
          title: 'Manage Subjects Catalog',
          instructions: payload,
          created_by: sessionData.session.user.id || null,
        },
      ]);
      if (error) {
        return {
          ok: false,
          subjects: normalized,
          error: sanitizeErrorMessage(error.message, 'Unable to save subjects.'),
        };
      }
    }

    broadcastSubjectsChange();
    return { ok: true, subjects: normalized };
  } catch (err) {
    return {
      ok: false,
      subjects: normalized,
      error: sanitizeErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Unable to save subjects.'
      ),
    };
  }
}

export function slugifySubjectId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'subject';
  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function subscribeSubjectsCatalog(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: number | null = null;
  const trigger = () => {
    invalidateCache('subjects_catalog');
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onUpdate();
    }, 100);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_SUBJECTS_KEY) trigger();
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(SUBJECTS_CHANNEL);
      bc.onmessage = () => trigger();
    } catch {
      bc = null;
    }
  }

  let active = true;
  let rt: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || !data?.session?.user || !supabase) return;
      rt = supabase
        .channel(`subjects-catalog-rt-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'exam_portions' },
          trigger
        )
        .subscribe();
    });
  }

  window.addEventListener(SUBJECTS_EVENT, trigger);
  window.addEventListener('storage', handleStorage);

  return () => {
    active = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener(SUBJECTS_EVENT, trigger);
    window.removeEventListener('storage', handleStorage);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore
      }
    }
    if (rt && supabase) {
      void supabase.removeChannel(rt);
    }
  };
}
