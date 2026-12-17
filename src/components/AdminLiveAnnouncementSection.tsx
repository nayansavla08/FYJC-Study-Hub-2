import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bold,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Radio,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import LiveTickerBar from './LiveTickerBar';
import {
  createLiveTickerLineId,
  getPublishedTickerLinesForDisplay,
  saveLiveTickerConfig,
  type LiveTickerConfig,
  type LiveTickerDisplayMode,
  type LiveTickerLine,
} from '../lib/liveTicker';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminLiveAnnouncementSectionProps {
  config: LiveTickerConfig;
  isAdmin: boolean;
  onConfigChange: (nextConfig: LiveTickerConfig) => void;
  onBack: () => void;
}

export default function AdminLiveAnnouncementSection({
  config,
  isAdmin,
  onConfigChange,
  onBack,
}: AdminLiveAnnouncementSectionProps) {
  const [newText, setNewText] = useState('');
  const [newIsBold, setNewIsBold] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editIsBold, setEditIsBold] = useState(true);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activePreviewLines = useMemo(
    () => getPublishedTickerLinesForDisplay(config),
    [config]
  );

  if (!isAdmin) {
    return null;
  }

  const persistConfig = async (
    nextConfig: LiveTickerConfig,
    successMessage: string
  ): Promise<boolean> => {
    setSaving(true);
    setFeedback(null);
    const res = await saveLiveTickerConfig(nextConfig);
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update live announcement.',
      });
      return false;
    }

    onConfigChange(res.config);
    setFeedback({ type: 'success', text: successMessage });
    return true;
  };

  const handleAddLine = async (publishNow: boolean, e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = newText.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      setFeedback({
        type: 'error',
        text: 'Please enter the announcement line text first.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const newLine: LiveTickerLine = {
      id: createLiveTickerLineId(),
      text: cleaned,
      isBold: newIsBold,
      isPublished: publishNow,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextConfig: LiveTickerConfig = {
      ...config,
      lines: [newLine, ...config.lines],
      activeSingleLineId:
        publishNow && config.displayMode === 'single'
          ? newLine.id
          : config.activeSingleLineId,
      updatedAt: nowIso,
    };

    const ok = await persistConfig(
      nextConfig,
      publishNow
        ? 'Live announcement added and published to Student Dashboard.'
        : 'Live announcement saved as draft (unpublished).'
    );

    if (ok) {
      setNewText('');
      setNewIsBold(true);
    }
  };

  const handleChangeDisplayMode = async (mode: LiveTickerDisplayMode) => {
    if (mode === config.displayMode || saving) return;
    const published = config.lines.filter((l) => l.isPublished);
    const nextConfig: LiveTickerConfig = {
      ...config,
      displayMode: mode,
      activeSingleLineId:
        mode === 'single'
          ? config.activeSingleLineId &&
            published.some((l) => l.id === config.activeSingleLineId)
            ? config.activeSingleLineId
            : published[0]?.id ?? null
          : config.activeSingleLineId,
      updatedAt: new Date().toISOString(),
    };

    await persistConfig(
      nextConfig,
      mode === 'single'
        ? 'Display mode set to 1 line at a time.'
        : 'Display mode set to multiple lines one after another.'
    );
  };

  const handleTogglePublish = async (line: LiveTickerLine) => {
    if (saving) return;
    const nextPublished = !line.isPublished;
    const nowIso = new Date().toISOString();
    const updatedLines = config.lines.map((item) =>
      item.id === line.id
        ? { ...item, isPublished: nextPublished, updatedAt: nowIso }
        : item
    );

    let nextActiveSingleId = config.activeSingleLineId;
    if (nextPublished && config.displayMode === 'single') {
      nextActiveSingleId = line.id;
    } else if (!nextPublished && config.activeSingleLineId === line.id) {
      const remainingPublished = updatedLines.find((item) => item.isPublished);
      nextActiveSingleId = remainingPublished?.id ?? null;
    }

    await persistConfig(
      {
        ...config,
        lines: updatedLines,
        activeSingleLineId: nextActiveSingleId,
        updatedAt: nowIso,
      },
      nextPublished
        ? 'Published! This line is now LIVE on all Student Dashboards.'
        : 'Unpublished! Removed from Student Dashboard.'
    );
  };

  const handleMakeActiveSingleLine = async (line: LiveTickerLine) => {
    if (saving || !line.isPublished) return;
    await persistConfig(
      {
        ...config,
        displayMode: 'single',
        activeSingleLineId: line.id,
        updatedAt: new Date().toISOString(),
      },
      'Selected line is now LIVE on Student Dashboard.'
    );
  };

  const handleToggleBold = async (line: LiveTickerLine) => {
    if (saving) return;
    const nowIso = new Date().toISOString();
    const updatedLines = config.lines.map((item) =>
      item.id === line.id
        ? { ...item, isBold: !item.isBold, updatedAt: nowIso }
        : item
    );
    await persistConfig(
      {
        ...config,
        lines: updatedLines,
        updatedAt: nowIso,
      },
      `Font style changed to ${!line.isBold ? 'Bold' : 'Normal'}.`
    );
  };

  const handleSaveEdit = async (publishAfterSave?: boolean) => {
    if (!editingId || saving) return;
    const cleaned = editText.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      setFeedback({ type: 'error', text: 'Announcement text cannot be empty.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedLines = config.lines.map((item) =>
      item.id === editingId
        ? {
            ...item,
            text: cleaned,
            isBold: editIsBold,
            isPublished:
              publishAfterSave !== undefined ? publishAfterSave : item.isPublished,
            updatedAt: nowIso,
          }
        : item
    );

    const nextActiveSingleId =
      publishAfterSave === true && config.displayMode === 'single'
        ? editingId
        : config.activeSingleLineId;

    const ok = await persistConfig(
      {
        ...config,
        lines: updatedLines,
        activeSingleLineId: nextActiveSingleId,
        updatedAt: nowIso,
      },
      publishAfterSave === true
        ? 'Updated & published live to Student Dashboard.'
        : 'Live announcement updated.'
    );

    if (ok) {
      setEditingId(null);
      setEditText('');
    }
  };

  const handleDeleteLine = async (lineId: string) => {
    if (saving) return;
    const nowIso = new Date().toISOString();
    const updatedLines = config.lines.filter((item) => item.id !== lineId);
    const nextActiveSingleId =
      config.activeSingleLineId === lineId
        ? updatedLines.find((item) => item.isPublished)?.id ?? null
        : config.activeSingleLineId;

    const ok = await persistConfig(
      {
        ...config,
        lines: updatedLines,
        activeSingleLineId: nextActiveSingleId,
        updatedAt: nowIso,
      },
      'Live announcement deleted.'
    );

    if (ok) {
      setConfirmDeleteId(null);
      if (editingId === lineId) {
        setEditingId(null);
        setEditText('');
      }
    }
  };

  const handleUnpublishAll = async () => {
    if (saving || activePreviewLines.length === 0) return;
    const nowIso = new Date().toISOString();
    const updatedLines = config.lines.map((item) => ({
      ...item,
      isPublished: false,
      updatedAt: nowIso,
    }));
    await persistConfig(
      {
        ...config,
        lines: updatedLines,
        activeSingleLineId: null,
        updatedAt: nowIso,
      },
      'All live lines unpublished. Student Dashboard ticker is now hidden.'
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
            <Radio className="w-4 h-4 text-red-500 shrink-0" />
            <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
              Live Announcement Ticker
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePreviewLines.length > 0 ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>
                  LIVE ON STUDENT DASHBOARD ({activePreviewLines.length}{' '}
                  {activePreviewLines.length === 1 ? 'line' : 'lines'})
                </span>
              </span>
              <EditableButtonControl
                buttonId="admin_live_ann__unpublish_all"
                section="Live Announcement"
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
              <span>Not Published (Student Dashboard Space Clean)</span>
            </span>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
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

      {/* Live Preview (Exact Student Blue Space Appearance) */}
      <div className="rounded-xl bg-[#090E2B] border border-[#253066] px-4 h-12 flex items-center justify-center overflow-hidden shrink-0">
        {activePreviewLines.length > 0 ? (
          <LiveTickerBar lines={activePreviewLines} forceDarkTextWhite />
        ) : (
          <span className="text-[12px] text-slate-400 italic">
            Preview: Empty blue space on Student Dashboard until you Publish a line below.
          </span>
        )}
      </div>

      {/* Display Mode Selector: 1 Line vs Multiple Lines */}
      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
            Student Ticker Display Mode
          </div>
          <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
            Choose whether to stream 1 published line at a time or multiple published lines one after another.
          </div>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]">
          <EditableButtonControl
            buttonId="admin_live_ann__mode_single"
            section="Live Announcement"
            defaultLabel="1 Line at a Time"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleChangeDisplayMode('single')}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                  config.displayMode === 'single'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            )}
          </EditableButtonControl>
          <EditableButtonControl
            buttonId="admin_live_ann__mode_multiple"
            section="Live Announcement"
            defaultLabel="Multiple Lines One After Another"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleChangeDisplayMode('multiple')}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                  config.displayMode === 'multiple'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>

      {/* Add New Live Line Form */}
      <form
        onSubmit={(e) => void handleAddLine(true, e)}
        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3 shrink-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13.5px] font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#7C3AED]" />
            <span>Add New Live Line</span>
          </span>
          <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 tabular-nums">
            {newText.trim().length} characters (No limit)
          </span>
        </div>

        <textarea
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          rows={2}
          placeholder="Type live ticker text (small or long, no limit)... e.g. FYC Annual Exam Time Table will be declared soon - Stay Updated"
          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED] resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-[#475569] dark:text-slate-300 mr-1">
              Text Weight:
            </span>
            <EditableButtonControl
              buttonId="admin_live_ann__weight_bold"
              section="Live Announcement"
              defaultLabel="Bold"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setNewIsBold(true)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-bold border transition-colors cursor-pointer ${
                    newIsBold
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <Bold className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="admin_live_ann__weight_normal"
              section="Live Announcement"
              defaultLabel="Normal"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setNewIsBold(false)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer ${
                    !newIsBold
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <EditableButtonControl
              buttonId="admin_live_ann__save_draft"
              section="Live Announcement"
              defaultLabel="Save as Draft"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAddLine(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-50"
                >
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="admin_live_ann__save_publish_live"
              section="Live Announcement"
              defaultLabel="Save & Publish Live"
            >
              {(label) => (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[12.5px] font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      </form>

      {/* Saved Live Lines List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
            Manage Saved Live Lines ({config.lines.length})
          </h3>
        </div>

        {config.lines.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No live announcement lines added yet. Add one above and click &quot;Save &amp; Publish Live&quot;.
          </div>
        ) : (
          <div className="space-y-2.5">
            {config.lines.map((line) => {
              const isEditing = editingId === line.id;
              const isCurrentlyOnAir = activePreviewLines.some((l) => l.id === line.id);
              const isConfirmingDelete = confirmDeleteId === line.id;

              return (
                <div
                  key={line.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isCurrentlyOnAir
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700'
                      : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#10173D] border border-[#7C3AED] text-[13px] text-[#0F172A] dark:text-white focus:outline-none resize-y"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <EditableButtonControl
                            buttonId="admin_live_ann__edit_bold"
                            section="Live Announcement"
                            defaultLabel="Bold"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setEditIsBold(true)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold border cursor-pointer ${
                                  editIsBold
                                    ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                                    : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300'
                                }`}
                              >
                                <Bold className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId="admin_live_ann__edit_normal"
                            section="Live Announcement"
                            defaultLabel="Normal"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setEditIsBold(false)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                                  !editIsBold
                                    ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                                    : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300'
                                }`}
                              >
                                <Type className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <EditableButtonControl
                            buttonId="admin_live_ann__cancel_edit"
                            section="Live Announcement"
                            defaultLabel="Cancel"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                  setEditingId(null);
                                  setEditText('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId="admin_live_ann__save_edit"
                            section="Live Announcement"
                            defaultLabel="Save"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleSaveEdit()}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          {!line.isPublished && (
                            <EditableButtonControl
                              buttonId="admin_live_ann__save_publish_edit"
                              section="Live Announcement"
                              defaultLabel="Save & Publish"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void handleSaveEdit(true)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <Radio className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isCurrentlyOnAir ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10.5px] font-extrabold">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                              <span>LIVE ON DASHBOARD</span>
                            </span>
                          ) : line.isPublished ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10.5px] font-bold">
                              Published (Standby — Single Line Mode)
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#232D61] text-[#475569] dark:text-slate-300 text-[10.5px] font-bold">
                              Unpublished
                            </span>
                          )}

                          <EditableButtonControl
                            buttonId={
                              line.isBold
                                ? `admin_live_ann_${line.id}__weight_bold`
                                : `admin_live_ann_${line.id}__weight_normal`
                            }
                            section="Live Announcement"
                            defaultLabel={line.isBold ? 'Bold' : 'Normal'}
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleToggleBold(line)}
                                title="Click to switch Bold / Normal"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[10.5px] font-semibold text-[#475569] dark:text-slate-200 hover:border-[#7C3AED] cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>

                          <span className="text-[10.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
                            {line.text.length} chars
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {config.displayMode === 'single' &&
                            line.isPublished &&
                            !isCurrentlyOnAir && (
                              <EditableButtonControl
                                buttonId={`admin_live_ann_${line.id}__show_live`}
                                section="Live Announcement"
                                defaultLabel="Show Live"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleMakeActiveSingleLine(line)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7C3AED] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    <Radio className="w-3 h-3" />
                                    <span>{label}</span>
                                  </button>
                                )}
                              </EditableButtonControl>
                            )}

                          <EditableButtonControl
                            buttonId={
                              line.isPublished
                                ? `admin_live_ann_${line.id}__unpublish`
                                : `admin_live_ann_${line.id}__publish`
                            }
                            section="Live Announcement"
                            defaultLabel={line.isPublished ? 'Unpublish' : 'Publish'}
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleTogglePublish(line)}
                                className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11.5px] font-bold cursor-pointer disabled:opacity-50 ${
                                  line.isPublished
                                    ? 'bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-200'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {line.isPublished ? (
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
                            buttonId={`admin_live_ann_${line.id}__edit`}
                            section="Live Announcement"
                            defaultLabel="Edit"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                  setEditingId(line.id);
                                  setEditText(line.text);
                                  setEditIsBold(line.isBold);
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
                                buttonId={`admin_live_ann_${line.id}__confirm_delete`}
                                section="Live Announcement"
                                defaultLabel="Confirm Delete"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleDeleteLine(line.id)}
                                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {label}
                                  </button>
                                )}
                              </EditableButtonControl>
                              <EditableButtonControl
                                buttonId={`admin_live_ann_${line.id}__cancel_delete`}
                                section="Live Announcement"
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
                              buttonId={`admin_live_ann_${line.id}__delete`}
                              section="Live Announcement"
                              defaultLabel="Delete"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => setConfirmDeleteId(line.id)}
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

                      <p
                        className={`text-[13.5px] text-[#0F172A] dark:text-white break-words leading-relaxed ${
                          line.isBold ? 'font-bold' : 'font-normal'
                        }`}
                      >
                        {line.text}
                      </p>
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
