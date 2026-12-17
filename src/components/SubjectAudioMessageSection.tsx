import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileAudio,
  Headphones,
  Loader2,
  Music,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  SUPPORTED_AUDIO_ACCEPT_ATTR,
  formatAudioFileSize,
  validateAudioClipFile,
} from '../lib/audioClip';
import {
  seekBackgroundAudio,
  setBackgroundAudioVolume,
  stopBackgroundAudioIfMatches,
  toggleBackgroundAudioMute,
  toggleBackgroundAudioTrack,
  useBackgroundAudio,
} from '../lib/backgroundAudioManager';
import {
  type SubjectAudioMessageItem,
  deleteSubjectAudioMessage,
  fetchSubjectAudioMessages,
  peekCachedSubjectAudioBlobUrl,
  resolveSubjectAudioStreamBlobUrl,
  restoreSampleSubjectAudioMessage,
  subscribeSubjectAudioMessages,
  updateSubjectAudioMessage,
  uploadSubjectAudioMessage,
} from '../lib/subjectAudioMessages';
import { AdminButtonEditTrigger, EditableButtonControl } from './EditableButtonLabel';

interface SubjectAudioMessageSectionProps {
  subjectId: string;
  subjectName: string;
  isAdmin: boolean;
  isTabVisibleToStudents?: boolean;
  onToggleTabVisibility?: (nextVisible: boolean) => Promise<void> | void;
  tabVisibilitySaving?: boolean;
}

function formatAudioDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatUploadDate(iso?: string): string {
  if (!iso) return 'Recently added';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Recently added';
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Recently added';
  }
}

function getAudioFormatLabel(item: SubjectAudioMessageItem): string {
  if (item.isSampleTrial) return 'WAV Sample';
  const name = (item.fileName || '').toLowerCase();
  const mime = (item.mimeType || '').toLowerCase();
  if (name.endsWith('.wav') || mime.includes('wav')) return 'WAV';
  if (name.endsWith('.m4a') || mime.includes('m4a')) return 'M4A';
  if (name.endsWith('.mp4') || mime.includes('mp4')) return 'MP4 Audio';
  if (name.endsWith('.ogg') || name.endsWith('.oga') || mime.includes('ogg')) return 'OGG';
  if (name.endsWith('.aac') || mime.includes('aac')) return 'AAC';
  return 'MP3';
}

interface AudioMessagePlayerCardProps {
  item: SubjectAudioMessageItem;
  subjectName: string;
  isAdmin: boolean;
  onUpdated: (items: SubjectAudioMessageItem[], msg: string) => void;
  onError: (msg: string) => void;
}

