import { useState, useEffect, useRef } from 'react';
import {
  Megaphone,
  X,
  FileText,
  BookOpen,
  Send,
  Check,
  Bookmark,
  AlertTriangle,
} from 'lucide-react';
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import { EditableButtonControl } from './EditableButtonLabel';

export interface UniversalPublishPreview {
  contentTitle: string;
  sectionName: string;
  subjectName?: string;
  fileName?: string;
  textPreview?: string;
}

export interface UniversalPublishActionResult {
  ok: boolean;
  error?: string;
  warning?: string;
}

interface UniversalPublishModalProps {
  open: boolean;
  preview: UniversalPublishPreview | null;
  defaultAnnouncementMessage: string;
  onPublishWithAnnouncement: (
    announcementMessage: string
  ) => Promise<UniversalPublishActionResult>;
  onPublishWithoutAnnouncement: () => Promise<UniversalPublishActionResult>;
  onSaveAsDraft?: (
    announcementMessage: string
  ) => Promise<UniversalPublishActionResult>;
  onClose: () => void;
}

export default function UniversalPublishModal({
  open,
  preview,
  defaultAnnouncementMessage,
  onPublishWithAnnouncement,
  onPublishWithoutAnnouncement,
  onSaveAsDraft,
  onClose,
}: UniversalPublishModalProps) {
  const [announcementMessage, setAnnouncementMessage] = useState(
    defaultAnnouncementMessage
  );
  const [busyAction, setBusyAction] = useState<
    'announce' | 'publish_only' | 'draft' | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (open) {
      setAnnouncementMessage(defaultAnnouncementMessage);
      setBusyAction(null);
      setErrorMsg(null);
      setWarningMsg(null);
      inFlightRef.current = false;
    }
  }, [open, defaultAnnouncementMessage]);

  if (!open || !preview) return null;

  const isBusy = busyAction !== null;

  const handlePublishAndAnnounce = async () => {
    if (inFlightRef.current) return;
    const trimmed = announcementMessage.trim();
    const resolvedMessage = stripRichText(trimmed)
      ? trimmed
      : defaultAnnouncementMessage.trim();
    if (!stripRichText(resolvedMessage)) {
      await handlePublishWithoutAnnouncement();
      return;
    }
    inFlightRef.current = true;
    setBusyAction('announce');
    setErrorMsg(null);
    setWarningMsg(null);

    try {
      const res = await onPublishWithAnnouncement(resolvedMessage);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to publish right now. Please try again.');
        return;
      }
      if (res.warning) {
        setWarningMsg(res.warning);
        return;
      }
      onClose();
    } finally {
      inFlightRef.current = false;
      setBusyAction(null);
    }
  };

  const handlePublishWithoutAnnouncement = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusyAction('publish_only');
    setErrorMsg(null);
    setWarningMsg(null);

    try {
      const res = await onPublishWithoutAnnouncement();
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to publish right now. Please try again.');
        return;
      }
      onClose();
    } finally {
      inFlightRef.current = false;
      setBusyAction(null);
    }
  };

  const handleSaveDraft = async () => {
    if (!onSaveAsDraft || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusyAction('draft');
    setErrorMsg(null);
    setWarningMsg(null);

    try {
      const res = await onSaveAsDraft(announcementMessage.trim());
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to save as draft.');
        return;
      }
      onClose();
    } finally {
      inFlightRef.current = false;
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Do You Want To Announce This?"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4 text-[#F97316]" />
            </div>
            <div>
              <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                Do You Want To Announce This?
              </h3>
              <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
                Review details before publishing to approved students.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close publish confirmation"
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Preview Card */}
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
              {preview.sectionName}
            </span>
            {preview.subjectName && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-slate-200">
                <BookOpen className="w-3 h-3 text-[#7C3AED]" />
                <span>{preview.subjectName}</span>
              </span>
            )}
          </div>

          <div className="text-[14px] font-bold text-[#0F172A] dark:text-white break-words">
            {preview.contentTitle}
          </div>

          {preview.fileName && (
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] dark:text-slate-300">
              <FileText className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
              <span className="truncate">{preview.fileName}</span>
            </div>
          )}

          {preview.textPreview && (
            <RichTextDisplay
              value={preview.textPreview}
              className="text-[12px] text-[#475569] dark:text-slate-300 line-clamp-3"
            />
          )}
        </div>

        {/* Announcement Message Field */}
        <div className="space-y-1.5">
          <label
            htmlFor="universal-announcement-input"
            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200"
          >
            Write Announcement Message For Students
          </label>
          <RichTextEditor
            id="universal-announcement-input"
            value={announcementMessage}
            onChange={setAnnouncementMessage}
            disabled={isBusy}
            placeholder="Write announcement message for approved students..."
            minRows={2}
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[12px] font-medium text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {warningMsg && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2.5 text-[12px] font-medium text-amber-800 dark:text-amber-200 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{warningMsg}</span>
            </div>
            <EditableButtonControl
              buttonId="publish_modal__done"
              section="Publish Modal"
              defaultLabel="Done"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2 pt-1">
          <EditableButtonControl
            buttonId="publish_modal__cancel"
            section="Publish Modal"
            defaultLabel="Cancel"
          >
            {(label) => (
              <button
                type="button"
                disabled={isBusy}
                onClick={onClose}
                className="px-3.5 py-2 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
              >
                {label}
              </button>
            )}
          </EditableButtonControl>

          {onSaveAsDraft && (
            <EditableButtonControl
              buttonId="publish_modal__save_draft"
              section="Publish Modal"
              defaultLabel="Save As Draft"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSaveDraft}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-50"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span>
                    {busyAction === 'draft' ? 'Saving Draft...' : label}
                  </span>
                </button>
              )}
            </EditableButtonControl>
          )}

          <EditableButtonControl
            buttonId="publish_modal__publish_only"
            section="Publish Modal"
            defaultLabel="Publish Without Announcement"
          >
            {(label) => (
              <button
                type="button"
                disabled={isBusy}
                onClick={handlePublishWithoutAnnouncement}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-bold bg-white dark:bg-[#10173D] border border-[#7C3AED]/50 text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-[#7C3AED]/10 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'publish_only' ? 'Publishing...' : label}
                </span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId="publish_modal__publish_announce"
            section="Publish Modal"
            defaultLabel="Publish + Announce"
          >
            {(label) => (
              <button
                type="button"
                disabled={isBusy}
                onClick={handlePublishAndAnnounce}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'announce' ? 'Publishing...' : label}
                </span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>
    </div>
  );
}
