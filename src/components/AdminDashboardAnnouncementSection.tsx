import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { RichTextDisplay, RichTextEditor, sanitizeRichTextHtml, stripRichText } from './RichText';
import {
  createDashboardAnnouncementId,
  getPublishedDashboardAnnouncements,
  saveDashboardAnnouncementConfig,
  type DashboardAnnouncementConfig,
  type DashboardAnnouncementItem,
} from '../lib/dashboardAnnouncement';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminDashboardAnnouncementSectionProps {
  config: DashboardAnnouncementConfig;
  isAdmin: boolean;
  onConfigChange: (nextConfig: DashboardAnnouncementConfig) => void;
  onBack: () => void;
}

export default function AdminDashboardAnnouncementSection({
  config,
  isAdmin,
  onConfigChange,
  onBack,
}: AdminDashboardAnnouncementSectionProps) {
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const publishedItems = useMemo(
    () => getPublishedDashboardAnnouncements(config),
    [config]
  );

  if (!isAdmin) return null;

  const persistConfig = async (
    nextConfig: DashboardAnnouncementConfig,
    successText: string
  ): Promise<boolean> => {
    setSaving(true);
    setFeedback(null);
    const res = await saveDashboardAnnouncementConfig(nextConfig);
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to save dashboard announcement.',
      });
      return false;
    }

    onConfigChange(res.config);
    setFeedback({ type: 'success', text: successText });
    return true;
  };

  const handleAdd = async (publishNow: boolean, e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = sanitizeRichTextHtml(newContent);
    if (!stripRichText(cleaned)) {
      setFeedback({
        type: 'error',
        text: 'Please write a dashboard announcement message first.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextItem: DashboardAnnouncementItem = {
      id: createDashboardAnnouncementId(),
      content: cleaned,
      isPublished: publishNow,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ok = await persistConfig(
      {
        ...config,
        items: [nextItem, ...config.items],
        updatedAt: nowIso,
      },
      publishNow
        ? 'Dashboard Announcement published! It is now visible in Student Dashboard.'
        : 'Dashboard Announcement saved as draft.'
    );

    if (ok) {
      setNewContent('');
    }
  };

  const handleTogglePublish = async (item: DashboardAnnouncementItem) => {
    if (saving) return;
    const nextPublished = !item.isPublished;
    const nowIso = new Date().toISOString();
    const nextItems = config.items.map((entry) =>
      entry.id === item.id
        ? { ...entry, isPublished: nextPublished, updatedAt: nowIso }
        : entry
    );
    await persistConfig(
      { ...config, items: nextItems, updatedAt: nowIso },
      nextPublished
        ? 'Published! Message is now live in Student Dashboard.'
        : 'Unpublished! Removed from Student Dashboard view.'
    );
  };

  const handleSaveEdit = async (publishAfterSave?: boolean) => {
    if (!editingId || saving) return;
    const cleaned = sanitizeRichTextHtml(editContent);
    if (!stripRichText(cleaned)) {
      setFeedback({
        type: 'error',
        text: 'Message cannot be empty.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextItems = config.items.map((entry) =>
      entry.id === editingId
        ? {
            ...entry,
            content: cleaned,
            isPublished:
              publishAfterSave !== undefined ? publishAfterSave : entry.isPublished,
            updatedAt: nowIso,
          }
        : entry
    );

    const ok = await persistConfig(
      { ...config, items: nextItems, updatedAt: nowIso },
      publishAfterSave
        ? 'Updated & published to Student Dashboard!'
        : 'Changes saved.'
    );
    if (ok) {
      setEditingId(null);
      setEditContent('');
    }
  };

  const handleDelete = async (id: string) => {
    if (saving) return;
    const nowIso = new Date().toISOString();
    const nextItems = config.items.filter((entry) => entry.id !== id);
    const ok = await persistConfig(
      { ...config, items: nextItems, updatedAt: nowIso },
      'Dashboard announcement removed.'
    );
    if (ok) {
      setConfirmDeleteId(null);
      if (editingId === id) {
        setEditingId(null);
        setEditContent('');
      }
    }
  };

  const handleUnpublishAll = async () => {
    if (saving || publishedItems.length === 0) return;
    const nowIso = new Date().toISOString();
    const nextItems = config.items.map((entry) => ({
      ...entry,
      isPublished: false,
      updatedAt: nowIso,
    }));
    await persistConfig(
      { ...config, items: nextItems, updatedAt: nowIso },
      'All dashboard announcements unpublished.'
    );
  };

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#7C3AED] shrink-0" />
            <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
              Dashboard Announcement
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {publishedItems.length > 0 ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  PUBLISHED ON STUDENT DASHBOARD ({publishedItems.length})
                </span>
              </span>
              <EditableButtonControl
                buttonId="admin_dash_ann__unpublish_all"
                section="Dashboard Announcement"
                defaultLabel="Unpublish All"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleUnpublishAll()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11.5px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300">
              <span>Not Published (Blue Section Clean)</span>
            </span>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold border shrink-0 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Live Preview on Student Dashboard Blue Portion */}
      <div className="rounded-xl bg-[#070922] border border-[#253066] px-5 py-4 space-y-2.5 shrink-0">
        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300/90">
          Student Dashboard Preview (Between &ldquo;Your Subjects&rdquo; &amp; &ldquo;Latest Announcements&rdquo;)
        </div>
        {publishedItems.length > 0 ? (
          <div className="space-y-2">
            {publishedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#0E1438]/90 border border-indigo-400/35 px-4 py-3 text-white shadow-sm"
              >
                <RichTextDisplay value={item.content} className="text-[13.5px] text-white" />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-slate-400 italic">
            Preview: Empty blue portion on Student Dashboard until you Publish a message below.
          </p>
        )}
      </div>

      {/* Add New Message Form with Full Rich Text Editor */}
      <form
        onSubmit={(e) => void handleAdd(true, e)}
        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3 shrink-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13.5px] font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#7C3AED]" />
            <span>Create Dashboard Announcement Message</span>
          </span>
          <span className="text-[11px] text-[#64748B] dark:text-slate-300">
            Font Size, Bold, Italic, Underline, Text Color, Alignment &amp; Bullet Points
          </span>
        </div>

        <RichTextEditor
          id="dashboard-announcement-new-editor"
          value={newContent}
          onChange={setNewContent}
          placeholder="Write message for Student Dashboard... Format with Font Size, Bold, Italic, Underline, Text Color, Alignment, or Bullet Points."
          minRows={4}
          disabled={saving}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          <EditableButtonControl
            buttonId="admin_dash_ann__save_draft"
            section="Dashboard Announcement"
            defaultLabel="Save"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAdd(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
          <EditableButtonControl
            buttonId="admin_dash_ann__publish_new"
            section="Dashboard Announcement"
            defaultLabel="Publish"
          >
            {(label) => (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[12.5px] font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'Publishing...' : label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </form>

      {/* Saved / Published Messages List */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
          Saved Dashboard Announcements ({config.items.length})
        </h3>

        {config.items.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No dashboard announcement messages saved yet. Create one above and click &quot;Publish&quot;.
          </div>
        ) : (
          <div className="space-y-2.5">
            {config.items.map((item) => {
              const isEditing = editingId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    item.isPublished
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <RichTextEditor
                        value={editContent}
                        onChange={setEditContent}
                        placeholder="Edit dashboard announcement message..."
                        minRows={4}
                        disabled={saving}
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <EditableButtonControl
                          buttonId="admin_dash_ann__cancel_edit"
                          section="Dashboard Announcement"
                          defaultLabel="Cancel"
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setEditingId(null);
                                setEditContent('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                        <EditableButtonControl
                          buttonId="admin_dash_ann__save_edit"
                          section="Dashboard Announcement"
                          defaultLabel="Save"
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleSaveEdit(false)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                        <EditableButtonControl
                          buttonId="admin_dash_ann__save_publish_edit"
                          section="Dashboard Announcement"
                          defaultLabel="Save & Publish"
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleSaveEdit(true)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {item.isPublished ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10.5px] font-extrabold">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                              <span>PUBLISHED ON DASHBOARD</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#232D61] text-[#475569] dark:text-slate-300 text-[10.5px] font-bold">
                              Saved Draft (Not Published)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <EditableButtonControl
                            buttonId={
                              item.isPublished
                                ? `admin_dash_ann_${item.id}__unpublish`
                                : `admin_dash_ann_${item.id}__publish`
                            }
                            section="Dashboard Announcement"
                            defaultLabel={item.isPublished ? 'Unpublish' : 'Publish'}
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleTogglePublish(item)}
                                className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11.5px] font-bold cursor-pointer disabled:opacity-50 ${
                                  item.isPublished
                                    ? 'bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-200'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {item.isPublished ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>{label}</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>{label}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </EditableButtonControl>

                          <EditableButtonControl
                            buttonId={`admin_dash_ann_${item.id}__edit`}
                            section="Dashboard Announcement"
                            defaultLabel="Edit"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditContent(item.content);
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
                              >
                                <Pencil className="w-3 h-3 text-[#7C3AED]" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>

                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <EditableButtonControl
                                buttonId={`admin_dash_ann_${item.id}__confirm_remove`}
                                section="Dashboard Announcement"
                                defaultLabel="Confirm Remove"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleDelete(item.id)}
                                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {label}
                                  </button>
                                )}
                              </EditableButtonControl>
                              <EditableButtonControl
                                buttonId={`admin_dash_ann_${item.id}__cancel_remove`}
                                section="Dashboard Announcement"
                                defaultLabel="Cancel"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                                  >
                                    {label}
                                  </button>
                                )}
                              </EditableButtonControl>
                            </div>
                          ) : (
                            <EditableButtonControl
                              buttonId={`admin_dash_ann_${item.id}__remove`}
                              section="Dashboard Announcement"
                              defaultLabel="Remove"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] hover:bg-red-100 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#090E2B] border border-[#253066] px-3.5 py-2.5 text-white">
                        <RichTextDisplay
                          value={item.content}
                          className="text-[13px] text-white"
                        />
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
