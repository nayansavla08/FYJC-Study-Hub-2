import { useEffect, useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import SecurityWatermark from '../SecurityWatermark';
import {
  fetchRecordingBlobUrl,
  formatElapsedTimer,
  logMeetingAudit,
  type RecordingRecord,
} from '../../lib/meetings';

interface SecureRecordingPlayerProps {
  recording: RecordingRecord;
  isAdmin: boolean;
  studentLabel?: string;
  onClose: () => void;
}

export default function SecureRecordingPlayer({
  recording,
  isAdmin,
  studentLabel,
  onClose,
}: SecureRecordingPlayerProps) {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let currentUrl = '';
    setLoading(true);
    setError(null);

    void fetchRecordingBlobUrl(recording.meetingId, recording.id).then((res) => {
      if (!active) {
        if (res.blobUrl) URL.revokeObjectURL(res.blobUrl);
        return;
      }
      if (!res.ok || !res.blobUrl) {
        setError(res.error || 'Recording stream is unavailable.');
        setLoading(false);
        return;
      }
      currentUrl = res.blobUrl;
      setBlobUrl(res.blobUrl);
      setLoading(false);
    });

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [recording.id, recording.meetingId]);

  const handleBlockAction = (e: React.SyntheticEvent) => {
    if (isAdmin) return;
    e.preventDefault();
    void logMeetingAudit(recording.meetingId, 'security_right_click', {
      source: 'recording_player',
      recordingId: recording.id,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-3 sm:p-6 select-none"
      onContextMenu={handleBlockAction}
      onCopy={handleBlockAction}
      onDragStart={handleBlockAction}
    >
      <div className="w-full max-w-5xl rounded-2xl overflow-hidden bg-[#0B1120] border border-slate-700/80 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
          <div className="min-w-0 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                {recording.title}
              </h3>
              <p className="text-xs text-slate-400 tabular-nums">
                Protected stream · {formatElapsedTimer(recording.durationSeconds)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
            aria-label="Close recording"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-300 text-sm">
              <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
              <span>Loading secure stream...</span>
            </div>
          ) : error ? (
            <div className="px-6 text-center text-sm text-rose-300">{error}</div>
          ) : (
            <video
              src={blobUrl}
              controls
              autoPlay
              playsInline
              disablePictureInPicture
              controlsList="nodownload noplaybackrate noremoteplayback"
              onContextMenu={handleBlockAction}
              className="w-full h-full object-contain bg-black"
            />
          )}
          {!isAdmin && (
            <SecurityWatermark isAdmin={false} tone="dark" studentLabel={studentLabel} />
          )}
        </div>
      </div>
    </div>
  );
}
