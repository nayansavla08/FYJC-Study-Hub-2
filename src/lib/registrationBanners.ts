import { isFrozenAtTimestamp } from './accessControl';
import { supabase } from './supabase';

export interface RegistrationClosedBanner {
  id: string;
  text: string;
  bannerDate: string;
  bannerTime: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_REGISTRATION_BANNER_ID = 'banner_registration_closed_default';
export const DEFAULT_REGISTRATION_BANNER_TEXT =
  'Registration will start on 12 December 2026 at 9 PM';

const REG_BANNER_SYNC_EVENT = 'fyjc-registration-banner-updated';
const REG_BANNER_CHANNEL = 'fyjc-registration-banner-sync-channel';

function notifyRegistrationBannerUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REG_BANNER_SYNC_EVENT));
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(REG_BANNER_CHANNEL);
      ch.postMessage({ updatedAt: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

async function getAdminBearerToken(): Promise<string> {
  if (!supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || '';
  } catch {
    return '';
  }
}

export function formatBannerDateTimeSentence(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) && !/^\d{2}:\d{2}$/.test(cleanTime)) {
    return DEFAULT_REGISTRATION_BANNER_TEXT;
  }

  let formattedDate = '12 December 2026';
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const [y, m, d] = cleanDate.split('-').map(Number);
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    if (y && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      formattedDate = `${d} ${months[m - 1]} ${y}`;
    }
  }

  let formattedTime = '9 PM';
  if (/^\d{2}:\d{2}$/.test(cleanTime)) {
    const [hh, mm] = cleanTime.split(':').map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      const period = hh >= 12 ? 'PM' : 'AM';
      const hour12 = hh % 12 === 0 ? 12 : hh % 12;
      formattedTime = mm === 0 ? `${hour12} ${period}` : `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
    }
  }

  return `Registration will start on ${formattedDate} at ${formattedTime}`;
}

export function getFallbackRegistrationBanner(
  nowMs = Date.now()
): RegistrationClosedBanner | null {
  if (!isFrozenAtTimestamp(nowMs)) {
    return null;
  }
  return {
    id: DEFAULT_REGISTRATION_BANNER_ID,
    text: DEFAULT_REGISTRATION_BANNER_TEXT,
    bannerDate: '2026-12-12',
    bannerTime: '21:00',
    isPublished: true,
    createdAt: '2026-12-09T09:10:00.000Z',
    updatedAt: '2026-12-09T09:10:00.000Z',
  };
}

export async function fetchActiveRegistrationBanner(): Promise<RegistrationClosedBanner | null> {
  if (typeof window === 'undefined') {
    return getFallbackRegistrationBanner();
  }

  try {
    const res = await fetch('/api/registration-banner/active', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        banner?: RegistrationClosedBanner | null;
      };
      return data.banner ?? null;
    }
  } catch {
    // Fall back safely
  }

  return getFallbackRegistrationBanner();
}

export async function fetchAdminRegistrationBanners(): Promise<{
  ok: boolean;
  banners: RegistrationClosedBanner[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return {
      ok: false,
      banners: [],
      error: 'Admin session expired. Please log in again.',
    };
  }

  try {
    const res = await fetch('/api/admin/registration-banners', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      banners?: RegistrationClosedBanner[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        banners: [],
        error: data.error || 'Unable to load registration banners.',
      };
    }
    return {
      ok: true,
      banners: Array.isArray(data.banners) ? data.banners : [],
    };
  } catch {
    return {
      ok: false,
      banners: [],
      error: 'Unable to reach registration banner service.',
    };
  }
}

export async function createAdminRegistrationBanner(payload: {
  text: string;
  bannerDate?: string;
  bannerTime?: string;
  isPublished: boolean;
}): Promise<{
  ok: boolean;
  banners?: RegistrationClosedBanner[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch('/api/admin/registration-banners', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      banners?: RegistrationClosedBanner[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to add registration banner.' };
    }
    notifyRegistrationBannerUpdated();
    return { ok: true, banners: data.banners || [] };
  } catch {
    return { ok: false, error: 'Unable to reach registration banner service.' };
  }
}

export async function updateAdminRegistrationBanner(
  id: string,
  payload: {
    text?: string;
    bannerDate?: string;
    bannerTime?: string;
    isPublished?: boolean;
  }
): Promise<{
  ok: boolean;
  banners?: RegistrationClosedBanner[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch(`/api/admin/registration-banners/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      banners?: RegistrationClosedBanner[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to update registration banner.' };
    }
    notifyRegistrationBannerUpdated();
    return { ok: true, banners: data.banners || [] };
  } catch {
    return { ok: false, error: 'Unable to reach registration banner service.' };
  }
}

export async function deleteAdminRegistrationBanner(id: string): Promise<{
  ok: boolean;
  banners?: RegistrationClosedBanner[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch(`/api/admin/registration-banners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      banners?: RegistrationClosedBanner[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to delete registration banner.' };
    }
    notifyRegistrationBannerUpdated();
    return { ok: true, banners: data.banners || [] };
  } catch {
    return { ok: false, error: 'Unable to reach registration banner service.' };
  }
}

export function subscribeRegistrationBannerUpdates(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = () => onUpdate();
  window.addEventListener(REG_BANNER_SYNC_EVENT, onLocal);

  let channel: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(REG_BANNER_CHANNEL);
      channel.onmessage = () => onUpdate();
    }
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener(REG_BANNER_SYNC_EVENT, onLocal);
    if (channel) {
      channel.close();
    }
  };
}
