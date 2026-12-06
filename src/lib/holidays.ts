import { supabase } from './supabase';
import { sanitizeErrorMessage } from './errorUtils';
import { cachedFetch, invalidateCache } from './queryCache';

export type HolidayType = 'Festival' | 'National' | 'Vacation';
export type HolidayStatus = 'active' | 'withdrawn';

export interface HolidayRecord {
  id: string;
  date: string;
  day: string;
  holiday_name: string;
  type: HolidayType;
  is_withdrawn?: boolean;
  status?: HolidayStatus;
  created_at?: string;
}

export const ATTACHED_HOLIDAY_RECORDS: HolidayRecord[] = [
  {
    id: 'holiday-1',
    date: '25.12.2026',
    day: 'Friday',
    holiday_name: 'Christmas',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-2',
    date: '19.02.2027',
    day: 'Friday',
    holiday_name: 'Shivaji Jayanti',
    type: 'National',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-3',
    date: '06.03.2027',
    day: 'Saturday',
    holiday_name: 'Mahashivratri',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-4',
    date: '10.03.2027',
    day: 'Wednesday',
    holiday_name: 'Ramzan Eid',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-5',
    date: '23.03.2027',
    day: 'Tuesday',
    holiday_name: 'Dhulivandan',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-6',
    date: '26.03.2027',
    day: 'Friday',
    holiday_name: 'Good Friday',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-7',
    date: '07.04.2027',
    day: 'Wednesday',
    holiday_name: 'Gudhi Padwa',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-8',
    date: '14.04.2027',
    day: 'Wednesday',
    holiday_name: 'Dr. Babasaheb Ambedkar Jayanti',
    type: 'National',
    is_withdrawn: false,
    status: 'active',
  },
  {
    id: 'holiday-9',
    date: '15.04.2027',
    day: 'Thursday',
    holiday_name: 'Shri Ram Navami',
    type: 'Festival',
    is_withdrawn: false,
    status: 'active',
  },
];

export function parseHolidaySortKey(dateStr: string): number {
  const ddmmyyyy = dateStr.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]);
    let year = Number(ddmmyyyy[3]);
    if (year < 100) year += 2000;
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return year * 10000 + month * 100 + day;
    }
  }

  const iso = dateStr.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return year * 10000 + month * 100 + day;
    }
  }

  return Number.MAX_SAFE_INTEGER;
}

const LEGACY_REMOVED_SEEDED_HOLIDAYS = new Set([
  '26.01.2026::republic day',
  '01.05.2026::maharashtra day',
  '17.07.2026::ashadhi ekadashi',
  '15.08.2026::independence day',
  '28.08.2026::raksha bandhan',
  '14.09.2026::ganesh chaturthi',
  '25.09.2026::anant chaturdashi',
  '02.10.2026::mahatma gandhi jayanti',
  '20.10.2026::dussehra',
  '06.11.2026 to 20.11.2026::diwali vacation',
  '24.11.2026::guru nanak jayanti',
]);

function isRemovedLegacyHoliday(item: HolidayRecord): boolean {
  const cleanName = item.holiday_name.trim().toLowerCase();
  if (cleanName === 'summer vacation') return true;
  const key = `${item.date.trim().toLowerCase()}::${cleanName}`;
  return LEGACY_REMOVED_SEEDED_HOLIDAYS.has(key);
}

export function sortHolidaysChronologically(list: HolidayRecord[]): HolidayRecord[] {
  return [...list]
    .filter((item) => !isRemovedLegacyHoliday(item))
    .sort((a, b) => parseHolidaySortKey(a.date) - parseHolidaySortKey(b.date));
}

function toSafeString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function normalizeHolidayType(value: unknown): HolidayType {
  const lower = toSafeString(value).toLowerCase();
  if (lower === 'national') return 'National';
  if (lower === 'vacation') return 'Vacation';
  return 'Festival';
}

