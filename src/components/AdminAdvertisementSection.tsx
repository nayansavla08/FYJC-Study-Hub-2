import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lock,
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
import {
  createAdminRegistrationBanner,
  deleteAdminRegistrationBanner,
  fetchAdminRegistrationBanners,
  formatBannerDateTimeSentence,
  updateAdminRegistrationBanner,
  type RegistrationClosedBanner,
} from '../lib/registrationBanners';
import { EditableButtonControl } from './EditableButtonLabel';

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

  // Registration Closed Yellow Banner Control state
  const [banners, setBanners] = useState<RegistrationClosedBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [bannerSaving, setBannerSaving] = useState(false);
  const [newBannerDate, setNewBannerDate] = useState('2026-12-12');
  const [newBannerTime, setNewBannerTime] = useState('21:00');
  const [newBannerText, setNewBannerText] = useState('');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [editBannerText, setEditBannerText] = useState('');
  const [editBannerDate, setEditBannerDate] = useState('');
  const [editBannerTime, setEditBannerTime] = useState('');
  const [confirmDeleteBannerId, setConfirmDeleteBannerId] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setBannersLoading(true);
    const [adRes, bannerRes] = await Promise.all([
      fetchAdminAdvertisements(),
      fetchAdminRegistrationBanners(),
    ]);
    setLoading(false);
    setBannersLoading(false);
    if (!adRes.ok) {
      setFeedback({
        type: 'error',
        text: adRes.error || 'Unable to load advertisements.',
      });
    } else {
      setAdvertisements(adRes.advertisements);
    }
    if (!bannerRes.ok) {
      setBannerFeedback({
        type: 'error',
        text: bannerRes.error || 'Unable to load registration banners.',
      });
    } else {
      setBanners(bannerRes.banners);
    }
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

  const activePublishedBanner = useMemo(() => {
    return (
      banners
        .filter((b) => b.isPublished && b.text.trim().length > 0)
        .sort(
          (a, b) =>
            (Date.parse(b.updatedAt || b.createdAt || '') || 0) -
            (Date.parse(a.updatedAt || a.createdAt || '') || 0)
        )[0] ?? null
    );
  }, [banners]);

  if (!isAdmin) {
    return null;
  }

  const handleAddBanner = async (publishNow: boolean, e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = newBannerText.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      setBannerFeedback({
        type: 'error',
        text: 'Please enter the Yellow Banner text or click Apply Date & Time first.',
      });
      return;
    }

    setBannerSaving(true);
    setBannerFeedback(null);
    const res = await createAdminRegistrationBanner({
      text: cleaned,
      bannerDate: newBannerDate,
      bannerTime: newBannerTime,
      isPublished: publishNow,
    });
    setBannerSaving(false);

    if (!res.ok) {
      setBannerFeedback({
        type: 'error',
        text: res.error || 'Unable to save registration banner.',
      });
      return;
    }

    setBanners(res.banners || []);
    setNewBannerText('');
    setBannerFeedback({
      type: 'success',
      text: publishNow
        ? 'Yellow Banner added and published to Student Registration Page.'
        : 'Yellow Banner saved as unpublished.',
    });
  };

  const handleToggleBannerPublish = async (banner: RegistrationClosedBanner) => {
    if (bannerSaving) return;
    const nextPublished = !banner.isPublished;
    setBannerSaving(true);
    setBannerFeedback(null);
    const res = await updateAdminRegistrationBanner(banner.id, {
      isPublished: nextPublished,
    });
    setBannerSaving(false);

    if (!res.ok) {
      setBannerFeedback({
        type: 'error',
        text: res.error || 'Unable to update banner visibility.',
      });
      return;
    }

    setBanners(res.banners || []);
    setBannerFeedback({
      type: 'success',
      text: nextPublished
        ? 'Published! Yellow Banner is now visible on Student Registration Page.'
        : 'Unpublished! Yellow Banner is now hidden from Student Registration Page.',
    });
  };

  const handleSaveBannerEdit = async (banner: RegistrationClosedBanner) => {
    const cleaned = editBannerText.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      setBannerFeedback({
        type: 'error',
        text: 'Banner text cannot be empty.',
      });
      return;
    }

    setBannerSaving(true);
    setBannerFeedback(null);
    const res = await updateAdminRegistrationBanner(banner.id, {
      text: cleaned,
      bannerDate: editBannerDate,
      bannerTime: editBannerTime,
    });
    setBannerSaving(false);

    if (!res.ok) {
      setBannerFeedback({
        type: 'error',
        text: res.error || 'Unable to update banner.',
      });
      return;
    }

    setBanners(res.banners || []);
    setEditingBannerId(null);
    setEditBannerText('');
    setBannerFeedback({
      type: 'success',
      text: 'Yellow Banner updated in real time on Student Registration Page.',
    });
  };

  const handleDeleteBanner = async (id: string) => {
    if (bannerSaving) return;
    setBannerSaving(true);
    setBannerFeedback(null);
    const res = await deleteAdminRegistrationBanner(id);
    setBannerSaving(false);

    if (!res.ok) {
      setBannerFeedback({
        type: 'error',
        text: res.error || 'Unable to delete banner.',
      });
      return;
    }

    setBanners(res.banners || []);
    setConfirmDeleteBannerId(null);
    setBannerFeedback({
      type: 'success',
      text: 'Yellow Banner deleted.',
    });
  };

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
          <EditableButtonControl
            buttonId="admin_ad__add_publish_popup"
            section="Advertisement"
            defaultLabel="Add & Publish Popup"
          >
            {(label) => (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2 text-[12.5px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId="admin_ad__save_draft_popup"
            section="Advertisement"
            defaultLabel="Save as Unpublished Draft"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAdd(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#161F4D] px-4 py-2 text-[12.5px] font-semibold text-[#334155] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1D285E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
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
                      <EditableButtonControl
                        buttonId={
                          ad.isPublished
                            ? `admin_ad_${ad.id}__unpublish`
                            : `admin_ad_${ad.id}__publish`
                        }
                        section="Advertisement"
                        defaultLabel={ad.isPublished ? 'Unpublish' : 'Publish'}
                      >
                        {(label) => (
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
                                <span>{label}</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </>
                            )}
                          </button>
                        )}
                      </EditableButtonControl>

                      {!isEditing && (
                        <EditableButtonControl
                          buttonId={`admin_ad_${ad.id}__edit`}
                          section="Advertisement"
                          defaultLabel="Edit"
                        >
                          {(label) => (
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
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      )}

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <EditableButtonControl
                            buttonId={`admin_ad_${ad.id}__confirm_delete`}
                            section="Advertisement"
                            defaultLabel="Confirm Delete"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleDelete(ad.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-[11.5px] font-semibold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId={`admin_ad_${ad.id}__cancel_delete`}
                            section="Advertisement"
                            defaultLabel="Cancel"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>
                      ) : (
                        <EditableButtonControl
                          buttonId={`admin_ad_${ad.id}__delete`}
                          section="Advertisement"
                          defaultLabel="Delete"
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setConfirmDeleteId(ad.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/20 dark:text-rose-200 text-[11.5px] font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <EditableButtonControl
                          buttonId="admin_ad__save_changes"
                          section="Advertisement"
                          defaultLabel="Save Changes"
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleSaveEdit(ad)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                        <EditableButtonControl
                          buttonId="admin_ad__cancel_edit"
                          section="Advertisement"
                          defaultLabel="Cancel"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditText('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-slate-700 px-3 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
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

      {/* ===================================================================== */}
      {/* REGISTRATION CLOSED BANNER CONTROL (YELLOW BANNER ON REGISTRATION PAGE) */}
      {/* ===================================================================== */}
      <div className="pt-4 mt-2 border-t-2 border-[#E2E8F0] dark:border-[#232D61] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                Registration Closed Banner Control
              </h3>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Controls ONLY the Yellow Banner shown on the Student Registration Page
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10.5px] font-bold ${
              activePublishedBanner
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
            }`}
          >
            {activePublishedBanner ? 'YELLOW BANNER VISIBLE' : 'YELLOW BANNER HIDDEN'}
          </span>
        </div>

        {bannerFeedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium border ${
              bannerFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/50'
                : 'bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-700/50'
            }`}
          >
            <span>{bannerFeedback.text}</span>
            <button
              type="button"
              onClick={() => setBannerFeedback(null)}
              className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Dismiss banner feedback"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Live Student Page Yellow Banner Preview */}
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#0B1230] p-3.5 space-y-2">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Student Registration Page Yellow Banner Preview
          </span>
          {activePublishedBanner ? (
            <div className="flex items-center gap-2 text-[12px] text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-lg px-3 py-2">
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{activePublishedBanner.text}</span>
            </div>
          ) : (
            <p className="text-[12px] text-slate-400">
              Unpublished / Hidden — Yellow Banner is not displayed on Student Registration Page.
            </p>
          )}
        </div>

        {/* Add New Yellow Banner Form + Date/Time Picker */}
        <form
          onSubmit={(e) => void handleAddBanner(true, e)}
          className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-3.5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#7C3AED]" />
            <h4 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
              Add New Registration Closed Banner
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-1">
                Banner Date
              </label>
              <div className="flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <input
                  type="date"
                  value={newBannerDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setNewBannerDate(nextDate);
                    setNewBannerText(formatBannerDateTimeSentence(nextDate, newBannerTime));
                  }}
                  className="w-full bg-transparent text-[12.5px] text-[#0F172A] dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-1">
                Banner Time
              </label>
              <div className="flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-2.5 py-1.5">
                <Clock className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <input
                  type="time"
                  value={newBannerTime}
                  onChange={(e) => {
                    const nextTime = e.target.value;
                    setNewBannerTime(nextTime);
                    setNewBannerText(formatBannerDateTimeSentence(newBannerDate, nextTime));
                  }}
                  className="w-full bg-transparent text-[12.5px] text-[#0F172A] dark:text-white focus:outline-none"
                />
              </div>
            </div>

            <EditableButtonControl
              buttonId="admin_banner__use_date_time"
              section="Registration Banner"
              defaultLabel="Use Selected Date & Time"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() =>
                    setNewBannerText(formatBannerDateTimeSentence(newBannerDate, newBannerTime))
                  }
                  className="rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/35 dark:hover:bg-amber-500/25 px-3 py-2 text-[12px] font-semibold text-amber-900 dark:text-amber-200 transition-colors cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>

          <input
            type="text"
            value={newBannerText}
            onChange={(e) => setNewBannerText(e.target.value)}
            placeholder="e.g. Registration will start on 12 December 2026 at 9 PM"
            className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <EditableButtonControl
              buttonId="admin_banner__add_publish"
              section="Registration Banner"
              defaultLabel="Add & Publish Banner"
            >
              {(label) => (
                <button
                  type="submit"
                  disabled={bannerSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2 text-[12.5px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId="admin_banner__save_unpublished"
              section="Registration Banner"
              defaultLabel="Save as Unpublished"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={bannerSaving}
                  onClick={() => void handleAddBanner(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#161F4D] px-4 py-2 text-[12.5px] font-semibold text-[#334155] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1D285E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </form>

        {/* Manage Banners List */}
        <div className="space-y-2.5">
          <h4 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
            Saved Banners ({banners.length})
          </h4>

          {bannersLoading ? (
            <div className="py-6 flex justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
            </div>
          ) : banners.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#2B3770] p-5 text-center text-[12.5px] text-[#64748B] dark:text-slate-400">
              No Yellow Banner configured. Add a new banner above to show it on the Student Registration Page.
            </div>
          ) : (
            <div className="space-y-2.5">
              {banners.map((banner) => {
                const isEditingBanner = editingBannerId === banner.id;
                const isDeletingBanner = confirmDeleteBannerId === banner.id;

                return (
                  <div
                    key={banner.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#0D1333] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                            banner.isPublished
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {banner.isPublished ? 'Published' : 'Unpublished'}
                        </span>
                        {(banner.bannerDate || banner.bannerTime) && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>
                              {[banner.bannerDate, banner.bannerTime].filter(Boolean).join(' ')}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <EditableButtonControl
                          buttonId={
                            banner.isPublished
                              ? `admin_banner_${banner.id}__unpublish`
                              : `admin_banner_${banner.id}__publish`
                          }
                          section="Registration Banner"
                          defaultLabel={banner.isPublished ? 'Unpublish' : 'Publish'}
                        >
                          {(label) => (
                            <button
                              type="button"
                              disabled={bannerSaving}
                              onClick={() => void handleToggleBannerPublish(banner)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer ${
                                banner.isPublished
                                  ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
                                  : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200'
                              }`}
                            >
                              {banner.isPublished ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </>
                              )}
                            </button>
                          )}
                        </EditableButtonControl>

                        {!isEditingBanner && (
                          <EditableButtonControl
                            buttonId={`admin_banner_${banner.id}__edit`}
                            section="Registration Banner"
                            defaultLabel="Edit Text / Date & Time"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={bannerSaving}
                                onClick={() => {
                                  setEditingBannerId(banner.id);
                                  setEditBannerText(banner.text);
                                  setEditBannerDate(banner.bannerDate || '2026-12-12');
                                  setEditBannerTime(banner.bannerTime || '20:00');
                                  setConfirmDeleteBannerId(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-500/20 dark:text-blue-200 text-[11.5px] font-semibold cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}

                        {isDeletingBanner ? (
                          <div className="inline-flex items-center gap-1">
                            <EditableButtonControl
                              buttonId={`admin_banner_${banner.id}__confirm_delete`}
                              section="Registration Banner"
                              defaultLabel="Confirm Delete"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  disabled={bannerSaving}
                                  onClick={() => void handleDeleteBanner(banner.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-[11.5px] font-semibold cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                            <EditableButtonControl
                              buttonId={`admin_banner_${banner.id}__cancel_delete`}
                              section="Registration Banner"
                              defaultLabel="Cancel"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBannerId(null)}
                                  className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {label}
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        ) : (
                          <EditableButtonControl
                            buttonId={`admin_banner_${banner.id}__delete`}
                            section="Registration Banner"
                            defaultLabel="Delete"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={bannerSaving}
                                onClick={() => setConfirmDeleteBannerId(banner.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/20 dark:text-rose-200 text-[11.5px] font-semibold cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                      </div>
                    </div>

                    {isEditingBanner ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-1">
                              Change Date
                            </label>
                            <input
                              type="date"
                              value={editBannerDate}
                              onChange={(e) => {
                                const nextDate = e.target.value;
                                setEditBannerDate(nextDate);
                                setEditBannerText(
                                  formatBannerDateTimeSentence(nextDate, editBannerTime)
                                );
                              }}
                              className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-2.5 py-1.5 text-[12.5px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-1">
                              Change Time
                            </label>
                            <input
                              type="time"
                              value={editBannerTime}
                              onChange={(e) => {
                                const nextTime = e.target.value;
                                setEditBannerTime(nextTime);
                                setEditBannerText(
                                  formatBannerDateTimeSentence(editBannerDate, nextTime)
                                );
                              }}
                              className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-2.5 py-1.5 text-[12.5px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                            />
                          </div>
                          <EditableButtonControl
                            buttonId="admin_banner__apply_date_time"
                            section="Registration Banner"
                            defaultLabel="Apply Date & Time"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditBannerText(
                                    formatBannerDateTimeSentence(editBannerDate, editBannerTime)
                                  )
                                }
                                className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/35 px-3 py-1.5 text-[12px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>

                        <input
                          type="text"
                          value={editBannerText}
                          onChange={(e) => setEditBannerText(e.target.value)}
                          className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#2B3770] bg-white dark:bg-[#11183C] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          <EditableButtonControl
                            buttonId="admin_banner__save_banner"
                            section="Registration Banner"
                            defaultLabel="Save Banner"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={bannerSaving}
                                onClick={() => void handleSaveBannerEdit(banner)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId="admin_banner__cancel_edit"
                            section="Registration Banner"
                            defaultLabel="Cancel"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBannerId(null);
                                  setEditBannerText('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-slate-700 px-3 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[13px] text-[#1E293B] dark:text-slate-200 leading-relaxed bg-white dark:bg-[#11183C] rounded-lg border border-[#E2E8F0] dark:border-[#232D61] px-3 py-2">
                        {banner.text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
