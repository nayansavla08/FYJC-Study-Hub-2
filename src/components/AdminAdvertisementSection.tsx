import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAdminAdvertisement,
  deleteAdminAdvertisement,
  fetchAdminAdvertisements,
  updateAdminAdvertisement,
  type SiteAdvertisement,
} from '../lib/advertisements';

interface AdminAdvertisementSectionProps {
  isAdmin: boolean;
  onBack: () => void;
}

export default function AdminAdvertisementSection({
  isAdmin,
  onBack,
}: AdminAdvertisementSectionProps) {
  const [advertisements, setAdvertisements] = useState<SiteAdvertisement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminAdvertisements();
    setLoading(false);
    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to load advertisements.',
      });
      return;
    }
    setAdvertisements(res.advertisements);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadList();
  }, [isAdmin, loadList]);

  const activeLivePopup = useMemo(() => {
    const nowMs = Date.now();
    return (
      advertisements
        .filter((ad) => {
          if (!ad.isPublished || !ad.text.trim()) return false;
          if (ad.expiresAt) {
            const expMs = Date.parse(ad.expiresAt);
            if (Number.isFinite(expMs) && expMs <= nowMs) return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            (Date.parse(b.updatedAt || b.createdAt || '') || 0) -
            (Date.parse(a.updatedAt || a.createdAt || '') || 0)
        )[0] ?? null
    );
  }, [advertisements]);

  if (!isAdmin) {
    return null;
  }

  const handleAdd = async (publishNow: boolean, e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = newText.replace(/\r\n/g, '\n').trim();
    if (!cleaned) {
      setFeedback({
        type: 'error',
        text: 'Please enter the advertisement popup text first.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await createAdminAdvertisement({
      text: cleaned,
      isPublished: publishNow,
      expiresAt: null,
    });
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to save advertisement.',
      });
      return;
    }

    setAdvertisements(res.advertisements || []);
    setNewText('');
    setFeedback({
      type: 'success',
      text: publishNow
        ? 'Advertisement added and published to the website opening popup.'
        : 'Advertisement saved as unpublished draft.',
    });
  };

  const handleTogglePublish = async (ad: SiteAdvertisement) => {
    if (saving) return;
    const nextPublished = !ad.isPublished;
    setSaving(true);
    setFeedback(null);
    const res = await updateAdminAdvertisement(ad.id, {
      isPublished: nextPublished,
    });
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update advertisement status.',
      });
      return;
    }

    setAdvertisements(res.advertisements || []);
    setFeedback({
      type: 'success',
      text: nextPublished
        ? 'Published! This advertisement popup will show when visitors open the website.'
        : 'Unpublished! Removed from the website opening popup.',
    });
  };

  const handleSaveEdit = async (ad: SiteAdvertisement) => {
    const cleaned = editText.replace(/\r\n/g, '\n').trim();
    if (!cleaned) {
      setFeedback({
        type: 'error',
        text: 'Advertisement text cannot be empty.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await updateAdminAdvertisement(ad.id, { text: cleaned });
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to update advertisement text.',
      });
      return;
    }

    setAdvertisements(res.advertisements || []);
    setEditingId(null);
    setEditText('');
    setFeedback({
      type: 'success',
      text: 'Advertisement text updated.',
    });
  };

  const handleDelete = async (id: string) => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    const res = await deleteAdminAdvertisement(id);
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to delete advertisement.',
      });
      return;
    }

    setAdvertisements(res.advertisements || []);
    setConfirmDeleteId(null);
    setFeedback({
      type: 'success',
      text: 'Advertisement deleted.',
    });
  };

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-[#E2E8F0] dark:border-[#232D61]">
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
            <span className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white leading-tight">
                Advertisement
              </h2>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Admin-only control for the opening website popup advertisement
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/50'
              : 'bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-700/50'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Preview of Website Opening Popup */}
      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-[12px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-300">
            Live Website Popup Preview
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
              activeLivePopup
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
            }`}
          >
            {activeLivePopup ? 'ACTIVE ON WEBSITE OPEN' : 'NO POPUP ACTIVE'}
          </span>
        </div>

        {activeLivePopup ? (
          <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm max-w-md mx-auto relative text-slate-900">
            <span
              aria-hidden="true"
              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </span>
            <p className="text-center text-[12.5px] font-semibold leading-relaxed whitespace-pre-line pr-5 pl-2">
              {activeLivePopup.text}
            </p>
          </div>
        ) : (
          <p className="text-[12px] text-[#64748B] dark:text-slate-400 text-center py-3">
            No advertisement popup is currently visible to website visitors.
          </p>
        )}
      </div>

      {/* Add New Advertisement Form */}
      <form
        onSubmit={(e) => void handleAdd(true, e)}
        className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-3.5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#7C3AED]" />
          <h3 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            Add New Advertisement / Popup
          </h3>
        </div>

        <textarea
          rows={4}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Enter popup advertisement text..."
          className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2 text-[12.5px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Add &amp; Publish Popup</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleAdd(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#161F4D] px-4 py-2 text-[12.5px] font-semibold text-[#334155] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1D285E] transition-colors cursor-pointer disabled:opacity-60"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Save as Unpublished Draft</span>
          </button>
        </div>
      </form>

      {/* Saved Advertisements List */}
      <div className="space-y-2.5">
        <h3 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
          Manage Advertisements ({advertisements.length})
        </h3>

        {loading ? (
          <div className="py-8 flex justify-center">
            <div className="w-6 h-6 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
          </div>
        ) : advertisements.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#2B3770] p-6 text-center text-[12.5px] text-[#64748B] dark:text-slate-400">
            No advertisements found. Add one above to display a popup on the website.
          </div>
        ) : (
          <div className="space-y-2.5">
            {advertisements.map((ad) => {
              const isEditing = editingId === ad.id;
              const isConfirmingDelete = confirmDeleteId === ad.id;
              const isExpired =
                Boolean(ad.expiresAt) &&
                Number.isFinite(Date.parse(ad.expiresAt || '')) &&
                Date.parse(ad.expiresAt || '') <= Date.now();

              return (
                <div
                  key={ad.id}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                          isExpired
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : ad.isPublished
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isExpired
                          ? 'Auto-Expired'
                          : ad.isPublished
                          ? 'Published'
                          : 'Unpublished'}
                      </span>

                      {ad.expiresAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-slate-400">
                          <Clock className="w-3 h-3" />
                          <span>
                            Auto-hides after 12 Dec 2026, 8:00 PM
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleTogglePublish(ad)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer ${
                          ad.isPublished
                            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200'
                        }`}
                      >
                        {ad.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      {!isEditing && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setEditingId(ad.id);
                            setEditText(ad.text);
                            setConfirmDeleteId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-500/20 dark:text-blue-200 text-[11.5px] font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDelete(ad.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-[11.5px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm Delete</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteId(ad.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/20 dark:text-rose-200 text-[11.5px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveEdit(ad)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditText('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-slate-700 px-3 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#1E293B] dark:text-slate-200 whitespace-pre-line leading-relaxed bg-white dark:bg-[#11183C] rounded-lg border border-[#E2E8F0] dark:border-[#232D61] px-3 py-2.5">
                      {ad.text}
                    </p>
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
