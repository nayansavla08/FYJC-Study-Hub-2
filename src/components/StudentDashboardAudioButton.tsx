import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import {
  isStudentAudioPlayable,
  resolveAudioClipStreamBlobUrl,
  type AudioClipConfig,
} from '../lib/audioClip';

interface StudentDashboardAudioButtonProps {
  config: AudioClipConfig;
}

export default function StudentDashboardAudioButton({
  config,
}: StudentDashboardAudioButtonProps) {
  const playable = isStudentAudioPlayable(config);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedVersionRef = useRef<string>('');
  const pendingPlayOnLoadRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [resolvedBlobUrl, setResolvedBlobUrl] = useState<string | null>(null);

  // Stop playback and reset whenever Admin hides, deletes, or replaces the audio clip
  useEffect(() => {
    const existingAudio = audioRef.current;
    if (existingAudio) {
      existingAudio.pause();
      try {
        existingAudio.currentTime = 0;
      } catch {
        // Ignore seek reset error
      }
    }
    setIsPlaying(false);
    pendingPlayOnLoadRef.current = false;

    if (!playable) {
      setResolvedBlobUrl(null);
      loadedVersionRef.current = '';
      setIsBuffering(false);
      return;
    }

    let cancelled = false;
    void resolveAudioClipStreamBlobUrl(config).then((res) => {
      if (cancelled) return;
      if (res.url) {
        setResolvedBlobUrl(res.url);
        if (pendingPlayOnLoadRef.current && audioRef.current) {
          pendingPlayOnLoadRef.current = false;
          const player = audioRef.current;
          if (loadedVersionRef.current !== config.version) {
            player.src = res.url;
            loadedVersionRef.current = config.version;
          }
          setIsBuffering(false);
          void player.play().then(
            () => setIsPlaying(true),
            () => setIsPlaying(false)
          );
        } else {
          setIsBuffering(false);
        }
      } else {
        pendingPlayOnLoadRef.current = false;
        setIsBuffering(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    playable,
    config.sourceType,
    config.storageBucket,
    config.storagePath,
    config.mimeType,
    config.version,
  ]);

  // Clean up private in-memory Audio element on unmount
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const handleEnded = () => {
      setIsPlaying(false);
    };
    const handlePause = () => {
      setIsPlaying(false);
    };
    const handlePlay = () => {
      setIsPlaying(true);
    };
    const handleError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('error', handleError);
      audioRef.current = null;
    };
  }, []);

  const handleTogglePlay = useCallback(async () => {
    if (!playable) return;
    const player = audioRef.current;
    if (!player) return;

    if (!player.paused) {
      player.pause();
      setIsPlaying(false);
      return;
    }

    if (resolvedBlobUrl) {
      if (loadedVersionRef.current !== config.version || !player.src) {
        player.src = resolvedBlobUrl;
        loadedVersionRef.current = config.version;
      }
      try {
        await player.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
      return;
    }

    // Stream still loading: unlock audio element within user gesture & start as soon as ready
    pendingPlayOnLoadRef.current = true;
    setIsBuffering(true);
    try {
      player.load();
    } catch {
      // Ignore mobile pre-unlock error
    }

    const res = await resolveAudioClipStreamBlobUrl(config);
    setIsBuffering(false);
    if (!res.url || !pendingPlayOnLoadRef.current) {
      pendingPlayOnLoadRef.current = false;
      return;
    }

    pendingPlayOnLoadRef.current = false;
    setResolvedBlobUrl(res.url);
    player.src = res.url;
    loadedVersionRef.current = config.version;
    try {
      await player.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [playable, resolvedBlobUrl, config]);

  if (!playable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => {
        void handleTogglePlay();
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onTouchStart={(e) => {
        // Prevent iOS/Android long-press save callout without blocking tap
        if (e.currentTarget.style) {
          e.currentTarget.style.setProperty('-webkit-touch-callout', 'none');
        }
      }}
      aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
      aria-pressed={isPlaying}
      style={{
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
        userSelect: 'none',
      }}
      className={`student-pdf-protected select-none inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-bold border transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
        isPlaying
          ? 'bg-white text-[#3730A3] border-white shadow-[0_6px_16px_rgba(255,255,255,0.28)]'
          : 'bg-white/15 hover:bg-white/25 text-white border-white/35 shadow-sm'
      }`}
    >
      {isBuffering ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : isPlaying ? (
        <Pause className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
      ) : (
        <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
      )}
      <span>{isBuffering ? 'Loading...' : isPlaying ? 'Pause' : 'Play'}</span>
    </button>
  );
}
