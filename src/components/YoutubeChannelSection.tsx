import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_YOUTUBE_BUTTON_LABEL,
  type SubjectYoutubeChannel,
  type SubjectYoutubeInfo,
  addSubjectYoutubeChannel,
  addSubjectYoutubeInfo,
  deleteSubjectYoutubeChannel,
  deleteSubjectYoutubeInfo,
  fetchSubjectYoutubeChannels,
  fetchSubjectYoutubeInfo,
  moveSubjectYoutubeInfo,
  openYoutubeChannelInApp,
  subscribeSubjectYoutubeChannels,
  toggleSubjectYoutubeChannelVisibility,
  toggleSubjectYoutubeInfoVisibility,
  updateSubjectYoutubeChannel,
  updateSubjectYoutubeInfo,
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
  const [infoItems, setInfoItems] = useState<SubjectYoutubeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  // Add Channel form state (Admin only)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newButtonLabel, setNewButtonLabel] = useState(DEFAULT_YOUTUBE_BUTTON_LABEL);
  const [newVisible, setNewVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit Channel state (Admin only)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editButtonLabel, setEditButtonLabel] = useState(DEFAULT_YOUTUBE_BUTTON_LABEL);
  const [editSaving, setEditSaving] = useState(false);

  // Add Information form state (Admin only)
  const [showAddInfoForm, setShowAddInfoForm] = useState(false);
  const [newInfoText, setNewInfoText] = useState('');
  const [newInfoVisible, setNewInfoVisible] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);

  // Edit Information state (Admin only)
  const [editingInfoId, setEditingInfoId] = useState<string | null>(null);
  const [editInfoText, setEditInfoText] = useState('');
  const [editInfoSaving, setEditInfoSaving] = useState(false);

  // Toggle / Move / Delete state (Admin only)
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [togglingInfoId, setTogglingInfoId] = useState<string | null>(null);
  const [movingInfoId, setMovingInfoId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SubjectYoutubeChannel | null>(null);
  const [pendingDeleteInfo, setPendingDeleteInfo] = useState<SubjectYoutubeInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletingInfo, setDeletingInfo] = useState(false);

  const loadAll = useCallback(async () => {
    const [chRes, infoRes] = await Promise.all([
      fetchSubjectYoutubeChannels(subjectId, { isAdmin }),
      fetchSubjectYoutubeInfo(subjectId, { isAdmin }),
    ]);
    setChannels(chRes.channels);
    setInfoItems(infoRes.items);
    setLoading(false);
    if (!chRes.ok && chRes.error) {
      setFeedback({ type: 'error', text: chRes.error });
    } else if (!infoRes.ok && infoRes.error) {
      setFeedback({ type: 'error', text: infoRes.error });
    }
  }, [subjectId, isAdmin]);

  useEffect(() => {
    setLoading(true);
    void loadAll();
    const unsub = subscribeSubjectYoutubeChannels(subjectId, () => {
      void loadAll();
    });
    return () => unsub();
  }, [subjectId, loadAll]);

  // Channel handlers
  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || saving) return;
    setFeedback(null);
    setSaving(true);
    const res = await addSubjectYoutubeChannel({
      subjectId,
      channelName: newName,
      channelUrl: newUrl,
      buttonLabel: newButtonLabel,
      isVisible: newVisible,
    });
    setSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to add YouTube channel.' });
      return;
    }
    if (res.channels) setChannels(res.channels);
    setNewName('');
    setNewUrl('');
    setNewButtonLabel(DEFAULT_YOUTUBE_BUTTON_LABEL);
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
    setEditButtonLabel(channel.buttonLabel || DEFAULT_YOUTUBE_BUTTON_LABEL);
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
      buttonLabel: editButtonLabel,
    });
    setEditSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update YouTube channel.' });
      return;
    }
    if (res.channels) setChannels(res.channels);
    setEditingId(null);
    setEditName('');
    setEditUrl('');
    setEditButtonLabel(DEFAULT_YOUTUBE_BUTTON_LABEL);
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
    if (res.channels) setChannels(res.channels);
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
    if (res.channels) setChannels(res.channels);
    setPendingDelete(null);
    setFeedback({ type: 'success', text: 'YouTube Channel deleted.' });
  };

  // Information handlers
  const handleAddInfoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingInfo) return;
    setFeedback(null);
    setSavingInfo(true);
    const res = await addSubjectYoutubeInfo({
      subjectId,
      content: newInfoText,
      isVisible: newInfoVisible,
      placement: 'top',
    });
    setSavingInfo(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to add information.' });
      return;
    }
    if (res.items) setInfoItems(res.items);
    setNewInfoText('');
    setNewInfoVisible(true);
    setShowAddInfoForm(false);
    setFeedback({ type: 'success', text: 'Information added successfully.' });
  };

  const handleStartEditInfo = (item: SubjectYoutubeInfo) => {
    if (!isAdmin) return;
    setFeedback(null);
    setEditingInfoId(item.id);
    setEditInfoText(item.content);
  };

  const handleSaveEditInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingInfoId || editInfoSaving) return;
    setFeedback(null);
    setEditInfoSaving(true);
    const res = await updateSubjectYoutubeInfo({
      subjectId,
      id: editingInfoId,
      content: editInfoText,
    });
    setEditInfoSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update information.' });
      return;
    }
    if (res.items) setInfoItems(res.items);
    setEditingInfoId(null);
    setEditInfoText('');
    setFeedback({ type: 'success', text: 'Information updated.' });
  };

  const handleToggleInfoVisibility = async (item: SubjectYoutubeInfo) => {
    if (!isAdmin || togglingInfoId) return;
    setFeedback(null);
    setTogglingInfoId(item.id);
    const res = await toggleSubjectYoutubeInfoVisibility({
      subjectId,
      id: item.id,
      isVisible: !item.isVisible,
    });
    setTogglingInfoId(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update visibility.' });
      return;
    }
    if (res.items) setInfoItems(res.items);
    setFeedback({
      type: 'success',
      text: !item.isVisible
        ? 'Information is now visible to students.'
        : 'Information is now hidden from students.',
    });
  };

  const handleMoveInfo = async (item: SubjectYoutubeInfo, direction: 'up' | 'down') => {
    if (!isAdmin || movingInfoId) return;
    setFeedback(null);
    setMovingInfoId(item.id);
    const res = await moveSubjectYoutubeInfo({
      subjectId,
      id: item.id,
      direction,
    });
    setMovingInfoId(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to move information.' });
      return;
    }
    if (res.items) setInfoItems(res.items);
  };

  const handleConfirmDeleteInfo = async () => {
    if (!isAdmin || !pendingDeleteInfo || deletingInfo) return;
    setFeedback(null);
    setDeletingInfo(true);
    const res = await deleteSubjectYoutubeInfo({
      subjectId,
      id: pendingDeleteInfo.id,
    });
    setDeletingInfo(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to delete information.' });
      return;
    }
    if (res.items) setInfoItems(res.items);
    setPendingDeleteInfo(null);
    setFeedback({ type: 'success', text: 'Information deleted.' });
  };

  const handleOpenChannel = (channelUrl: string) => {
    const res = openYoutubeChannelInApp(channelUrl);
    if (!res.ok && isAdmin && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  const topInfoItems = infoItems.filter((item) => item.placement === 'top');
  const bottomInfoItems = infoItems.filter((item) => item.placement === 'bottom');

  const renderInfoList = (items: SubjectYoutubeInfo[], placement: 'top' | 'bottom') => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const isEditing = isAdmin && editingInfoId === item.id;
          const canMoveUp = placement === 'bottom' || idx > 0;
          const canMoveDown = placement === 'top' || idx < items.length - 1;

          if (isEditing) {
            return (
              <form
                key={item.id}
                onSubmit={handleSaveEditInfo}
                className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border-2 border-[#7C3AED]/60 p-4 space-y-3"
              >
                <label className="block text-[12px] font-semibold text-[#334155] dark:text-slate-200">
                  Edit Information
                </label>
                <textarea
                  required
                  rows={3}
                  value={editInfoText}
                  onChange={(e) => setEditInfoText(e.target.value)}
                  className="w-full p-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13.5px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingInfoId(null)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editInfoSaving}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {editInfoSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editInfoSaving ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>
              </form>
            );
          }

          if (!isAdmin) {
            // STUDENT VIEW: Pure read-only, non-copyable Information box
            return (
              <div
                key={item.id}
                onContextMenu={(e) => e.preventDefault()}
                onCopy={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 flex items-start gap-3 select-none"
              >
                <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/10 dark:bg-[#7C3AED]/25 text-[#7C3AED] dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Info className="w-4.5 h-4.5" />
                </div>
                <p className="text-[14px] font-semibold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line break-words">
                  {item.content}
                </p>
              </div>
            );
          }

          // ADMIN VIEW: Information box with Move Up/Down, Hide/Show, Edit, Delete
          return (
            <div
              key={item.id}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/10 dark:bg-[#7C3AED]/25 text-[#7C3AED] dark:text-violet-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line break-words">
                    {item.content}
                  </p>
                </div>

                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border ${
                    item.isVisible
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  }`}
                >
                  {item.isVisible ? 'Visible' : 'Hidden'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#253066]">
                <button
                  type="button"
                  disabled={!canMoveUp || movingInfoId === item.id}
                  onClick={() => void handleMoveInfo(item, 'up')}
                  title="Move Up"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Up</span>
                </button>
                <button
                  type="button"
                  disabled={!canMoveDown || movingInfoId === item.id}
                  onClick={() => void handleMoveInfo(item, 'down')}
                  title="Move Down"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Down</span>
                </button>

                <button
                  type="button"
                  disabled={togglingInfoId === item.id}
                  onClick={() => void handleToggleInfoVisibility(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-60"
                >
                  {item.isVisible ? (
                    <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>{item.isVisible ? 'Hide' : 'Show'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStartEditInfo(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPendingDeleteInfo(item)}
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
    );
  };

  return (
    <div
      className={`space-y-4 ${!isAdmin ? 'select-none' : ''}`}
      onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
      onCopy={!isAdmin ? (e) => e.preventDefault() : undefined}
    >
      {/* Admin Header & Action Controls */}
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
              Students see only the Information text, Channel Name, and custom button that opens the YouTube App directly.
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
                setShowAddInfoForm((prev) => !prev);
                setShowAddForm(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
            >
              {showAddInfoForm ? (
                <X className="w-3.5 h-3.5" />
              ) : (
                <Info className="w-3.5 h-3.5 text-[#7C3AED]" />
              )}
              <span>{showAddInfoForm ? 'Cancel' : 'Add Information'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowAddForm((prev) => !prev);
                setShowAddInfoForm(false);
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

      {/* Admin Add Information Form */}
      {isAdmin && showAddInfoForm && (
        <form
          onSubmit={handleAddInfoSubmit}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
        >
          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            Add Information
          </div>
          <div className="space-y-1">
            <label className="block text-[12px] font-semibold text-[#334155] dark:text-slate-200">
              Information Text / Message
            </label>
            <textarea
              required
              rows={3}
              value={newInfoText}
              onChange={(e) => setNewInfoText(e.target.value)}
              placeholder='e.g. Jay Shri Narayan'
              className="w-full p-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#334155] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={newInfoVisible}
                onChange={(e) => setNewInfoVisible(e.target.checked)}
                className="w-4 h-4 rounded accent-[#7C3AED]"
              />
              <span>Visible to students (when tab is shown)</span>
            </label>

            <button
              type="submit"
              disabled={savingInfo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              {savingInfo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{savingInfo ? 'Saving...' : 'Save Information'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Admin Add YouTube Channel Form */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
        >
          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            Add YouTube Channel
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[#334155] dark:text-slate-200">
                Button Name
              </label>
              <input
                type="text"
                value={newButtonLabel}
                onChange={(e) => setNewButtonLabel(e.target.value)}
                placeholder="e.g. Click Here, Watch Now, Open Channel"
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

      {/* TOP INFORMATION SECTION */}
      {!loading && renderInfoList(topInfoItems, 'top')}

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
              Click &ldquo;Add YouTube Channel&rdquo; above to add the channel name, link, and button name.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {channels.map((channel) => {
            const isEditing = isAdmin && editingId === channel.id;
            const btnText = channel.buttonLabel?.trim() || DEFAULT_YOUTUBE_BUTTON_LABEL;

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
                  <div className="space-y-1">
                    <label className="block text-[11.5px] font-semibold text-[#334155] dark:text-slate-200">
                      Button Name
                    </label>
                    <input
                      type="text"
                      value={editButtonLabel}
                      onChange={(e) => setEditButtonLabel(e.target.value)}
                      placeholder="Click Here"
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
              // STUDENT VIEW: Show ONLY Channel Name and custom button (zero URL exposure, zero copy/edit/delete)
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
                    {btnText}
                  </button>
                </div>
              );
            }

            // ADMIN VIEW: Channel Name, Link, Visibility badge, Custom Button preview, Hide/Show, Edit, Delete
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
                    <span>{btnText}</span>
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

      {/* BOTTOM INFORMATION SECTION (if Admin moved an Information box below channels) */}
      {!loading && renderInfoList(bottomInfoItems, 'bottom')}

      {/* Admin Delete Channel Confirmation Modal */}
      <ConfirmDeleteModal
        open={Boolean(isAdmin && pendingDelete)}
        title="Delete YouTube Channel"
        message="Are you sure you want to delete this YouTube Channel?"
        itemLabel={pendingDelete?.channelName}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Admin Delete Information Confirmation Modal */}
      <ConfirmDeleteModal
        open={Boolean(isAdmin && pendingDeleteInfo)}
        title="Delete Information"
        message="Are you sure you want to delete this Information?"
        itemLabel={
          pendingDeleteInfo
            ? pendingDeleteInfo.content.slice(0, 60) +
              (pendingDeleteInfo.content.length > 60 ? '...' : '')
            : undefined
        }
        loading={deletingInfo}
        onCancel={() => setPendingDeleteInfo(null)}
        onConfirm={() => void handleConfirmDeleteInfo()}
      />
    </div>
  );
}