function normalizeHolidayRow(
  row: Record<string, unknown>,
  index: number
): HolidayRecord {
  const id = toSafeString(row.id) || `holiday-${index}`;
  const date =
    toSafeString(row.date) ||
    toSafeString(row.Date) ||
    toSafeString(row.holiday_date);
  const day = toSafeString(row.day) || toSafeString(row.Day);
  let holidayName =
    toSafeString(row.holiday_name) ||
    toSafeString(row['Holiday Name']) ||
    toSafeString(row.name) ||
    toSafeString(row.title);
  if (date === '19.02.2027' && holidayName.toLowerCase() === 'shiv jayanti') {
    holidayName = 'Shivaji Jayanti';
  } else if (date === '07.04.2027' && holidayName.toLowerCase() === 'gudi padwa') {
    holidayName = 'Gudhi Padwa';
  }
  const type = normalizeHolidayType(row.type ?? row.Type);
  const rawStatus = toSafeString(row.status).toLowerCase();
  const isWithdrawn = row.is_withdrawn === true || rawStatus === 'withdrawn';
  const status: HolidayStatus = isWithdrawn ? 'withdrawn' : 'active';
  const createdAt = toSafeString(row.created_at) || undefined;

  return {
    id,
    date,
    day,
    holiday_name: holidayName,
    type,
    is_withdrawn: isWithdrawn,
    status,
    created_at: createdAt,
  };
}

function isMissingTableError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  );
}

function isMissingColumnError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    lower.includes('column') ||
    lower.includes('schema cache')
  );
}

export async function fetchHolidays(options?: {
  includeWithdrawn?: boolean;
}): Promise<{
  ok: boolean;
  holidays: HolidayRecord[];
  usingAttachedFallback?: boolean;
  error?: string;
}> {
  const includeWithdrawn = Boolean(options?.includeWithdrawn);

  if (!supabase) {
    return {
      ok: true,
      holidays: ATTACHED_HOLIDAY_RECORDS,
      usingAttachedFallback: true,
    };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    return {
      ok: true,
      holidays: ATTACHED_HOLIDAY_RECORDS,
      usingAttachedFallback: true,
    };
  }

  return cachedFetch(`holidays:${includeWithdrawn ? 'all' : 'active'}`, 120_000, async () => {
    if (!supabase) {
      return {
        ok: true,
        holidays: ATTACHED_HOLIDAY_RECORDS,
        usingAttachedFallback: true,
      };
    }

    const { data, error } = await supabase
      .from('holidays')
      .select('*')
      .order('created_at', { ascending: true });

    let rawRows: Record<string, unknown>[] = [];

    if (error) {
      if (isMissingTableError(error.message, (error as { code?: string }).code)) {
        return {
          ok: true,
          holidays: ATTACHED_HOLIDAY_RECORDS,
          usingAttachedFallback: true,
        };
      }

      const fallback = await supabase.from('holidays').select('*');
      if (fallback.error) {
        if (
          isMissingTableError(
            fallback.error.message,
            (fallback.error as { code?: string }).code
          )
        ) {
          return {
            ok: true,
            holidays: ATTACHED_HOLIDAY_RECORDS,
            usingAttachedFallback: true,
          };
        }
        return {
          ok: false,
          holidays: [],
          error: sanitizeErrorMessage(fallback.error.message, 'Unable to load holidays.'),
        };
      }

      rawRows = (fallback.data || []) as Record<string, unknown>[];
    } else {
      rawRows = (data || []) as Record<string, unknown>[];
    }

    const normalized = sortHolidaysChronologically(
      rawRows.map((row, idx) => normalizeHolidayRow(row, idx))
    );
    const filtered = includeWithdrawn
      ? normalized
      : normalized.filter((item) => !item.is_withdrawn && item.status !== 'withdrawn');

    return {
      ok: true,
      holidays: filtered,
      usingAttachedFallback: false,
    };
  });
}

export async function createHoliday(payload: {
  date: string;
  day: string;
  holiday_name: string;
  type?: HolidayType;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Holiday service is currently offline.' };
  }

  const baseRow = {
    date: payload.date.trim(),
    day: payload.day.trim(),
    holiday_name: payload.holiday_name.trim(),
    type: payload.type || 'Festival',
  };

  let { error } = await supabase.from('holidays').insert([
    {
      ...baseRow,
      is_withdrawn: false,
      status: 'active',
    },
  ]);

  if (error && isMissingColumnError(error.message, (error as { code?: string }).code)) {
    const retry = await supabase.from('holidays').insert([baseRow]);
    error = retry.error;
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to save holiday.') };
  }

  invalidateCache('holidays:');
  return { ok: true };
}

