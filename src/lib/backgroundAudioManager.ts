import { useSyncExternalStore } from 'react';

export interface BackgroundAudioSnapshot {
  trackKey: string | null;
  sourceVersion: string | null;
  subjectId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  error: string | null;
}

const INITIAL_SNAPSHOT: BackgroundAudioSnapshot = {
  trackKey: null,
  sourceVersion: null,
  subjectId: null,
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  isMuted: false,
  error: null,
};

let snapshot: BackgroundAudioSnapshot = { ...INITIAL_SNAPSHOT };
const listeners = new Set<() => void>();
let sharedAudio: HTMLAudioElement | null = null;
let loadedTrackKey: string | null = null;
let loadedSourceVersion: string | null = null;
let activeRequestId = 0;

function emit() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

function updateSnapshot(patch: Partial<BackgroundAudioSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function ensureAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (sharedAudio) return sharedAudio;

  const audio = new Audio();
  audio.preload = 'auto';

  audio.addEventListener('timeupdate', () => {
    updateSnapshot({
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
    });
  });

  const syncDuration = () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      updateSnapshot({ duration: audio.duration });
    }
  };
  audio.addEventListener('loadedmetadata', syncDuration);
  audio.addEventListener('durationchange', syncDuration);

  audio.addEventListener('play', () => {
    updateSnapshot({
      isPlaying: true,
      isBuffering: false,
      error: null,
    });
  });

  audio.addEventListener('pause', () => {
    updateSnapshot({
      isPlaying: false,
    });
  });

  audio.addEventListener('ended', () => {
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seek reset error
    }
    updateSnapshot({
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
    });
  });

  audio.addEventListener('error', () => {
    // Ignore spurious error events triggered while clearing src on stop/reset
    if (!snapshot.trackKey && !loadedTrackKey) return;
    updateSnapshot({
      isPlaying: false,
      isBuffering: false,
      error: 'Unable to play this audio in the current browser.',
    });
  });

  sharedAudio = audio;
  return audio;
}

function applyAudioVolumeAndMute(audio: HTMLAudioElement, volume: number, isMuted: boolean) {
  try {
    audio.muted = isMuted;
    audio.volume = isMuted ? 0 : Math.max(0, Math.min(1, volume));
  } catch {
    // iOS Safari treats HTMLMediaElement.volume as read-only (1.0); mute still applies
  }
}

export function getBackgroundAudioSnapshot(): BackgroundAudioSnapshot {
  return snapshot;
}

export function subscribeBackgroundAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBackgroundAudio(): BackgroundAudioSnapshot {
  return useSyncExternalStore(
    subscribeBackgroundAudio,
    getBackgroundAudioSnapshot,
    getBackgroundAudioSnapshot
  );
}

export interface ToggleBackgroundAudioParams {
  trackKey: string;
  sourceVersion: string;
  subjectId?: string | null;
  initialDuration?: number;
  syncUrl?: string | null;
  resolveUrl: () => Promise<{ url: string | null; error?: string }>;
}

