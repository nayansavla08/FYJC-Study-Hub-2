import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  EyeOff,
  Pencil,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  RichTextDisplay,
  RichTextEditor,
  sanitizeRichTextHtml,
  stripRichText,
} from './RichText';
import {
  DEFAULT_PROFILE_IMPORTANT_INSTRUCTION,
  saveProfileInstructionConfig,
  type ProfileInstructionConfig,
} from '../lib/profileInstruction';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminProfileInstructionEditorProps {
  config: ProfileInstructionConfig;
  isAdmin: boolean;
  onConfigChange: (nextConfig: ProfileInstructionConfig) => void;
  onClose?: () => void;
}

export default function AdminProfileInstructionEditor({
  config,
  isAdmin,
  onConfigChange,
  onClose,
}: AdminProfileInstructionEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(config.text || '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftText(config.text || '');
    }
  }, [config.text, isEditing]);

  if (!isAdmin) return null;

  const hasText = stripRichText(config.text).length > 0;
  const isLiveOnStudentProfile = !config.isDeleted && config.isPublished && hasText;

  const persist = async (
    next: ProfileInstructionConfig,
    successMsg: string
  ): Promise<boolean> => {
    setSaving(true);
    setFeedback(null);
    const res = await saveProfileInstructionConfig(next);
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update Important Instruction.',
      });
      return false;
    }

    onConfigChange(res.config);
    setFeedback({ type: 'success', text: successMsg });
    return true;
  };

  const handleSave = async (publishNow: boolean) => {
    if (saving) return;
    const sourceText = isEditing ? draftText : config.text;
    const cleaned = sanitizeRichTextHtml(sourceText);
    if (!stripRichText(cleaned)) {
      setFeedback({
        type: 'error',
        text: 'Instruction cannot be empty. Click Delete to remove it, or type a message.',
      });
      return;
    }

    const ok = await persist(
      {
        text: cleaned,
        isPublished: publishNow,
        isDeleted: false,
        updatedAt: new Date().toISOString(),
      },
      publishNow
        ? 'Important Instruction published! All Students will see this on My Profile immediately.'
        : 'Important Instruction saved as draft.'
    );
    if (ok) {
      setDraftText(cleaned);
      setIsEditing(false);
      setConfirmDelete(false);
    }
  };

  const handleUnpublish = async () => {
    if (saving || !hasText) return;
    await persist(
      {
        text: config.text,
        isPublished: false,
        isDeleted: false,
        updatedAt: new Date().toISOString(),
      },
      'Important Instruction unpublished (hidden from Students).'
    );
  };

  const handleDelete = async () => {
    if (saving) return;
    const ok = await persist(
      {
        text: '',
        isPublished: false,
        isDeleted: true,
        updatedAt: new Date().toISOString(),
      },
      'Important Instruction deleted and hidden from Student My Profile.'
    );
    if (ok) {
      setDraftText('');
      setIsEditing(false);
      setConfirmDelete(false);
    }
  };

  const handleStartEdit = () => {
    setDraftText(config.text || DEFAULT_PROFILE_IMPORTANT_INSTRUCTION);
    setIsEditing(true);
    setConfirmDelete(false);
    setFeedback(null);
  };

  const handleRestoreDefault = () => {
    setDraftText(DEFAULT_PROFILE_IMPORTANT_INSTRUCTION);
    setIsEditing(true);
    setConfirmDelete(false);
    setFeedback(null);
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0" />
          <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-white truncate">
            Student My Profile — Important Instruction
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLiveOnStudentProfile ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>PUBLISHED ON STUDENT MY PROFILE</span>
            </span>
          ) : config.isDeleted || !hasText ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11px] font-bold text-red-700 dark:text-red-300">
              <span>DELETED / HIDDEN FROM STUDENTS</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <span>SAVED DRAFT (NOT PUBLISHED)</span>
            </span>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Important Instruction Editor"
              className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3 py-2 text-[12px] font-semibold border ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Preview of Student My Profile Important Instruction Box */}
      {isEditing ? (
        <div className="space-y-3">
          <RichTextEditor
            id="profile-important-instruction-editor"
            value={draftText}
            onChange={setDraftText}
            placeholder="Write Important Instruction shown at the top of Student My Profile..."
            minRows={4}
            disabled={saving}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <EditableButtonControl
              buttonId="admin_profile_inst__restore_default"
              section="Profile Instruction"
              defaultLabel="Restore Default"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRestoreDefault}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <div className="flex flex-wrap items-center gap-2">
              <EditableButtonControl
                buttonId="admin_profile_inst__cancel_edit"
                section="Profile Instruction"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setIsEditing(false);
                      setDraftText(config.text || '');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="admin_profile_inst__save_edit"
                section="Profile Instruction"
                defaultLabel="Save"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="admin_profile_inst__publish_edit"
                section="Profile Instruction"
                defaultLabel="Publish"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{saving ? 'Publishing...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {config.isDeleted || !hasText ? (
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-dashed border-[#CBD5E1] dark:border-[#2A356B] px-3.5 py-3 text-[12.5px] text-[#64748B] dark:text-slate-300">
              No Important Instruction is currently set. Students will not see this box on My Profile until you write and Publish one.
            </div>
          ) : (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/35 border-2 border-[#EA580C]/70 dark:border-[#F97316]/60 px-3.5 py-2.5 text-[12px] xl:text-[12.5px] font-bold text-[#B91C1C] dark:text-[#FDBA74] leading-snug flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] dark:text-[#FB923C] shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <RichTextDisplay value={config.text} />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <EditableButtonControl
              buttonId="admin_profile_inst__edit"
              section="Profile Instruction"
              defaultLabel="Edit"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            {(config.isDeleted || !hasText) && (
              <EditableButtonControl
                buttonId="admin_profile_inst__restore_default_view"
                section="Profile Instruction"
                defaultLabel="Restore Default"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRestoreDefault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            )}

            {hasText && !config.isDeleted && (
              <>
                <EditableButtonControl
                  buttonId="admin_profile_inst__save"
                  section="Profile Instruction"
                  defaultLabel="Save"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>

                {config.isPublished ? (
                  <EditableButtonControl
                    buttonId="admin_profile_inst__unpublish"
                    section="Profile Instruction"
                    defaultLabel="Unpublish"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleUnpublish()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-[12px] font-bold hover:bg-amber-200 cursor-pointer disabled:opacity-50"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                ) : (
                  <EditableButtonControl
                    buttonId="admin_profile_inst__publish"
                    section="Profile Instruction"
                    defaultLabel="Publish"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                )}

                {confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <EditableButtonControl
                      buttonId="admin_profile_inst__confirm_delete"
                      section="Profile Instruction"
                      defaultLabel="Confirm Delete"
                    >
                      {(label) => (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete()}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                    <EditableButtonControl
                      buttonId="admin_profile_inst__cancel_delete"
                      section="Profile Instruction"
                      defaultLabel="Cancel"
                    >
                      {(label) => (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDelete(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                  </div>
                ) : (
                  <EditableButtonControl
                    buttonId="admin_profile_inst__delete"
                    section="Profile Instruction"
                    defaultLabel="Delete"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[12px] font-semibold text-[#EF4444] hover:bg-red-100 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
