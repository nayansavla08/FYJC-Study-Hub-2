import { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Loader2,
  AlertTriangle,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldCheck,
  Download,
} from 'lucide-react';
import {
  type GoogleClassroomItem,
  resolveClassroomVideoStreamBlobUrl,
} from '../lib/googleClassroom';
import { EditableButtonControl } from './EditableButtonLabel';
import SecurityWatermark from './SecurityWatermark';
import { reportSecurityAlert, setSecurityPageContext } from '../lib/securityAlerts';

interface VideoPlayerModalProps {
  item: GoogleClassroomItem;
  isAdmin?: boolean;
  localFile?: File | null;
  onDownload?: () => void;
  onClose: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VideoPlayerModal({
  item,
  isAdmin = false,
  localFile = null,
  onDownload,
  onClose,
}: VideoPlayerModalProps) {
  const modalBoxRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [streamBlobUrl, setStreamBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  // 3 Student View Modes: Default Size (100%), Zoom In / Zoom Out (75%-180%), Full Screen
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Playback state (custom controls only — zero native download button)
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [videoResolution, setVideoResolution] = useState<string>('');
  const [autoplayMutedNotice, setAutoplayMutedNotice] = useState(false);

  // Anti-download & shortcut guard for everyone in Google Classroom player
  useEffect(() => {
    document.body.classList.add('student-pdf-secure-print');
    const videoTitle = item?.title || 'Class Video';
    const resetContext = !isAdmin ? setSecurityPageContext(`Video Player: ${videoTitle}`) : null;

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;
      const isPrintScreenKey = e.key === 'PrintScreen' || e.code === 'PrintScreen';
      const isMacScreenshotChord =
        e.metaKey && e.shiftKey && !e.altKey && (key === '3' || key === '4' || key === '5');
      const isWinSnipChord = e.metaKey && e.shiftKey && !e.altKey && key === 's';
      const isDevTools =
        (hasMod && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) || e.key === 'F12';
      const isSaveOrPrint = hasMod && (key === 's' || key === 'p' || key === 'u');

      if (isSaveOrPrint || isDevTools || isPrintScreenKey || isMacScreenshotChord || isWinSnipChord) {
        if (!isMacScreenshotChord && !isWinSnipChord) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (!isAdmin) {
          if (isPrintScreenKey) {
            reportSecurityAlert({
              eventType: 'print_screen',
              severity: 'high',
              pageContext: `Video Player: ${videoTitle}`,
              details: 'PrintScreen pressed during video playback',
            });
          } else if (isMacScreenshotChord || isWinSnipChord) {
            reportSecurityAlert({
              eventType: 'screenshot_shortcut',
              severity: 'high',
              pageContext: `Video Player: ${videoTitle}`,
              details: 'Screenshot shortcut pressed during video playback',
            });
          } else if (isDevTools) {
            reportSecurityAlert({
              eventType: 'devtools_shortcut',
              severity: 'medium',
              pageContext: `Video Player: ${videoTitle}`,
              details: 'DevTools shortcut pressed during video playback',
            });
          } else if (key === 's') {
            reportSecurityAlert({
              eventType: 'save_shortcut',
              severity: 'medium',
              pageContext: `Video Player: ${videoTitle}`,
              details: 'Save shortcut pressed during video playback',
            });
          } else if (key === 'p') {
            reportSecurityAlert({
              eventType: 'print_attempt',
              severity: 'medium',
              pageContext: `Video Player: ${videoTitle}`,
              details: 'Print shortcut pressed during video playback',
            });
          }
        }
      } else if (key === 'escape' && !document.fullscreenElement) {
        onClose();
      } else if (key === ' ' && videoRef.current) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'BUTTON' && tag !== 'SELECT') {
          e.preventDefault();
          if (videoRef.current.paused) {
            void videoRef.current.play();
          } else {
            videoRef.current.pause();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      if (resetContext) resetContext();
      document.body.classList.remove('student-pdf-secure-print');
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [isAdmin, item?.title, onClose]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Load secure stream-only in-memory blob: URL (hides source path & blocks IDM/extensions)
  useEffect(() => {
    let cancelled = false;
    let createdLocalUrl: string | null = null;
    setLoading(true);
    setLoadProgress(0);
    setLoadError(null);
    setStreamBlobUrl(null);
    setAutoplayMutedNotice(false);
    setIsBuffering(false);

    if (localFile) {
      createdLocalUrl = URL.createObjectURL(localFile);
      setStreamBlobUrl(createdLocalUrl);
      setLoadProgress(100);
      setLoading(false);
      return () => {
        if (createdLocalUrl) URL.revokeObjectURL(createdLocalUrl);
      };
    }

    void resolveClassroomVideoStreamBlobUrl(item, (pct) => {
      if (!cancelled) setLoadProgress(pct);
    }).then((res) => {
      if (cancelled) return;
      if (!res.url) {
        setLoading(false);
        setLoadError(res.error || 'Unable to load video stream right now.');
        return;
      }
      setStreamBlobUrl(res.url);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      if (createdLocalUrl) URL.revokeObjectURL(createdLocalUrl);
    };
  }, [item, localFile, retryNonce]);

  // Immediately start playing when stream blob URL attaches
  const handleLoadedMetadata = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    setDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
    if (vid.videoWidth && vid.videoHeight) {
      const h = vid.videoHeight;
      setVideoResolution(h >= 1080 ? '1080p HD' : h >= 720 ? '720p HD' : `${vid.videoWidth}×${h}`);
    }
    vid.volume = volume;
    vid.playbackRate = playbackRate;
    vid.play().then(
      () => {
        setIsPlaying(true);
      },
      () => {
        // If browser autoplay policy blocks unmuted playback, start muted & offer 1-click unmute
        vid.muted = true;
        setIsMuted(true);
        setAutoplayMutedNotice(true);
        void vid.play().then(
          () => setIsPlaying(true),
          () => setIsPlaying(false)
        );
      }
    );
  }, [volume, playbackRate]);

  const togglePlayPause = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play().then(
        () => setIsPlaying(true),
        () => setIsPlaying(false)
      );
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !vid.muted;
    vid.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      setAutoplayMutedNotice(false);
      if (vid.volume === 0) {
        vid.volume = 0.85;
        setVolume(0.85);
      }
    }
  }, []);

  const handleSeek = useCallback((nextTime: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  const skipSeconds = useCallback((delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const target = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + delta));
    vid.currentTime = target;
    setCurrentTime(target);
  }, []);

  const handleResetDefaultView = useCallback(async () => {
    setZoomFactor(1);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    setIsFullscreen(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = modalBoxRef.current;
    if (!el) {
      setIsFullscreen((prev) => !prev);
      return;
    }

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
      setIsFullscreen(false);
      return;
    }

    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to CSS fullscreen on iOS Safari / WebViews
      }
    }
    setIsFullscreen((prev) => !prev);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onCopy={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      onCut={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 select-none student-secure-print-hide ${
        isFullscreen ? 'p-0' : 'p-1.5 sm:p-4'
      }`}
    >
      <div
        ref={modalBoxRef}
        onContextMenu={(e) => e.preventDefault()}
        className={`bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl flex flex-col overflow-hidden ${
          isFullscreen
            ? 'w-screen h-screen rounded-none max-w-none'
            : 'w-[96vw] max-w-6xl h-[93vh] sm:h-[95vh] rounded-2xl'
        }`}
      >
        {/* Top Header Bar: Title + Related Topic + Default / Zoom / Full Screen + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[#E2E8F0] dark:border-[#232D61] shrink-0">
          <div className="min-w-0 flex flex-col pr-1 max-w-full sm:max-w-[44%]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[13.5px] sm:text-[14.5px] font-bold text-[#0F172A] dark:text-white truncate">
                {item.title}
              </span>
              {videoResolution && (
                <span className="px-1.5 py-0.5 rounded bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#C4B5FD] text-[10px] font-bold shrink-0">
                  {videoResolution}
                </span>
              )}
            </div>
            {item.relatedTopic && (
              <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 truncate">
                Related to: {item.relatedTopic}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {/* Option 1: Default Size */}
            <EditableButtonControl
              buttonId="video_player__default_size"
              section="Video Player"
              defaultLabel="Default"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void handleResetDefaultView()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold cursor-pointer ${
                    zoomFactor === 1 && !isFullscreen
                      ? 'bg-[#7C3AED]/10 border-[#7C3AED]/40 text-[#7C3AED] dark:text-[#C4B5FD]'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                  }`}
                  title="Reset to Default Window Size"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {/* Option 2: Zoom In / Zoom Out */}
            <div className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B]">
              <button
                type="button"
                onClick={() =>
                  setZoomFactor((prev) =>
                    Math.max(0.75, Number((prev - 0.15).toFixed(2)))
                  )
                }
                aria-label="Zoom out video"
                className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200 min-w-[36px] text-center tabular-nums">
                {Math.round(zoomFactor * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoomFactor((prev) =>
                    Math.min(1.8, Number((prev + 0.15).toFixed(2)))
                  )
                }
                aria-label="Zoom in video"
                className="p-1 rounded hover:bg-white dark:hover:bg-white/10 text-[#0F172A] dark:text-white cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Option 3: Full Screen */}
            <EditableButtonControl
              buttonId={isFullscreen ? 'video_player__exit_full' : 'video_player__full_screen'}
              section="Video Player"
              defaultLabel={isFullscreen ? 'Exit Full' : 'Full Screen'}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={label}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {isAdmin && onDownload && (
              <button
                type="button"
                onClick={onDownload}
                aria-label="Download video"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold text-white cursor-pointer hover:brightness-105 shrink-0"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>
            )}

            <EditableButtonControl
              buttonId="video_player__close"
              section="Video Player"
              defaultLabel="Close"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close video player"
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>

        {/* Video Viewport (Scrollable for Zoom > 100%, Non-Downloadable Shield) */}
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="relative flex-1 min-h-0 overflow-auto bg-[#070B1E] flex items-center justify-center p-2 sm:p-4"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
              <div className="text-[13.5px] font-semibold">
                {loadProgress > 0
                  ? `Loading secure HD stream (${loadProgress}%)...`
                  : 'Loading secure HD stream...'}
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Stream-only playback enabled</span>
              </div>
            </div>
          ) : loadError || !streamBlobUrl ? (
            <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-[13.5px] font-medium text-slate-300">
              <AlertTriangle className="w-8 h-8 text-amber-400" />
              <span>{loadError || 'Unable to stream video.'}</span>
              <EditableButtonControl
                buttonId="video_player__retry"
                section="Video Player"
                defaultLabel="Retry"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          ) : (
            <div
              className="relative flex items-center justify-center transition-all duration-150"
              style={{
                width: `${Math.round(100 * zoomFactor)}%`,
                maxWidth: zoomFactor <= 1 ? '1000px' : 'none',
              }}
            >
              <video
                ref={videoRef}
                src={streamBlobUrl}
                playsInline
                autoPlay
                preload="auto"
                controlsList="nodownload noplaybackrate nofullscreen"
                disablePictureInPicture
                disableRemotePlayback
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onLoadedMetadata={handleLoadedMetadata}
                onWaiting={() => setIsBuffering(true)}
                onCanPlay={() => setIsBuffering(false)}
                onPlaying={() => {
                  setIsBuffering(false);
                  setIsPlaying(true);
                }}
                onTimeUpdate={() => {
                  if (videoRef.current) {
                    setCurrentTime(videoRef.current.currentTime);
                  }
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  setIsBuffering(false);
                  setIsPlaying(false);
                }}
                className="w-full max-h-[72vh] rounded-lg bg-black shadow-2xl object-contain pointer-events-none select-none"
                style={{
                  transform: zoomFactor > 1 ? `scale(${zoomFactor})` : undefined,
                  transformOrigin: 'center center',
                }}
              />

              {isBuffering && (
                <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center bg-black/25">
                  <Loader2 className="w-9 h-9 animate-spin text-white drop-shadow" />
                </div>
              )}

              {/* Protective Non-Interactive Overlay blocking direct video element inspect/right-click/extension hooks */}
              <div
                onClick={togglePlayPause}
                onDoubleClick={() => void toggleFullscreen()}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                className="absolute inset-0 z-10 cursor-pointer select-none"
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
              />

              {!isAdmin && <SecurityWatermark isAdmin={false} tone="dark" />}

              {autoplayMutedNotice && (
                <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-1">
                  <EditableButtonControl
                    buttonId="video_player__unmute"
                    section="Video Player"
                    defaultLabel="Tap to Unmute Audio"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={toggleMute}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 text-white border border-white/20 text-[12px] font-bold cursor-pointer hover:bg-black"
                      >
                        <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Custom Stream-Only Player Control Bar (Zero Download Options) */}
        {!loading && !loadError && streamBlobUrl && (
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="bg-[#0E1535] text-white px-3 sm:px-5 py-2.5 border-t border-[#232D61] space-y-2 shrink-0"
          >
            {/* Seek Scrubber */}
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-semibold tabular-nums text-slate-300 min-w-[42px]">
                {formatClock(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration > 0 ? duration : 100}
                step={0.1}
                value={Math.min(currentTime, duration || 100)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Seek video timeline"
                className="flex-1 h-1.5 accent-[#7C3AED] cursor-pointer"
              />
              <span className="text-[11px] font-semibold tabular-nums text-slate-300 min-w-[42px] text-right">
                {formatClock(duration)}
              </span>
            </div>

            {/* Playback & Audio Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <EditableButtonControl
                  buttonId={isPlaying ? 'video_player__pause' : 'video_player__play'}
                  section="Video Player"
                  defaultLabel={isPlaying ? 'Pause' : 'Play'}
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      aria-label={label}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-110"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {isPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>

                <EditableButtonControl
                  buttonId="video_player__back_10s"
                  section="Video Player"
                  defaultLabel="-10s"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => skipSeconds(-10)}
                      className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="video_player__forward_10s"
                  section="Video Player"
                  defaultLabel="+10s"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => skipSeconds(10)}
                      className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>

                <div className="flex items-center gap-1.5 ml-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-white" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setVolume(next);
                      if (videoRef.current) {
                        videoRef.current.volume = next;
                        videoRef.current.muted = next === 0;
                      }
                      setIsMuted(next === 0);
                      if (next > 0) setAutoplayMutedNotice(false);
                    }}
                    aria-label="Volume"
                    className="hidden sm:block w-20 h-1.5 accent-[#7C3AED] cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Playback speed"
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (videoRef.current) {
                      videoRef.current.playbackRate = rate;
                    }
                  }}
                  className="h-8 px-2 rounded-lg bg-white/10 border border-white/15 text-[11.5px] font-semibold text-white cursor-pointer"
                >
                  <option value={0.75} className="text-slate-900">0.75x</option>
                  <option value={1} className="text-slate-900">1x Normal</option>
                  <option value={1.25} className="text-slate-900">1.25x</option>
                  <option value={1.5} className="text-slate-900">1.5x</option>
                  <option value={2} className="text-slate-900">2x</option>
                </select>

                {!isAdmin && (
                  <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium text-slate-300">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Protected Stream</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
