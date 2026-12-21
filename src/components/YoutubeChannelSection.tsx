import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  type SubjectYoutubeChannel,
  addSubjectYoutubeChannel,
  deleteSubjectYoutubeChannel,
  fetchSubjectYoutubeChannels,
  openYoutubeChannelInApp,
  subscribeSubjectYoutubeChannels,
  toggleSubjectYoutubeChannelVisibility,
  updateSubjectYoutubeChannel,
} from '../lib/youtubeChannels';
import ConfirmDeleteModal from './ConfirmDeleteModal';

interface YoutubeChannelSectionProps {
  subjectId: string;
  subjectName: string;
  isAdmin: boolean;
  isTabVisibleToStudents?: boolean;
  onToggleTabVisibility?: (nextVisible: boolean) => Promise<void> | void;
  tabVisibilitySaving?: boolean;
}

export default function YoutubeChannelSection({
  subjectId,
  subjectName,
  isAdmin,
  isTabVisibleToStudents = false,
  onToggleTabVisibility,
  tabVisibilitySaving = false,
}: YoutubeChannelSectionProps) {
  const [channels, setChannels] = useState<SubjectYoutubeChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  // Add form state (Admin only)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newVisible, setNewVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit state (Admin only)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Toggle / Delete state (Admin only)
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SubjectYoutubeChannel | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadChannels = useCallback(async () => {
    const res = await fetchSubjectYoutubeChannels(subjectId, { isAdmin });
    setChannels(res.channels);
    setLoading(false);
    if (!res.ok && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  }, [subjectId, isAdmin]);

  useEffect(() => {
    setLoading(true);
    void loadChannels();
    const unsub = subscribeSubjectYoutubeChannels(subjectId, () => {
      void loadChannels();
    });
    return () => unsub();
  }, [subjectId, loadChannels]);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || saving) return;
    setFeedback(null);
    setSaving(true);
    const res = await addSubjectYoutubeChannel({
      subjectId,
      channelName: newName,
      channelUrl: newUrl,
      isVisible: newVisible,
    });
    setSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to add YouTube channel.' });
      return;
    }
    if (res.channels) {
      setChannels(res.channels);
    }
    setNewName('');
    setNewUrl('');
    setNewVisible(true);
    setShowAddForm(false);
    setFeedback({ type: 'success', text: 'YouTube Channel added successfully.' });
  };

  const handleStartEdit = (channel: SubjectYoutubeChannel) => {
    if (!isAdmin) return;
    setFeedback(null);
    setEditingId(channel.id);
    setEditName(channel.channelName);
    setEditUrl(channel.channelUrl);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingId || editSaving) return;
    setFeedback(null);
    setEditSaving(true);
    const res = await updateSubjectYoutubeChannel({
      subjectId,
      id: editingId,
      channelName: editName,
      channelUrl: editUrl,
    });
    setEditSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update YouTube channel.' });
      return;
    }
    if (res.channels) {
      setChannels(res.channels);
    }
    setEditingId(null);
    setEditName('');
    setEditUrl('');
    setFeedback({ type: 'success', text: 'YouTube Channel updated.' });
  };

  const handleToggleChannelVisibility = async (channel: SubjectYoutubeChannel) => {
    if (!isAdmin || togglingId) return;
    setFeedback(null);
    setTogglingId(channel.id);
    const res = await toggleSubjectYoutubeChannelVisibility({
      subjectId,
      id: channel.id,
      isVisible: !channel.isVisible,
    });
    setTogglingId(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update visibility.' });
      return;
    }
    if (res.channels) {
      setChannels(res.channels);
    }
    setFeedback({
      type: 'success',
      text: !channel.isVisible
        ? `"${channel.channelName}" is now visible to students.`
        : `"${channel.channelName}" is now hidden from students.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || !pendingDelete || deleting) return;
    setFeedback(null);
    setDeleting(true);
    const res = await deleteSubjectYoutubeChannel({
      subjectId,
      id: pendingDelete.id,
    });
    setDeleting(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to delete YouTube channel.' });
      return;
    }
    if (res.channels) {
      setChannels(res.channels);
    }
    setPendingDelete(null);
    setFeedback({ type: 'success', text: 'YouTube Channel deleted.' });
  };

  const handleOpenChannel = (channelUrl: string) => {
    const res = openYoutubeChannelInApp(channelUrl);
    if (!res.ok && isAdmin && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  return (
    <div
      className={`space-y-4 ${!isAdmin ? 'select-none' : ''}`}
      onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCopy={!isAdmin ? (e) => e.preventDefault() : undefined}
    >
      {/* Admin Header & Tab Visibility Control */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-white">
                {subjectName} — YouTube Channel
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold border ${
                  isTabVisibleToStudents
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                }`}
              >
                {isTabVisibleToStudents
                  ? 'Tab Visible to Students'
                  : 'Tab Hidden from Students'}
              </span>
            </div>
            <p className="text-[12px] text-[#64748B] dark:text-slate-300">
              Students only see the channel name and a &ldquo;Click Here&rdquo; button that opens the YouTube App directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onToggleTabVisibility && (
              <button
                type="button"
                disabled={tabVisibilitySaving}
                onClick={() => void onToggleTabVisibility(!isTabVisibleToStudents)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-60"
              >
                {tabVisibilitySaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isTabVisibleToStudents ? (
                  <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>{isTabVisibleToStudents ? 'Hide Tab' : 'Show Tab'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowAddForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-sm"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? 'Cancel' : 'Add YouTube Channel'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && isAdmin && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold border ${
            feedback.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Admin Add Form */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
        >
          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            Add YouTube Channel
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[#334155] dark:text-slate-200">
                YouTube Channel Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. FYJC Maths Official Channel"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[#334155] dark:text-slate-200">
                YouTube Channel Link
              </label>
              <input
                type="text"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://www.youtube.com/@channelname"
                className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#334155] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={newVisible}
                onChange={(e) => setNewVisible(e.target.checked)}
                className="w-4 h-4 rounded accent-[#7C3AED]"
              />
              <span>Visible to students (when tab is shown)</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : 'Save Channel'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Channel List */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066]"
            />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center space-y-2">
          <PlayCircle className="w-8 h-8 mx-auto text-red-500/80" />
          <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white">
            No YouTube Channel added yet.
          </div>
          {isAdmin && (
            <p className="text-[12px] text-[#64748B] dark:text-slate-300">
              Click &ldquo;Add YouTube Channel&rdquo; above to add the channel name and link.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {channels.map((channel) => {
            const isEditing = isAdmin && editingId === channel.id;

            if (isEditing) {
              return (
                <form
                  key={channel.id}
                  onSubmit={handleSaveEdit}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border-2 border-[#7C3AED]/60 p-4 space-y-3"
                >
                  <div className="space-y-1">
                    <label className="block text-[11.5px] font-semibold text-[#334155] dark:text-slate-200">
                      Channel Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11.5px] font-semibold text-[#334155] dark:text-slate-200">
                      Channel Link
                    </label>
                    <input
                      type="text"
                      required
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{editSaving ? 'Saving...' : 'Save'}</span>
                    </button>
                  </div>
                </form>
              );
            }

            if (!isAdmin) {
              // STUDENT VIEW: Show ONLY Channel Name and a "Click Here" button (zero URL exposure, zero copy/edit/delete)
              return (
                <div
                  key={channel.id}
                  onContextMenu={(e) => e.preventDefault()}
                  onCopy={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 flex items-center justify-between gap-3 select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <PlayCircle className="w-5 h-5" />
                    </div>
                    <div className="text-[14.5px] font-bold text-[#0F172A] dark:text-white truncate">
                      {channel.channelName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenChannel(channel.channelUrl)}
                    onContextMenu={(e) => e.preventDefault()}
                    className="shrink-0 px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 active:scale-[0.98] transition-all shadow-sm bg-red-600 hover:bg-red-700"
                  >
                    Click Here
                  </button>
                </div>
              );
            }

            // ADMIN VIEW: Channel Name, Link, Visibility badge, Click Here preview, Hide/Show, Edit, Delete
            return (
              <div
                key={channel.id}
                className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                      <PlayCircle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#0F172A] dark:text-white truncate">
                        {channel.channelName}
                      </div>
                      <div className="text-[11.5px] text-[#64748B] dark:text-slate-300 truncate max-w-full">
                        {channel.channelUrl}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border ${
                      channel.isVisible
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                    }`}
                  >
                    {channel.isVisible ? 'Visible' : 'Hidden'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#253066]">
                  <button
                    type="button"
                    onClick={() => handleOpenChannel(channel.channelUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11.5px] font-bold hover:bg-red-700 cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>Click Here</span>
                  </button>

                  <button
                    type="button"
                    disabled={togglingId === channel.id}
                    onClick={() => void handleToggleChannelVisibility(channel)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-60"
                  >
                    {channel.isVisible ? (
                      <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    <span>{channel.isVisible ? 'Hide' : 'Show'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartEdit(channel)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPendingDelete(channel)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Delete Confirmation Modal */}
      <ConfirmDeleteModal
        open={Boolean(isAdmin && pendingDelete)}
        title="Delete YouTube Channel"
        message="Are you sure you want to delete this YouTube Channel?"
        itemLabel={pendingDelete?.channelName}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
