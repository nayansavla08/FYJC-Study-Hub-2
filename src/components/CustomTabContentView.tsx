import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Upload,
  FileText,
  X,
  ExternalLink,
  Check,
  GripHorizontal,
  Save,
  Send,
  Eye,
  EyeOff,
} from 'lucide-react';
import PdfCard from './PdfCard';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import { EditableButtonControl } from './EditableButtonLabel';
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import {
  type TabTextBlock,
  type TabPdfItem,
  type CustomTabContentStore,
  getInstantCustomTabStore,
  fetchCustomTabStore,
  addTabTextBlock,
  updateTabTextBlock,
  toggleTabTextPublish,
  deleteTabTextBlock,
  addTabPdfItem,
  updateTabPdfItem,
  deleteTabPdfItem,
  subscribeCustomTabStore,
  getHubFileViewUrl,
  downloadHubFile,
} from '../lib/customTabContent';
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
import { validatePdfFile } from '../lib/pdfUtils';
import { formatCompressionSummary } from '../lib/pdfCompressor';

const PDF_PAGE_SIZE = 9;

interface MemoCustomTabPdfCardProps {
  item: TabPdfItem;
  tabTitle: string;
  isAdmin: boolean;
  deleting: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onView: (item: TabPdfItem) => void;
  onEdit: (item: TabPdfItem) => void;
  onDownload: (item: TabPdfItem) => void;
  onDelete: (item: TabPdfItem) => void;
  onMoveLeft: (id: string) => void;
  onMoveRight: (id: string) => void;
  onDragStartItem: (id: string) => void;
  onDragOverItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragLeaveItem: (id: string) => void;
  onDropOnItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragEndItem: () => void;
}

const MemoCustomTabPdfCard = memo(function MemoCustomTabPdfCard({
  item,
  tabTitle,
  isAdmin,
  deleting,
  canMoveLeft,
  canMoveRight,
  isDragging,
  isDropTarget,
  onView,
  onEdit,
  onDownload,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropOnItem,
  onDragEndItem,
}: MemoCustomTabPdfCardProps) {
  const handleResolveUrl = useCallback(async () => {
    const res = await getHubFileViewUrl(item.filePath, item.storageBucket);
    return res.url;
  }, [item.filePath, item.storageBucket]);

  const handleView = useCallback(() => {
    onView(item);
  }, [onView, item]);

  const handleEdit = useCallback(() => {
    onEdit(item);
  }, [onEdit, item]);

  const handleDownload = useCallback(() => {
    onDownload(item);
  }, [onDownload, item]);

  const handleDelete = useCallback(() => {
    onDelete(item);
  }, [onDelete, item]);

  const handleLeft = useCallback(() => {
    onMoveLeft(item.id);
  }, [onMoveLeft, item.id]);

  const handleRight = useCallback(() => {
    onMoveRight(item.id);
  }, [onMoveRight, item.id]);

  return (
    <PdfCard
      title={item.title}
      fileName={item.fileName}
      externalUrl={item.linkUrl}
      cacheKey={`${item.id}:${item.filePath}`}
      buttonIdPrefix={`custom_tab_pdf_${item.id}`}
      sectionName={tabTitle}
      pdfId={item.id}
      resolveUrl={handleResolveUrl}
      isAdmin={isAdmin}
      onView={handleView}
      onEdit={isAdmin ? handleEdit : undefined}
      onDownload={isAdmin ? handleDownload : undefined}
      onDelete={isAdmin ? handleDelete : undefined}
      deleting={deleting}
      showReorderControls={isAdmin}
      canMoveLeft={canMoveLeft}
      canMoveRight={canMoveRight}
      onMoveLeft={isAdmin ? handleLeft : undefined}
      onMoveRight={isAdmin ? handleRight : undefined}
      draggable={isAdmin}
      onDragStart={isAdmin ? () => onDragStartItem(item.id) : undefined}
      onDragOver={isAdmin ? (e) => onDragOverItem(e, item.id) : undefined}
      onDragLeave={isAdmin ? () => onDragLeaveItem(item.id) : undefined}
      onDrop={isAdmin ? (e) => onDropOnItem(e, item.id) : undefined}
      onDragEnd={isAdmin ? onDragEndItem : undefined}
      isDragging={isDragging}
      isDropTarget={isDropTarget}
    />
  );
});

