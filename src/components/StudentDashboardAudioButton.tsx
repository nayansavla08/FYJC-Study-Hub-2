import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import {
  isStudentAudioPlayable,
  peekCachedAudioClipBlobUrl,
  resolveAudioClipStreamBlobUrl,
  type AudioClipConfig,
} from '../lib/audioClip';
import {
  toggleBackgroundAudioTrack,
  useBackgroundAudio,
} from '../lib/backgroundAudioManager';
import { useResolvedButtonLabel } from './EditableButtonLabel';

interface StudentDashboardAudioButtonProps {
  config: AudioClipConfig;
}

export const DASHBOARD_CLIP_TRACK_KEY = 'dashboard_clip';

export default function StudentDashboardAudioButton({
  config,
}: StudentDashboardAudioButtonProps) {
  const playable = isStudentAudioPlayable(config);
  const playLabel = useResolvedButtonLabel('dashboard_audio_play', 'PLAY');
  const pauseLabel = useResolvedButtonLabel('dashboard_audio_pause', 'PAUSE');
  const bgAudio = useBackgroundAudio();
  const [preloadedUrl, setPreloadedUrl] = useState<string | null>(() =>
    playable ? peekCachedAudioClipBlobUrl(config) : null
  );

  // Pre-warm the private in-memory blob stream so mobile & desktop tap starts instantaneously
  useEffect(() => {
    if (!playable) {
      setPreloadedUrl(null);
      return;
    }

    const immediate = peekCachedAudioClipBlobUrl(config);
    if (immediate) {
      setPreloadedUrl(immediate);
      return;
    }

    let cancelled = false;
    void resolveAudioClipStreamBlobUrl(config).then((res) => {
      if (!cancelled && res.url) {
        setPreloadedUrl(res.url);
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

  const isThisTrackActive =
    bgAudio.trackKey === DASHBOARD_CLIP_TRACK_KEY &&
    bgAudio.sourceVersion === config.version;
  const isPlaying = isThisTrackActive && bgAudio.isPlaying;
  const isBuffering = isThisTrackActive && bgAudio.isBuffering;

  const handleTogglePlay = useCallback(() => {
    if (!playable) return;
    const syncUrl = preloadedUrl || peekCachedAudioClipBlobUrl(config);
    void toggleBackgroundAudioTrack({
      trackKey: DASHBOARD_CLIP_TRACK_KEY,
      sourceVersion: config.version,
      subjectId: null,
      syncUrl,
      resolveUrl: () => resolveAudioClipStreamBlobUrl(config),
    });
  }, [playable, preloadedUrl, config]);

  if (!playable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={handleTogglePlay}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onTouchStart={(e) => {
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
      className="student-pdf-protected select-none inline-flex items-center justify-center gap-2 px-4 py-1.5 sm:px-5 sm:py-2 min-w-[98px] rounded-xl text-[13px] sm:text-[13.5px] font-black tracking-wider uppercase text-white bg-gradient-to-b from-[#FF4D4D] via-[#EF4444] to-[#DC2626] hover:from-[#FF5E5E] hover:to-[#DC2626] border border-[#FCA5A5]/70 border-b-[4px] border-b-[#991B1B] shadow-[0_5px_0_#7F1D1D,0_10px_18px_rgba(127,29,29,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] active:translate-y-[3px] active:shadow-[0_2px_0_#7F1D1D,0_4px_10px_rgba(127,29,29,0.35),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
    >
      {isBuffering ? (
        <Loader2
          className="w-4 h-4 animate-spin text-white shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          aria-hidden="true"
        />
      ) : isPlaying ? (
        <Pause
          className="w-4 h-4 fill-current text-white shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          aria-hidden="true"
        />
      ) : (
        <Play
          className="w-4 h-4 fill-current text-white shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          aria-hidden="true"
        />
      )}
      <span className="text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        {isBuffering ? 'LOADING' : isPlaying ? pauseLabel : playLabel}
      </span>
    </button>
  );
}
