import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  Eye,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import PdfCard from './PdfCard';
import { RichTextDisplay, RichTextEditor, stripRichText } from './RichText';
import {
  type PyqSubTabDef,
  type PyqSubTabItem,
  DEFAULT_PYQ_SUB_TABS,
  createPyqSubTabId,
  deletePyqSubTabItem,
  downloadPyqItemPdf,
  fetchPyqSubTabItems,
  fetchPyqSubTabs,
  formatPyqDisplayTitle,
  getPyqItemViewUrl,
  savePyqSubTabItem,
  savePyqSubTabs,
  subscribePyqSubTabs,
  togglePyqSubTabItemPublish,
  updatePyqSubTabItem,
} from '../lib/pyqSubTabs';
import PdfViewerModal from './PdfViewerModal';
import { validatePdfFile } from '../lib/pdfUtils';
const PAGE_SIZE = 9;

interface PyqSubTabsSectionProps {
  subjectId: string;
  subjectName: string;
  isAdmin: boolean;
}

interface MemoPyqPdfCardProps {
  item: PyqSubTabItem;
  isAdmin: boolean;
  deleting: boolean;
  togglingPublish: boolean;
  onView: (item: PyqSubTabItem) => void;
  onEdit: (item: PyqSubTabItem) => void;
  onDownload: (item: PyqSubTabItem) => void;
  onTogglePublish: (item: PyqSubTabItem) => void;
  onDelete: (item: PyqSubTabItem) => void;
}