interface CustomTabContentViewProps {
  tabId: string;
  tabTitle: string;
  isAdmin: boolean;
  onBack: () => void;
  onOpenPdf: (filePath: string, title: string, storageBucket?: string) => void;
  embedded?: boolean;
}

export default function CustomTabContentView({
  tabId,
  tabTitle,
  isAdmin,
  onBack,
  onOpenPdf,
  embedded = false,
}: CustomTabContentViewProps) {
  const [store, setStore] = useState<CustomTabContentStore>(() => getInstantCustomTabStore());
  const [loading, setLoading] = useState<boolean>(false);
  const [visiblePdfCount, setVisiblePdfCount] = useState(PDF_PAGE_SIZE);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Heading + Paragraph + optional Link + optional PDF form state
  const [headingInput, setHeadingInput] = useState('');
  const [paragraphInput, setParagraphInput] = useState('');
  const [textLinkInput, setTextLinkInput] = useState('');
  const [textPdfFile, setTextPdfFile] = useState<File | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [savingText, setSavingText] = useState(false);
  const [togglingPublishId, setTogglingPublishId] = useState<string | null>(null);
  const [deletingTextId, setDeletingTextId] = useState<string | null>(null);

  // PDF upload form state (with optional Link)
  const [pdfTitleInput, setPdfTitleInput] = useState('');
  const [pdfLinkInput, setPdfLinkInput] = useState('');
  const [pdfFileInput, setPdfFileInput] = useState<File | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [deletingPdfId, setDeletingPdfId] = useState<string | null>(null);

  // PDF Edit modal state
  const [editingPdf, setEditingPdf] = useState<TabPdfItem | null>(null);
  const [editPdfTitle, setEditPdfTitle] = useState('');
  const [editPdfLink, setEditPdfLink] = useState('');
  const [editPdfNewFile, setEditPdfNewFile] = useState<File | null>(null);
  const [savingPdfEdit, setSavingPdfEdit] = useState(false);

  // Admin PDF order state (persisted in Supabase)
  const orderScopeKey = `customtab::${tabId}`;
  const [savedPdfOrder, setSavedPdfOrder] = useState<string[]>(() =>
    getInstantPdfOrder(`customtab::${tabId}`)
  );
  const [draftPdfOrder, setDraftPdfOrder] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggingPdfId, setDraggingPdfId] = useState<string | null>(null);
  const [dragOverPdfId, setDragOverPdfId] = useState<string | null>(null);

  // In-app delete confirmation modal
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<
    | { kind: 'text'; item: TabTextBlock }
    | { kind: 'pdf'; item: TabPdfItem }
    | null
  >(null);

  // Hydrate immediately from cache and sync live updates from Supabase
  useEffect(() => {
    let mounted = true;
    const syncStore = async () => {
      const res = await fetchCustomTabStore();
      if (!mounted) return;
      setStore(res.store);
      setLoading(false);
    };
    void syncStore();

    const unsub = subscribeCustomTabStore(() => {
      void syncStore();
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [tabId]);

  useEffect(() => {
    let mounted = true;
    setSavedPdfOrder(getInstantPdfOrder(orderScopeKey));
    setDraftPdfOrder(null);
    setDraggingPdfId(null);
    setDragOverPdfId(null);

    const loadOrder = async () => {
      const order = await fetchPdfOrder(orderScopeKey);
      if (!mounted) return;
      setSavedPdfOrder(order);
    };
    void loadOrder();

    const unsub = subscribePdfOrder(orderScopeKey, () => {
      void loadOrder();
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [orderScopeKey]);

  useEffect(() => {
    setFeedback(null);
    setEditingTextId(null);
    setHeadingInput('');
    setParagraphInput('');
    setTextLinkInput('');
    setTextPdfFile(null);
    setPdfTitleInput('');
    setPdfLinkInput('');
    setPdfFileInput(null);
    setVisiblePdfCount(PDF_PAGE_SIZE);
    setConfirmDeleteTarget(null);
  }, [tabId]);

  const textBlocks = useMemo(
    () =>
      store.textBlocks.filter(
        (item) => item.tabId === tabId && (isAdmin || item.isPublished !== false)
      ),
    [store.textBlocks, tabId, isAdmin]
  );
  const rawPdfItems = useMemo(
    () => store.pdfItems.filter((item) => item.tabId === tabId),
    [store.pdfItems, tabId]
  );
  const orderedPdfItems = useMemo(
    () => applySavedOrder(rawPdfItems, draftPdfOrder ?? savedPdfOrder, (item) => item.id),
    [rawPdfItems, draftPdfOrder, savedPdfOrder]
  );
  const visiblePdfItems = useMemo(
    () => orderedPdfItems.slice(0, visiblePdfCount),
    [orderedPdfItems, visiblePdfCount]
  );

  const hasOrderChanges = useMemo(
    () =>
      Boolean(
        draftPdfOrder &&
          JSON.stringify(draftPdfOrder) !== JSON.stringify(savedPdfOrder)
      ),
    [draftPdfOrder, savedPdfOrder]
  );

  const handleMovePdfStep = useCallback(
    (id: string, direction: -1 | 1) => {
      if (!isAdmin) return;
      const baseKeys = orderedPdfItems.map((p) => p.id);
      const next = reorderKeysByStep(baseKeys, baseKeys.indexOf(id), direction);
      if (next !== baseKeys) {
        setDraftPdfOrder(next);
        setFeedback(null);
      }
    },
    [isAdmin, orderedPdfItems]
  );

  const handleDragStartItem = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      setDraggingPdfId(id);
    },
    [isAdmin]
  );

  const handleDragOverItem = useCallback(
    (e: DragEvent<HTMLElement>, id: string) => {
      if (!isAdmin || !draggingPdfId) return;
      e.preventDefault();
      if (dragOverPdfId !== id) {
        setDragOverPdfId(id);
      }
    },
    [isAdmin, draggingPdfId, dragOverPdfId]
  );

  const handleDragLeaveItem = useCallback(
    (id: string) => {
      if (dragOverPdfId === id) {
        setDragOverPdfId(null);
      }
    },
    [dragOverPdfId]
  );

  const handleDropOnItem = useCallback(
    (e: DragEvent<HTMLElement>, targetId: string) => {
      e.preventDefault();
      if (!isAdmin || !draggingPdfId || draggingPdfId === targetId) {
        setDraggingPdfId(null);
        setDragOverPdfId(null);
        return;
      }
      const baseKeys = orderedPdfItems.map((p) => p.id);
      const next = reorderKeysByIndex(
        baseKeys,
        baseKeys.indexOf(draggingPdfId),
        baseKeys.indexOf(targetId)
      );
      setDraftPdfOrder(next);
      setDraggingPdfId(null);
      setDragOverPdfId(null);
      setFeedback(null);
    },
    [isAdmin, draggingPdfId, orderedPdfItems]
  );

  const handleDragEndItem = useCallback(() => {
    setDraggingPdfId(null);
    setDragOverPdfId(null);
  }, []);

  const handleSavePdfOrder = async () => {
    if (!isAdmin) return;
    const keys = draftPdfOrder ?? orderedPdfItems.map((p) => p.id);
    setSavingOrder(true);
    setFeedback(null);
    const res = await savePdfOrder(orderScopeKey, keys);
    setSavingOrder(false);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to save PDF order.' });
      return;
    }
    setSavedPdfOrder(keys);
    setDraftPdfOrder(null);
    setFeedback({ type: 'success', text: 'Saved Successfully' });
  };

  const saveTextWithPublishState = async (publish: boolean) => {
    if (!isAdmin) return;
    setFeedback(null);

    const linkCheck = validateExternalUrlInput(textLinkInput);
    if (!linkCheck.valid) {
      setFeedback({ type: 'error', text: linkCheck.error || 'Invalid link URL.' });
      return;
    }

    const hasHeading = Boolean(headingInput.trim());
    const hasParagraph = Boolean(stripRichText(paragraphInput));
    const hasLink = Boolean(linkCheck.url);
    const hasText = hasHeading || hasParagraph || hasLink;

    if (!hasText && !textPdfFile) {
      setFeedback({
        type: 'error',
        text: 'Please add Title, Instruction Text, Link, or a PDF before saving.',
      });
      return;
    }

    setSavingText(true);
    if (editingTextId) {
      let latestStore = store;
      if (hasText) {
        const res = await updateTabTextBlock(editingTextId, {
          heading: headingInput,
          content: paragraphInput,
          linkUrl: linkCheck.url,
          isPublished: publish,
        });
        latestStore = res.store;
        if (!res.ok) {
          setSavingText(false);
          setStore(latestStore);
          setFeedback({ type: 'error', text: res.error || 'Unable to update.' });
          return;
        }
      }
      let attachCompText = '';
      if (textPdfFile) {
        const pdfRes = await addTabPdfItem({
          tabId,
          title: headingInput.trim(),
          linkUrl: linkCheck.url || undefined,
          file: textPdfFile,
        });
        latestStore = pdfRes.store;
        if (!pdfRes.ok) {
          setSavingText(false);
          setStore(latestStore);
          setFeedback({ type: 'error', text: pdfRes.error || 'Unable to attach PDF.' });
          return;
        }
        if (pdfRes.compression) {
          attachCompText = ` (${formatCompressionSummary(pdfRes.compression)})`;
        }
      }
      setSavingText(false);
      setStore(latestStore);
      setEditingTextId(null);
      setHeadingInput('');
      setParagraphInput('');
      setTextLinkInput('');
      setTextPdfFile(null);
      setFeedback({
        type: 'success',
        text: `${publish ? 'Published to Students' : 'Saved as Draft'}${attachCompText}`,
      });
      return;
    }

    let latestStore = store;
    if (hasText) {
      const res = await addTabTextBlock({
        tabId,
        heading: headingInput,
        content: paragraphInput,
        linkUrl: linkCheck.url || undefined,
        isPublished: publish,
      });
      latestStore = res.store;
      if (!res.ok) {
        setSavingText(false);
        setStore(latestStore);
        setFeedback({ type: 'error', text: res.error || 'Unable to save.' });
        return;
      }
    }

    let compInfo = '';
    if (textPdfFile) {
      const pdfRes = await addTabPdfItem({
        tabId,
        title: headingInput.trim(),
        linkUrl: !hasText && linkCheck.url ? linkCheck.url : undefined,
        file: textPdfFile,
      });
      latestStore = pdfRes.store;
      if (!pdfRes.ok) {
        setSavingText(false);
        setStore(latestStore);
        setFeedback({ type: 'error', text: pdfRes.error || 'Unable to attach PDF.' });
        return;
      }
      if (pdfRes.compression) {
        compInfo = ` (${formatCompressionSummary(pdfRes.compression)})`;
      }
    }

    setSavingText(false);
    setStore(latestStore);
    setHeadingInput('');
    setParagraphInput('');
    setTextLinkInput('');
    setTextPdfFile(null);
    setFeedback({
      type: 'success',
      text: `${publish ? 'Published to Students' : 'Saved as Draft'}${compInfo}`,
    });
  };

  const handleSaveText = async (e: FormEvent) => {
    e.preventDefault();
    await saveTextWithPublishState(true);
  };

  const handleTogglePublishText = async (block: TabTextBlock) => {
    if (!isAdmin) return;
    const nextPublished = block.isPublished === false;
    setTogglingPublishId(block.id);
    setFeedback(null);
    const res = await toggleTabTextPublish(block.id, nextPublished);
    setTogglingPublishId(null);
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update status.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: nextPublished ? 'Published to Students' : 'Moved to Draft (Hidden from Students)',
    });
  };

  const handleUploadPdf = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFeedback(null);

    const linkCheck = validateExternalUrlInput(pdfLinkInput);
    if (!linkCheck.valid) {
      setFeedback({ type: 'error', text: linkCheck.error || 'Invalid link URL.' });
      return;
    }

    if (!pdfFileInput && !pdfTitleInput.trim() && !linkCheck.url) {
      setFeedback({
        type: 'error',
        text: 'Please enter a Title, Link, or choose a PDF file.',
      });
      return;
    }

    setUploadingPdf(true);
    if (!pdfFileInput) {
      const res = await addTabTextBlock({
        tabId,
        heading: pdfTitleInput.trim(),
        content: '',
        linkUrl: linkCheck.url || undefined,
      });
      setUploadingPdf(false);
      setStore(res.store);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error || 'Unable to save.' });
        return;
      }
      setPdfTitleInput('');
      setPdfLinkInput('');
      setFeedback({ type: 'success', text: 'Saved Successfully' });
      return;
    }

    const res = await addTabPdfItem({
      tabId,
      title: pdfTitleInput,
      linkUrl: linkCheck.url || undefined,
      file: pdfFileInput,
    });
    setUploadingPdf(false);
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to attach PDF.' });
      return;
    }
    setPdfTitleInput('');
    setPdfLinkInput('');
    setPdfFileInput(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setFeedback({ type: 'success', text: `Saved Successfully${compInfo}` });
  };

  const handleSavePdfEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingPdf) return;

    const linkCheck = validateExternalUrlInput(editPdfLink);
    if (!linkCheck.valid) {
      setFeedback({ type: 'error', text: linkCheck.error || 'Invalid link URL.' });
      return;
    }

    setSavingPdfEdit(true);
    const res = await updateTabPdfItem(editingPdf, {
      title: editPdfTitle,
      linkUrl: linkCheck.url,
      file: editPdfNewFile,
    });
    setSavingPdfEdit(false);
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update PDF.' });
      return;
    }
    setEditingPdf(null);
    setEditPdfTitle('');
    setEditPdfLink('');
    setEditPdfNewFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setFeedback({ type: 'success', text: `Saved Successfully${compInfo}` });
  };

  const handleViewPdf = useCallback(
    (item: TabPdfItem) => {
      onOpenPdf(item.filePath, item.title, item.storageBucket);
    },
    [onOpenPdf]
  );

  const handleEditPdf = useCallback((item: TabPdfItem) => {
    setEditingPdf(item);
    setEditPdfTitle(item.title);
    setEditPdfLink(item.linkUrl || '');
    setEditPdfNewFile(null);
    setFeedback(null);
  }, []);

  const handleDownloadPdf = useCallback((item: TabPdfItem) => {
    void downloadHubFile(
      item.filePath,
      item.fileName || `${item.title}.pdf`,
      item.storageBucket
    );
  }, []);

  const handleRequestDeleteText = useCallback(
    (block: TabTextBlock) => {
      if (!isAdmin) return;
      setConfirmDeleteTarget({ kind: 'text', item: block });
    },
    [isAdmin]
  );

  const handleRequestDeletePdf = useCallback(
    (item: TabPdfItem) => {
      if (!isAdmin) return;
      setConfirmDeleteTarget({ kind: 'pdf', item });
    },
    [isAdmin]
  );

  const handleConfirmDelete = async () => {
    if (!isAdmin || !confirmDeleteTarget) return;
    setFeedback(null);

    if (confirmDeleteTarget.kind === 'text') {
      const block = confirmDeleteTarget.item;
      setDeletingTextId(block.id);
      const res = await deleteTabTextBlock(block.id);
      setDeletingTextId(null);
      setStore(res.store);
      setConfirmDeleteTarget(null);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error || 'Unable to delete.' });
        return;
      }
      if (editingTextId === block.id) {
        setEditingTextId(null);
        setHeadingInput('');
        setParagraphInput('');
        setTextLinkInput('');
        setTextPdfFile(null);
      }
      setFeedback({ type: 'success', text: 'Deleted successfully.' });
      return;
    }

    const item = confirmDeleteTarget.item;
    setDeletingPdfId(item.id);
    const res = await deleteTabPdfItem(item);
    setDeletingPdfId(null);
    setStore(res.store);
    setConfirmDeleteTarget(null);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to delete PDF.' });
      return;
    }
    setFeedback({ type: 'success', text: 'Deleted successfully.' });
  };

  const wrapperClass = embedded
    ? 'flex-1 min-h-0 flex flex-col gap-3.5'
    : 'flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto';

  const content = (
    <>
      {!embedded && (
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
            {tabTitle}
          </h2>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border shrink-0 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Admin-Only Forms: Info Text + Link + Optional PDF */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 shrink-0">
          <form
            onSubmit={handleSaveText}
            className="lg:col-span-7 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                {editingTextId ? `Edit ${tabTitle} Instruction` : `Add ${tabTitle} Instruction`}
              </div>
              {editingTextId && (
                <EditableButtonControl
                  buttonId={`custom_tab_${tabId}__add_new`}
                  section={tabTitle}
                  defaultLabel="Add New"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTextId(null);
                        setHeadingInput('');
                        setParagraphInput('');
                        setTextLinkInput('');
                        setTextPdfFile(null);
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={headingInput}
                onChange={(e) => setHeadingInput(e.target.value)}
                placeholder="Title / Heading (Optional)"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
              <input
                type="url"
                value={textLinkInput}
                onChange={(e) => setTextLinkInput(e.target.value)}
                placeholder="Link URL (Optional, https://...)"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>
            <RichTextEditor
              value={paragraphInput}
              onChange={setParagraphInput}
              placeholder={`Write ${tabTitle.toLowerCase()} text, notes, or details here...`}
              minRows={4}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 cursor-pointer max-w-[230px]">
                  <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                  <span className="truncate">
                    {textPdfFile?.name || 'Attach PDF (Optional)'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={async (e) => {
                      const picked = e.target.files?.[0] || null;
                      if (!picked) {
                        setTextPdfFile(null);
                        return;
                      }
                      const check = await validatePdfFile(picked);
                      if (!check.valid) {
                        e.target.value = '';
                        setTextPdfFile(null);
                        setFeedback({
                          type: 'error',
                          text: check.error || 'Please select a valid PDF file.',
                        });
                        return;
                      }
                      setFeedback(null);
                      setTextPdfFile(picked);
                    }}
                    className="sr-only"
                  />
                </label>
                {textPdfFile && (
                  <button
                    type="button"
                    onClick={() => setTextPdfFile(null)}
                    aria-label="Remove PDF"
                    className="p-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {editingTextId && (
                  <EditableButtonControl
                    buttonId={`custom_tab_${tabId}__cancel_text`}
                    section={tabTitle}
                    defaultLabel="Cancel"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTextId(null);
                          setHeadingInput('');
                          setParagraphInput('');
                          setTextLinkInput('');
                          setTextPdfFile(null);
                        }}
                        className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                )}
                <EditableButtonControl
                  buttonId={`custom_tab_${tabId}__save_draft`}
                  section={tabTitle}
                  defaultLabel="Save"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={savingText}
                      onClick={() => void saveTextWithPublishState(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>{savingText ? 'Saving...' : label}</span>
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId={`custom_tab_${tabId}__publish_text`}
                  section={tabTitle}
                  defaultLabel="Publish"
                >
                  {(label) => (
                    <button
                      type="submit"
                      disabled={savingText}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{savingText ? 'Publishing...' : label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>
          </form>

          <form
            onSubmit={handleUploadPdf}
            className="lg:col-span-5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-2">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Add PDF / Link
              </div>
              <input
                type="text"
                value={pdfTitleInput}
                onChange={(e) => setPdfTitleInput(e.target.value)}
                placeholder="Title (Optional, e.g. Notice 2026)"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <input
                type="url"
                value={pdfLinkInput}
                onChange={(e) => setPdfLinkInput(e.target.value)}
                placeholder="Link URL (Optional, https://...)"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <label className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">{pdfFileInput?.name || 'Choose PDF File (Optional)'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={async (e) => {
                    const picked = e.target.files?.[0] || null;
                    if (!picked) {
                      setPdfFileInput(null);
                      return;
                    }
                    const check = await validatePdfFile(picked);
                    if (!check.valid) {
                      e.target.value = '';
                      setPdfFileInput(null);
                      setFeedback({
                        type: 'error',
                        text: check.error || 'Please select a valid PDF file.',
                      });
                      return;
                    }
                    setFeedback(null);
                    setPdfFileInput(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <EditableButtonControl
                buttonId={`custom_tab_${tabId}__add_pdf`}
                section={tabTitle}
                defaultLabel="Add"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={uploadingPdf}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPdf ? 'Saving...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      {/* Content Display: Info Text + Link ON TOP, PDFs BELOW */}
      {loading ? (
        isAdmin ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label={`Loading ${tabTitle}`}>
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-2.5 pt-2 pb-2.5 flex flex-col gap-2 animate-pulse"
              >
                <div className="h-4 w-3/4 mx-auto rounded bg-slate-200 dark:bg-[#253066]" />
                <div className="w-full h-[238px] sm:h-[256px] rounded-lg bg-white/80 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]" />
                <div className="h-8 w-28 mx-auto rounded-lg bg-slate-200 dark:bg-[#253066]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2" aria-label={`Loading ${tabTitle}`}>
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
      ) : textBlocks.length === 0 && orderedPdfItems.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300 flex flex-col items-center gap-2">
          <FileText className="w-6 h-6 text-[#7C3AED]/70" />
          <span>No content or PDFs added to {tabTitle} yet.</span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Info Text + Links ON TOP */}
          {textBlocks.length > 0 && (
            <div className="space-y-2.5">
              {textBlocks.map((block) => {
                const safeLink = sanitizeStudentExternalUrl(block.linkUrl, isAdmin);
                return (
                  <div
                    key={block.id}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {block.heading ? (
                          <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-white">
                            {block.heading}
                          </h3>
                        ) : (
                          isAdmin && (
                            <span className="text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                              Instruction
                            </span>
                          )
                        )}
                        {isAdmin && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              block.isPublished === false
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {block.isPublished === false ? 'Draft' : 'Published'}
                          </span>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <EditableButtonControl
                            buttonId={`custom_tab_${tabId}__text_${block.id}_toggle_publish`}
                            section={tabTitle}
                            defaultLabel={block.isPublished === false ? 'Publish' : 'Unpublish'}
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={togglingPublishId === block.id}
                                onClick={() => void handleTogglePublishText(block)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer disabled:opacity-50"
                                aria-label={block.isPublished === false ? 'Publish info item' : 'Unpublish info item'}
                              >
                                {block.isPublished === false ? (
                                  <Eye className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <EyeOff className="w-3 h-3 text-amber-600" />
                                )}
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId={`custom_tab_${tabId}__text_${block.id}_edit`}
                            section={tabTitle}
                            defaultLabel="Edit"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTextId(block.id);
                                  setHeadingInput(block.heading);
                                  setParagraphInput(block.content);
                                  setTextLinkInput(block.linkUrl || '');
                                  setTextPdfFile(null);
                                  setFeedback(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                                aria-label="Edit info item"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId={`custom_tab_${tabId}__text_${block.id}_delete`}
                            section={tabTitle}
                            defaultLabel="Delete"
                          >
                            {(label) => (
                              <button
                                type="button"
                                disabled={deletingTextId === block.id}
                                onClick={() => handleRequestDeleteText(block)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] cursor-pointer disabled:opacity-50"
                                aria-label="Delete info item"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>
                      )}
                    </div>

                    {block.content && (
                      <RichTextDisplay
                        value={block.content}
                        className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed"
                      />
                    )}

                    {safeLink && (
                      <div>
                        <EditableButtonControl
                          buttonId={`custom_tab_text_${block.id}__open_link`}
                          section={tabTitle}
                          defaultLabel="Open Link"
                        >
                          {(label) => (
                            <a
                              href={safeLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#2979FF] hover:border-[#2979FF]/60 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>{label}</span>
                            </a>
                          )}
                        </EditableButtonControl>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Attached PDFs BELOW */}
          {orderedPdfItems.length > 0 && (
            <div className="space-y-4">
              {isAdmin && orderedPdfItems.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2">
                  <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
                    <GripHorizontal className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                    <span>
                      Use Left / Right arrows or Drag &amp; Drop PDFs to reorder, then click SAVE ORDER.
                    </span>
                  </div>
                  {hasOrderChanges && (
                    <div className="flex items-center gap-2 shrink-0">
                      <EditableButtonControl
                        buttonId={`custom_tab_${tabId}__discard_order`}
                        section={tabTitle}
                        defaultLabel="Discard"
                      >
                        {(label) => (
                          <button
                            type="button"
                            disabled={savingOrder}
                            onClick={() => setDraftPdfOrder(null)}
                            className="px-3 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer disabled:opacity-50"
                          >
                            {label}
                          </button>
                        )}
                      </EditableButtonControl>
                      <EditableButtonControl
                        buttonId={`custom_tab_${tabId}__save_order`}
                        section={tabTitle}
                        defaultLabel="SAVE ORDER"
                      >
                        {(label) => (
                          <button
                            type="button"
                            disabled={savingOrder}
                            onClick={() => void handleSavePdfOrder()}
                            className="inline-flex items-center gap-1 px-3.5 py-1 rounded-lg text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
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
                  )}
                </div>
              )}

              <div
                className={
                  isAdmin
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                    : 'flex flex-col gap-2'
                }
              >
                {visiblePdfItems.map((item, idx) => (
                  <MemoCustomTabPdfCard
                    key={item.id}
                    item={item}
                    tabTitle={tabTitle}
                    isAdmin={isAdmin}
                    deleting={deletingPdfId === item.id}
                    canMoveLeft={isAdmin && idx > 0}
                    canMoveRight={isAdmin && idx < orderedPdfItems.length - 1}
                    isDragging={draggingPdfId === item.id}
                    isDropTarget={dragOverPdfId === item.id && draggingPdfId !== item.id}
                    onView={handleViewPdf}
                    onEdit={handleEditPdf}
                    onDownload={handleDownloadPdf}
                    onDelete={handleRequestDeletePdf}
                    onMoveLeft={(id) => handleMovePdfStep(id, -1)}
                    onMoveRight={(id) => handleMovePdfStep(id, 1)}
                    onDragStartItem={handleDragStartItem}
                    onDragOverItem={handleDragOverItem}
                    onDragLeaveItem={handleDragLeaveItem}
                    onDropOnItem={handleDropOnItem}
                    onDragEndItem={handleDragEndItem}
                  />
                ))}
              </div>

              {orderedPdfItems.length > PDF_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                    Showing {visiblePdfItems.length} of {orderedPdfItems.length} PDFs
                  </span>
                  {visiblePdfCount < orderedPdfItems.length && (
                    <EditableButtonControl
                      buttonId={`custom_tab_${tabId}__load_more`}
                      section={tabTitle}
                      defaultLabel="Load More PDFs"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => setVisiblePdfCount((prev) => prev + PDF_PAGE_SIZE)}
                          className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                          style={{
                            background:
                              'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                          }}
                        >
                          {label} ({orderedPdfItems.length - visiblePdfCount} more)
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Admin-Only Edit PDF Modal */}
      {isAdmin && editingPdf && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Attached PDF"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={handleSavePdfEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                Edit PDF Attachment
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingPdf(null);
                  setEditPdfTitle('');
                  setEditPdfLink('');
                  setEditPdfNewFile(null);
                }}
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-300">
                Title (Optional)
              </label>
              <input
                type="text"
                value={editPdfTitle}
                onChange={(e) => setEditPdfTitle(e.target.value)}
                placeholder="PDF Title (Optional)"
                className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-300">
                Link URL (Optional)
              </label>
              <input
                type="url"
                value={editPdfLink}
                onChange={(e) => setEditPdfLink(e.target.value)}
                placeholder="https://... (Optional)"
                className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-300">
                Replace PDF File (Optional)
              </label>
              <label className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editPdfNewFile?.name || editingPdf.fileName || 'Choose New PDF'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={async (e) => {
                    const picked = e.target.files?.[0] || null;
                    if (!picked) {
                      setEditPdfNewFile(null);
                      return;
                    }
                    const check = await validatePdfFile(picked);
                    if (!check.valid) {
                      e.target.value = '';
                      setEditPdfNewFile(null);
                      setFeedback({
                        type: 'error',
                        text: check.error || 'Please select a valid PDF file.',
                      });
                      return;
                    }
                    setFeedback(null);
                    setEditPdfNewFile(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId={`custom_tab_${tabId}__modal_cancel`}
                section={tabTitle}
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPdf(null);
                      setEditPdfTitle('');
                      setEditPdfLink('');
                      setEditPdfNewFile(null);
                    }}
                    className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`custom_tab_${tabId}__modal_save`}
                section={tabTitle}
                defaultLabel="Save Changes"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingPdfEdit}
                    className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {savingPdfEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      {/* Admin Delete Confirmation Modal */}
      {isAdmin && (
        <ConfirmDeleteModal
          open={Boolean(confirmDeleteTarget)}
          title={
            confirmDeleteTarget?.kind === 'pdf' ? 'Delete PDF' : 'Delete Item'
          }
          message="Are you sure?"
          itemLabel={
            confirmDeleteTarget?.kind === 'pdf'
              ? confirmDeleteTarget.item.title
              : confirmDeleteTarget?.item.heading || undefined
          }
          confirmText="Yes"
          cancelText="No"
          loading={Boolean(deletingTextId || deletingPdfId)}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => {
            if (!deletingTextId && !deletingPdfId) {
              setConfirmDeleteTarget(null);
            }
          }}
        />
      )}
    </>
  );

  if (embedded) {
    return <div className={wrapperClass}>{content}</div>;
  }

  return <section className={wrapperClass}>{content}</section>;
}

