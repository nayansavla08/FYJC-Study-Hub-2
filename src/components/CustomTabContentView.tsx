import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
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
} from 'lucide-react';
import PdfCard from './PdfCard';
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import {
  type TabTextBlock,
  type TabPdfItem,
  type CustomTabContentStore,
  readLocalCustomTabStore,
  fetchCustomTabStore,
  addTabTextBlock,
  updateTabTextBlock,
  deleteTabTextBlock,
  addTabPdfItem,
  updateTabPdfItem,
  deleteTabPdfItem,
  subscribeCustomTabStore,
  getHubFileViewUrl,
  downloadHubFile,
} from '../lib/customTabContent';
import { validatePdfFile } from '../lib/pdfUtils';
import { formatCompressionSummary } from '../lib/pdfCompressor';

const PDF_PAGE_SIZE = 9;
let cachedCustomTabStore: CustomTabContentStore | null = null;

interface MemoCustomTabPdfCardProps {
  item: TabPdfItem;
  isAdmin: boolean;
  deleting: boolean;
  onView: (item: TabPdfItem) => void;
  onEdit: (item: TabPdfItem) => void;
  onDownload: (item: TabPdfItem) => void;
  onDelete: (item: TabPdfItem) => void;
}

const MemoCustomTabPdfCard = memo(function MemoCustomTabPdfCard({
  item,
  isAdmin,
  deleting,
  onView,
  onEdit,
  onDownload,
  onDelete,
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

  return (
    <PdfCard
      title={item.title}
      fileName={item.fileName}
      cacheKey={`${item.id}:${item.filePath}`}
      resolveUrl={handleResolveUrl}
      isAdmin={isAdmin}
      onView={handleView}
      onEdit={isAdmin ? handleEdit : undefined}
      onDownload={isAdmin ? handleDownload : undefined}
      onDelete={isAdmin ? handleDelete : undefined}
      deleting={deleting}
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
  const [store, setStore] = useState<CustomTabContentStore>(
    () => cachedCustomTabStore ?? readLocalCustomTabStore()
  );
  const [loading, setLoading] = useState<boolean>(
    () => cachedCustomTabStore === null
  );
  const [visiblePdfCount, setVisiblePdfCount] = useState(PDF_PAGE_SIZE);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Heading + Paragraph form state (with optional PDF attachment)
  const [headingInput, setHeadingInput] = useState('');
  const [paragraphInput, setParagraphInput] = useState('');
  const [textPdfFile, setTextPdfFile] = useState<File | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [savingText, setSavingText] = useState(false);
  const [deletingTextId, setDeletingTextId] = useState<string | null>(null);

  // PDF upload form state
  const [pdfTitleInput, setPdfTitleInput] = useState('');
  const [pdfFileInput, setPdfFileInput] = useState<File | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [deletingPdfId, setDeletingPdfId] = useState<string | null>(null);

  // PDF Edit modal state
  const [editingPdf, setEditingPdf] = useState<TabPdfItem | null>(null);
  const [editPdfTitle, setEditPdfTitle] = useState('');
  const [editPdfNewFile, setEditPdfNewFile] = useState<File | null>(null);
  const [savingPdfEdit, setSavingPdfEdit] = useState(false);

  // Fetch custom tab store once (with module-level cache); never flicker on tab switch
  useEffect(() => {
    let mounted = true;
    const syncStore = async () => {
      const res = await fetchCustomTabStore();
      if (!mounted) return;
      cachedCustomTabStore = res.store;
      setStore((prev) =>
        JSON.stringify(prev) === JSON.stringify(res.store) ? prev : res.store
      );
      setLoading(false);
    };

    if (cachedCustomTabStore === null) {
      void syncStore();
    } else {
      setLoading(false);
    }

    const unsub = subscribeCustomTabStore(() => {
      void syncStore();
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    setFeedback(null);
    setEditingTextId(null);
    setHeadingInput('');
    setParagraphInput('');
    setTextPdfFile(null);
    setPdfTitleInput('');
    setPdfFileInput(null);
    setVisiblePdfCount(PDF_PAGE_SIZE);
  }, [tabId]);

  const textBlocks = useMemo(
    () => store.textBlocks.filter((item) => item.tabId === tabId),
    [store.textBlocks, tabId]
  );
  const pdfItems = useMemo(
    () => store.pdfItems.filter((item) => item.tabId === tabId),
    [store.pdfItems, tabId]
  );
  const visiblePdfItems = useMemo(
    () => pdfItems.slice(0, visiblePdfCount),
    [pdfItems, visiblePdfCount]
  );

  const handleSaveText = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFeedback(null);

    const hasHeading = Boolean(headingInput.trim());
    const hasParagraph = Boolean(stripRichText(paragraphInput));
    const hasText = hasHeading || hasParagraph;

    if (!hasText && !textPdfFile) {
      setFeedback({
        type: 'error',
        text: 'Please write text/details or attach a PDF before saving.',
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
        });
        latestStore = res.store;
        if (!res.ok) {
          setSavingText(false);
          cachedCustomTabStore = latestStore;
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
          file: textPdfFile,
        });
        latestStore = pdfRes.store;
        if (!pdfRes.ok) {
          setSavingText(false);
          cachedCustomTabStore = latestStore;
          setStore(latestStore);
          setFeedback({ type: 'error', text: pdfRes.error || 'Unable to attach PDF.' });
          return;
        }
        if (pdfRes.compression) {
          attachCompText = ` (${formatCompressionSummary(pdfRes.compression)})`;
        }
      }
      setSavingText(false);
      cachedCustomTabStore = latestStore;
      setStore(latestStore);
      setEditingTextId(null);
      setHeadingInput('');
      setParagraphInput('');
      setTextPdfFile(null);
      setFeedback({
        type: 'success',
        text: `Content updated successfully.${attachCompText}`,
      });
      return;
    }

    let latestStore = store;
    if (hasText) {
      const res = await addTabTextBlock({
        tabId,
        heading: headingInput,
        content: paragraphInput,
      });
      latestStore = res.store;
      if (!res.ok) {
        setSavingText(false);
        cachedCustomTabStore = latestStore;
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
        file: textPdfFile,
      });
      latestStore = pdfRes.store;
      if (!pdfRes.ok) {
        setSavingText(false);
        cachedCustomTabStore = latestStore;
        setStore(latestStore);
        setFeedback({ type: 'error', text: pdfRes.error || 'Unable to attach PDF.' });
        return;
      }
      if (pdfRes.compression) {
        compInfo = ` (${formatCompressionSummary(pdfRes.compression)})`;
      }
    }

    setSavingText(false);
    cachedCustomTabStore = latestStore;
    setStore(latestStore);
    setHeadingInput('');
    setParagraphInput('');
    setTextPdfFile(null);
    setFeedback({
      type: 'success',
      text:
        (hasText && textPdfFile
          ? 'Content and PDF added successfully.'
          : textPdfFile
          ? 'PDF attached successfully.'
          : 'Heading / Paragraph added successfully.') + compInfo,
    });
  };

  const handleDeleteText = async (block: TabTextBlock) => {
    if (!isAdmin) return;
    setDeletingTextId(block.id);
    setFeedback(null);
    const res = await deleteTabTextBlock(block.id);
    setDeletingTextId(null);
    cachedCustomTabStore = res.store;
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to delete.' });
      return;
    }
    if (editingTextId === block.id) {
      setEditingTextId(null);
      setHeadingInput('');
      setParagraphInput('');
    }
    setFeedback({ type: 'success', text: 'Deleted successfully.' });
  };

  const handleUploadPdf = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFeedback(null);
    if (!pdfFileInput && !pdfTitleInput.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a title or choose a PDF file.' });
      return;
    }

    setUploadingPdf(true);
    if (!pdfFileInput) {
      const res = await addTabTextBlock({
        tabId,
        heading: pdfTitleInput.trim(),
        content: '',
      });
      setUploadingPdf(false);
      cachedCustomTabStore = res.store;
      setStore(res.store);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error || 'Unable to save.' });
        return;
      }
      setPdfTitleInput('');
      setFeedback({ type: 'success', text: 'Added successfully.' });
      return;
    }

    const res = await addTabPdfItem({
      tabId,
      title: pdfTitleInput,
      file: pdfFileInput,
    });
    setUploadingPdf(false);
    cachedCustomTabStore = res.store;
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to attach PDF.' });
      return;
    }
    setPdfTitleInput('');
    setPdfFileInput(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setFeedback({ type: 'success', text: `PDF attached successfully.${compInfo}` });
  };

  const handleSavePdfEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingPdf) return;

    setSavingPdfEdit(true);
    const res = await updateTabPdfItem(editingPdf, {
      title: editPdfTitle,
      file: editPdfNewFile,
    });
    setSavingPdfEdit(false);
    cachedCustomTabStore = res.store;
    setStore(res.store);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Unable to update PDF.' });
      return;
    }
    setEditingPdf(null);
    setEditPdfTitle('');
    setEditPdfNewFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setFeedback({ type: 'success', text: `PDF updated successfully.${compInfo}` });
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

  const handleDeletePdf = useCallback(
    async (item: TabPdfItem) => {
      if (!isAdmin) return;
      setDeletingPdfId(item.id);
      setFeedback(null);
      const res = await deleteTabPdfItem(item);
      setDeletingPdfId(null);
      cachedCustomTabStore = res.store;
      setStore(res.store);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error || 'Unable to delete PDF.' });
        return;
      }
      setFeedback({ type: 'success', text: 'PDF deleted successfully.' });
    },
    [isAdmin]
  );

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

      {/* Admin-Only Forms: Write Heading/Paragraph & Attach PDF */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 shrink-0">
          <form
            onSubmit={handleSaveText}
            className="lg:col-span-7 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
          >
            <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
              {editingTextId ? 'Update Heading & Paragraph' : 'Add Heading & Paragraph'}
            </div>
            <input
              type="text"
              value={headingInput}
              onChange={(e) => setHeadingInput(e.target.value)}
              placeholder="Heading (e.g. Important Notice)"
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
            />
            <RichTextEditor
              value={paragraphInput}
              onChange={setParagraphInput}
              placeholder="Write paragraph or details here..."
              minRows={3}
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
              <div className="flex justify-end gap-2">
                {editingTextId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTextId(null);
                      setHeadingInput('');
                      setParagraphInput('');
                      setTextPdfFile(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingText}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {savingText ? 'Saving...' : editingTextId ? 'Update' : 'Add Content'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          <form
            onSubmit={handleUploadPdf}
            className="lg:col-span-5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-2.5">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Attach PDF
              </div>
              <input
                type="text"
                value={pdfTitleInput}
                onChange={(e) => setPdfTitleInput(e.target.value)}
                placeholder="PDF Title (e.g. Notice 2026)"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <label className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">{pdfFileInput?.name || 'Choose PDF File'}</span>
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
              <button
                type="submit"
                disabled={uploadingPdf}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingPdf ? 'Uploading...' : 'Attach PDF'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Content Display */}
      {loading && textBlocks.length === 0 && pdfItems.length === 0 ? (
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
      ) : textBlocks.length === 0 && pdfItems.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300 flex flex-col items-center gap-2">
          <FileText className="w-6 h-6 text-[#7C3AED]/70" />
          <span>No content or PDFs added to {tabTitle} yet.</span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Headings & Paragraphs */}
          {textBlocks.length > 0 && (
            <div className="space-y-2.5">
              {textBlocks.map((block) => (
                <div
                  key={block.id}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    {block.heading ? (
                      <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-white">
                        {block.heading}
                      </h3>
                    ) : (
                      <div />
                    )}

                    {isAdmin && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTextId(block.id);
                            setHeadingInput(block.heading);
                            setParagraphInput(block.content);
                            setFeedback(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                          aria-label="Edit paragraph"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingTextId === block.id}
                          onClick={() => handleDeleteText(block)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-semibold text-[#EF4444] cursor-pointer disabled:opacity-50"
                          aria-label="Delete paragraph"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {block.content && (
                    <RichTextDisplay
                      value={block.content}
                      className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Attached PDFs */}
          {pdfItems.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visiblePdfItems.map((item) => (
                  <MemoCustomTabPdfCard
                    key={item.id}
                    item={item}
                    isAdmin={isAdmin}
                    deleting={deletingPdfId === item.id}
                    onView={handleViewPdf}
                    onEdit={handleEditPdf}
                    onDownload={handleDownloadPdf}
                    onDelete={handleDeletePdf}
                  />
                ))}
              </div>

              {pdfItems.length > PDF_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                    Showing {visiblePdfItems.length} of {pdfItems.length} PDFs
                  </span>
                  {visiblePdfCount < pdfItems.length && (
                    <button
                      type="button"
                      onClick={() => setVisiblePdfCount((prev) => prev + PDF_PAGE_SIZE)}
                      className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      Load More PDFs ({pdfItems.length - visiblePdfCount} more)
                    </button>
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
                PDF Title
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
              <button
                type="button"
                onClick={() => {
                  setEditingPdf(null);
                  setEditPdfTitle('');
                  setEditPdfNewFile(null);
                }}
                className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPdfEdit}
                className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                {savingPdfEdit ? 'Saving...' : 'Update PDF'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className={wrapperClass}>{content}</div>;
  }

  return <section className={wrapperClass}>{content}</section>;
}