function AudioMessagePlayerCard({
  item,
  subjectName,
  isAdmin,
  onUpdated,
  onError,
}: AudioMessagePlayerCardProps) {
  const bgAudio = useBackgroundAudio();
  const trackKey = `subject_audio:${item.id}`;
  const sourceVersion = `${item.id}:${item.updatedAt}:${item.storagePath}:${item.isSampleTrial ? '1' : '0'}`;

  const [preloadedUrl, setPreloadedUrl] = useState<string | null>(() =>
    peekCachedSubjectAudioBlobUrl(item)
  );

  // Admin-only inline edit & delete state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(item.title);
  const [editDescription, setEditDescription] = useState(item.description);
  const [editReplacementFile, setEditReplacementFile] = useState<File | null>(null);
  const [savingAction, setSavingAction] = useState<
    null | 'save' | 'publish' | 'hide' | 'delete'
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setEditTitle(item.title);
    setEditDescription(item.description);
  }, [item.title, item.description]);

  // Pre-warm trial sample immediately so first tap on mobile/desktop plays instantaneously
  useEffect(() => {
    const cached = peekCachedSubjectAudioBlobUrl(item);
    if (cached) {
      setPreloadedUrl(cached);
      return;
    }
    if (item.isSampleTrial && !item.storagePath) {
      let active = true;
      void resolveSubjectAudioStreamBlobUrl(item).then((res) => {
        if (active && res.url) {
          setPreloadedUrl(res.url);
        }
      });
      return () => {
        active = false;
      };
    }
    setPreloadedUrl(null);
    return undefined;
  }, [item]);

  const isThisTrack =
    bgAudio.trackKey === trackKey && bgAudio.sourceVersion === sourceVersion;
  const isPlaying = isThisTrack && bgAudio.isPlaying;
  const isBuffering = isThisTrack && bgAudio.isBuffering;
  const currentTime = isThisTrack ? bgAudio.currentTime : 0;
  const duration =
    isThisTrack && bgAudio.duration > 0
      ? bgAudio.duration
      : item.durationSeconds > 0
        ? item.durationSeconds
        : 0;
  const playerError = isThisTrack ? bgAudio.error : null;

  const handleTogglePlay = useCallback(() => {
    const syncUrl = preloadedUrl || peekCachedSubjectAudioBlobUrl(item);
    void toggleBackgroundAudioTrack({
      trackKey,
      sourceVersion,
      subjectId: item.subjectId,
      initialDuration: item.durationSeconds || 0,
      syncUrl,
      resolveUrl: () => resolveSubjectAudioStreamBlobUrl(item),
    });
  }, [item, preloadedUrl, trackKey, sourceVersion]);

  const handleSeek = (e: ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (!Number.isFinite(next)) return;
    seekBackgroundAudio(trackKey, next);
  };

  const handleVolumeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (!Number.isFinite(next)) return;
    setBackgroundAudioVolume(next);
  };

  const handleToggleMute = () => {
    toggleBackgroundAudioMute();
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingAction) return;
    if (!editTitle.trim()) {
      onError('Audio title cannot be empty.');
      return;
    }
    if (editReplacementFile) {
      const check = validateAudioClipFile(editReplacementFile);
      if (!check.valid) {
        onError(check.error || 'Invalid replacement audio file.');
        return;
      }
    }
    setSavingAction('save');
    const res = await updateSubjectAudioMessage({
      item,
      subjectName,
      title: editTitle.trim(),
      description: editDescription.trim(),
      replacementFile: editReplacementFile,
    });
    setSavingAction(null);
    if (!res.ok) {
      onError(res.error || 'Unable to update audio message.');
      return;
    }
    if (editReplacementFile) {
      stopBackgroundAudioIfMatches((s) => s.trackKey === trackKey);
    }
    setEditing(false);
    setEditReplacementFile(null);
    onUpdated(res.items, 'Audio message updated successfully.');
  };

  const handleTogglePublish = async () => {
    if (!isAdmin || savingAction) return;
    const nextPublished = !item.isPublished;
    setSavingAction('publish');
    const res = await updateSubjectAudioMessage({
      item,
      subjectName,
      isPublished: nextPublished,
    });
    setSavingAction(null);
    if (!res.ok) {
      onError(res.error || 'Unable to update publish status.');
      return;
    }
    onUpdated(
      res.items,
      nextPublished
        ? `"${item.title}" published.`
        : `"${item.title}" unpublished from students.`
    );
  };

  const handleToggleHide = async () => {
    if (!isAdmin || savingAction) return;
    const nextHidden = !item.isHidden;
    setSavingAction('hide');
    const res = await updateSubjectAudioMessage({
      item,
      subjectName,
      isHidden: nextHidden,
    });
    setSavingAction(null);
    if (!res.ok) {
      onError(res.error || 'Unable to update audio visibility.');
      return;
    }
    onUpdated(
      res.items,
      nextHidden
        ? `"${item.title}" is now hidden from students.`
        : `"${item.title}" is now shown to students.`
    );
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || savingAction) return;
    stopBackgroundAudioIfMatches((s) => s.trackKey === trackKey);
    setSavingAction('delete');
    const res = await deleteSubjectAudioMessage({ item, subjectName });
    setSavingAction(null);
    setConfirmDelete(false);
    if (!res.ok) {
      onError(res.error || 'Unable to delete audio message.');
      return;
    }
    onUpdated(res.items, `"${item.title}" deleted.`);
  };

  const clampedTime = duration > 0 ? Math.min(currentTime, duration) : currentTime;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (clampedTime / duration) * 100)) : 0;
  const displayVolumePct = bgAudio.isMuted ? 0 : Math.round(bgAudio.volume * 100);

  return (
    <article
      onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
      onDragStart={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCopy={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCut={!isAdmin ? (e) => e.preventDefault() : undefined}
      style={
        !isAdmin
          ? {
              WebkitTouchCallout: 'none',
              WebkitUserSelect: 'none',
              userSelect: 'none',
            }
          : undefined
      }
      className={`rounded-2xl border p-4 transition-colors ${
        !isAdmin ? 'select-none student-pdf-protected' : ''
      } ${
        isAdmin && (!item.isPublished || item.isHidden)
          ? 'bg-amber-50/40 dark:bg-[#131B45] border-amber-300/70 dark:border-amber-700/70'
          : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
      }`}
    >
      {/* Header: Audio Title + Upload Date + Admin Status Flags */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
            style={{
              background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
            }}
          >
            {item.isSampleTrial ? (
              <Music className="w-4 h-4" aria-hidden="true" />
            ) : (
              <FileAudio className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-[14.5px] sm:text-[15.5px] font-bold text-[#0F172A] dark:text-white leading-snug">
                {item.title}
              </h4>
              {item.isSampleTrial && (
                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700">
                  Trial Sample
                </span>
              )}
              {isAdmin && !item.isPublished && (
                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600">
                  Unpublished (Draft)
                </span>
              )}
              {isAdmin && item.isHidden && (
                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                  Hidden from Students
                </span>
              )}
              {isAdmin && item.isPublished && !item.isHidden && (
                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700">
                  Published
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" aria-hidden="true" />
                <span>Uploaded: {formatUploadDate(item.createdAt)}</span>
              </span>
              <span>{getAudioFormatLabel(item)}</span>
              {isAdmin && item.fileSize > 0 && (
                <span className="font-mono-tabular">{formatAudioFileSize(item.fileSize)}</span>
              )}
            </div>
            {item.description && (
              <p className="mt-1.5 text-[12.5px] text-[#475569] dark:text-slate-300 leading-relaxed">
                {item.description}
              </p>
            )}
          </div>
        </div>

        {/* Admin-Only Item Actions */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <EditableButtonControl
              buttonId={`subj_audio_${item.id}__edit`}
              section={`${subjectName} - Audio`}
              defaultLabel="Edit"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={savingAction !== null}
                  onClick={() => {
                    setEditing((v) => !v);
                    setConfirmDelete(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
                >
                  <Pencil className="w-3 h-3 text-[#7C3AED]" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId={
                item.isPublished
                  ? `subj_audio_${item.id}__unpublish`
                  : `subj_audio_${item.id}__publish`
              }
              section={`${subjectName} - Audio`}
              defaultLabel={item.isPublished ? 'Unpublish' : 'Publish'}
            >
              {(label) => (
                <button
                  type="button"
                  disabled={savingAction !== null}
                  onClick={() => void handleTogglePublish()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-bold cursor-pointer disabled:opacity-50 ${
                    item.isPublished
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
                  }`}
                >
                  {savingAction === 'publish' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId={
                item.isHidden
                  ? `subj_audio_${item.id}__show`
                  : `subj_audio_${item.id}__hide`
              }
              section={`${subjectName} - Audio`}
              defaultLabel={item.isHidden ? 'Show' : 'Hide'}
            >
              {(label) => (
                <button
                  type="button"
                  disabled={savingAction !== null}
                  onClick={() => void handleToggleHide()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-bold cursor-pointer disabled:opacity-50 ${
                    item.isHidden
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {savingAction === 'hide' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : item.isHidden ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {!confirmDelete ? (
              <EditableButtonControl
                buttonId={`subj_audio_${item.id}__delete`}
                section={`${subjectName} - Audio`}
                defaultLabel="Delete"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={savingAction !== null}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[11.5px] font-bold text-[#EF4444] hover:bg-red-100 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-700">
                <EditableButtonControl
                  buttonId={`subj_audio_${item.id}__confirm_delete`}
                  section={`${subjectName} - Audio`}
                  defaultLabel="Confirm"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={savingAction !== null}
                      onClick={() => void handleConfirmDelete()}
                      className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingAction === 'delete' ? 'Deleting...' : label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId={`subj_audio_${item.id}__cancel_delete`}
                  section={`${subjectName} - Audio`}
                  defaultLabel="Cancel"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={savingAction !== null}
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#10173D] border border-slate-300 dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Admin Inline Edit Panel */}
      {isAdmin && editing && (
        <form
          onSubmit={handleSaveEdit}
          className="mt-3 p-3 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] space-y-2.5"
        >
          <div className="text-[12px] font-bold text-[#0F172A] dark:text-white">
            Edit Audio Message Details
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Audio Title"
              className="h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <label className="h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
              <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
              <span className="truncate">
                {editReplacementFile
                  ? editReplacementFile.name
                  : 'Replace Audio File (Optional)'}
              </span>
              <input
                type="file"
                accept={SUPPORTED_AUDIO_ACCEPT_ATTR}
                onChange={(ev) => setEditReplacementFile(ev.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            rows={2}
            placeholder="Optional description or listening instructions..."
            className="w-full px-3 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white resize-y"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <EditableButtonControl
              buttonId={`subj_audio_${item.id}__cancel_edit`}
              section={`${subjectName} - Audio`}
              defaultLabel="Cancel"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditTitle(item.title);
                    setEditDescription(item.description);
                    setEditReplacementFile(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId={`subj_audio_${item.id}__save_changes`}
              section={`${subjectName} - Audio`}
              defaultLabel="Save Changes"
            >
              {(label) => (
                <button
                  type="submit"
                  disabled={savingAction === 'save'}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                  style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  {savingAction === 'save' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{savingAction === 'save' ? 'Saving...' : label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </form>
      )}

      {/* Clean Interactive Audio Player Controls (3D Red PLAY/PAUSE Button, Seek Bar, Current/Duration, Volume) */}
      <div className="mt-3.5 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        {/* 3D Red Play / Pause Button */}
        <div className="inline-flex items-center gap-1 shrink-0">
          <EditableButtonControl
            buttonId={
              isPlaying
                ? `subj_audio_${item.id}__pause`
                : `subj_audio_${item.id}__play`
            }
            section={`${subjectName} - Audio`}
            defaultLabel={isPlaying ? 'PAUSE' : 'PLAY'}
          >
            {(label) => (
              <button
                type="button"
                onClick={handleTogglePlay}
                onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
                onDragStart={!isAdmin ? (e) => e.preventDefault() : undefined}
                onCopy={!isAdmin ? (e) => e.preventDefault() : undefined}
                onCut={!isAdmin ? (e) => e.preventDefault() : undefined}
                onTouchStart={
                  !isAdmin
                    ? (e) => {
                        if (e.currentTarget.style) {
                          e.currentTarget.style.setProperty('-webkit-touch-callout', 'none');
                        }
                      }
                    : undefined
                }
                disabled={isBuffering}
                aria-label={isPlaying ? `Pause ${item.title}` : `Play ${item.title}`}
                aria-pressed={isPlaying}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-w-[112px] rounded-xl text-[13.5px] font-black tracking-wider uppercase text-white bg-gradient-to-b from-[#FF4D4D] via-[#EF4444] to-[#DC2626] hover:from-[#FF5E5E] hover:to-[#DC2626] border border-[#FCA5A5]/70 border-b-[4px] border-b-[#991B1B] shadow-[0_5px_0_#7F1D1D,0_8px_16px_rgba(185,28,28,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] active:translate-y-[3px] active:shadow-[0_2px_0_#7F1D1D,0_3px_8px_rgba(185,28,28,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-150 cursor-pointer disabled:opacity-70 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]"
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
                  {isBuffering ? 'LOADING' : label}
                </span>
              </button>
            )}
          </EditableButtonControl>
          {isAdmin && (
            <AdminButtonEditTrigger
              buttonId={
                isPlaying
                  ? `subj_audio_${item.id}__play`
                  : `subj_audio_${item.id}__pause`
              }
              section={`${subjectName} - Audio`}
              defaultLabel={isPlaying ? 'PLAY' : 'PAUSE'}
              title={isPlaying ? 'Edit PLAY button name' : 'Edit PAUSE button name'}
            />
          )}
        </div>

        {/* Progress / Seek Bar + Current Time / Duration */}
        <div className="flex-1 min-w-0 flex items-center gap-2.5">
          <span className="text-[12px] font-mono-tabular font-semibold text-[#0F172A] dark:text-slate-200 w-10 text-right shrink-0">
            {formatAudioDuration(clampedTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.1}
            value={duration > 0 ? clampedTime : 0}
            disabled={!isThisTrack || duration <= 0}
            onChange={handleSeek}
            aria-label={`Seek position for ${item.title}`}
            style={{
              background: `linear-gradient(90deg, #DC2626 ${progressPct}%, rgba(148,163,184,0.3) ${progressPct}%)`,
            }}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[#DC2626] disabled:cursor-default"
          />
          <span className="text-[12px] font-mono-tabular font-semibold text-[#64748B] dark:text-slate-400 w-10 shrink-0">
            {formatAudioDuration(duration)}
          </span>
        </div>

        {/* Volume Control (Mute Toggle + Slider) */}
        <div className="flex items-center gap-2 shrink-0 sm:pl-2 sm:border-l sm:border-[#E2E8F0] dark:sm:border-[#2A356B]">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={bgAudio.isMuted ? 'Unmute audio' : 'Mute audio'}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:text-[#DC2626] cursor-pointer"
          >
            {bgAudio.isMuted || bgAudio.volume === 0 ? (
              <VolumeX className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#7C3AED]" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={bgAudio.isMuted ? 0 : bgAudio.volume}
            onChange={handleVolumeChange}
            aria-label={`Volume for ${item.title}`}
            style={{
              background: `linear-gradient(90deg, #7C3AED ${displayVolumePct}%, rgba(148,163,184,0.3) ${displayVolumePct}%)`,
            }}
            className="w-20 sm:w-24 h-1.5 rounded-full appearance-none cursor-pointer accent-[#7C3AED]"
          />
        </div>
      </div>

      {playerError && (
        <div className="mt-2 text-[12px] font-medium text-[#EF4444]">{playerError}</div>
      )}
    </article>
  );
}

export default function SubjectAudioMessageSection({
  subjectId,
  subjectName,
  isAdmin,
  isTabVisibleToStudents = false,
  onToggleTabVisibility,
  tabVisibilitySaving = false,
}: SubjectAudioMessageSectionProps) {
  const [items, setItems] = useState<SubjectAudioMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Admin Upload Form state
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [publishOnUpload, setPublishOnUpload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [restoringSample, setRestoringSample] = useState(false);

  const loadAudios = useCallback(async () => {
    const res = await fetchSubjectAudioMessages(subjectId, subjectName);
    if (res.ok) {
      setItems(res.items);
      // If active background track for this subject was removed or hidden/unpublished from student, stop it
      stopBackgroundAudioIfMatches((snap) => {
        if (snap.subjectId !== subjectId || !snap.trackKey?.startsWith('subject_audio:')) {
          return false;
        }
        const activeId = snap.trackKey.slice('subject_audio:'.length);
        const found = res.items.find((it) => it.id === activeId);
        if (!found) return true;
        if (!isAdmin && (!found.isPublished || found.isHidden)) return true;
        return false;
      });
    }
    setLoading(false);
  }, [subjectId, subjectName, isAdmin]);

  useEffect(() => {
    setLoading(true);
    setFeedback(null);
    void loadAudios();
    const unsubscribe = subscribeSubjectAudioMessages(subjectId, () => {
      void loadAudios();
    });
    return () => {
      unsubscribe();
    };
  }, [subjectId, loadAudios]);

  const visibleItems = useMemo(() => {
    if (isAdmin) return items;
    return items.filter((item) => item.isPublished && !item.isHidden);
  }, [items, isAdmin]);

  const handleSelectUploadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setFeedback(null);
    if (!file) {
      setUploadFile(null);
      return;
    }
    const check = validateAudioClipFile(file);
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.error || 'Unsupported audio file.' });
      e.target.value = '';
      return;
    }
    setUploadFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, '').trim());
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || uploading) return;
    if (!uploadFile) {
      setFeedback({
        type: 'error',
        text: 'Please choose an audio file (MP3, WAV, M4A, OGG, AAC, or MP4 Audio).',
      });
      return;
    }

    setUploading(true);
    setFeedback(null);
    const res = await uploadSubjectAudioMessage({
      subjectId,
      subjectName,
      file: uploadFile,
      title: uploadTitle,
      description: uploadDescription,
      isPublished: publishOnUpload,
      isHidden: false,
    });
    setUploading(false);

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to upload audio message.' });
      return;
    }

    setItems(res.items);
    setUploadTitle('');
    setUploadDescription('');
    setUploadFile(null);
    if (uploadInputRef.current) uploadInputRef.current.value = '';
    setFeedback({
      type: 'success',
      text: publishOnUpload
        ? 'Audio uploaded and published cleanly!'
        : 'Audio uploaded as draft (unpublished).',
    });
  };

  const handleRestoreSample = async () => {
    if (!isAdmin || restoringSample) return;
    setRestoringSample(true);
    setFeedback(null);
    const res = await restoreSampleSubjectAudioMessage({ subjectId, subjectName });
    setRestoringSample(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to add sample trial audio.' });
      return;
    }
    setItems(res.items);
    setFeedback({ type: 'success', text: 'Sample trial audio added for testing.' });
  };

  return (
    <div
      onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCopy={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCut={!isAdmin ? (e) => e.preventDefault() : undefined}
      onDragStart={!isAdmin ? (e) => e.preventDefault() : undefined}
      style={
        !isAdmin
          ? {
              WebkitTouchCallout: 'none',
              WebkitUserSelect: 'none',
              userSelect: 'none',
            }
          : undefined
      }
      className={`space-y-4 ${!isAdmin ? 'select-none student-pdf-protected' : ''}`}
    >
      {/* Subject Name on Top + Section Header */}
      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
            style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' }}
          >
            <Headphones className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#7C3AED] dark:text-[#C4B5FD]">
              {subjectName}
            </div>
            <h3 className="text-[15.5px] sm:text-[16.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight truncate">
              {subjectName} — Audio Messages
            </h3>
          </div>
        </div>

        {/* Admin Tab Visibility Status + Quick Show/Hide Tab Button */}
        {isAdmin && onToggleTabVisibility ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                isTabVisibleToStudents
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
              }`}
            >
              {isTabVisibleToStudents
                ? 'Tab Visible to Students'
                : 'Tab Hidden from Students'}
            </span>
            <EditableButtonControl
              buttonId={
                isTabVisibleToStudents
                  ? `subj_audio_${subjectId}__hide_tab`
                  : `subj_audio_${subjectId}__publish_tab`
              }
              section={`${subjectName} - Audio`}
              defaultLabel={
                isTabVisibleToStudents
                  ? 'Hide Tab from Students'
                  : 'Publish Tab to Students'
              }
            >
              {(label) => (
                <button
                  type="button"
                  disabled={tabVisibilitySaving}
                  onClick={() => {
                    void onToggleTabVisibility(!isTabVisibleToStudents);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold border transition-colors cursor-pointer disabled:opacity-55 ${
                    isTabVisibleToStudents
                      ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-950/60 dark:border-amber-700 dark:text-amber-200'
                      : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white shadow-sm'
                  }`}
                >
                  {tabVisibilitySaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isTabVisibleToStudents ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Private Listen-Only Stream</span>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold border flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Admin-Only Upload Form */}
      {isAdmin && (
        <form
          onSubmit={handleUploadSubmit}
          className="rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
              Upload New Audio Message ({subjectName})
            </div>
            <span className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
              Supports MP3, WAV, M4A, OGG, AAC, MP4 Audio (max 50 MB)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="Audio Title (e.g. Chapter 1 Quick Revision)"
              className="sm:col-span-6 h-10 px-3 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <label className="sm:col-span-6 h-10 px-3 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer hover:border-[#7C3AED] truncate">
              <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
              <span className="truncate">
                {uploadFile ? uploadFile.name : 'Select Audio File (MP3, WAV, M4A...)'}
              </span>
              <input
                ref={uploadInputRef}
                type="file"
                accept={SUPPORTED_AUDIO_ACCEPT_ATTR}
                onChange={handleSelectUploadFile}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            value={uploadDescription}
            onChange={(e) => setUploadDescription(e.target.value)}
            rows={2}
            placeholder="Description or voice note instructions (optional)..."
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={publishOnUpload}
                onChange={(e) => setPublishOnUpload(e.target.checked)}
                className="w-4 h-4 accent-[#7C3AED] rounded cursor-pointer"
              />
              <span>Publish immediately (students listen once tab is shown)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {!items.some((it) => it.isSampleTrial) && (
                <EditableButtonControl
                  buttonId={`subj_audio_${subjectId}__add_sample`}
                  section={`${subjectName} - Audio`}
                  defaultLabel="Add Sample Trial Audio"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={restoringSample || uploading}
                      onClick={() => void handleRestoreSample()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-55"
                    >
                      {restoringSample ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5 text-[#7C3AED]" />
                      )}
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              )}

              <EditableButtonControl
                buttonId={`subj_audio_${subjectId}__upload`}
                section={`${subjectName} - Audio`}
                defaultLabel="Upload Audio"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-bold text-white shadow-sm cursor-pointer hover:brightness-105 disabled:opacity-60"
                    style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                  >
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploading ? 'Uploading...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </form>
      )}

      {/* Audio List */}
      {loading ? (
        <div className="space-y-3 animate-pulse" aria-label="Loading audio messages">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066]"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center space-y-2">
          <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
            No Audio Messages Available Yet
          </div>
          <p className="text-[12.5px] text-[#64748B] dark:text-slate-300">
            {isAdmin
              ? `Upload an audio message above or add the built-in Sample Trial Audio for ${subjectName}.`
              : `No published audio messages are available in ${subjectName} right now.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => (
            <AudioMessagePlayerCard
              key={item.id}
              item={item}
              subjectName={subjectName}
              isAdmin={isAdmin}
              onUpdated={(nextItems, msg) => {
                setItems(nextItems);
                setFeedback({ type: 'success', text: msg });
              }}
              onError={(msg) => setFeedback({ type: 'error', text: msg })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
