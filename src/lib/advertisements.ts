import { supabase } from './supabase';

export interface SiteAdvertisement {
  id: string;
  text: string;
  isPublished: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const ADVERTISEMENT_SYNC_EVENT = 'fyjc-advertisement-updated';
const ADVERTISEMENT_CHANNEL = 'fyjc-advertisement-sync-channel';

function notifyAdvertisementUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ADVERTISEMENT_SYNC_EVENT));
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(ADVERTISEMENT_CHANNEL);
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

export function getFallbackFreezeAdvertisement(): SiteAdvertisement | null {
  return null;
}

export async function fetchActiveAdvertisement(): Promise<{
  advertisement: SiteAdvertisement | null;
  serverNowMs: number;
}> {
  if (typeof window === 'undefined') {
    return {
      advertisement: null,
      serverNowMs: Date.now(),
    };
  }

  try {
    const res = await fetch('/api/advertisement/active', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        advertisement?: SiteAdvertisement | null;
        serverNow?: string;
      };
      const serverNowMs =
        typeof data.serverNow === 'string' && Number.isFinite(Date.parse(data.serverNow))
          ? Date.parse(data.serverNow)
          : Date.now();
      return {
        advertisement: data.advertisement ?? null,
        serverNowMs,
      };
    }
  } catch {
    // Fall through to Supabase RPC fallback
  }

  if (supabase) {
    try {
      const rpcRes = await supabase.rpc('get_active_advertisement');
      if (!rpcRes.error) {
        return {
          advertisement: (rpcRes.data as SiteAdvertisement | null) ?? null,
          serverNowMs: Date.now(),
        };
      }
    } catch {
      // Ignore RPC fallback failure
    }
  }

  return {
    advertisement: null,
    serverNowMs: Date.now(),
  };
}

export async function fetchAdminAdvertisements(): Promise<{
  ok: boolean;
  advertisements: SiteAdvertisement[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return {
      ok: false,
      advertisements: [],
      error: 'Admin session expired. Please log in again.',
    };
  }

  try {
    const res = await fetch('/api/admin/advertisements', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      advertisements?: SiteAdvertisement[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        advertisements: [],
        error: data.error || 'Unable to load advertisements.',
      };
    }
    return {
      ok: true,
      advertisements: Array.isArray(data.advertisements) ? data.advertisements : [],
    };
  } catch {
    return {
      ok: false,
      advertisements: [],
      error: 'Unable to reach advertisement service.',
    };
  }
}

export async function createAdminAdvertisement(payload: {
  text: string;
  isPublished: boolean;
  expiresAt?: string | null;
}): Promise<{
  ok: boolean;
  advertisements?: SiteAdvertisement[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch('/api/admin/advertisements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      advertisements?: SiteAdvertisement[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to add advertisement.' };
    }
    notifyAdvertisementUpdated();
    return { ok: true, advertisements: data.advertisements || [] };
  } catch {
    return { ok: false, error: 'Unable to reach advertisement service.' };
  }
}

export async function updateAdminAdvertisement(
  id: string,
  payload: {
    text?: string;
    isPublished?: boolean;
    expiresAt?: string | null;
  }
): Promise<{
  ok: boolean;
  advertisements?: SiteAdvertisement[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch(`/api/admin/advertisements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      advertisements?: SiteAdvertisement[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to update advertisement.' };
    }
    notifyAdvertisementUpdated();
    return { ok: true, advertisements: data.advertisements || [] };
  } catch {
    return { ok: false, error: 'Unable to reach advertisement service.' };
  }
}

export async function deleteAdminAdvertisement(id: string): Promise<{
  ok: boolean;
  advertisements?: SiteAdvertisement[];
  error?: string;
}> {
  const token = await getAdminBearerToken();
  if (!token) {
    return { ok: false, error: 'Admin session expired. Please log in again.' };
  }

  try {
    const res = await fetch(`/api/admin/advertisements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      advertisements?: SiteAdvertisement[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to delete advertisement.' };
    }
    notifyAdvertisementUpdated();
    return { ok: true, advertisements: data.advertisements || [] };
  } catch {
    return { ok: false, error: 'Unable to reach advertisement service.' };
  }
}

export function subscribeAdvertisementUpdates(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = () => onUpdate();
  window.addEventListener(ADVERTISEMENT_SYNC_EVENT, onLocal);

  let channel: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(ADVERTISEMENT_CHANNEL);
      channel.onmessage = () => onUpdate();
    }
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener(ADVERTISEMENT_SYNC_EVENT, onLocal);
    if (channel) {
      channel.close();
    }
  };
}
