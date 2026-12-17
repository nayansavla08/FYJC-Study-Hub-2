import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  FileAudio,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteAdminAudioClip,
  formatAudioFileSize,
  resolveAudioClipStreamBlobUrl,
  restoreSampleDemoAudioClip,
  SUPPORTED_AUDIO_ACCEPT_ATTR,
  toggleAdminAudioVisibility,
  uploadAdminAudioClip,
  validateAudioClipFile,
  type AudioClipConfig,
} from '../lib/audioClip';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminAudioClipSectionProps {
  config: AudioClipConfig;
  isAdmin: boolean;
  onConfigChange: (nextConfig: AudioClipConfig) => void;
  onBack: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getFormatBadgeLabel(config: AudioClipConfig): string {
  if (config.sourceType === 'none') return 'None';
  if (config.sourceType === 'sample') return 'WAV · Sample Demo';
  const name = (config.fileName || '').toLowerCase();
  if (name.endsWith('.wav') || config.mimeType.includes('wav')) return 'WAV Audio';
  if (name.endsWith('.m4a')) return 'M4A Audio';
  if (name.endsWith('.mp4')) return 'MP4 Audio';
  if (name.endsWith('.ogg') || name.endsWith('.oga') || config.mimeType.includes('ogg')) {
    return 'OGG Audio';
  }
  if (name.endsWith('.aac') || config.mimeType.includes('aac')) return 'AAC Audio';
  return 'MP3 Audio';
}

export default function AdminAudioClipSection({
  config,
  isAdmin,
  onConfigChange,
  onBack,
}: AdminAudioClipSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedVersionRef = useRef<string>('');

  const [busyAction, setBusyAction] = useState<
    null | 'upload' | 'visibility' | 'delete' | 'sample'
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Admin preview player state
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Initialize private preview Audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () =>
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onEnded = () => {
      setPreviewPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPreviewPlaying(false);
    const onPlay = () => setPreviewPlaying(true);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
      audioRef.current = null;
    };
  }, []);

  // Load current audio stream for Admin preview whenever config version changes
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek reset error
      }
    }
    setPreviewPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    if (config.sourceType === 'none') {
      setPreviewUrl(null);
      loadedVersionRef.current = '';
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    void resolveAudioClipStreamBlobUrl(config).then((res) => {
      if (cancelled) return;
      setPreviewLoading(false);
      if (res.url) {
        setPreviewUrl(res.url);
        if (audio && loadedVersionRef.current !== config.version) {
          audio.src = res.url;
          loadedVersionRef.current = config.version;
        }
      } else {
        setPreviewUrl(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [config]);

  if (!isAdmin) return null;

  const handleTogglePreview = async () => {
    const audio = audioRef.current;
    if (!audio || config.sourceType === 'none') return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    let url = previewUrl;
    if (!url) {
      setPreviewLoading(true);
      const res = await resolveAudioClipStreamBlobUrl(config);
      setPreviewLoading(false);
      if (!res.url) {
        setFeedback({
          type: 'error',
          text: res.error || 'Unable to stream audio preview.',
        });
        return;
      }
      url = res.url;
      setPreviewUrl(url);
    }

    if (loadedVersionRef.current !== config.version || !audio.src) {
      audio.src = url;
      loadedVersionRef.current = config.version;
    }
    try {
      await audio.play();
    } catch {
      setFeedback({
        type: 'error',
        text: 'Unable to play this audio file in the current browser.',
      });
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busyAction) return;

    const check = validateAudioClipFile(file);
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.error || 'Invalid audio file.' });
      return;
    }

    const wasSample = config.sourceType === 'sample';
    const wasUploaded = config.sourceType === 'uploaded';
    setBusyAction('upload');
    setFeedback(null);
    setConfirmDelete(false);

    const res = await uploadAdminAudioClip(file, config);
    setBusyAction(null);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to upload audio file.',
      });
      return;
    }

    onConfigChange(res.config);
    setFeedback({
      type: 'success',
      text: wasSample
        ? `${check.formatLabel} audio uploaded! Sample demo music was automatically replaced and is now live for all students.`
        : wasUploaded
          ? `${check.formatLabel} audio replaced successfully and is now live for all students.`
          : `${check.formatLabel} audio uploaded and is now live for all students.`,
    });
  };

  const handleToggleVisibility = async () => {
    if (busyAction || config.sourceType === 'none') return;
    const nextVisible = !config.isVisible;
    setBusyAction('visibility');
    setFeedback(null);

    const res = await toggleAdminAudioVisibility(config, nextVisible);
    setBusyAction(null);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update audio visibility.',
      });
      return;
    }

    onConfigChange(res.config);
    setFeedback({
      type: 'success',
      text: nextVisible
        ? 'Audio is now visible! Students see the Play button beside their name.'
        : 'Audio is now hidden from Student Dashboard.',
    });
  };

  const handleConfirmDelete = async () => {
    if (busyAction) return;
    setBusyAction('delete');
    setFeedback(null);

    const res = await deleteAdminAudioClip(config);
    setBusyAction(null);
    setConfirmDelete(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to delete audio clip.',
      });
      return;
    }

    onConfigChange(res.config);
    setFeedback({
      type: 'success',
      text: 'Audio deleted. The Play button has been removed from Student Dashboard.',
    });
  };

  const handleRestoreSample = async () => {
    if (busyAction) return;
    setBusyAction('sample');
    setFeedback(null);
    setConfirmDelete(false);

    const res = await restoreSampleDemoAudioClip(config);
    setBusyAction(null);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to load sample demo audio.',
      });
      return;
    }

    onConfigChange(res.config);
    setFeedback({
      type: 'success',
      text: 'Sample Demo Audio restored and live for testing on Student Dashboard.',
    });
  };

  const hasAudio = config.sourceType !== 'none';
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 sm:p-5 xl:p-6 flex flex-col gap-5 overflow-y-auto">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#232D61]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1F2A66] transition-colors cursor-pointer shrink-0"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
              Audio Clip
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-slate-300">
              Admin-only controls · Students see only the Play / Pause button beside their name
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[12px] font-semibold text-[#64748B] dark:text-slate-300 whitespace-nowrap">
          {!hasAudio ? (
            <span className="text-slate-500 dark:text-slate-400">
              Status: Deleted · No audio active
            </span>
          ) : config.isVisible ? (
            <span className="text-emerald-700 dark:text-emerald-300">
              Status: Visible on Student Dashboard
            </span>
          ) : (
            <span className="text-amber-700 dark:text-amber-300">
              Status: Hidden from Students
            </span>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-[13px] font-semibold border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Hidden File Picker supporting MP3, WAV, M4A, OGG, AAC, MP4 Audio */}
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_AUDIO_ACCEPT_ATTR}
        onChange={handleFileSelected}
        className="hidden"
        aria-label="Upload audio clip file"
      />

      {/* Current Audio Preview & Status Section */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
              {config.sourceType === 'sample' ? (
                <Music className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />
              ) : (
                <FileAudio className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#0F172A] dark:text-white truncate">
                {hasAudio ? config.title : 'No Audio Clip Loaded'}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#64748B] dark:text-slate-300">
                <span>{getFormatBadgeLabel(config)}</span>
                {hasAudio && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {formatAudioFileSize(config.fileSize)}
                    </span>
                  </>
                )}
                {config.sourceType === 'sample' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Built-in testing music (automatically replaced when you upload)</span>
                  </>
                )}
                {config.updatedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      Updated {new Date(config.updatedAt).toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Admin Preview Bar */}
        {hasAudio ? (
          <div className="flex items-center gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#232D61]">
            <EditableButtonControl
              buttonId={previewPlaying ? 'admin_audio__pause_preview' : 'admin_audio__play_preview'}
              section="Audio Clip"
              defaultLabel={previewPlaying ? 'Pause Preview' : 'Play Preview'}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    void handleTogglePreview();
                  }}
                  disabled={previewLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4338CA] hover:bg-[#3730A3] text-white text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {previewLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : previewPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>{previewLoading ? 'Loading...' : label}</span>
                </button>
              )}
            </EditableButtonControl>

            <div className="flex-1 min-w-0 flex items-center gap-2.5">
              <span className="text-[12px] font-mono-tabular text-[#475569] dark:text-slate-300 shrink-0">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={duration > 0 ? currentTime : 0}
                disabled={duration <= 0}
                onChange={(ev) => {
                  const next = Number(ev.target.value);
                  if (audioRef.current && Number.isFinite(next)) {
                    audioRef.current.currentTime = next;
                    setCurrentTime(next);
                  }
                }}
                aria-label="Preview audio seek bar"
                style={{
                  background: `linear-gradient(90deg, #4338CA ${progressPct}%, rgba(148,163,184,0.35) ${progressPct}%)`,
                }}
                className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[#4338CA]"
              />
              <span className="text-[12px] font-mono-tabular text-[#475569] dark:text-slate-300 shrink-0">
                {formatTime(duration)}
              </span>
            </div>
          </div>
        ) : (
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#232D61] text-[13px] text-[#64748B] dark:text-slate-300">
            Upload a new audio file below or restore the built-in Sample Demo Audio for testing.
          </div>
        )}
      </div>

      {/* Admin Controls Row */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Upload New Audio / Replace Audio */}
          <EditableButtonControl
            buttonId={
              config.sourceType === 'uploaded'
                ? 'admin_audio__replace'
                : 'admin_audio__upload'
            }
            section="Audio Clip"
            defaultLabel={config.sourceType === 'uploaded' ? 'Replace Audio' : 'Upload New Audio'}
          >
            {(label) => (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {busyAction === 'upload' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : config.sourceType === 'uploaded' ? (
                  <RefreshCw className="w-4 h-4" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>{busyAction === 'upload' ? 'Uploading Audio...' : label}</span>
              </button>
            )}
          </EditableButtonControl>

          {/* Hide / Show Audio */}
          {hasAudio && (
            <EditableButtonControl
              buttonId={config.isVisible ? 'admin_audio__hide' : 'admin_audio__show'}
              section="Audio Clip"
              defaultLabel={config.isVisible ? 'Hide Audio' : 'Show Audio'}
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleVisibility();
                  }}
                  disabled={busyAction !== null}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-bold border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
                    config.isVisible
                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-200 dark:border-emerald-700'
                  }`}
                >
                  {busyAction === 'visibility' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : config.isVisible ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}

          {/* Delete Audio */}
          {hasAudio && !confirmDelete && (
            <EditableButtonControl
              buttonId="admin_audio__delete"
              section="Audio Clip"
              defaultLabel="Delete Audio"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-950/40 dark:hover:bg-red-900/50 dark:text-red-300 dark:border-red-800 text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}

          {hasAudio && confirmDelete && (
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-700">
              <span className="text-[12px] font-bold text-red-700 dark:text-red-200">
                Remove audio?
              </span>
              <EditableButtonControl
                buttonId="admin_audio__confirm_delete"
                section="Audio Clip"
                defaultLabel="Confirm Delete"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      void handleConfirmDelete();
                    }}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'delete' ? 'Deleting...' : label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="admin_audio__cancel_delete"
                section="Audio Clip"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#161F4D] text-[#0F172A] dark:text-white border border-slate-300 dark:border-[#2A356B] text-[12px] font-semibold cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          {/* Restore Sample Demo Audio (for testing whenever needed) */}
          {config.sourceType !== 'sample' && (
            <EditableButtonControl
              buttonId="admin_audio__use_sample"
              section="Audio Clip"
              defaultLabel="Use Sample Demo Audio"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    void handleRestoreSample();
                  }}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5F7FA] hover:bg-[#E2E8F0] dark:bg-[#161F4D] dark:hover:bg-[#1E2A69] text-[#0F172A] dark:text-white border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {busyAction === 'sample' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}
        </div>

        {/* Supported Formats & Security Summary */}
        <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#232D61] flex flex-col gap-1.5 text-[12px] text-[#64748B] dark:text-slate-300">
          <div className="flex items-center gap-2">
            <Music className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />
            <span>
              Supported formats: <strong className="text-[#0F172A] dark:text-white">MP3, WAV, M4A, OGG, AAC, MP4 Audio</strong> (max 50 MB).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Private streaming only: students stream audio directly through the secure portal proxy without direct file URLs, download buttons, or right-click save.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
