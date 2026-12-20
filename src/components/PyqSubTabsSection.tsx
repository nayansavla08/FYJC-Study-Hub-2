import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import PdfCard from './PdfCard';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import { EditableButtonControl } from './EditableButtonLabel';
import { RichTextDisplay, RichTextEditor, stripRichText } from './RichText';
import {
  type PyqSubTabDef,
  type PyqSubTabItem,
  createPyqSubTabId,
  deletePyqSubTabItem,
  deletePyqSubTabItemsForTab,
  downloadPyqItemPdf,
  fetchPyqSubTabItems,
  fetchPyqSubTabs,
  formatPyqDisplayTitle,
  getInstantPyqSubTabItems,
  getInstantPyqSubTabs,
  getPyqItemViewUrl,
  savePyqSubTabItem,
  savePyqSubTabs,
  subscribePyqSubTabs,
  togglePyqSubTabItemPublish,
  updatePyqSubTabItem,
} from '../lib/pyqSubTabs';
import {
  applySavedOrder,
  fetchPdfOrder,
  getInstantPdfOrder,
  reorderKeysByIndex,
  reorderKeysByStep,
  savePdfOrder,
  subscribePdfOrder,
} from '../lib/pdfOrder';
import { sanitizeStudentExternalUrl, validateExternalUrlInput } from '../lib/urlUtils';
import PdfViewerModal from './PdfViewerModal';
import { sanitizePdfViewUrl, validatePdfFile } from '../lib/pdfUtils';
import { formatCompressionSummary, formatFileSize } from '../lib/pdfCompressor';
const PAGE_SIZE = 9;

interface PyqSubTabsSectionProps {
  subjectId: string;
  subjectName: string;
  isAdmin: boolean;
}