const MemoPyqPdfCard = memo(function MemoPyqPdfCard({
  item,
  isAdmin,
  deleting,
  togglingPublish,
  onView,
  onEdit,
  onDownload,
  onTogglePublish,
  onDelete,
}: MemoPyqPdfCardProps) {
  const handleResolveUrl = useCallback(async () => {
    const res = await getPyqItemViewUrl(item);
    return res.url;
  }, [item]);

  const handleView = useCallback(() => onView(item), [onView, item]);
  const handleEdit = useCallback(() => onEdit(item), [onEdit, item]);
  const handleDownload = useCallback(() => onDownload(item), [onDownload, item]);
  const handleToggle = useCallback(
    () => onTogglePublish(item),
    [onTogglePublish, item]
  );
  const handleDelete = useCallback(() => onDelete(item), [onDelete, item]);

  const displayTitle = formatPyqDisplayTitle(item);
  const noteSnippet = item.noteHtml ? stripRichText(item.noteHtml) : '';

  if (item.filePath) {
    return (
      <PdfCard
        title={displayTitle}
        fileName={item.fileName}
        cacheKey={`pyq-sub:${item.id}:${item.filePath}`}
        resolveUrl={handleResolveUrl}
        isAdmin={isAdmin}
        onView={handleView}
        onEdit={isAdmin ? handleEdit : undefined}
        onDownload={handleDownload}
        onDelete={isAdmin ? handleDelete : undefined}
        deleting={deleting}
        statusBadge={isAdmin ? (item.isPublished ? 'published' : 'draft') : undefined}
        onTogglePublish={isAdmin ? handleToggle : undefined}
        publishingToggle={togglingPublish}
        notePreview={noteSnippet || undefined}
      />
    );
  }

  // Optional Text/Year-only entry without PDF — exact same card box dimensions & alignment
  return (
    <div
      onContextMenu={(e) => {
        if (!isAdmin) e.preventDefault();
      }}
      className="w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-2.5 pt-2.5 pb-2.5 flex flex-col gap-2 shadow-sm hover:shadow-md hover:border-[#7C3AED]/40 transition-all"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={handleView}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleView();
          }
        }}
        aria-label={`View ${displayTitle}`}
        className="relative w-full h-[238px] sm:h-[256px] rounded-lg bg-white border border-[#E2E8F0] dark:border-[#2A356B] overflow-hidden shadow-inner cursor-pointer group flex flex-col items-center justify-center p-4 text-center gap-2"
      >
        <FileText className="w-10 h-10 text-[#7C3AED]/70 shrink-0" />
        {noteSnippet ? (
          <p className="text-[12px] text-[#334155] leading-relaxed line-clamp-6 break-words">
            {noteSnippet}
          </p>
        ) : (
          <p className="text-[11.5px] text-[#64748B]">
            Question Paper Details
          </p>
        )}
      </div>

      <div className="w-full flex flex-col items-center justify-center px-1 dark:bg-white/95 dark:rounded-md dark:py-0.5">
        <h3 className="w-full text-center text-[14px] font-bold text-[#0A2463] leading-snug line-clamp-2 break-words">
          {displayTitle}
        </h3>
        {isAdmin && (
          <span
            className={`mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
              item.isPublished
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {item.isPublished ? 'Published' : 'Draft (Unpublished)'}
          </span>
        )}
      </div>

      {isAdmin ? (
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]">
            <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200">
              {togglingPublish
                ? 'Updating...'
                : item.isPublished
                ? 'Publish: ON'
                : 'Publish: OFF'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={item.isPublished}
              aria-label={`Toggle publish for ${displayTitle}`}
              disabled={togglingPublish}
              onClick={handleToggle}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                item.isPublished
                  ? 'bg-emerald-600'
                  : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  item.isPublished ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleView}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
            >
              <Eye className="w-3 h-3 text-[#7C3AED]" />
              <span>View</span>
            </button>
            <button
              type="button"
              onClick={handleEdit}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
            >
              <Pencil className="w-3 h-3 text-[#7C3AED]" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3 h-3" />
              <span>{deleting ? '...' : 'Delete'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-0.5">
          <button
            type="button"
            onClick={handleView}
            className="inline-flex items-center justify-center gap-1.5 px-6 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_3px_10px_rgba(124,58,237,0.26)]"
            style={{
              background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
            }}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
        </div>
      )}
    </div>
  );
});

export default function PyqSubTabsSection({
  subjectId,
  subjectName,
  isAdmin,
}: PyqSubTabsSectionProps) {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [tabs, setTabs] = useState<PyqSubTabDef[]>(() =>
    DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }))
  );
  const [activeSubTabId, setActiveSubTabId] = useState<string>('kj_somaiya');

  // Admin sub-tab management state
  const [manageSubTabsOpen, setManageSubTabsOpen] = useState(false);
  const [draftTabs, setDraftTabs] = useState<PyqSubTabDef[]>(() =>
    DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t }))
  );
  const [newTabInput, setNewTabInput] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingLabel, setRenamingLabel] = useState('');
  const [savingTabs, setSavingTabs] = useState(false);

  // Items state
  const [items, setItems] = useState<PyqSubTabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Admin Add PDF Form state (ALL 4 fields OPTIONAL)
  const [showAddForm, setShowAddForm] = useState(false);
  const [formYear, setFormYear] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formFiles, setFormFiles] = useState<File[]>([]);
  const [formNoteHtml, setFormNoteHtml] = useState('');
  const [formPublishNow, setFormPublishNow] = useState(true);
  const [savingItem, setSavingItem] = useState(false);

  // Admin Edit Item Modal state
  const [editingItem, setEditingItem] = useState<PyqSubTabItem | null>(null);
  const [editYear, setEditYear] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editNoteHtml, setEditNoteHtml] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPublished, setEditPublished] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Viewers (PDF Modal & Note Modal)
  const [viewingPdf, setViewingPdf] = useState<{
    title: string;
    url: string;
    onRetryUrl?: () => Promise<string | null>;
  } | null>(null);
  const [viewingNoteItem, setViewingNoteItem] = useState<PyqSubTabItem | null>(null);

  const loadData = useCallback(async () => {
    const [loadedTabs, loadedItems] = await Promise.all([
      fetchPyqSubTabs(subjectId),
      fetchPyqSubTabItems(subjectId, isAdmin),
    ]);
    if (!mountedRef.current) return;
    setTabs(loadedTabs);
    if (!manageSubTabsOpen) {
      setDraftTabs(loadedTabs);
    }
    if (loadedItems.ok) {
      setItems(loadedItems.items);
    } else if (loadedItems.error) {
      setErrorMsg(loadedItems.error);
    }
    setLoading(false);
  }, [subjectId, isAdmin, manageSubTabsOpen]);

  useEffect(() => {
    setLoading(true);
    setShowAddForm(false);
    setManageSubTabsOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setVisibleCount(PAGE_SIZE);
    void loadData();
    return subscribePyqSubTabs(subjectId, () => {
      void loadData();
    });
  }, [subjectId, loadData]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeSubTabId)) {
      setActiveSubTabId(tabs[0].id);
    }
  }, [tabs, activeSubTabId]);

  const activeSubTab = useMemo(
    () => tabs.find((t) => t.id === activeSubTabId) || tabs[0],
    [tabs, activeSubTabId]
  );

  const currentItems = useMemo(() => {
    const fallbackId = tabs[0]?.id || 'kj_somaiya';
    return items.filter((it) => {
      const targetTab = tabs.some((t) => t.id === it.subTabId)
        ? it.subTabId
        : fallbackId;
      return targetTab === activeSubTab?.id;
    });
  }, [items, tabs, activeSubTab]);

  const visibleItems = useMemo(
    () => currentItems.slice(0, visibleCount),
    [currentItems, visibleCount]
  );

  // Admin Tab Management handlers
  const handleAddSubTab = (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const label = newTabInput.trim().replace(/\s+/g, ' ');
    if (!label) {
      setErrorMsg('Please enter a sub-tab name.');
      return;
    }
    if (draftTabs.some((t) => t.label.toLowerCase() === label.toLowerCase())) {
      setErrorMsg(`Sub-tab "${label}" already exists.`);
      return;
    }
    setErrorMsg(null);
    setDraftTabs((prev) => [
      ...prev,
      { id: createPyqSubTabId(label), label, isBuiltIn: false },
    ]);
    setNewTabInput('');
  };

  const handleCommitRename = () => {
    if (!renamingId) return;
    const clean = renamingLabel.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setErrorMsg('Tab name cannot be empty.');
      return;
    }
    if (
      draftTabs.some(
        (t) => t.id !== renamingId && t.label.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setErrorMsg(`Tab name "${clean}" already exists.`);
      return;
    }
    setErrorMsg(null);
    setDraftTabs((prev) =>
      prev.map((t) => (t.id === renamingId ? { ...t, label: clean } : t))
    );
    setRenamingId(null);
    setRenamingLabel('');
  };

  const handleDeleteSubTab = (tabId: string) => {
    if (draftTabs.length <= 1) {
      setErrorMsg('At least one Question Paper tab must remain.');
      return;
    }
    setErrorMsg(null);
    setDraftTabs((prev) => prev.filter((t) => t.id !== tabId));
  };

  const handleSaveSubTabs = async () => {
    if (!isAdmin || savingTabs) return;
    setSavingTabs(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await savePyqSubTabs(subjectId, draftTabs);
    setSavingTabs(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save tabs.');
      return;
    }
    setTabs(res.tabs);
    setDraftTabs(res.tabs);
    setManageSubTabsOpen(false);
    setSuccessMsg('Question Paper tabs updated & saved.');
  };

  const handleResetDefaultSubTabs = () => {
    setDraftTabs(DEFAULT_PYQ_SUB_TABS.map((t) => ({ ...t })));
    setRenamingId(null);
    setRenamingLabel('');
    setErrorMsg(null);
  };

  // Add PDF / Entry (ALL 4 fields OPTIONAL)
  const handleSaveNewItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingItem || !activeSubTab) return;
    setSavingItem(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await savePyqSubTabItem({
      subjectId,
      subTabId: activeSubTab.id,
      year: formYear,
      title: formTitle,
      noteHtml: formNoteHtml,
      files: formFiles,
      isPublished: formPublishNow,
    });

    setSavingItem(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save Question Paper.');
      return;
    }

    setFormYear('');
    setFormTitle('');
    setFormFiles([]);
    setFormNoteHtml('');
    setShowAddForm(false);
    setSuccessMsg(
      formPublishNow
        ? `${res.count} Question Paper item(s) saved & published (Toggle ON).`
        : `${res.count} Question Paper item(s) saved as draft (Toggle OFF).`
    );
    await loadData();
  };

  const handlePreviewLocalPdf = (file: File | undefined) => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    setViewingPdf({
      title: file.name.replace(/\.pdf$/i, '') || file.name,
      url: objUrl,
    });
  };

  const handleViewItem = useCallback(async (item: PyqSubTabItem) => {
    setErrorMsg(null);
    if (!item.filePath) {
      setViewingNoteItem(item);
      return;
    }
    const res = await getPyqItemViewUrl(item);
    if (!res.url) {
      setErrorMsg(res.error || 'Unable to open PDF.');
      return;
    }
    setViewingPdf({
      title: formatPyqDisplayTitle(item),
      url: res.url,
      onRetryUrl: async () => {
        const retry = await getPyqItemViewUrl(item, { bypassCache: true });
        return retry.url;
      },
    });
  }, []);

  const handleDownloadItem = useCallback(async (item: PyqSubTabItem) => {
    setErrorMsg(null);
    const res = await downloadPyqItemPdf(item);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to download PDF.');
    }
  }, []);

  const handleTogglePublish = useCallback(
    async (item: PyqSubTabItem) => {
      if (!isAdmin) return;
      setTogglingId(item.id);
      setErrorMsg(null);
      setSuccessMsg(null);
      const nextPub = !item.isPublished;
      const res = await togglePyqSubTabItemPublish(item, nextPub);
      setTogglingId(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to change publish status.');
        return;
      }
      setSuccessMsg(
        nextPub
          ? `"${formatPyqDisplayTitle(item)}" is now Published (ON — visible to Students).`
          : `"${formatPyqDisplayTitle(item)}" is now Unpublished (OFF — hidden from Students).`
      );
      await loadData();
    },
    [isAdmin, loadData]
  );

  const handleOpenEdit = useCallback((item: PyqSubTabItem) => {
    setEditingItem(item);
    setEditYear(item.year || '');
    setEditTitle(item.title || '');
    setEditNoteHtml(item.noteHtml || '');
    setEditFile(null);
    setEditPublished(item.isPublished);
    setErrorMsg(null);
  }, []);

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingItem || savingEdit) return;
    setSavingEdit(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await updatePyqSubTabItem({
      item: editingItem,
      year: editYear,
      title: editTitle,
      noteHtml: editNoteHtml,
      isPublished: editPublished,
      replacementFile: editFile,
    });

    setSavingEdit(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to update Question Paper.');
      return;
    }

    setEditingItem(null);
    setEditFile(null);
    setSuccessMsg('Question Paper updated successfully.');
    await loadData();
  };

  const handleDeleteItem = useCallback(
    async (item: PyqSubTabItem) => {
      if (!isAdmin) return;
      setDeletingId(item.id);
      setErrorMsg(null);
      setSuccessMsg(null);
      const res = await deletePyqSubTabItem(item);
      setDeletingId(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to delete item.');
        return;
      }
      setSuccessMsg('Question Paper deleted.');
      await loadData();
    },
    [isAdmin, loadData]
  );

  const subTabColsClass =
    tabs.length <= 1
      ? 'grid-cols-1'
      : tabs.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
          {successMsg}
        </div>
      )}

      {/* Sub-Tabs Navigation + Admin Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label={`${subjectName} Previous Year Question Paper categories`}
          className={`grid ${subTabColsClass} gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex-1 min-w-[220px]`}
        >
          {tabs.map((tab) => {
            const isActive = activeSubTab?.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveSubTabId(tab.id);
                  setShowAddForm(false);
                  setVisibleCount(PAGE_SIZE);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`px-3 py-2 rounded-lg text-[12px] font-bold transition-all cursor-pointer text-center leading-tight flex items-center justify-center ${
                  isActive
                    ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                    : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                }`}
                style={
                  isActive
                    ? {
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }
                    : undefined
                }
              >
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setManageSubTabsOpen((prev) => !prev);
                setDraftTabs(tabs);
                setRenamingId(null);
                setRenamingLabel('');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>{manageSubTabsOpen ? 'Close Tab Editor' : 'Manage Sub-Tabs'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Close Add Form' : 'Add PDF'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Admin: Add / Rename / Delete / Save Question Paper Sub-Tabs */}
      {isAdmin && manageSubTabsOpen && (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Manage Previous Year Question Paper Tabs ({subjectName})
              </h3>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                Add new tab, edit tab names, or delete tabs, then click Update & Save.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultSubTabs}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default Tabs</span>
            </button>
          </div>

          <form onSubmit={handleAddSubTab} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newTabInput}
              onChange={(e) => setNewTabInput(e.target.value)}
              placeholder="New Question Paper tab name (e.g. Mumbai University Papers)"
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
              style={{
                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Tab</span>
            </button>
          </form>

          <div className="space-y-1.5">
            {draftTabs.map((t) => {
              const isEditing = renamingId === t.id;
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        value={renamingLabel}
                        onChange={(e) => setRenamingLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCommitRename();
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                            setRenamingLabel('');
                          }
                        }}
                        autoFocus
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#7C3AED] text-[12.5px] font-semibold text-[#0F172A] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleCommitRename}
                        aria-label="Apply tab rename"
                        className="p-1.5 rounded-md bg-emerald-600 text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(null);
                          setRenamingLabel('');
                        }}
                        aria-label="Cancel rename"
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate flex-1">
                        {t.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(t.id);
                            setRenamingLabel(t.label);
                            setErrorMsg(null);
                          }}
                          aria-label={`Edit ${t.label}`}
                          title="Edit Tab Name"
                          className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={draftTabs.length <= 1}
                          onClick={() => handleDeleteSubTab(t.id)}
                          aria-label={`Delete ${t.label}`}
                          title="Delete Tab"
                          className="p-1.5 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setManageSubTabsOpen(false);
                setDraftTabs(tabs);
              }}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingTabs}
              onClick={() => void handleSaveSubTabs()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
              style={{
                background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{savingTabs ? 'Saving...' : 'Update & Save'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin: Add PDF Form (ALL 4 Fields OPTIONAL) */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleSaveNewItem}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
        >
          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
            Add to {activeSubTab?.label} (All fields optional)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={formYear}
              onChange={(e) => setFormYear(e.target.value)}
              placeholder="1) Which Year (Optional)"
              aria-label="Which Year (Optional)"
              className="sm:col-span-3 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder={
                formFiles.length > 1
                  ? '2) Base Title (Optional)'
                  : '2) Title (Optional, e.g. Prelim Paper)'
              }
              aria-label="Title (Optional)"
              className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <label className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
              <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
              <span className="truncate">
                {formFiles.length === 0
                  ? '3) Choose PDF (Optional)'
                  : formFiles.length === 1
                  ? formFiles[0].name
                  : `${formFiles.length} PDFs selected`}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                  const picked = e.target.files ? Array.from(e.target.files) : [];
                  setErrorMsg(null);
                  for (const f of picked) {
                    const v = await validatePdfFile(f);
                    if (!v.valid) {
                      setErrorMsg(v.error || 'Invalid PDF file.');
                      e.target.value = '';
                      return;
                    }
                  }
                  setFormFiles(picked);
                }}
                className="sr-only"
              />
            </label>
          </div>

          <RichTextEditor
            value={formNoteHtml}
            onChange={setFormNoteHtml}
            placeholder="4) Instruction / Note below (Optional)..."
            minRows={2}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={formPublishNow}
                onChange={(e) => setFormPublishNow(e.target.checked)}
                className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
              />
              <span>Publish ON immediately for students (you can toggle ON/OFF anytime)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {formFiles.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePreviewLocalPdf(formFiles[0])}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormFiles([])}
                    className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                  >
                    Clear PDF
                  </button>
                </>
              )}
              <button
                type="submit"
                disabled={savingItem}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {savingItem
                    ? 'Saving...'
                    : formPublishNow
                    ? 'Save & Publish'
                    : 'Save as Draft'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Items Grid (Exact Existing PDF Box Layout) */}
      <div>
        {loading && currentItems.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-2.5 pt-2 pb-2.5 flex flex-col gap-2 animate-pulse"
              >
                <div className="w-full h-[238px] sm:h-[256px] rounded-lg bg-white/80 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]" />
                <div className="h-4 w-3/4 mx-auto rounded bg-slate-200 dark:bg-[#253066]" />
                <div className="h-8 w-28 mx-auto rounded-lg bg-slate-200 dark:bg-[#253066]" />
              </div>
            ))}
          </div>
        ) : currentItems.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No papers published in {activeSubTab?.label || 'this tab'} yet.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleItems.map((item) => (
                <MemoPyqPdfCard
                  key={item.id}
                  item={item}
                  isAdmin={isAdmin}
                  deleting={deletingId === item.id}
                  togglingPublish={togglingId === item.id}
                  onView={handleViewItem}
                  onEdit={handleOpenEdit}
                  onDownload={handleDownloadItem}
                  onTogglePublish={handleTogglePublish}
                  onDelete={handleDeleteItem}
                />
              ))}
            </div>

            {currentItems.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                  Showing {visibleItems.length} of {currentItems.length} items
                </span>
                {visibleCount < currentItems.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    Load More ({currentItems.length - visibleCount} more)
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Admin Edit Modal (All fields optional) */}
      {isAdmin && editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Question Paper"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                Edit Question Paper
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setEditFile(null);
                }}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                  Which Year (Optional)
                </label>
                <input
                  type="text"
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                  Title (Optional)
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Upload / Replace PDF (Optional)
              </label>
              <label className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editFile
                    ? editFile.name
                    : editingItem.fileName
                    ? `Keep existing (${editingItem.fileName})`
                    : 'Choose PDF (Optional)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                    const picked = e.target.files?.[0] || null;
                    setErrorMsg(null);
                    if (picked) {
                      const v = await validatePdfFile(picked);
                      if (!v.valid) {
                        setErrorMsg(v.error || 'Invalid PDF file.');
                        e.target.value = '';
                        return;
                      }
                    }
                    setEditFile(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {!editingItem.isLegacy && (
              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                  Instruction / Note (Optional)
                </label>
                <RichTextEditor
                  value={editNoteHtml}
                  onChange={setEditNoteHtml}
                  placeholder="Optional instructions or notes..."
                  minRows={2}
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editPublished}
                onChange={(e) => setEditPublished(e.target.checked)}
                className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
              />
              <span>Published (ON — Visible to Students)</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => {
                  setEditingItem(null);
                  setEditFile(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Text / Note Detail Modal (for entries without PDF file) */}
      {viewingNoteItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={formatPyqDisplayTitle(viewingNoteItem)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                {formatPyqDisplayTitle(viewingNoteItem)}
              </h3>
              <button
                type="button"
                onClick={() => setViewingNoteItem(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {viewingNoteItem.noteHtml ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] p-3.5 text-[13px] text-[#0F172A] dark:text-slate-200 max-h-[60vh] overflow-y-auto">
                <RichTextDisplay value={viewingNoteItem.noteHtml} />
              </div>
            ) : (
              <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                No additional instructions or PDF attached.
              </p>
            )}
          </div>
        </div>
      )}

      {/* In-App PDF Viewer Modal */}
      {viewingPdf && (
        <Suspense fallback={null}>
          <PdfViewerModal
            title={viewingPdf.title}
            url={viewingPdf.url}
            isAdmin={isAdmin}
            onRetryUrl={viewingPdf.onRetryUrl}
            onClose={() => setViewingPdf(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