export async function updateHoliday(
  id: string,
  payload: {
    date: string;
    day: string;
    holiday_name: string;
    type?: HolidayType;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Holiday service is currently offline.' };
  }

  const updateFields: Record<string, unknown> = {
    date: payload.date.trim(),
    day: payload.day.trim(),
    holiday_name: payload.holiday_name.trim(),
  };
  if (payload.type) {
    updateFields.type = payload.type;
  }

  const { error } = await supabase
    .from('holidays')
    .update(updateFields)
    .eq('id', id);

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to update holiday.') };
  }

  invalidateCache('holidays:');
  return { ok: true };
}

export async function withdrawHoliday(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Holiday service is currently offline.' };
  }
  const trimmedId = id.trim();
  if (!trimmedId) {
    return { ok: false, error: 'Invalid holiday selected.' };
  }

  let { error } = await supabase
    .from('holidays')
    .update({
      is_withdrawn: true,
      status: 'withdrawn',
    })
    .eq('id', trimmedId);

  if (error && isMissingColumnError(error.message, (error as { code?: string }).code)) {
    const retryFlagOnly = await supabase
      .from('holidays')
      .update({ is_withdrawn: true })
      .eq('id', trimmedId);
    error = retryFlagOnly.error;

    if (error && isMissingColumnError(error.message, (error as { code?: string }).code)) {
      return {
        ok: false,
        error: 'Holiday withdrawal requires the latest SQL update before withdrawing records.',
      };
    }
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to withdraw holiday.') };
  }

  invalidateCache('holidays:');
  return { ok: true };
}

export async function restoreHoliday(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Holiday service is currently offline.' };
  }
  const trimmedId = id.trim();
  if (!trimmedId) {
    return { ok: false, error: 'Invalid holiday selected.' };
  }

  let { error } = await supabase
    .from('holidays')
    .update({
      is_withdrawn: false,
      status: 'active',
    })
    .eq('id', trimmedId);

  if (error && isMissingColumnError(error.message, (error as { code?: string }).code)) {
    const retry = await supabase
      .from('holidays')
      .update({ is_withdrawn: false })
      .eq('id', trimmedId);
    error = retry.error;
  }

  if (error) {
    return { ok: false, error: sanitizeErrorMessage(error.message, 'Unable to restore holiday.') };
  }

  invalidateCache('holidays:');
  return { ok: true };
}

export function subscribeHolidays(onUpdate: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  let debounceTimer: number | null = null;
  const trigger = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      invalidateCache('holidays:');
      onUpdate();
    }, 150);
  };

  const channel = client
    .channel(`holidays-live-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'holidays' },
      trigger
    )
    .subscribe();

  return () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void client.removeChannel(channel);
  };
}

export const MONTH_OPTIONS = [
  { value: 'all', label: 'All Months' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export function matchesHolidayMonth(dateStr: string, monthCode: string): boolean {
  if (monthCode === 'all') return true;
  const targetMonth = Number(monthCode);
  if (!Number.isFinite(targetMonth)) return true;

  // Extract DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY date tokens
  const matches = [...dateStr.matchAll(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/g)];
  if (matches.length > 0) {
    const months = matches.map((m) => Number(m[2]));
    if (months.includes(targetMonth)) return true;
    // Handle range such as "02.05.2027 to 14.06.2027"
    if (months.length >= 2) {
      const start = months[0];
      const end = months[months.length - 1];
      if (start <= end && targetMonth >= start && targetMonth <= end) {
        return true;
      }
    }
    return false;
  }

  // Fallback for ISO YYYY-MM-DD
  const isoMatches = [...dateStr.matchAll(/(\d{4})-(\d{1,2})-(\d{1,2})/g)];
  if (isoMatches.length > 0) {
    return isoMatches.some((m) => Number(m[2]) === targetMonth);
  }

  return false;
}