export async function toggleBackgroundAudioTrack(
  params: ToggleBackgroundAudioParams
): Promise<void> {
  const audio = ensureAudioElement();
  if (!audio) return;

  const {
    trackKey,
    sourceVersion,
    subjectId = null,
    initialDuration = 0,
    syncUrl = null,
    resolveUrl,
  } = params;

  const isSameLoadedTrack =
    snapshot.trackKey === trackKey &&
    snapshot.sourceVersion === sourceVersion &&
    loadedTrackKey === trackKey &&
    loadedSourceVersion === sourceVersion &&
    Boolean(audio.src);

  // 1. Same track currently active: Pause or Resume cleanly in place
  if (isSameLoadedTrack) {
    if (!audio.paused) {
      audio.pause();
      updateSnapshot({ isPlaying: false, isBuffering: false });
      return;
    }

    if (audio.ended || (audio.duration > 0 && audio.currentTime >= audio.duration)) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek reset error
      }
    }

    applyAudioVolumeAndMute(audio, snapshot.volume, snapshot.isMuted);
    updateSnapshot({ error: null });
    try {
      await audio.play();
      updateSnapshot({ isPlaying: true, isBuffering: false, error: null });
    } catch {
      updateSnapshot({
        isPlaying: false,
        isBuffering: false,
        error: 'Tap PLAY again to resume audio.',
      });
    }
    return;
  }

  // 2. Switching to a new track (or newly loading track)
  const requestId = ++activeRequestId;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore pause/reset error
  }

  loadedTrackKey = null;
  loadedSourceVersion = null;

  // Fast synchronous path when blob: URL is already hydrated (critical for iOS Safari tap gesture)
  if (syncUrl) {
    loadedTrackKey = trackKey;
    loadedSourceVersion = sourceVersion;
    audio.src = syncUrl;
    applyAudioVolumeAndMute(audio, snapshot.volume, snapshot.isMuted);
    updateSnapshot({
      trackKey,
      sourceVersion,
      subjectId,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      duration: initialDuration > 0 ? initialDuration : 0,
      error: null,
    });
    try {
      await audio.play();
      if (requestId === activeRequestId) {
        updateSnapshot({ isPlaying: true, isBuffering: false, error: null });
      }
    } catch {
      if (requestId === activeRequestId) {
        updateSnapshot({
          isPlaying: false,
          isBuffering: false,
          error: 'Tap PLAY again to start audio playback.',
        });
      }
    }
    return;
  }

  // Async streaming path (authenticated proxy fetch -> in-memory blob:)
  updateSnapshot({
    trackKey,
    sourceVersion,
    subjectId,
    isPlaying: false,
    isBuffering: true,
    currentTime: 0,
    duration: initialDuration > 0 ? initialDuration : 0,
    error: null,
  });

  // Unlock media element cleanly inside user gesture before async fetch
  try {
    audio.load();
  } catch {
    // Ignore pre-unlock error
  }

  const res = await resolveUrl();
  if (requestId !== activeRequestId) return;

  if (!res.url) {
    updateSnapshot({
      trackKey: null,
      sourceVersion: null,
      subjectId: null,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      error: res.error || 'Unable to stream audio right now.',
    });
    return;
  }

  loadedTrackKey = trackKey;
  loadedSourceVersion = sourceVersion;
  audio.src = res.url;
  applyAudioVolumeAndMute(audio, snapshot.volume, snapshot.isMuted);

  try {
    await audio.play();
    if (requestId === activeRequestId) {
      updateSnapshot({ isPlaying: true, isBuffering: false, error: null });
    }
  } catch {
    if (requestId === activeRequestId) {
      updateSnapshot({
        isPlaying: false,
        isBuffering: false,
        error: 'Audio ready. Tap PLAY to start listening.',
      });
    }
  }
}

export function seekBackgroundAudio(trackKey: string, seconds: number): void {
  if (!sharedAudio || snapshot.trackKey !== trackKey) return;
  if (!Number.isFinite(seconds) || seconds < 0) return;
  try {
    sharedAudio.currentTime = seconds;
    updateSnapshot({ currentTime: seconds });
  } catch {
    // Ignore seek before metadata ready
  }
}

export function setBackgroundAudioVolume(nextVolume: number): void {
  const clamped = Number.isFinite(nextVolume) ? Math.max(0, Math.min(1, nextVolume)) : 1;
  const muted = clamped <= 0;
  if (sharedAudio) {
    applyAudioVolumeAndMute(sharedAudio, clamped, muted);
  }
  updateSnapshot({ volume: clamped, isMuted: muted });
}

export function toggleBackgroundAudioMute(): void {
  const nextMuted = !snapshot.isMuted;
  const nextVol = !nextMuted && snapshot.volume <= 0 ? 0.8 : snapshot.volume;
  if (sharedAudio) {
    applyAudioVolumeAndMute(sharedAudio, nextVol, nextMuted);
  }
  updateSnapshot({ volume: nextVol, isMuted: nextMuted });
}

export function stopBackgroundAudioIfMatches(
  predicate: (snap: BackgroundAudioSnapshot) => boolean
): void {
  if (!snapshot.trackKey) return;
  if (predicate(snapshot)) {
    stopAllBackgroundAudio();
  }
}

export function stopAllBackgroundAudio(): void {
  activeRequestId++;
  loadedTrackKey = null;
  loadedSourceVersion = null;
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.removeAttribute('src');
      sharedAudio.load();
    } catch {
      // Ignore cleanup error
    }
  }
  updateSnapshot({
    ...INITIAL_SNAPSHOT,
    volume: snapshot.volume,
    isMuted: snapshot.isMuted,
  });
}