interface MemoPyqPdfCardProps {
  item: PyqSubTabItem;
  subjectName: string;
  isAdmin: boolean;
  deleting: boolean;
  togglingPublish: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onView: (item: PyqSubTabItem) => void;
  onEdit: (item: PyqSubTabItem) => void;
  onDownload: (item: PyqSubTabItem) => void;
  onTogglePublish: (item: PyqSubTabItem) => void;
  onDelete: (item: PyqSubTabItem) => void;
  onMoveLeft: (item: PyqSubTabItem) => void;
  onMoveRight: (item: PyqSubTabItem) => void;
  onDragStartItem: (item: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => void;
  onDragOverItem: (item: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => void;
  onDragLeaveItem: () => void;
  onDropItem: (item: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => void;
  onDragEndItem: () => void;
}

const MemoPyqPdfCard = memo(function MemoPyqPdfCard({
  item,
  subjectName,
  isAdmin,
  deleting,
  togglingPublish,
  canMoveLeft,
  canMoveRight,
  isDragging,
  isDropTarget,
  onView,
  onEdit,
  onDownload,
  onTogglePublish,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropItem,
  onDragEndItem,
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
  const handleMoveLeft = useCallback(() => onMoveLeft(item), [onMoveLeft, item]);
  const handleMoveRight = useCallback(() => onMoveRight(item), [onMoveRight, item]);
  const handleDragStart = useCallback(
    (e: DragEvent<HTMLDivElement>) => onDragStartItem(item, e),
    [onDragStartItem, item]
  );
  const handleDragOver = useCallback(
    (e: DragEvent<HTMLDivElement>) => onDragOverItem(item, e),
    [onDragOverItem, item]
  );
  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => onDropItem(item, e),
    [onDropItem, item]
  );

  const displayTitle = formatPyqDisplayTitle(item);
  const noteSnippet = item.noteHtml ? stripRichText(item.noteHtml) : '';

  if (item.filePath) {
    return (
      <PdfCard
        title={displayTitle}
        fileName={item.fileName}
        cacheKey={`pyq-sub:${item.id}:${item.filePath}`}
        buttonIdPrefix={`pyq_pdf_${item.id}`}
        sectionName={subjectName}
        pdfId={item.id}
        resolveUrl={handleResolveUrl}
        isAdmin={isAdmin}
        onView={handleView}
        onEdit={isAdmin ? handleEdit : undefined}
        onDownload={isAdmin ? handleDownload : undefined}
        onDelete={isAdmin ? handleDelete : undefined}
        deleting={deleting}
        statusBadge={isAdmin ? (item.isPublished ? 'published' : 'draft') : undefined}
        onTogglePublish={isAdmin ? handleToggle : undefined}
        publishingToggle={togglingPublish}
        notePreview={noteSnippet || undefined}
        externalUrl={item.linkUrl}
        showReorderControls={isAdmin}
        canMoveLeft={canMoveLeft}
        canMoveRight={canMoveRight}
        onMoveLeft={isAdmin ? handleMoveLeft : undefined}
        onMoveRight={isAdmin ? handleMoveRight : undefined}
        draggable={isAdmin}
        onDragStart={isAdmin ? handleDragStart : undefined}
        onDragOver={isAdmin ? handleDragOver : undefined}
        onDragLeave={isAdmin ? onDragLeaveItem : undefined}
        onDrop={isAdmin ? handleDrop : undefined}
        onDragEnd={isAdmin ? onDragEndItem : undefined}
        isDragging={isDragging}
        isDropTarget={isDropTarget}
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
            <EditableButtonControl
              buttonId={`pyq_item_${item.id}__view`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="View"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleView}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                >
                  <Eye className="w-3 h-3 text-[#7C3AED] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId={`pyq_item_${item.id}__edit`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="Edit"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleEdit}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                >
                  <Pencil className="w-3 h-3 text-[#7C3AED] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId={`pyq_item_${item.id}__delete`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="Delete"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">{deleting ? '...' : label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-0.5">
          <EditableButtonControl
            buttonId={`pyq_item_${item.id}__view`}
            section={subjectName}
            pdfId={item.id}
            defaultLabel="View"
          >
            {(label) => (
              <button
                type="button"
                onClick={handleView}
                className="inline-flex items-center justify-center gap-1.5 px-6 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_3px_10px_rgba(124,58,237,0.26)]"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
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
  const isPhysicalEducation = subjectId.toLowerCase() === 'physical-education';
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [allTabs, setAllTabs] = useState<PyqSubTabDef[]>(
    () => getInstantPyqSubTabs(subjectId) ?? []
  );
  const tabs = useMemo(
    () => (isAdmin ? allTabs : allTabs.filter((t) => t.is_visible !== false)),
    [isAdmin, allTabs]
  );
  const [tabsLoading, setTabsLoading] = useState<boolean>(
    () => !getInstantPyqSubTabs(subjectId)
  );
  const [activeSubTabId, setActiveSubTabId] = useState<string>('');

  // Admin sub-tab management state
  const [manageSubTabsOpen, setManageSubTabsOpen] = useState(false);
  const manageSubTabsOpenRef = useRef(false);
  manageSubTabsOpenRef.current = manageSubTabsOpen;

  const [draftTabs, setDraftTabs] = useState<PyqSubTabDef[]>([]);
  const [activeEditRowId, setActiveEditRowId] = useState<string | null>(null);
  const [focusInputTabId, setFocusInputTabId] = useState<string | null>(null);
  const [confirmDeleteTabId, setConfirmDeleteTabId] = useState<string | null>(null);
  const [pendingDeleteTabIds, setPendingDeleteTabIds] = useState<string[]>([]);
  const tabInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const [savingTabs, setSavingTabs] = useState(false);
  const [tabModalFeedback, setTabModalFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Items state
  const [items, setItems] = useState<PyqSubTabItem[]>(
    () => getInstantPyqSubTabItems(subjectId, isAdmin) ?? []
  );
  const [loading, setLoading] = useState<boolean>(
    () => !getInstantPyqSubTabItems(subjectId, isAdmin)
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // PDF order state (Admin shuffle + SAVE ORDER persisted to Supabase)
  const [savedPdfOrder, setSavedPdfOrder] = useState<string[]>([]);
  const [draftPdfOrder, setDraftPdfOrder] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  // Admin Add Entry Form state (ALL fields OPTIONAL)
  const [showAddForm, setShowAddForm] = useState(false);
  const [formYear, setFormYear] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formFiles, setFormFiles] = useState<File[]>([]);
  const [formNoteHtml, setFormNoteHtml] = useState('');
  const [formLink, setFormLink] = useState('');
  const [formPublishNow, setFormPublishNow] = useState(true);
  const [savingItem, setSavingItem] = useState(false);

  // Admin Edit Item Modal state
  const [editingItem, setEditingItem] = useState<PyqSubTabItem | null>(null);
  const [editYear, setEditYear] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editNoteHtml, setEditNoteHtml] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPublished, setEditPublished] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<PyqSubTabItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Viewers (PDF Modal & Note Modal)
  const [viewingPdf, setViewingPdf] = useState<{
    title: string;
    url: string;
    fileName?: string | null;
    onRetryUrl?: () => Promise<string | null>;
  } | null>(null);
  const [viewingNoteItem, setViewingNoteItem] = useState<PyqSubTabItem | null>(null);

  const loadData = useCallback(async () => {
    const [loadedTabs, loadedItems] = await Promise.all([
      fetchPyqSubTabs(subjectId),
      fetchPyqSubTabItems(subjectId, isAdmin),
    ]);
    if (!mountedRef.current) return;
    setAllTabs(loadedTabs);
    setTabsLoading(false);
    if (!manageSubTabsOpenRef.current) {
      setDraftTabs(loadedTabs);
    }
    if (loadedItems.ok) {
      setItems(loadedItems.items);
    } else if (loadedItems.error) {
      setErrorMsg(loadedItems.error);
    }
    setLoading(false);
  }, [subjectId, isAdmin]);

  useEffect(() => {
    const cachedTabs = getInstantPyqSubTabs(subjectId);
    const cachedItems = getInstantPyqSubTabItems(subjectId, isAdmin);
    setAllTabs(cachedTabs ?? []);
    setTabsLoading(!cachedTabs);
    setItems(cachedItems ?? []);
    setLoading(!cachedItems);
    setShowAddForm(false);
    setManageSubTabsOpen(false);
    setActiveEditRowId(null);
    setFocusInputTabId(null);
    setConfirmDeleteTabId(null);
    setPendingDeleteTabIds([]);
    setTabModalFeedback(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setVisibleCount(PAGE_SIZE);
    setDraftPdfOrder(null);
    setPendingDeleteItem(null);
    void loadData();
    return subscribePyqSubTabs(subjectId, () => {
      void loadData();
    });
  }, [subjectId, isAdmin, loadData]);

  useEffect(() => {
    if (!manageSubTabsOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingTabs) {
        setManageSubTabsOpen(false);
        setDraftTabs(allTabs.map((t) => ({ ...t })));
        setActiveEditRowId(null);
        setFocusInputTabId(null);
        setConfirmDeleteTabId(null);
        setPendingDeleteTabIds([]);
        setTabModalFeedback(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [manageSubTabsOpen, savingTabs, allTabs]);

  useEffect(() => {
    if (!focusInputTabId) return;
    const inputEl = tabInputRefs.current.get(focusInputTabId);
    if (inputEl) {
      inputEl.focus();
      inputEl.select();
    }
    setFocusInputTabId(null);
  }, [focusInputTabId, draftTabs]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeSubTabId)) {
      setActiveSubTabId(tabs[0].id);
    }
  }, [tabs, activeSubTabId]);

  const activeSubTab = useMemo(
    () => tabs.find((t) => t.id === activeSubTabId) || tabs[0],
    [tabs, activeSubTabId]
  );

  const orderScopeKey = activeSubTab ? `pyq::${subjectId}::${activeSubTab.id}` : '';

  useEffect(() => {
    if (!orderScopeKey) {
      setSavedPdfOrder([]);
      setDraftPdfOrder(null);
      return;
    }
    let active = true;
    setSavedPdfOrder(getInstantPdfOrder(orderScopeKey));
    setDraftPdfOrder(null);
    const syncOrder = async () => {
      const order = await fetchPdfOrder(orderScopeKey);
      if (active && mountedRef.current) {
        setSavedPdfOrder(order);
      }
    };
    void syncOrder();
    const unsub = subscribePdfOrder(orderScopeKey, () => {
      void syncOrder();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [orderScopeKey]);

  const currentItems = useMemo(() => {
    if (!activeSubTab) return [];
    const fallbackId = allTabs[0]?.id || '';
    return items.filter((it) => {
      const targetTab = allTabs.some((t) => t.id === it.subTabId)
        ? it.subTabId
        : fallbackId;
      return targetTab === activeSubTab.id;
    });
  }, [items, allTabs, activeSubTab]);

  // Rule: Info Text + Link ON TOP, PDF cards BELOW inside same section
  const infoItems = useMemo(
    () =>
      currentItems.filter(
        (it) =>
          !it.filePath ||
          Boolean(stripRichText(it.noteHtml)) ||
          Boolean(sanitizeStudentExternalUrl(it.linkUrl, isAdmin))
      ),
    [currentItems, isAdmin]
  );

  const rawPdfItems = useMemo(
    () => currentItems.filter((it) => Boolean(it.filePath)),
    [currentItems]
  );

  const orderedPdfItems = useMemo(
    () => applySavedOrder(rawPdfItems, draftPdfOrder ?? savedPdfOrder, (it) => it.id),
    [rawPdfItems, draftPdfOrder, savedPdfOrder]
  );

  const visiblePdfItems = useMemo(
    () => orderedPdfItems.slice(0, visibleCount),
    [orderedPdfItems, visibleCount]
  );

  // Admin Tab Management handlers
  const handleOpenManageSubTabs = () => {
    if (!isAdmin) return;
    setDraftTabs(allTabs.map((t) => ({ ...t })));
    setActiveEditRowId(null);
    setFocusInputTabId(null);
    setConfirmDeleteTabId(null);
    setPendingDeleteTabIds([]);
    setTabModalFeedback(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setManageSubTabsOpen(true);
  };

  const handleCloseManageSubTabs = () => {
    if (savingTabs) return;
    setManageSubTabsOpen(false);
    setDraftTabs(allTabs.map((t) => ({ ...t })));
    setActiveEditRowId(null);
    setFocusInputTabId(null);
    setConfirmDeleteTabId(null);
    setPendingDeleteTabIds([]);
    setTabModalFeedback(null);
  };

  const handleAddEmptySubTabRow = () => {
    if (!isAdmin || savingTabs) return;
    const newId = createPyqSubTabId('subtab');
    setDraftTabs((prev) => [
      ...prev,
      { id: newId, label: '', isBuiltIn: false, is_visible: true },
    ]);
    setConfirmDeleteTabId(null);
    setActiveEditRowId(newId);
    setFocusInputTabId(newId);
    setTabModalFeedback(null);
  };

  const handleUpdateDraftTabLabel = (tabId: string, value: string) => {
    setDraftTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, label: value } : t))
    );
    if (tabModalFeedback?.type === 'error') {
      setTabModalFeedback(null);
    }
  };

  const handleFocusRenameRow = (tabId: string) => {
    setConfirmDeleteTabId(null);
    setActiveEditRowId(tabId);
    setFocusInputTabId(tabId);
    setTabModalFeedback(null);
  };

  const handleToggleHideSubTab = async (tabId: string) => {
    if (!isAdmin || savingTabs) return;
    const target = draftTabs.find((t) => t.id === tabId);
    if (!target) return;
    const nextVisible = target.is_visible === false;
    const nextDraft = draftTabs.map((t) =>
      t.id === tabId ? { ...t, is_visible: nextVisible } : t
    );
    setDraftTabs(nextDraft);
    setTabModalFeedback(null);

    const cleanedTabs = nextDraft.map((t) => ({
      ...t,
      label: t.label.trim().replace(/\s+/g, ' '),
    }));
    const hasEmpty = cleanedTabs.some((t) => !t.label);
    const seenLabels = new Set<string>();
    let hasDuplicate = false;
    for (const t of cleanedTabs) {
      const lower = t.label.toLowerCase();
      if (lower && seenLabels.has(lower)) {
        hasDuplicate = true;
        break;
      }
      seenLabels.add(lower);
    }

    if (hasEmpty || hasDuplicate || pendingDeleteTabIds.length > 0) {
      setTabModalFeedback({
        type: 'success',
        text: nextVisible
          ? `"${target.label.trim() || 'Sub-Tab'}" marked visible. Click Save Changes to apply.`
          : `"${target.label.trim() || 'Sub-Tab'}" marked hidden. Click Save Changes to apply.`,
      });
      return;
    }

    setSavingTabs(true);
    const res = await savePyqSubTabs(subjectId, cleanedTabs);
    setSavingTabs(false);
    if (!res.ok) {
      setTabModalFeedback({
        type: 'error',
        text: res.error || 'Unable to update sub-tab visibility.',
      });
      return;
    }
    setAllTabs(res.tabs);
    setDraftTabs(res.tabs);
    setTabModalFeedback({
      type: 'success',
      text: nextVisible
        ? `"${target.label.trim()}" is now visible to Students with all data intact.`
        : `"${target.label.trim()}" is now hidden from Students. All data is safely preserved.`,
    });
  };

  const handleConfirmDeleteSubTab = (tabId: string) => {
    if (draftTabs.length <= 1) {
      setTabModalFeedback({
        type: 'error',
        text: 'At least one Question Paper sub-tab must remain.',
      });
      setConfirmDeleteTabId(null);
      return;
    }
    const target = draftTabs.find((t) => t.id === tabId);
    const wasPersisted = allTabs.some((t) => t.id === tabId);
    setDraftTabs((prev) => prev.filter((t) => t.id !== tabId));
    if (wasPersisted) {
      setPendingDeleteTabIds((prev) =>
        prev.includes(tabId) ? prev : [...prev, tabId]
      );
    }
    if (activeEditRowId === tabId) {
      setActiveEditRowId(null);
    }
    setConfirmDeleteTabId(null);
    setTabModalFeedback({
      type: 'success',
      text: `Removed "${target?.label.trim() || 'New Sub-Tab'}". Click "Save Changes" to update & delete its papers.`,
    });
  };

  const handleSaveSubTabs = async () => {
    if (!isAdmin || savingTabs) return;

    const cleanedTabs = draftTabs.map((t) => ({
      ...t,
      label: t.label.trim().replace(/\s+/g, ' '),
    }));

    if (cleanedTabs.length === 0) {
      setTabModalFeedback({
        type: 'error',
        text: 'At least one Question Paper sub-tab must remain.',
      });
      return;
    }

    const emptyRow = cleanedTabs.find((t) => !t.label);
    if (emptyRow) {
      setTabModalFeedback({
        type: 'error',
        text: 'Please enter a tab name for all rows (or delete empty rows) before saving.',
      });
      setActiveEditRowId(emptyRow.id);
      setFocusInputTabId(emptyRow.id);
      return;
    }

    const seenLabels = new Set<string>();
    for (const t of cleanedTabs) {
      const lower = t.label.toLowerCase();
      if (seenLabels.has(lower)) {
        setTabModalFeedback({
          type: 'error',
          text: `Duplicate sub-tab name "${t.label}" is not allowed.`,
        });
        setActiveEditRowId(t.id);
        setFocusInputTabId(t.id);
        return;
      }
      seenLabels.add(lower);
    }

    setSavingTabs(true);
    setTabModalFeedback(null);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await savePyqSubTabs(subjectId, cleanedTabs);
    if (!res.ok) {
      setSavingTabs(false);
      setTabModalFeedback({
        type: 'error',
        text: res.error || 'Unable to save sub-tabs.',
      });
      return;
    }

    const activeIds = new Set(res.tabs.map((t) => t.id));
    const toDelete = pendingDeleteTabIds.filter((id) => !activeIds.has(id));
    for (const delId of toDelete) {
      const delRes = await deletePyqSubTabItemsForTab(subjectId, delId);
      if (!delRes.ok) {
        setSavingTabs(false);
        setAllTabs(res.tabs);
        setDraftTabs(res.tabs);
        setTabModalFeedback({
          type: 'error',
          text: delRes.error || 'Sub-tabs saved, but failed to delete papers for removed tab.',
        });
        return;
      }
    }

    setSavingTabs(false);
    setAllTabs(res.tabs);
    setDraftTabs(res.tabs);
    setPendingDeleteTabIds([]);
    setConfirmDeleteTabId(null);
    setActiveEditRowId(null);
    if (res.tabs.length > 0 && !res.tabs.some((t) => t.id === activeSubTabId)) {
      setActiveSubTabId(res.tabs[0].id);
    }
    setManageSubTabsOpen(false);
    setTabModalFeedback(null);
    setSuccessMsg('Saved Successfully');
    await loadData();
  };

  // Add Entry (ALL fields OPTIONAL: Title, Notes, PDF, Link)
  const handleSaveNewItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingItem || !activeSubTab) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const linkCheck = validateExternalUrlInput(formLink);
    if (!linkCheck.valid) {
      setErrorMsg(linkCheck.error || 'Invalid link URL.');
      return;
    }

    setSavingItem(true);

    const res = await savePyqSubTabItem({
      subjectId,
      subTabId: activeSubTab.id,
      year: formYear,
      title: formTitle,
      noteHtml: formNoteHtml,
      linkUrl: linkCheck.url,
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
    setFormLink('');
    setShowAddForm(false);
    let compInfo = '';
    if (res.compressionResults && res.compressionResults.length > 0) {
      if (res.compressionResults.length === 1) {
        compInfo = ` (${formatCompressionSummary(res.compressionResults[0])})`;
      } else {
        const beforeTotal = res.compressionResults.reduce((acc, r) => acc + r.originalBytes, 0);
        const afterTotal = res.compressionResults.reduce((acc, r) => acc + r.compressedBytes, 0);
        const savedPct =
          beforeTotal > 0 ? Math.max(0, Math.round(((beforeTotal - afterTotal) / beforeTotal) * 100)) : 0;
        compInfo = ` (Before: ${formatFileSize(beforeTotal)} -> After: ${formatFileSize(afterTotal)} | Saved: ${savedPct}%)`;
      }
    }
    setSuccessMsg(`Saved Successfully${compInfo}`);
    await loadData();
  };

  const handlePreviewLocalPdf = (file: File | undefined) => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    setViewingPdf({
      title: file.name.replace(/\.pdf$/i, '') || file.name,
      url: objUrl,
      fileName: file.name,
    });
  };

  const handleViewItem = useCallback((item: PyqSubTabItem) => {
    setErrorMsg(null);
    if (!item.filePath) {
      setViewingNoteItem(item);
      return;
    }
    let attempt = 0;
    setViewingPdf({
      title: formatPyqDisplayTitle(item),
      url: '',
      fileName: item.fileName || item.filePath,
      onRetryUrl: async () => {
        attempt += 1;
        const res = await getPyqItemViewUrl(
          item,
          attempt > 1 ? { bypassCache: true, preferBlob: true } : undefined
        );
        return sanitizePdfViewUrl(res.url);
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
    setEditLink(item.linkUrl || '');
    setEditFile(null);
    setEditPublished(item.isPublished);
    setErrorMsg(null);
  }, []);

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingItem || savingEdit) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const linkCheck = validateExternalUrlInput(editLink);
    if (!linkCheck.valid) {
      setErrorMsg(linkCheck.error || 'Invalid link URL.');
      return;
    }

    setSavingEdit(true);

    const res = await updatePyqSubTabItem({
      item: editingItem,
      year: editYear,
      title: editTitle,
      noteHtml: editNoteHtml,
      linkUrl: linkCheck.url,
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
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setSuccessMsg(`Saved Successfully${compInfo}`);
    await loadData();
  };

  const handleRequestDeleteItem = useCallback(
    (item: PyqSubTabItem) => {
      if (!isAdmin) return;
      setPendingDeleteItem(item);
    },
    [isAdmin]
  );

  const handleConfirmDeleteItem = useCallback(async () => {
    if (!isAdmin || !pendingDeleteItem) return;
    const target = pendingDeleteItem;
    setDeletingId(target.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await deletePyqSubTabItem(target);
    setDeletingId(null);
    setPendingDeleteItem(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to delete item.');
      return;
    }
    setSuccessMsg('Deleted successfully.');
    await loadData();
  }, [isAdmin, pendingDeleteItem, loadData]);

  // Admin PDF Shuffle / Reorder handlers
  const handleMovePdf = useCallback(
    (item: PyqSubTabItem, direction: -1 | 1) => {
      if (!isAdmin) return;
      const keys = orderedPdfItems.map((it) => it.id);
      const idx = keys.indexOf(item.id);
      const next = reorderKeysByStep(keys, idx, direction);
      if (next !== keys) {
        setDraftPdfOrder(next);
        setSuccessMsg(null);
      }
    },
    [isAdmin, orderedPdfItems]
  );

  const handleMovePdfLeft = useCallback(
    (item: PyqSubTabItem) => handleMovePdf(item, -1),
    [handleMovePdf]
  );
  const handleMovePdfRight = useCallback(
    (item: PyqSubTabItem) => handleMovePdf(item, 1),
    [handleMovePdf]
  );

  const handleDragStartPdf = useCallback(
    (item: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin) return;
      setDraggedItemId(item.id);
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', item.id);
      } catch {
        // Ignore Safari setData issues
      }
    },
    [isAdmin]
  );

  const handleDragOverPdf = useCallback(
    (item: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin || !draggedItemId || draggedItemId === item.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dropTargetId !== item.id) {
        setDropTargetId(item.id);
      }
    },
    [isAdmin, draggedItemId, dropTargetId]
  );

  const handleDragLeavePdf = useCallback(() => {
    setDropTargetId(null);
  }, []);

  const handleDropPdf = useCallback(
    (targetItem: PyqSubTabItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin) return;
      e.preventDefault();
      const sourceId =
        draggedItemId ||
        (() => {
          try {
            return e.dataTransfer.getData('text/plain');
          } catch {
            return '';
          }
        })();
      setDraggedItemId(null);
      setDropTargetId(null);
      if (!sourceId || sourceId === targetItem.id) return;
      const keys = orderedPdfItems.map((it) => it.id);
      const fromIdx = keys.indexOf(sourceId);
      const toIdx = keys.indexOf(targetItem.id);
      const next = reorderKeysByIndex(keys, fromIdx, toIdx);
      if (next !== keys) {
        setDraftPdfOrder(next);
        setSuccessMsg(null);
      }
    },
    [isAdmin, draggedItemId, orderedPdfItems]
  );

  const handleDragEndPdf = useCallback(() => {
    setDraggedItemId(null);
    setDropTargetId(null);
  }, []);

  const handleSavePdfOrder = async () => {
    if (!isAdmin || !draftPdfOrder || !orderScopeKey || savingOrder) return;
    setSavingOrder(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await savePdfOrder(orderScopeKey, draftPdfOrder);
    setSavingOrder(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save PDF order.');
      return;
    }
    setSavedPdfOrder(draftPdfOrder);
    setDraftPdfOrder(null);
    setSuccessMsg('Saved Successfully');
  };

  const subTabColsClass =
    tabsLoading || tabs.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : tabs.length <= 1
      ? 'grid-cols-1'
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
          {tabsLoading ? (
            <>
              <div className="h-9 rounded-lg bg-slate-200 dark:bg-[#253066] animate-pulse" />
              <div className="h-9 rounded-lg bg-slate-200 dark:bg-[#253066] animate-pulse" />
            </>
          ) : tabs.length === 0 ? (
            <div className="px-3 py-2 text-[12px] font-medium text-[#64748B] dark:text-slate-300 text-center">
              No sub-tabs are currently visible.
            </div>
          ) : (
            tabs.map((tab) => {
              const isActive = activeSubTab?.id === tab.id;
              const isHidden = isAdmin && tab.is_visible === false;
              return (
                <EditableButtonControl
                  key={tab.id}
                  buttonId={`pyq_${subjectId}__subtab_${tab.id}`}
                  section={subjectName}
                  defaultLabel={tab.label}
                  wrapperClassName="flex items-center gap-1 min-w-0"
                >
                  {(label) => (
                    <button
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
                      className={`flex-1 min-w-0 px-3 py-2 rounded-lg text-[12px] font-bold transition-all cursor-pointer text-center leading-tight flex items-center justify-center gap-1.5 ${
                        isActive
                          ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                          : isHidden
                          ? 'text-[#64748B] dark:text-slate-400 hover:bg-white/70 dark:hover:bg-white/10'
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
                      <span className="truncate">{label}</span>
                      {isHidden && (
                        <span className="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 shrink-0">
                          Hidden
                        </span>
                      )}
                    </button>
                  )}
                </EditableButtonControl>
              );
            })
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <EditableButtonControl
              buttonId={`pyq_${subjectId}__manage_subtabs`}
              section={subjectName}
              defaultLabel="Manage Sub-Tabs"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={tabsLoading}
                  onClick={handleOpenManageSubTabs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId={`pyq_${subjectId}__${showAddForm ? 'close_add_form' : 'add_pdf'}`}
              section={subjectName}
              defaultLabel={showAddForm ? 'Close Add Form' : 'Add PDF'}
            >
              {(label) => (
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
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        )}
      </div>

      {/* Admin: Big Centered Manage Previous Year Question Paper Tabs Modal (Portal to document.body) */}
      {isAdmin &&
        manageSubTabsOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manage Previous Year Question Paper Tabs"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleCloseManageSubTabs();
              }
            }}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
          >
            <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[88vh]">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 shrink-0 border-b border-[#E2E8F0] dark:border-[#232D61] pb-3.5">
                <div className="min-w-0">
                  <h3 className="text-[17px] sm:text-[18px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                    Manage Previous Year Question Paper Tabs
                  </h3>
                  <p className="text-[12px] text-[#64748B] dark:text-slate-300 mt-0.5">
                    {subjectName} — Add, rename, hide/unhide, or delete sub-tabs, then click Save Changes.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingTabs}
                  onClick={handleCloseManageSubTabs}
                  aria-label="Close modal"
                  className="p-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Top Action Bar: + Add New Sub-Tab */}
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingTabs}
                  onClick={handleAddEmptySubTabRow}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-bold text-white cursor-pointer hover:brightness-105 shadow-md disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Sub-Tab</span>
                </button>
                <span className="text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                  {draftTabs.length} {draftTabs.length === 1 ? 'Sub-Tab' : 'Sub-Tabs'}
                </span>
              </div>

              {/* Feedback Banner */}
              {tabModalFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold border shrink-0 ${
                    tabModalFeedback.type === 'error'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {tabModalFeedback.text}
                </div>
              )}

              {/* Scrollable List of ALL Sub-Tab Rows */}
              <div className="space-y-2.5 overflow-y-auto min-h-[120px] flex-1 pr-1">
                {draftTabs.map((t, index) => {
                  const isConfirmingDelete = confirmDeleteTabId === t.id;
                  const isActiveRow = activeEditRowId === t.id;
                  const isHidden = t.is_visible === false;
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl p-3 border transition-colors ${
                        isConfirmingDelete
                          ? 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                          : isHidden
                          ? 'bg-amber-50/40 dark:bg-[#161F4D] border-amber-300/70 dark:border-amber-700/70'
                          : isActiveRow
                          ? 'bg-[#F5F3FF] dark:bg-[#192359] border-[#7C3AED]/60'
                          : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#2A356B]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-bold text-[#64748B] dark:text-slate-300 flex items-center justify-center shrink-0">
                            {index + 1}
                          </span>
                          <input
                            ref={(el) => {
                              if (el) {
                                tabInputRefs.current.set(t.id, el);
                              } else {
                                tabInputRefs.current.delete(t.id);
                              }
                            }}
                            type="text"
                            value={t.label}
                            disabled={savingTabs}
                            onFocus={() => setActiveEditRowId(t.id)}
                            onChange={(e) =>
                              handleUpdateDraftTabLabel(t.id, e.target.value)
                            }
                            placeholder="Enter college / sub-tab name..."
                            aria-label={`Sub-tab ${index + 1} name`}
                            className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] focus:border-[#7C3AED] focus:outline-none text-[13px] font-semibold text-[#0F172A] dark:text-white"
                          />
                          {isHidden && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                              Hidden
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={savingTabs}
                            onClick={() => void handleToggleHideSubTab(t.id)}
                            aria-label={
                              isHidden
                                ? `Unhide ${t.label || 'sub-tab'}`
                                : `Hide ${t.label || 'sub-tab'}`
                            }
                            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-[12px] font-bold cursor-pointer disabled:opacity-50 ${
                              isHidden
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                            }`}
                          >
                            {isHidden ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{isHidden ? 'Unhide Tab' : 'Hide Tab'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingTabs}
                            onClick={() => handleFocusRenameRow(t.id)}
                            aria-label={`Edit ${t.label || 'sub-tab'}`}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/60 hover:text-[#7C3AED] cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#7C3AED]" />
                            <span>Edit / Rename</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingTabs || draftTabs.length <= 1}
                            onClick={() => {
                              setConfirmDeleteTabId(
                                isConfirmingDelete ? null : t.id
                              );
                              setTabModalFeedback(null);
                            }}
                            aria-label={`Delete ${t.label || 'sub-tab'}`}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-[12px] font-bold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="mt-2.5 pt-2.5 border-t border-red-200 dark:border-red-800/70 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] font-bold text-red-700 dark:text-red-300">
                            Are you sure? Delete &ldquo;{t.label.trim() || 'this sub-tab'}&rdquo;?
                          </span>
                          <div className="flex items-center gap-2 ml-auto">
                            <button
                              type="button"
                              disabled={savingTabs}
                              onClick={() => setConfirmDeleteTabId(null)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              disabled={savingTabs}
                              onClick={() => handleConfirmDeleteSubTab(t.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#EF4444] hover:bg-red-600 text-[11.5px] font-bold text-white cursor-pointer"
                            >
                              Yes
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Bottom Footer: Cancel + Save Changes */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#232D61] shrink-0">
                <button
                  type="button"
                  disabled={savingTabs}
                  onClick={handleCloseManageSubTabs}
                  className="px-4 py-2 rounded-xl text-[13px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingTabs}
                  onClick={() => void handleSaveSubTabs()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-[13px] font-bold text-white cursor-pointer hover:brightness-105 shadow-md disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                  }}
                >
                  <Check className="w-4 h-4" />
                  <span>{savingTabs ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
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
                accept={isPhysicalEducation ? undefined : 'application/pdf,.pdf'}
                multiple
                onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                  const picked = e.target.files ? Array.from(e.target.files) : [];
                  setErrorMsg(null);
                  for (const f of picked) {
                    const isPdf =
                      f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
                    if (!isPhysicalEducation || isPdf) {
                      const v = await validatePdfFile(f);
                      if (!v.valid) {
                        setErrorMsg(v.error || 'Invalid PDF file.');
                        e.target.value = '';
                        return;
                      }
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
            placeholder="4) Information / Notes Text (Optional)..."
            minRows={2}
          />

          <input
            type="url"
            value={formLink}
            onChange={(e) => setFormLink(e.target.value)}
            placeholder="5) External Link (Optional, e.g. https://...)"
            aria-label="External Link (Optional)"
            className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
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
                  <EditableButtonControl
                    buttonId={`pyq_${subjectId}__preview_pdf`}
                    section={subjectName}
                    defaultLabel="Preview PDF"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => handlePreviewLocalPdf(formFiles[0])}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                  <EditableButtonControl
                    buttonId={`pyq_${subjectId}__clear_pdf`}
                    section={subjectName}
                    defaultLabel="Clear PDF"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => setFormFiles([])}
                        className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                </>
              )}
              <EditableButtonControl
                buttonId={`pyq_${subjectId}__${formPublishNow ? 'save_publish' : 'save_draft'}`}
                section={subjectName}
                defaultLabel={formPublishNow ? 'Save & Publish' : 'Save as Draft'}
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingItem}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{savingItem ? 'Saving...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </form>
      )}

      {/* Items Display: Info Text + Link ON TOP, PDF Cards BELOW */}
      <div>
        {(tabsLoading || loading) && currentItems.length === 0 ? (
          isAdmin ? (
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
          ) : (
            <div className="flex flex-col gap-2" aria-label="Loading PDFs">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-full h-11 rounded-xl bg-[#161F4D]/80 border border-[#253066] px-3.5 flex items-center justify-between gap-3 animate-pulse"
                >
                  <div className="h-3.5 w-2/3 rounded bg-white/20" />
                  <div className="h-7 w-[82px] rounded-lg bg-white/30 shrink-0" />
                </div>
              ))}
            </div>
          )
        ) : !isAdmin && tabs.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No sub-tabs are currently visible for {subjectName}.
          </div>
        ) : currentItems.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No papers published in {activeSubTab?.label || 'this tab'} yet.
          </div>
        ) : (
          <div className="space-y-4">
            {/* 1) Info Text + Link ON TOP */}
            {infoItems.length > 0 && (
              <div className="space-y-2.5">
                {infoItems.map((item) => {
                  const safeUrl = sanitizeStudentExternalUrl(item.linkUrl, isAdmin);
                  const displayTitle = formatPyqDisplayTitle(item);
                  return (
                    <div
                      key={`${item.id}-info`}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                            <FileText className="w-3.5 h-3.5 text-[#7C3AED]" />
                          </div>
                          <div className="text-[14px] font-bold text-[#0F172A] dark:text-white break-words">
                            {displayTitle}
                          </div>
                          {isAdmin && !item.filePath && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                item.isPublished
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.isPublished ? 'Published' : 'Draft'}
                            </span>
                          )}
                        </div>

                        {isAdmin && !item.filePath && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.isPublished}
                              disabled={togglingId === item.id}
                              onClick={() => void handleTogglePublish(item)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                                item.isPublished
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                  : 'bg-amber-50 border-amber-300 text-amber-800'
                              }`}
                            >
                              {item.isPublished ? 'Publish: ON' : 'Publish: OFF'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                              aria-label={`Edit ${displayTitle}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleRequestDeleteItem(item)}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                              aria-label={`Delete ${displayTitle}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {item.noteHtml && stripRichText(item.noteHtml) && (
                        <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2.5 text-[12.5px] text-[#0F172A] dark:text-slate-200 leading-relaxed">
                          <RichTextDisplay value={item.noteHtml} />
                        </div>
                      )}

                      {safeUrl && (
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-violet-200 dark:border-violet-800 text-[12px] font-semibold text-[#7C3AED] hover:bg-violet-50 dark:hover:bg-violet-950/40"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="break-all">{safeUrl}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Admin-only SAVE ORDER bar */}
            {isAdmin && draftPdfOrder !== null && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-amber-900 dark:text-amber-200">
                  PDF order changed. Click SAVE ORDER so students see the new order.
                </span>
                <div className="flex items-center gap-2">
                  <EditableButtonControl
                    buttonId={`pyq_${subjectId}__discard_order`}
                    section={subjectName}
                    defaultLabel="Discard"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={savingOrder}
                        onClick={() => setDraftPdfOrder(null)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                  <EditableButtonControl
                    buttonId={`pyq_${subjectId}__save_order`}
                    section={subjectName}
                    defaultLabel="SAVE ORDER"
                  >
                    {(label) => (
                      <button
                        type="button"
                        disabled={savingOrder}
                        onClick={() => void handleSavePdfOrder()}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60 shadow-sm"
                        style={{
                          background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                        }}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingOrder ? 'Saving...' : label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              </div>
            )}

            {/* 2) PDF Cards Grid BELOW */}
            {orderedPdfItems.length > 0 && (
              <div
                className={
                  isAdmin
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                    : 'flex flex-col gap-2'
                }
              >
                {visiblePdfItems.map((item) => {
                  const fullIdx = orderedPdfItems.findIndex((x) => x.id === item.id);
                  return (
                    <MemoPyqPdfCard
                      key={item.id}
                      item={item}
                      subjectName={subjectName}
                      isAdmin={isAdmin}
                      deleting={deletingId === item.id}
                      togglingPublish={togglingId === item.id}
                      canMoveLeft={fullIdx > 0}
                      canMoveRight={fullIdx >= 0 && fullIdx < orderedPdfItems.length - 1}
                      isDragging={draggedItemId === item.id}
                      isDropTarget={dropTargetId === item.id}
                      onView={handleViewItem}
                      onEdit={handleOpenEdit}
                      onDownload={handleDownloadItem}
                      onTogglePublish={handleTogglePublish}
                      onDelete={handleRequestDeleteItem}
                      onMoveLeft={handleMovePdfLeft}
                      onMoveRight={handleMovePdfRight}
                      onDragStartItem={handleDragStartPdf}
                      onDragOverItem={handleDragOverPdf}
                      onDragLeaveItem={handleDragLeavePdf}
                      onDropItem={handleDropPdf}
                      onDragEndItem={handleDragEndPdf}
                    />
                  );
                })}
              </div>
            )}

            {orderedPdfItems.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                  Showing {visiblePdfItems.length} of {orderedPdfItems.length} PDFs
                </span>
                {visibleCount < orderedPdfItems.length && (
                  <EditableButtonControl
                    buttonId={`pyq_${subjectId}__load_more`}
                    section={subjectName}
                    defaultLabel="Load More"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                        className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        {label} ({orderedPdfItems.length - visibleCount} more)
                      </button>
                    )}
                  </EditableButtonControl>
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
                  accept={isPhysicalEducation ? undefined : 'application/pdf,.pdf'}
                  onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                    const picked = e.target.files?.[0] || null;
                    setErrorMsg(null);
                    if (picked) {
                      const isPdf =
                        picked.type === 'application/pdf' ||
                        picked.name.toLowerCase().endsWith('.pdf');
                      if (!isPhysicalEducation || isPdf) {
                        const v = await validatePdfFile(picked);
                        if (!v.valid) {
                          setErrorMsg(v.error || 'Invalid PDF file.');
                          e.target.value = '';
                          return;
                        }
                      }
                    }
                    setEditFile(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {!editingItem.isLegacy && (
              <>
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

                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                    External Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={editLink}
                    onChange={(e) => setEditLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                  />
                </div>
              </>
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
              <EditableButtonControl
                buttonId={`pyq_${subjectId}__edit_cancel`}
                section={subjectName}
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => {
                      setEditingItem(null);
                      setEditFile(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer disabled:opacity-50"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`pyq_${subjectId}__edit_save`}
                section={subjectName}
                defaultLabel="Save Changes"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {savingEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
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
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 text-white text-sm font-semibold">
              <div className="px-5 py-3 rounded-xl bg-[#11183C] border border-white/15 flex items-center gap-2.5 shadow-xl">
                <div className="w-5 h-5 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
                <span>Loading PDF...</span>
              </div>
            </div>
          }
        >
          <PdfViewerModal
            title={viewingPdf.title}
            url={viewingPdf.url}
            fileName={viewingPdf.fileName}
            isAdmin={isAdmin}
            onRetryUrl={viewingPdf.onRetryUrl}
            onClose={() => setViewingPdf(null)}
          />
        </Suspense>
      )}

      {/* Admin Delete Confirmation Modal */}
      <ConfirmDeleteModal
        open={Boolean(isAdmin && pendingDeleteItem)}
        title="Delete Question Paper"
        message="Are you sure?"
        itemLabel={pendingDeleteItem ? formatPyqDisplayTitle(pendingDeleteItem) : undefined}
        confirmText="Yes"
        cancelText="No"
        loading={Boolean(deletingId)}
        onCancel={() => {
          if (!deletingId) setPendingDeleteItem(null);
        }}
        onConfirm={() => void handleConfirmDeleteItem()}
      />
    </div>
  );
}
