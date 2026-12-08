import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Upload,
  Trash2,
  Plus,
  Pencil,
  BookMarked,
  X,
  SlidersHorizontal,
  Check,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { type SubjectItem } from '../constants/studyData';
import type { ExamPaper } from '../types/exam';
import { lazyWithRetry } from '../lib/lazyWithRetry';
const McqTestSection = lazyWithRetry(() => import('./McqTestSection'));
const PdfViewerModal = lazyWithRetry(() => import('./PdfViewerModal'));
import PdfCard from './PdfCard';
const CustomTabContentView = lazyWithRetry(() => import('./CustomTabContentView'));
const GoogleClassroomSection = lazyWithRetry(() => import('./GoogleClassroomSection'));
const PyqSubTabsSection = lazyWithRetry(() => import('./PyqSubTabsSection'));
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import {
  type SubjectDetailTabId,
  type SubjectTabsConfig,
  type SubjectTabsConfigStore,
  getDefaultSubjectTabsConfig,
  getSubjectTabsConfigForContext,
  readLocalSubjectTabsStore,
  fetchSubjectTabsConfigStore,
  saveSubjectTabsForSubject,
  subscribeSubjectTabsConfig,
  getVisibleSubjectTabs,
  createCustomSubjectTabId,
  isBuiltInSubjectTabId,
  isCustomSubjectTabId,
  resolveSubjectTabLabel,
  validateSubjectTabsDraft,
} from '../lib/subjectTabsConfig';
import { deleteAllContentForTabs } from '../lib/customTabContent';
import type {
  UniversalPublishPreview,
  UniversalPublishActionResult,
} from './UniversalPublishModal';
const UniversalPublishModal = lazyWithRetry(() => import('./UniversalPublishModal'));
import {
  type SubjectPaper,
  fetchSubjectPapers,
  uploadSubjectPaper,
  updateSubjectPaper,
  deleteSubjectPaper,
  getPaperViewUrl,
  downloadSubjectPaper,
  subscribeSubjectPapers,
  stripPdfExtension,
} from '../lib/subjectResources';
import {
  type ExamPortionItem,
  fetchExamPortions,
  saveExamPortion,
  deleteExamPortion,
  subscribeExamPortions,
  getHubFileViewUrl,
  downloadHubFile,
} from '../lib/hubContent';
import { createApprovedAnnouncement } from '../lib/announcements';
import { saveContentDraft, uploadDraftFile } from '../lib/drafts';
import { sanitizePdfViewUrl, validatePdfFile } from '../lib/pdfUtils';
import { formatCompressionSummary, formatFileSize } from '../lib/pdfCompressor';

const PDF_PAGE_SIZE = 9;
const subjectPapersCache = new Map<
  string,
  { pyq: SubjectPaper[]; sample: SubjectPaper[] }
>();
const examPortionsCache = new Map<string, ExamPortionItem[]>();
let cachedSubjectTabsStore: SubjectTabsConfigStore | null = null;

interface MemoPaperCardProps {
  paper: SubjectPaper;
  canManage: boolean;
  deleting: boolean;
  onView: (paper: SubjectPaper) => void;
  onEdit: (paper: SubjectPaper) => void;
  onDownload: (paper: SubjectPaper) => void;
  onDelete: (paper: SubjectPaper) => void;
}

const MemoSubjectPaperCard = memo(function MemoSubjectPaperCard({
  paper,
  canManage,
  deleting,
  onView,
  onEdit,
  onDownload,
  onDelete,
}: MemoPaperCardProps) {
  const cardTitle = paper.year
    ? `${stripPdfExtension(paper.title)} (${paper.year})`
    : stripPdfExtension(paper.title);

  const handleResolveUrl = useCallback(async () => {
    const res = await getPaperViewUrl(paper);
    return res.url;
  }, [paper]);

  const handleView = useCallback(() => {
    onView(paper);
  }, [onView, paper]);

  const handleEdit = useCallback(() => {
    onEdit(paper);
  }, [onEdit, paper]);

  const handleDownload = useCallback(() => {
    onDownload(paper);
  }, [onDownload, paper]);

  const handleDelete = useCallback(() => {
    onDelete(paper);
  }, [onDelete, paper]);

  return (
    <PdfCard
      title={cardTitle}
      fileName={paper.fileName}
      cacheKey={`${paper.id}:${paper.path || paper.fileName || ''}`}
      resolveUrl={handleResolveUrl}
      isAdmin={canManage}
      onView={handleView}
      onEdit={canManage ? handleEdit : undefined}
      onDownload={canManage ? handleDownload : undefined}
      onDelete={canManage ? handleDelete : undefined}
      deleting={deleting}
    />
  );
});

interface MemoPortionPdfCardProps {
  item: ExamPortionItem;
  canManage: boolean;
  deleting: boolean;
  onView: (item: ExamPortionItem) => void;
  onEdit: (item: ExamPortionItem) => void;
  onDownload: (item: ExamPortionItem) => void;
  onDelete: (item: ExamPortionItem) => void;
}

const MemoPortionPdfCard = memo(function MemoPortionPdfCard({
  item,
  canManage,
  deleting,
  onView,
  onEdit,
  onDownload,
  onDelete,
}: MemoPortionPdfCardProps) {
  const cardTitle = item.display_title || stripPdfExtension(item.title);

  const handleResolveUrl = useCallback(async () => {
    if (!item.file_path) return null;
    const res = await getHubFileViewUrl(item.file_path, item.storage_bucket);
    return res.url;
  }, [item.file_path, item.storage_bucket]);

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
      title={cardTitle}
      fileName={item.file_name}
      cacheKey={`${item.id}:${item.file_path || ''}`}
      resolveUrl={handleResolveUrl}
      isAdmin={canManage}
      onView={handleView}
      onEdit={canManage ? handleEdit : undefined}
      onDownload={canManage ? handleDownload : undefined}
      onDelete={canManage ? handleDelete : undefined}
      deleting={deleting}
    />
  );
});

interface SubjectDetailViewProps {
  subject: SubjectItem;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  adminIdentifier?: string;
  onBack: () => void;
  onGoToDashboard?: () => void;
  onActivity?: () => void;
  onStartBoardExam?: (paper: ExamPaper) => void;
  onOpenExamAdmin?: () => void;
}

export default function SubjectDetailView({
  subject,
  isAdmin,
  isSuperAdmin: _isSuperAdmin,
  adminIdentifier,
  onBack,
  onGoToDashboard,
  onActivity,
  onStartBoardExam,
  onOpenExamAdmin,
}: SubjectDetailViewProps) {
  const canManage = isAdmin;
  const [activeTab, setActiveTab] = useState<SubjectDetailTabId>('pyq');

  // Admin-managed tabs per admin + subject (draft state requires explicit Save Changes)
  const [tabsStore, setTabsStore] = useState<SubjectTabsConfigStore>(
    () => cachedSubjectTabsStore ?? readLocalSubjectTabsStore()
  );
  const [manageTabsOpen, setManageTabsOpen] = useState(false);
  const [draftTabsConfig, setDraftTabsConfig] = useState<SubjectTabsConfig>(() =>
    getSubjectTabsConfigForContext(
      cachedSubjectTabsStore ?? readLocalSubjectTabsStore(),
      subject.id,
      adminIdentifier
    )
  );
  const [pendingRemovedCustomTabKeys, setPendingRemovedCustomTabKeys] = useState<string[]>([]);
  const [unsavedConfirmOpen, setUnsavedConfirmOpen] = useState(false);
  const pendingLeaveActionRef = useRef<(() => void) | null>(null);
  const [newSubjectTabName, setNewSubjectTabName] = useState('');
  const [renamingTabId, setRenamingTabId] = useState<SubjectDetailTabId | null>(null);
  const [renamingTabLabel, setRenamingTabLabel] = useState('');
  const [tabsSaving, setTabsSaving] = useState(false);
  const [tabsFeedback, setTabsFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Papers state (PYQ & Sample) backed by module-level cache
  const initialPapers = subjectPapersCache.get(subject.id);
  const [pyqPapers, setPyqPapers] = useState<SubjectPaper[]>(
    () => initialPapers?.pyq ?? []
  );
  const [samplePapers, setSamplePapers] = useState<SubjectPaper[]>(
    () => initialPapers?.sample ?? []
  );
  const [papersLoading, setPapersLoading] = useState<boolean>(() => !initialPapers);
  const [papersVisibleCount, setPapersVisibleCount] = useState(PDF_PAGE_SIZE);
  const [evalVisibleCount, setEvalVisibleCount] = useState(PDF_PAGE_SIZE);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperSuccess, setPaperSuccess] = useState<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Super Admin PDF & Text upload form state (supports multi-PDF and/or text publish)
  const [showAddPdfForm, setShowAddPdfForm] = useState(false);
  const [pyqYear, setPyqYear] = useState('');
  const [pyqTitle, setPyqTitle] = useState('');
  const [pyqNotes, setPyqNotes] = useState('');
  const [pyqFiles, setPyqFiles] = useState<File[]>([]);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleNotes, setSampleNotes] = useState('');
  const [sampleFiles, setSampleFiles] = useState<File[]>([]);
  const [paperTextNotes, setPaperTextNotes] = useState<ExamPortionItem[]>([]);
  const [editingPaperNoteId, setEditingPaperNoteId] = useState<string | null>(null);
  const [deletingPaperNoteId, setDeletingPaperNoteId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);
  const [editingPaper, setEditingPaper] = useState<SubjectPaper | null>(null);
  const [editPaperTitle, setEditPaperTitle] = useState('');
  const [editPaperFile, setEditPaperFile] = useState<File | null>(null);
  const [savingPaperEdit, setSavingPaperEdit] = useState(false);

  // Exam Portion / Internal Evaluation state
  const [portions, setPortions] = useState<ExamPortionItem[]>(
    () => examPortionsCache.get(subject.id) ?? []
  );
  const [portionsLoading, setPortionsLoading] = useState<boolean>(
    () => !examPortionsCache.has(subject.id)
  );
  const [portionError, setPortionError] = useState<string | null>(null);
  const [portionSuccess, setPortionSuccess] = useState<string | null>(null);
  const [editingPortionId, setEditingPortionId] = useState<string | null>(null);
  const [portionTitle, setPortionTitle] = useState('');
  const [portionInstructions, setPortionInstructions] = useState('');
  const [portionFile, setPortionFile] = useState<File | null>(null);
  const [portionSaving, setPortionSaving] = useState(false);
  const [deletingPortionId, setDeletingPortionId] = useState<string | null>(null);
  const [editingEvalItem, setEditingEvalItem] = useState<ExamPortionItem | null>(null);
  const [editEvalTitle, setEditEvalTitle] = useState('');
  const [editEvalNotes, setEditEvalNotes] = useState('');
  const [editEvalFile, setEditEvalFile] = useState<File | null>(null);
  const [savingEvalEdit, setSavingEvalEdit] = useState(false);

  // PDF viewer modal state
  const [viewingPaper, setViewingPaper] = useState<{
    title: string;
    url: string;
    onRetryUrl?: () => Promise<string | null>;
  } | null>(null);

  // Universal Pre-Publish Confirmation & Draft Modal state
  const [pendingPublish, setPendingPublish] = useState<{
    kind: 'pyq' | 'sample' | 'portion';
    preview: UniversalPublishPreview;
    defaultAnnouncementMessage: string;
    payload:
      | {
          kind: 'paper';
          category: 'pyq' | 'sample';
          year?: string;
          title: string;
          notes?: string;
          files: File[];
        }
      | {
          kind: 'portion';
          sectionTab: 'portion' | 'internal_eval' | 'appreciation';
          targetSubjectKey: string;
          sectionLabel: string;
          title: string;
          instructions: string;
          file: File | null;
        };
  } | null>(null);

  const subjectTabsConfig = useMemo<SubjectTabsConfig>(
    () => getSubjectTabsConfigForContext(tabsStore, subject.id, adminIdentifier),
    [tabsStore, subject.id, adminIdentifier]
  );

  const visibleTabs = useMemo(
    () => getVisibleSubjectTabs(subject.id, subjectTabsConfig),
    [subject.id, subjectTabsConfig]
  );

  const draftVisibleTabs = useMemo(
    () => getVisibleSubjectTabs(subject.id, draftTabsConfig),
    [subject.id, draftTabsConfig]
  );

  const hasUnsavedTabChanges = useMemo(() => {
    if (!manageTabsOpen) return false;
    const stripMeta = (cfg: SubjectTabsConfig) => ({
      order: cfg.order,
      deletedBuiltInIds: cfg.deletedBuiltInIds,
      labelOverrides: cfg.labelOverrides,
      customTabs: cfg.customTabs.map((t) => ({ id: t.id, label: t.label })),
    });
    return (
      JSON.stringify(stripMeta(draftTabsConfig)) !==
      JSON.stringify(stripMeta(subjectTabsConfig))
    );
  }, [manageTabsOpen, draftTabsConfig, subjectTabsConfig]);

  const isTextFileSectionTab =
    activeTab === 'portion' ||
    activeTab === 'internal_eval' ||
    activeTab === 'appreciation';

  const activeSectionSubjectKey =
    activeTab === 'internal_eval'
      ? `${subject.id}__internal_eval`
      : activeTab === 'appreciation'
      ? `${subject.id}__appreciation`
      : subject.id;

  const activeSectionLabel = isTextFileSectionTab
    ? resolveSubjectTabLabel(subjectTabsConfig, activeTab)
    : 'Exam Portion';

  const loadAllPapers = useCallback(
    async (forceRefresh = false) => {
      const cached = subjectPapersCache.get(subject.id);
      if (cached && !forceRefresh) {
        setPyqPapers((prev) =>
          JSON.stringify(prev) === JSON.stringify(cached.pyq) ? prev : cached.pyq
        );
        setSamplePapers((prev) =>
          JSON.stringify(prev) === JSON.stringify(cached.sample)
            ? prev
            : cached.sample
        );
        setPapersLoading(false);
      } else if (!cached) {
        setPapersLoading(true);
      }
      setPaperError(null);
      const [pyqRes, sampleRes] = await Promise.all([
        fetchSubjectPapers(subject.id, 'pyq'),
        fetchSubjectPapers(subject.id, 'sample'),
      ]);
      if (!mountedRef.current) return;
      const nextPyq = pyqRes.ok ? pyqRes.papers : cached?.pyq ?? [];
      const nextSample = sampleRes.ok ? sampleRes.papers : cached?.sample ?? [];
      if (pyqRes.ok && sampleRes.ok) {
        subjectPapersCache.set(subject.id, { pyq: nextPyq, sample: nextSample });
      }
      if (pyqRes.ok) {
        setPyqPapers((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextPyq) ? prev : nextPyq
        );
      } else if (pyqRes.error) {
        setPaperError(pyqRes.error);
      }
      if (sampleRes.ok) {
        setSamplePapers((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextSample) ? prev : nextSample
        );
      } else if (sampleRes.error && !pyqRes.error) {
        setPaperError(sampleRes.error);
      }
      setPapersLoading(false);
    },
    [subject.id]
  );

  const loadPaperNotes = useCallback(
    async (category: 'pyq' | 'sample', forceRefresh = false) => {
      const targetKey = `${subject.id}__${category}`;
      const cached = examPortionsCache.get(targetKey);
      if (cached && !forceRefresh) {
        setPaperTextNotes((prev) =>
          JSON.stringify(prev) === JSON.stringify(cached) ? prev : cached
        );
      }
      const res = await fetchExamPortions(targetKey);
      if (!mountedRef.current) return;
      if (res.ok) {
        examPortionsCache.set(targetKey, res.items);
        setPaperTextNotes((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.items) ? prev : res.items
        );
      }
    },
    [subject.id]
  );

  const loadExamPortions = useCallback(
    async (targetKey = activeSectionSubjectKey, forceRefresh = false) => {
      const cached = examPortionsCache.get(targetKey);
      if (cached && !forceRefresh) {
        setPortions((prev) =>
          JSON.stringify(prev) === JSON.stringify(cached) ? prev : cached
        );
        setPortionsLoading(false);
      } else if (!cached) {
        setPortionsLoading(true);
      }
      setPortionError(null);
      const res = await fetchExamPortions(targetKey);
      if (!mountedRef.current) return;
      if (res.ok) {
        examPortionsCache.set(targetKey, res.items);
        setPortions((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.items) ? prev : res.items
        );
      } else if (res.error) {
        setPortionError(res.error);
      }
      setPortionsLoading(false);
    },
    [activeSectionSubjectKey]
  );

  // Fetch and subscribe to subject tabs config (cached across subject & tab switches)
  useEffect(() => {
    let active = true;
    const syncTabs = async () => {
      const res = await fetchSubjectTabsConfigStore();
      if (!active) return;
      cachedSubjectTabsStore = res.store;
      setTabsStore((prev) =>
        JSON.stringify(prev) === JSON.stringify(res.store) ? prev : res.store
      );
    };
    if (cachedSubjectTabsStore === null) {
      void syncTabs();
    }
    const unsubscribe = subscribeSubjectTabsConfig(() => {
      void syncTabs();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Ensure activeTab is always one of the subject's visible tabs
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    setShowAddPdfForm(false);
    setEditingPaperNoteId(null);
    setPyqNotes('');
    setSampleNotes('');
    setEditingPortionId(null);
    setPortionTitle('');
    setPortionInstructions('');
    setPortionFile(null);
    setPaperError(null);
    setPaperSuccess(null);
    setPortionError(null);
    setPortionSuccess(null);
    setPapersVisibleCount(PDF_PAGE_SIZE);
    setEvalVisibleCount(PDF_PAGE_SIZE);
  }, [subject.id, activeTab]);

  useEffect(() => {
    setManageTabsOpen(false);
    setDraftTabsConfig(getSubjectTabsConfigForContext(tabsStore, subject.id, adminIdentifier));
    setPendingRemovedCustomTabKeys([]);
    setUnsavedConfirmOpen(false);
    pendingLeaveActionRef.current = null;
    setNewSubjectTabName('');
    setRenamingTabId(null);
    setRenamingTabLabel('');
    setTabsFeedback(null);
  }, [subject.id]);

  useEffect(() => {
    if (!hasUnsavedTabChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedTabChanges]);

  // Fetch Papers once per subject (served instantaneously from cache across PYQ <-> Sample switches)
  useEffect(() => {
    const cached = subjectPapersCache.get(subject.id);
    if (cached) {
      setPyqPapers(cached.pyq);
      setSamplePapers(cached.sample);
      setPapersLoading(false);
    } else {
      void loadAllPapers(false);
    }
    const unsubscribe = subscribeSubjectPapers(() => {
      void loadAllPapers(true);
    });
    return unsubscribe;
  }, [subject.id, loadAllPapers]);

  // Load optional text/instruction entries for PYQ & Sample tabs
  useEffect(() => {
    if (activeTab !== 'pyq' && activeTab !== 'sample') return;
    const targetKey = `${subject.id}__${activeTab}`;
    const cached = examPortionsCache.get(targetKey);
    if (cached) {
      setPaperTextNotes(cached);
    } else {
      setPaperTextNotes([]);
      void loadPaperNotes(activeTab, false);
    }
    const unsubscribe = subscribeExamPortions(targetKey, () => {
      void loadPaperNotes(activeTab, true);
    });
    return unsubscribe;
  }, [subject.id, activeTab, loadPaperNotes]);

  // Load Exam Portions / Internal Evaluation / Appreciation (cached per tab key)
  useEffect(() => {
    if (!isTextFileSectionTab) return;
    const cached = examPortionsCache.get(activeSectionSubjectKey);
    if (cached) {
      setPortions(cached);
      setPortionsLoading(false);
    } else {
      void loadExamPortions(activeSectionSubjectKey, false);
    }
    const unsubscribe = subscribeExamPortions(activeSectionSubjectKey, () => {
      void loadExamPortions(activeSectionSubjectKey, true);
    });
    return unsubscribe;
  }, [activeSectionSubjectKey, isTextFileSectionTab, loadExamPortions]);

  const handleUploadPyq = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setPaperError(null);
    setPaperSuccess(null);

    const hasTitle = Boolean(pyqTitle.trim());
    const hasYear = Boolean(pyqYear.trim());
    const hasNotes = Boolean(stripRichText(pyqNotes));
    const hasFiles = pyqFiles.length > 0;

    if (!hasFiles && !hasTitle && !hasYear && !hasNotes && !editingPaperNoteId) {
      setPaperError('Please write details/title or select a PDF file.');
      return;
    }

    const cleanYear = pyqYear.trim();
    const fallbackTitle =
      pyqTitle.trim() ||
      pyqFiles.map((f) => stripPdfExtension(f.name)).join(', ') ||
      (cleanYear ? `Previous Year Paper (${cleanYear})` : 'Previous Year Paper Info');

    if (editingPaperNoteId) {
      setUploading(true);
      const res = await saveExamPortion({
        id: editingPaperNoteId,
        subjectId: `${subject.id}__pyq`,
        title: fallbackTitle,
        instructions: pyqNotes.trim(),
      });
      setUploading(false);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to update details.');
        return;
      }
      setEditingPaperNoteId(null);
      setPyqYear('');
      setPyqTitle('');
      setPyqNotes('');
      setPyqFiles([]);
      setShowAddPdfForm(false);
      setPaperSuccess('Details updated successfully.');
      await loadPaperNotes('pyq', true);
      return;
    }

    const fullLabel =
      pyqTitle.trim() && cleanYear ? `${fallbackTitle} (${cleanYear})` : fallbackTitle;

    setPendingPublish({
      kind: 'pyq',
      preview: {
        sectionName: 'Previous Year Question Paper',
        subjectName: subject.name,
        contentTitle: fullLabel,
        fileName:
          pyqFiles.length === 0
            ? undefined
            : pyqFiles.length === 1
            ? pyqFiles[0].name
            : `${pyqFiles.length} PDF files selected`,
        textPreview: hasNotes ? pyqNotes.trim() : undefined,
      },
      defaultAnnouncementMessage: cleanYear
        ? `New Previous Year Paper added in ${subject.name} (${cleanYear}) - Check Now!`
        : `New Previous Year Paper update added in ${subject.name}: ${fallbackTitle} - Check Now!`,
      payload: {
        kind: 'paper',
        category: 'pyq',
        year: cleanYear || undefined,
        title: pyqTitle.trim() || (hasFiles ? '' : fallbackTitle),
        notes: pyqNotes.trim() || undefined,
        files: pyqFiles,
      },
    });
  };

  const handleUploadSample = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setPaperError(null);
    setPaperSuccess(null);

    const hasTitle = Boolean(sampleTitle.trim());
    const hasNotes = Boolean(stripRichText(sampleNotes));
    const hasFiles = sampleFiles.length > 0;

    if (!hasFiles && !hasTitle && !hasNotes && !editingPaperNoteId) {
      setPaperError('Please write details/title or select a PDF file.');
      return;
    }

    const displayTitle =
      sampleTitle.trim() ||
      sampleFiles.map((f) => stripPdfExtension(f.name)).join(', ') ||
      'Sample Practice Paper Info';

    if (editingPaperNoteId) {
      setUploading(true);
      const res = await saveExamPortion({
        id: editingPaperNoteId,
        subjectId: `${subject.id}__sample`,
        title: displayTitle,
        instructions: sampleNotes.trim(),
      });
      setUploading(false);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to update details.');
        return;
      }
      setEditingPaperNoteId(null);
      setSampleTitle('');
      setSampleNotes('');
      setSampleFiles([]);
      setShowAddPdfForm(false);
      setPaperSuccess('Details updated successfully.');
      await loadPaperNotes('sample', true);
      return;
    }

    setPendingPublish({
      kind: 'sample',
      preview: {
        sectionName: 'Sample Practice Paper',
        subjectName: subject.name,
        contentTitle: displayTitle,
        fileName:
          sampleFiles.length === 0
            ? undefined
            : sampleFiles.length === 1
            ? sampleFiles[0].name
            : `${sampleFiles.length} PDF files selected`,
        textPreview: hasNotes ? sampleNotes.trim() : undefined,
      },
      defaultAnnouncementMessage: `New Sample Practice Paper update added in ${subject.name}: ${displayTitle}`,
      payload: {
        kind: 'paper',
        category: 'sample',
        title: sampleTitle.trim() || (hasFiles ? '' : displayTitle),
        notes: sampleNotes.trim() || undefined,
        files: sampleFiles,
      },
    });
  };

  const handleDeletePaperNote = useCallback(
    async (item: ExamPortionItem) => {
      if (!canManage) return;
      setDeletingPaperNoteId(item.id);
      setPaperError(null);
      setPaperSuccess(null);
      const res = await deleteExamPortion(item);
      setDeletingPaperNoteId(null);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to delete item.');
        return;
      }
      if (editingPaperNoteId === item.id) {
        setEditingPaperNoteId(null);
        setPyqTitle('');
        setPyqNotes('');
        setSampleTitle('');
        setSampleNotes('');
      }
      setPaperSuccess('Item deleted.');
      await loadPaperNotes(activeTab === 'sample' ? 'sample' : 'pyq', true);
    },
    [canManage, editingPaperNoteId, activeTab, loadPaperNotes]
  );

  const handlePreviewLocalFile = useCallback((file: File | null) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setViewingPaper({
      title: stripPdfExtension(file.name) || file.name,
      url: objectUrl,
    });
  }, []);

  const handleViewPaper = useCallback(async (paper: SubjectPaper) => {
    setPaperError(null);
    const res = await getPaperViewUrl(paper);
    const safeUrl = sanitizePdfViewUrl(res.url) || '';
    setViewingPaper({
      title: paper.year ? `${paper.title} (${paper.year})` : paper.title,
      url: safeUrl,
      onRetryUrl: async () => {
        const retryRes = await getPaperViewUrl(paper, { bypassCache: true });
        return sanitizePdfViewUrl(retryRes.url);
      },
    });
  }, []);

  const handleDownloadPaper = useCallback(async (paper: SubjectPaper) => {
    setPaperError(null);
    const res = await downloadSubjectPaper(paper);
    if (!res.ok) {
      setPaperError(res.error || 'Unable to download PDF.');
    }
  }, []);

  const handleDeletePaper = useCallback(
    async (paper: SubjectPaper) => {
      if (!canManage) return;
      setPaperError(null);
      setPaperSuccess(null);
      setDeletingPaperId(paper.id);
      const res = await deleteSubjectPaper(paper);
      setDeletingPaperId(null);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to delete PDF.');
        return;
      }
      setPaperSuccess('PDF deleted.');
      await loadAllPapers(true);
    },
    [canManage, loadAllPapers]
  );

  const handleOpenEditPaper = useCallback(
    (paper: SubjectPaper) => {
      if (!canManage) return;
      const baseTitle = stripPdfExtension(paper.title);
      const fullTitle = paper.year ? `${baseTitle} (${paper.year})` : baseTitle;
      setEditingPaper(paper);
      setEditPaperTitle(fullTitle);
      setEditPaperFile(null);
      setPaperError(null);
    },
    [canManage]
  );

  const handleSavePaperEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingPaper) return;
    const resolvedTitle =
      editPaperTitle.trim() ||
      (editPaperFile ? stripPdfExtension(editPaperFile.name) : '') ||
      stripPdfExtension(editingPaper.title) ||
      'Question Paper';
    setSavingPaperEdit(true);
    setPaperError(null);
    setPaperSuccess(null);
    const res = await updateSubjectPaper(editingPaper, {
      title: resolvedTitle,
      year: undefined,
      file: editPaperFile,
    });
    setSavingPaperEdit(false);
    if (!res.ok) {
      setPaperError(res.error || 'Unable to update PDF.');
      return;
    }
    setEditingPaper(null);
    setEditPaperTitle('');
    setEditPaperFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setPaperSuccess(`PDF updated successfully.${compInfo}`);
    await loadAllPapers(true);
  };

  const handleOpenEditEvalItem = useCallback(
    (item: ExamPortionItem) => {
      if (!canManage) return;
      setEditingEvalItem(item);
      setEditEvalTitle(item.display_title || stripPdfExtension(item.title));
      setEditEvalNotes(item.instructions || '');
      setEditEvalFile(null);
      setPortionError(null);
    },
    [canManage]
  );

  const handleSaveEvalEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingEvalItem) return;
    const resolvedTitle =
      editEvalTitle.trim() ||
      (editEvalFile ? stripPdfExtension(editEvalFile.name) : '') ||
      editingEvalItem.display_title ||
      stripPdfExtension(editingEvalItem.title) ||
      activeSectionLabel;
    setSavingEvalEdit(true);
    setPortionError(null);
    setPortionSuccess(null);
    const res = await saveExamPortion({
      id: editingEvalItem.id,
      subjectId: editingEvalItem.subject_id,
      title: resolvedTitle,
      instructions: editEvalNotes.trim(),
      file: editEvalFile,
    });
    setSavingEvalEdit(false);
    if (!res.ok) {
      setPortionError(res.error || 'Unable to update Internal Evaluation PDF.');
      return;
    }
    setEditingEvalItem(null);
    setEditEvalTitle('');
    setEditEvalNotes('');
    setEditEvalFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setPortionSuccess(`${activeSectionLabel} updated successfully.${compInfo}`);
    await loadExamPortions(activeSectionSubjectKey, true);
  };

  const handleSavePortion = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setPortionError(null);
    setPortionSuccess(null);

    const sectionLabel = activeSectionLabel;
    const targetSubjectKey = activeSectionSubjectKey;
    const sectionTab: 'portion' | 'internal_eval' | 'appreciation' =
      activeTab === 'internal_eval' || activeTab === 'appreciation'
        ? activeTab
        : 'portion';

    const hasTitle = Boolean(portionTitle.trim());
    const hasInstructions = Boolean(stripRichText(portionInstructions));

    if (!hasTitle && !hasInstructions && !portionFile && !editingPortionId) {
      setPortionError(`Please write ${sectionLabel} text/title or attach a PDF/file.`);
      return;
    }

    const resolvedTitle =
      portionTitle.trim() ||
      (portionFile ? stripPdfExtension(portionFile.name) : '') ||
      sectionLabel;

    if (editingPortionId) {
      setPortionSaving(true);
      const res = await saveExamPortion({
        id: editingPortionId,
        subjectId: targetSubjectKey,
        title: resolvedTitle,
        instructions: portionInstructions,
        file: portionFile,
      });
      setPortionSaving(false);

      if (!res.ok) {
        setPortionError(res.error || `Unable to update ${sectionLabel}.`);
        return;
      }

      setEditingPortionId(null);
      setPortionTitle('');
      setPortionInstructions('');
      setPortionFile(null);
      const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
      setPortionSuccess(`${sectionLabel} updated.${compInfo}`);
      await loadExamPortions(targetSubjectKey, true);
      return;
    }

    setPendingPublish({
      kind: 'portion',
      preview: {
        sectionName: sectionLabel,
        subjectName: subject.name,
        contentTitle: resolvedTitle,
        fileName: portionFile?.name,
        textPreview: portionInstructions.trim() || undefined,
      },
      defaultAnnouncementMessage: `${sectionLabel} updated in ${subject.name}: ${resolvedTitle}`,
      payload: {
        kind: 'portion',
        sectionTab,
        targetSubjectKey,
        sectionLabel,
        title: resolvedTitle,
        instructions: portionInstructions.trim(),
        file: portionFile,
      },
    });
  };

  const handleDeletePortion = useCallback(
    async (item: ExamPortionItem) => {
      if (!canManage) return;
      setPortionError(null);
      setPortionSuccess(null);
      setDeletingPortionId(item.id);
      const res = await deleteExamPortion(item);
      setDeletingPortionId(null);
      if (!res.ok) {
        setPortionError(res.error || `Unable to delete ${activeSectionLabel}.`);
        return;
      }
      if (editingPortionId === item.id) {
        setEditingPortionId(null);
        setPortionTitle('');
        setPortionInstructions('');
        setPortionFile(null);
      }
      setPortionSuccess(`${activeSectionLabel} deleted.`);
      await loadExamPortions(activeSectionSubjectKey, true);
    },
    [canManage, activeSectionLabel, editingPortionId, activeSectionSubjectKey, loadExamPortions]
  );

  const handleViewPortionFile = useCallback(
    async (item: ExamPortionItem) => {
      if (!item.file_path) return;
      setPortionError(null);
      const res = await getHubFileViewUrl(item.file_path, item.storage_bucket);
      const safeUrl = sanitizePdfViewUrl(res.url) || '';
      setViewingPaper({
        title: canManage
          ? item.file_name || item.display_title || stripPdfExtension(item.title)
          : item.display_title || stripPdfExtension(item.title),
        url: safeUrl,
        onRetryUrl: async () => {
          if (!item.file_path) return null;
          const retryRes = await getHubFileViewUrl(
            item.file_path,
            item.storage_bucket,
            { bypassCache: true }
          );
          return sanitizePdfViewUrl(retryRes.url);
        },
      });
    },
    [canManage]
  );

  const handleDownloadPortionFile = useCallback(
    async (item: ExamPortionItem) => {
      if (!canManage || !item.file_path) return;
      setPortionError(null);
      const res = await downloadHubFile(
        item.file_path,
        item.file_name || `${item.title}.pdf`,
        item.storage_bucket
      );
      if (!res.ok) {
        setPortionError(res.error || 'Unable to download file.');
      }
    },
    [canManage]
  );

  const handleOpenCustomTabPdf = useCallback(
    async (filePath: string, title: string, storageBucket?: string) => {
      const res = await getHubFileViewUrl(filePath, storageBucket);
      const safeUrl = sanitizePdfViewUrl(res.url) || '';
      setViewingPaper({
        title: canManage ? title : stripPdfExtension(title) || 'Document',
        url: safeUrl,
        onRetryUrl: async () => {
          const retryRes = await getHubFileViewUrl(filePath, storageBucket, {
            bypassCache: true,
          });
          return sanitizePdfViewUrl(retryRes.url);
        },
      });
    },
    [canManage]
  );

  const openManageTabsPanel = () => {
    setDraftTabsConfig(subjectTabsConfig);
    setPendingRemovedCustomTabKeys([]);
    setRenamingTabId(null);
    setRenamingTabLabel('');
    setNewSubjectTabName('');
    setTabsFeedback(null);
    setManageTabsOpen(true);
  };

  const attemptProtectedAction = (action: () => void) => {
    if (hasUnsavedTabChanges) {
      pendingLeaveActionRef.current = action;
      setUnsavedConfirmOpen(true);
      return;
    }
    action();
  };

  const handleAddSubjectTab = (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const clean = newSubjectTabName.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setTabsFeedback({ type: 'error', text: 'Tab Name cannot be empty.' });
      return;
    }
    const isDuplicate = draftVisibleTabs.some(
      (t) => t.label.trim().toLowerCase() === clean.toLowerCase()
    );
    if (isDuplicate) {
      setTabsFeedback({
        type: 'error',
        text: `Duplicate Tab Name "${clean}" is not allowed.`,
      });
      return;
    }

    const newId = createCustomSubjectTabId(clean);
    const nextDraft: SubjectTabsConfig = {
      ...draftTabsConfig,
      order: [...draftTabsConfig.order, newId],
      customTabs: [
        ...draftTabsConfig.customTabs,
        { id: newId, label: clean, createdAt: new Date().toISOString() },
      ],
    };
    setDraftTabsConfig(nextDraft);
    setNewSubjectTabName('');
    setTabsFeedback(null);
  };

  const handleCommitRenameSubjectTab = () => {
    if (!canManage || !renamingTabId) return;
    const clean = renamingTabLabel.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setTabsFeedback({ type: 'error', text: 'Tab Name cannot be empty.' });
      return;
    }
    const isDuplicate = draftVisibleTabs.some(
      (t) => t.id !== renamingTabId && t.label.trim().toLowerCase() === clean.toLowerCase()
    );
    if (isDuplicate) {
      setTabsFeedback({
        type: 'error',
        text: `Duplicate Tab Name "${clean}" is not allowed.`,
      });
      return;
    }

    const nextOverrides = { ...draftTabsConfig.labelOverrides, [renamingTabId]: clean };
    const nextCustomTabs = draftTabsConfig.customTabs.map((t) =>
      t.id === renamingTabId ? { ...t, label: clean } : t
    );
    setDraftTabsConfig({
      ...draftTabsConfig,
      labelOverrides: nextOverrides,
      customTabs: nextCustomTabs,
    });
    setRenamingTabId(null);
    setRenamingTabLabel('');
    setTabsFeedback(null);
  };

  const handleMoveSubjectTab = (tabId: SubjectDetailTabId, direction: 'up' | 'down') => {
    if (!canManage) return;
    const currentIndex = draftVisibleTabs.findIndex((t) => t.id === tabId);
    if (currentIndex < 0) return;
    const swapIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (swapIndex < 0 || swapIndex >= draftVisibleTabs.length) return;

    const targetSwapId = draftVisibleTabs[swapIndex].id;
    const nextOrder = [...draftTabsConfig.order];
    const orderIdxA = nextOrder.indexOf(tabId);
    const orderIdxB = nextOrder.indexOf(targetSwapId);
    if (orderIdxA < 0 || orderIdxB < 0) return;
    [nextOrder[orderIdxA], nextOrder[orderIdxB]] = [
      nextOrder[orderIdxB],
      nextOrder[orderIdxA],
    ];
    setDraftTabsConfig({
      ...draftTabsConfig,
      order: nextOrder,
    });
    setTabsFeedback(null);
  };

  const handleDeleteSubjectTab = (tabId: SubjectDetailTabId) => {
    if (!canManage) return;
    if (draftVisibleTabs.length <= 1) {
      setTabsFeedback({
        type: 'error',
        text: 'At least one tab must remain in a subject.',
      });
      return;
    }
    if (isBuiltInSubjectTabId(tabId)) {
      setDraftTabsConfig({
        ...draftTabsConfig,
        deletedBuiltInIds: Array.from(
          new Set([...draftTabsConfig.deletedBuiltInIds, tabId])
        ),
      });
    } else {
      const nextOverrides = { ...draftTabsConfig.labelOverrides };
      delete nextOverrides[tabId];
      setDraftTabsConfig({
        ...draftTabsConfig,
        order: draftTabsConfig.order.filter((id) => id !== tabId),
        customTabs: draftTabsConfig.customTabs.filter((t) => t.id !== tabId),
        labelOverrides: nextOverrides,
      });
      setPendingRemovedCustomTabKeys((prev) =>
        Array.from(new Set([...prev, `subj_${subject.id}__${tabId}`]))
      );
    }

    if (renamingTabId === tabId) {
      setRenamingTabId(null);
      setRenamingTabLabel('');
    }
    setTabsFeedback(null);
  };

  const handleResetSubjectTabs = () => {
    if (!canManage) return;
    const customStorageKeys = draftTabsConfig.customTabs.map(
      (t) => `subj_${subject.id}__${t.id}`
    );
    setPendingRemovedCustomTabKeys((prev) =>
      Array.from(new Set([...prev, ...customStorageKeys]))
    );
    setDraftTabsConfig(getDefaultSubjectTabsConfig(subject.id));
    setRenamingTabId(null);
    setRenamingTabLabel('');
    setTabsFeedback(null);
  };

  const handleDiscardTabChanges = () => {
    setDraftTabsConfig(subjectTabsConfig);
    setPendingRemovedCustomTabKeys([]);
    setRenamingTabId(null);
    setRenamingTabLabel('');
    setNewSubjectTabName('');
    setTabsFeedback(null);
  };

  const handleSaveTabChanges = async (): Promise<boolean> => {
    if (!canManage) return false;

    let finalDraft = draftTabsConfig;
    if (renamingTabId) {
      const clean = renamingTabLabel.trim().replace(/\s+/g, ' ');
      if (!clean) {
        setTabsFeedback({ type: 'error', text: 'Tab Name cannot be empty.' });
        return false;
      }
      const isDup = draftVisibleTabs.some(
        (t) => t.id !== renamingTabId && t.label.trim().toLowerCase() === clean.toLowerCase()
      );
      if (isDup) {
        setTabsFeedback({
          type: 'error',
          text: `Duplicate Tab Name "${clean}" is not allowed.`,
        });
        return false;
      }
      finalDraft = {
        ...draftTabsConfig,
        labelOverrides: { ...draftTabsConfig.labelOverrides, [renamingTabId]: clean },
        customTabs: draftTabsConfig.customTabs.map((t) =>
          t.id === renamingTabId ? { ...t, label: clean } : t
        ),
      };
      setDraftTabsConfig(finalDraft);
      setRenamingTabId(null);
      setRenamingTabLabel('');
    }

    const validationError = validateSubjectTabsDraft(subject.id, finalDraft);
    if (validationError) {
      setTabsFeedback({ type: 'error', text: validationError });
      return false;
    }

    setTabsSaving(true);
    setTabsFeedback(null);
    const res = await saveSubjectTabsForSubject(
      subject.id,
      finalDraft,
      adminIdentifier
    );
    setTabsSaving(false);

    cachedSubjectTabsStore = res.store;
    setTabsStore(res.store);

    if (!res.ok) {
      setTabsFeedback({
        type: 'error',
        text: res.error || 'Unable to save tab changes.',
      });
      return false;
    }

    if (pendingRemovedCustomTabKeys.length > 0) {
      await deleteAllContentForTabs(pendingRemovedCustomTabKeys);
      setPendingRemovedCustomTabKeys([]);
    }

    const savedCfg = getSubjectTabsConfigForContext(
      res.store,
      subject.id,
      adminIdentifier
    );
    setDraftTabsConfig(savedCfg);
    const savedVisible = getVisibleSubjectTabs(subject.id, savedCfg);
    if (savedVisible.length > 0 && !savedVisible.some((t) => t.id === activeTab)) {
      setActiveTab(savedVisible[0].id);
    }

    setTabsFeedback({ type: 'success', text: 'Tabs Updated Successfully' });
    return true;
  };

  const executePublishPending = async (
    announcementMessage: string | null
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'Nothing selected to publish.' };

    if (pendingPublish.payload.kind === 'paper') {
      const { category, year, title, notes, files } = pendingPublish.payload;
      setUploading(true);
      let totalBefore = 0;
      let totalAfter = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const baseTitle =
          files.length === 1
            ? title
            : title
            ? `${title} (${i + 1})`
            : file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
        const res = await uploadSubjectPaper({
          subjectId: subject.id,
          category,
          year,
          title: baseTitle,
          file,
        });
        if (!res.ok) {
          setUploading(false);
          return { ok: false, error: res.error || 'Unable to upload PDF.' };
        }
        if (res.compression) {
          totalBefore += res.compression.originalBytes;
          totalAfter += res.compression.compressedBytes;
        } else {
          totalBefore += file.size;
          totalAfter += file.size;
        }
      }

      if (files.length === 0 || (notes && stripRichText(notes))) {
        const noteTitle =
          title ||
          files.map((f) => stripPdfExtension(f.name)).join(', ') ||
          (year
            ? `${category === 'pyq' ? 'Previous Year' : 'Sample'} Paper (${year})`
            : `${category === 'pyq' ? 'Previous Year' : 'Sample'} Paper Info`);
        const noteRes = await saveExamPortion({
          subjectId: `${subject.id}__${category}`,
          title: noteTitle,
          instructions: notes || '',
        });
        if (!noteRes.ok) {
          setUploading(false);
          return { ok: false, error: noteRes.error || 'Unable to save text details.' };
        }
      }
      setUploading(false);

      if (category === 'pyq') {
        setPyqYear('');
        setPyqTitle('');
        setPyqNotes('');
        setPyqFiles([]);
      } else {
        setSampleTitle('');
        setSampleNotes('');
        setSampleFiles([]);
      }
      setShowAddPdfForm(false);
      await Promise.all([
        files.length > 0 ? loadAllPapers(true) : Promise.resolve(),
        files.length === 0 || (notes && stripRichText(notes))
          ? loadPaperNotes(category, true)
          : Promise.resolve(),
      ]);

      const resolvedAnnouncementTitle =
        title ||
        files.map((f) => stripPdfExtension(f.name)).join(', ') ||
        (category === 'pyq' ? 'Previous Year Paper' : 'Sample Practice Paper');

      const savedPct =
        totalBefore > 0 ? Math.max(0, Math.round(((totalBefore - totalAfter) / totalBefore) * 100)) : 0;
      const compInfo =
        files.length > 0 && totalBefore > 0
          ? ` (Before: ${formatFileSize(totalBefore)} -> After: ${formatFileSize(totalAfter)} | Saved: ${savedPct}%)`
          : '';

      if (announcementMessage) {
        const annRes = await createApprovedAnnouncement({
          section_name: category === 'pyq' ? 'Paper' : 'Sample Paper',
          subject_name: subject.name,
          title: resolvedAnnouncementTitle,
          target_tab: 'subjects',
          target_subject_id: subject.id,
          message: announcementMessage,
        });
        if (!annRes.ok) {
          setPaperSuccess(
            (files.length > 1
              ? `${files.length} PDFs uploaded.`
              : 'Content published successfully.') + compInfo
          );
          return {
            ok: true,
            warning:
              annRes.error ||
              'Content was published, but the announcement could not be sent.',
          };
        }
        setPaperSuccess(
          (files.length > 1
            ? `${files.length} PDFs published and announced to Students.`
            : 'Published and announced to Students.') + compInfo
        );
      } else {
        setPaperSuccess(
          (files.length > 1
            ? `${files.length} PDFs published.`
            : 'Published successfully.') + compInfo
        );
      }
      return { ok: true };
    }

    // Exam Portion / Internal Evaluation / English Appreciation
    const {
      targetSubjectKey,
      sectionLabel,
      title,
      instructions,
      file,
    } = pendingPublish.payload;
    setPortionSaving(true);
    const res = await saveExamPortion({
      subjectId: targetSubjectKey,
      title,
      instructions,
      file,
    });
    setPortionSaving(false);

    if (!res.ok) {
      return { ok: false, error: res.error || `Unable to publish ${sectionLabel}.` };
    }

    setPortionTitle('');
    setPortionInstructions('');
    setPortionFile(null);
    await loadExamPortions(targetSubjectKey, true);

    const portionCompInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';

    if (announcementMessage) {
      const annRes = await createApprovedAnnouncement({
        section_name: sectionLabel,
        subject_name: subject.name,
        title,
        target_tab: 'subjects',
        target_subject_id: subject.id,
        message: announcementMessage,
      });
      if (!annRes.ok) {
        setPortionSuccess(`${sectionLabel} published.${portionCompInfo}`);
        return {
          ok: true,
          warning:
            annRes.error ||
            `${sectionLabel} was published, but the announcement could not be sent.`,
        };
      }
      setPortionSuccess(`${sectionLabel} published and announced to Students.${portionCompInfo}`);
    } else {
      setPortionSuccess(`${sectionLabel} published.${portionCompInfo}`);
    }

    return { ok: true };
  };

  const executeSaveDraftPending = async (
    announcementMessage: string
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'Nothing selected to save.' };

    if (pendingPublish.payload.kind === 'paper') {
      const { category, year, title, notes, files } = pendingPublish.payload;
      const stagedFiles: Array<{
        title: string;
        year?: string;
        file_path: string;
        file_name: string;
        storage_bucket: string;
      }> = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const baseTitle =
          files.length === 1
            ? title || stripPdfExtension(file.name)
            : title
            ? `${title} (${i + 1})`
            : file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
        const up = await uploadDraftFile(`drafts/${category}`, file);
        if (!up.ok || !up.path || !up.bucket) {
          return { ok: false, error: up.error || 'Unable to save draft file.' };
        }
        stagedFiles.push({
          title: baseTitle,
          year,
          file_path: up.path,
          file_name: up.fileName || file.name,
          storage_bucket: up.bucket,
        });
      }

      const draftRes = await saveContentDraft({
        sectionType: category === 'pyq' ? 'paper_pyq' : 'paper_sample',
        sectionLabel:
          category === 'pyq' ? 'Previous Year Paper' : 'Sample Practice Paper',
        subjectId: subject.id,
        subjectName: subject.name,
        title: title || stagedFiles[0]?.title || 'Paper Info',
        content: notes || (year ? `Year: ${year}` : ''),
        metadata: {
          category,
          year: year || '',
          notes: notes || '',
          file_path: stagedFiles[0]?.file_path,
          file_name: stagedFiles[0]?.file_name,
          storage_bucket: stagedFiles[0]?.storage_bucket,
          files: stagedFiles,
        },
        announcementMessage,
      });

      if (!draftRes.ok) {
        return { ok: false, error: draftRes.error || 'Unable to save draft.' };
      }

      if (category === 'pyq') {
        setPyqYear('');
        setPyqTitle('');
        setPyqNotes('');
        setPyqFiles([]);
      } else {
        setSampleTitle('');
        setSampleNotes('');
        setSampleFiles([]);
      }
      setShowAddPdfForm(false);
      setPaperSuccess(
        'Saved as draft. You can review and publish it anytime from Announcements > Saved Drafts.'
      );
      return { ok: true };
    }

    const { targetSubjectKey, sectionLabel, title, instructions, file } =
      pendingPublish.payload;
    let fileMeta: { file_path?: string; file_name?: string; storage_bucket?: string } = {};
    if (file) {
      const up = await uploadDraftFile('drafts/exam-portion', file);
      if (!up.ok || !up.path || !up.bucket) {
        return { ok: false, error: up.error || 'Unable to save draft file.' };
      }
      fileMeta = {
        file_path: up.path,
        file_name: up.fileName || file.name,
        storage_bucket: up.bucket,
      };
    }

    const draftRes = await saveContentDraft({
      sectionType: 'exam_portion',
      sectionLabel,
      subjectId: targetSubjectKey,
      subjectName: subject.name,
      title,
      content: instructions,
      metadata: fileMeta,
      announcementMessage,
    });

    if (!draftRes.ok) {
      return { ok: false, error: draftRes.error || 'Unable to save draft.' };
    }

    setPortionTitle('');
    setPortionInstructions('');
    setPortionFile(null);
    setPortionSuccess(
      `${sectionLabel} saved as draft. You can publish it anytime from Announcements > Saved Drafts.`
    );
    return { ok: true };
  };

  const currentPapers = activeTab === 'pyq' ? pyqPapers : samplePapers;
  const visiblePapers = useMemo(
    () => currentPapers.slice(0, papersVisibleCount),
    [currentPapers, papersVisibleCount]
  );
  const evalFilePortions = useMemo(
    () => portions.filter((item) => Boolean(item.file_path)),
    [portions]
  );
  const visibleEvalFilePortions = useMemo(
    () => evalFilePortions.slice(0, evalVisibleCount),
    [evalFilePortions, evalVisibleCount]
  );
  const evalTextPortions = useMemo(
    () => portions.filter((item) => !item.file_path || Boolean(item.instructions)),
    [portions]
  );

  const tabGridColsClass =
    visibleTabs.length <= 1
      ? 'lg:grid-cols-1'
      : visibleTabs.length === 2
      ? 'lg:grid-cols-2'
      : visibleTabs.length === 3
      ? 'lg:grid-cols-3'
      : visibleTabs.length === 4
      ? 'lg:grid-cols-4'
      : visibleTabs.length === 5
      ? 'lg:grid-cols-5'
      : 'lg:grid-cols-6';

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto">
      {/* Header matching existing Subject Detail Page design */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => attemptProtectedAction(onBack)}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:opacity-80 cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white truncate">
            {subject.name}
          </h2>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (manageTabsOpen) {
                attemptProtectedAction(() => {
                  setManageTabsOpen(false);
                  setTabsFeedback(null);
                });
              } else {
                openManageTabsPanel();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>{manageTabsOpen ? 'Close Tabs Manager' : 'Manage Tabs'}</span>
          </button>
        )}
      </div>

      {/* Admin-Only Subject Tabs Management Panel (Add / Rename / Reorder / Delete + Explicit Save Changes) */}
      {canManage && manageTabsOpen && (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
                  Manage Tabs for {subject.name}
                </h3>
                {hasUnsavedTabChanges && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                    Unsaved Changes
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                Add, rename, reorder, or delete tabs, then click Save Changes to publish.
              </p>
            </div>
            {(draftTabsConfig.deletedBuiltInIds.length > 0 ||
              Object.keys(draftTabsConfig.labelOverrides).length > 0 ||
              draftTabsConfig.customTabs.length > 0) && (
              <button
                type="button"
                disabled={tabsSaving}
                onClick={handleResetSubjectTabs}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default Tabs</span>
              </button>
            )}
          </div>

          <form onSubmit={handleAddSubjectTab} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newSubjectTabName}
              onChange={(e) => setNewSubjectTabName(e.target.value)}
              placeholder="New tab name (e.g. Case Studies, Formula Sheet, Board Guidelines)"
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />
            <button
              type="submit"
              disabled={tabsSaving}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
              style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Tab</span>
            </button>
          </form>

          {tabsFeedback && (
            <div
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium border ${
                tabsFeedback.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {tabsFeedback.text}
            </div>
          )}

          <div className="space-y-1.5">
            {draftVisibleTabs.map((tab, idx) => {
              const isRenaming = renamingTabId === tab.id;
              const canEditContent = visibleTabs.some((vt) => vt.id === tab.id);
              return (
                <div
                  key={tab.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isRenaming ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          value={renamingTabLabel}
                          onChange={(e) => setRenamingTabLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitRenameSubjectTab();
                            } else if (e.key === 'Escape') {
                              setRenamingTabId(null);
                              setRenamingTabLabel('');
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 h-7 px-2.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#7C3AED] text-[12.5px] font-semibold text-[#0F172A] dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={tabsSaving}
                          onClick={handleCommitRenameSubjectTab}
                          aria-label="Apply tab name"
                          className="p-1.5 rounded-md bg-emerald-600 text-white cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingTabId(null);
                            setRenamingTabLabel('');
                          }}
                          aria-label="Cancel rename"
                          className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate">
                        {tab.label}
                      </span>
                    )}
                  </div>

                  {!isRenaming && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={tabsSaving || idx === 0}
                        onClick={() => handleMoveSubjectTab(tab.id, 'up')}
                        aria-label={`Move ${tab.label} up`}
                        title="Move Up"
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer disabled:opacity-35"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={tabsSaving || idx === draftVisibleTabs.length - 1}
                        onClick={() => handleMoveSubjectTab(tab.id, 'down')}
                        aria-label={`Move ${tab.label} down`}
                        title="Move Down"
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer disabled:opacity-35"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {canEditContent && (
                        <button
                          type="button"
                          onClick={() =>
                            attemptProtectedAction(() => {
                              setActiveTab(tab.id);
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                        >
                          Edit Content
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingTabId(tab.id);
                          setRenamingTabLabel(tab.label);
                          setTabsFeedback(null);
                        }}
                        aria-label={`Rename ${tab.label}`}
                        title="Rename Tab"
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={tabsSaving || draftVisibleTabs.length <= 1}
                        onClick={() => handleDeleteSubjectTab(tab.id)}
                        aria-label={`Delete ${tab.label}`}
                        title="Delete Tab"
                        className="p-1.5 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2A356B]">
            <span className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
              {hasUnsavedTabChanges
                ? 'Click Save Changes so students see your updated tabs.'
                : 'All tab changes are saved.'}
            </span>
            <div className="flex items-center gap-2">
              {hasUnsavedTabChanges && (
                <button
                  type="button"
                  disabled={tabsSaving}
                  onClick={handleDiscardTabChanges}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                >
                  Discard
                </button>
              )}
              <button
                type="button"
                disabled={tabsSaving}
                onClick={() => void handleSaveTabChanges()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60 shadow-sm"
                style={{
                  background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                }}
              >
                <Check className="w-4 h-4" />
                <span>{tabsSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs side-by-side at the top */}
      <div
        role="tablist"
        aria-label={`${subject.name} resources`}
        className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${tabGridColsClass} gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0`}
      >
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() =>
                attemptProtectedAction(() => {
                  setActiveTab(tab.id);
                  setShowAddPdfForm(false);
                  setEditingPortionId(null);
                  setPortionTitle('');
                  setPortionInstructions('');
                  setPortionFile(null);
                  setPaperError(null);
                  setPaperSuccess(null);
                  setPortionError(null);
                  setPortionSuccess(null);
                })
              }
              className={`px-2.5 py-2 rounded-lg text-[11.5px] xl:text-[12px] font-bold transition-all cursor-pointer text-center leading-tight flex items-center justify-center ${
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
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Previous Year Question Paper (KJ Somaiya / Other Colleges / Custom Sub-Tabs) */}
      {activeTab === 'pyq' ? (
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <PyqSubTabsSection
            subjectId={subject.id}
            subjectName={subject.name}
            isAdmin={canManage}
          />
        </Suspense>
      ) : activeTab === 'sample' ? (
        /* TAB 2: Sample Practice Paper */
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {paperError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
              {paperError}
            </div>
          )}
          {paperSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
              {paperSuccess}
            </div>
          )}

          {/* Super Admin "Add PDF" Button */}
          {canManage && (
            <div className="flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowAddPdfForm((prev) => !prev);
                  setEditingPaperNoteId(null);
                  setPaperError(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
                style={{
                  background:
                    'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddPdfForm ? 'Close Add Form' : 'Add PDF / Text'}</span>
              </button>
            </div>
          )}

          {/* Super Admin Multi-PDF & Optional Text Publish Form */}
          {canManage && showAddPdfForm && (
            <form
              onSubmit={handleUploadSample}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
            >
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                {editingPaperNoteId
                  ? 'Edit Details'
                  : 'Add Sample Practice Paper (Text &/or PDF)'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={sampleTitle}
                  onChange={(e) => setSampleTitle(e.target.value)}
                  placeholder={
                    sampleFiles.length > 1
                      ? 'Base title (optional)'
                      : 'Title (Optional, e.g. Unit Test, Prelim 2026)'
                  }
                  aria-label="Title"
                  className={`${
                    editingPaperNoteId ? 'sm:col-span-12' : 'sm:col-span-8'
                  } h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white`}
                />

                {!editingPaperNoteId && (
                  <label className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                    <span className="truncate">
                      {sampleFiles.length === 0
                        ? 'Choose PDF(s) (Optional)'
                        : sampleFiles.length === 1
                        ? sampleFiles[0].name
                        : `${sampleFiles.length} PDFs selected`}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const picked = e.target.files
                          ? Array.from(e.target.files)
                          : [];
                        setPaperError(null);
                        for (const f of picked) {
                          const v = await validatePdfFile(f);
                          if (!v.valid) {
                            setPaperError(v.error || 'Invalid PDF file.');
                            e.target.value = '';
                            return;
                          }
                        }
                        setSampleFiles(picked);
                      }}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <RichTextEditor
                value={sampleNotes}
                onChange={(val) => setSampleNotes(val)}
                placeholder="Write text, instructions, or paper details (Optional)..."
                minRows={2}
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                {sampleFiles.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handlePreviewLocalFile(sampleFiles[0])}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSampleFiles([])}
                      className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                    >
                      Clear PDF
                    </button>
                  </>
                )}
                {editingPaperNoteId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPaperNoteId(null);
                      setSampleTitle('');
                      setSampleNotes('');
                    }}
                    className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                  style={{
                    background:
                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploading
                      ? 'Saving...'
                      : editingPaperNoteId
                      ? 'Save Changes'
                      : 'Publish'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Side-by-Side PDF Grid + Optional Text Updates */}
          <div>
            {papersLoading && currentPapers.length === 0 && paperTextNotes.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading PDFs">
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
            ) : currentPapers.length === 0 && paperTextNotes.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                No Sample Practice Papers uploaded yet.
              </div>
            ) : (
              <div className="space-y-4">
                {paperTextNotes.length > 0 && (
                  <div className="space-y-2.5">
                    {paperTextNotes.map((noteItem) => (
                      <div
                        key={noteItem.id}
                        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                            {noteItem.display_title || stripPdfExtension(noteItem.title)}
                          </div>
                          {canManage && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPaperNoteId(noteItem.id);
                                  setShowAddPdfForm(true);
                                  setSampleTitle(noteItem.title);
                                  setSampleNotes(noteItem.instructions);
                                  setSampleFiles([]);
                                  setPaperError(null);
                                }}
                                className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                                aria-label="Edit text note"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingPaperNoteId === noteItem.id}
                                onClick={() => void handleDeletePaperNote(noteItem)}
                                className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                                aria-label="Delete text note"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        {noteItem.instructions && (
                          <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2.5 text-[12.5px] text-[#0F172A] dark:text-slate-200 leading-relaxed">
                            <RichTextDisplay value={noteItem.instructions} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {currentPapers.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visiblePapers.map((paper) => (
                      <MemoSubjectPaperCard
                        key={paper.id}
                        paper={paper}
                        canManage={canManage}
                        deleting={deletingPaperId === paper.id}
                        onView={handleViewPaper}
                        onEdit={handleOpenEditPaper}
                        onDownload={handleDownloadPaper}
                        onDelete={handleDeletePaper}
                      />
                    ))}
                  </div>
                )}

                {currentPapers.length > PDF_PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                      Showing {visiblePapers.length} of {currentPapers.length} PDFs
                    </span>
                    {papersVisibleCount < currentPapers.length && (
                      <button
                        type="button"
                        onClick={() =>
                          setPapersVisibleCount((prev) => prev + PDF_PAGE_SIZE)
                        }
                        className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        Load More PDFs ({currentPapers.length - papersVisibleCount} more)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : isTextFileSectionTab ? (
        /* TAB 4 / 5 / 6: Exam Portion / Internal Evaluation / English Appreciation */
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {portionError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
              {portionError}
            </div>
          )}
          {portionSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
              {portionSuccess}
            </div>
          )}

          {canManage && (
            <form
              onSubmit={handleSavePortion}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
            >
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                {editingPortionId
                  ? `Edit ${activeSectionLabel}`
                  : activeTab === 'portion'
                  ? 'Add Exam Portion / Omitted Portion Update'
                  : `Add ${activeSectionLabel}`}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={portionTitle}
                  onChange={(e) => setPortionTitle(e.target.value)}
                  placeholder={
                    activeTab === 'internal_eval'
                      ? 'Heading (Optional, e.g. Internal Assessment Project)'
                      : activeTab === 'appreciation'
                      ? 'Heading (Optional, e.g. Poem Appreciation)'
                      : 'Heading (Optional, e.g. 2nd Unit Test Portion)'
                  }
                  className="sm:col-span-7 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
                <label className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                  <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                  <span className="truncate">
                    {portionFile?.name || 'Upload PDF / File (Optional)'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,image/*,.doc,.docx,.txt"
                    onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                      const picked = e.target.files?.[0] || null;
                      setPortionError(null);
                      if (
                        picked &&
                        (picked.type === 'application/pdf' ||
                          picked.name.toLowerCase().endsWith('.pdf'))
                      ) {
                        const v = await validatePdfFile(picked);
                        if (!v.valid) {
                          setPortionError(v.error || 'Invalid PDF file.');
                          e.target.value = '';
                          return;
                        }
                      }
                      setPortionFile(picked);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <RichTextEditor
                value={portionInstructions}
                onChange={setPortionInstructions}
                placeholder={
                  activeTab === 'internal_eval'
                    ? 'Write Internal Evaluation details, topics, marks distribution, or guidelines...'
                    : activeTab === 'appreciation'
                    ? 'Write English Appreciation notes, poetic devices, theme, or explanation...'
                    : 'Write Exam Portion, included chapters, or omitted portion updates...'
                }
                minRows={3}
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                {portionFile &&
                  (portionFile.type === 'application/pdf' ||
                    portionFile.name.toLowerCase().endsWith('.pdf')) && (
                    <button
                      type="button"
                      onClick={() => handlePreviewLocalFile(portionFile)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview PDF</span>
                    </button>
                  )}
                {editingPortionId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPortionId(null);
                      setPortionTitle('');
                      setPortionInstructions('');
                      setPortionFile(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={portionSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                  style={{
                    background:
                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {portionSaving
                      ? 'Saving...'
                      : editingPortionId
                      ? 'Save Changes'
                      : `Publish`}
                  </span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {portionsLoading && portions.length === 0 ? (
              <div className="space-y-3" aria-label={`Loading ${activeSectionLabel}`}>
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2 animate-pulse"
                  >
                    <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-[#253066]" />
                    <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-[#253066]" />
                  </div>
                ))}
              </div>
            ) : portions.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                No {activeSectionLabel} added yet.
              </div>
            ) : (
              <>
                {evalFilePortions.length > 0 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {visibleEvalFilePortions.map((item) => (
                        <MemoPortionPdfCard
                          key={item.id}
                          item={item}
                          canManage={canManage}
                          deleting={deletingPortionId === item.id}
                          onView={handleViewPortionFile}
                          onEdit={handleOpenEditEvalItem}
                          onDownload={handleDownloadPortionFile}
                          onDelete={handleDeletePortion}
                        />
                      ))}
                    </div>

                    {evalFilePortions.length > PDF_PAGE_SIZE && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                          Showing {visibleEvalFilePortions.length} of {evalFilePortions.length} PDFs
                        </span>
                        {evalVisibleCount < evalFilePortions.length && (
                          <button
                            type="button"
                            onClick={() =>
                              setEvalVisibleCount((prev) => prev + PDF_PAGE_SIZE)
                            }
                            className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                            style={{
                              background:
                                'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                            }}
                          >
                            Load More PDFs ({evalFilePortions.length - evalVisibleCount} more)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {evalTextPortions.map((item) => (
                    <div
                      key={`${item.id}-text`}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                            <BookMarked className="w-4 h-4 text-[#7C3AED]" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                              {item.display_title || stripPdfExtension(item.title)}
                            </div>
                          </div>
                        </div>
                        {canManage && !item.file_path && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (activeTab === 'internal_eval') {
                                  handleOpenEditEvalItem(item);
                                } else {
                                  setEditingPortionId(item.id);
                                  setPortionTitle(item.title);
                                  setPortionInstructions(item.instructions);
                                  setPortionFile(null);
                                  setPortionError(null);
                                }
                              }}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                              aria-label={`Edit ${activeSectionLabel}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingPortionId === item.id}
                              onClick={() => handleDeletePortion(item)}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                              aria-label={`Delete ${activeSectionLabel}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      {item.instructions && (
                        <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2.5 text-[12.5px] text-[#0F172A] dark:text-slate-200 leading-relaxed">
                          <RichTextDisplay value={item.instructions} />
                        </div>
                      )}
                    </div>
                  ))}
              </>
            )}
          </div>
        </div>
      ) : isCustomSubjectTabId(activeTab) ? (
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <CustomTabContentView
            embedded
            tabId={`subj_${subject.id}__${activeTab}`}
            tabTitle={resolveSubjectTabLabel(subjectTabsConfig, activeTab)}
            isAdmin={canManage}
            onBack={onBack}
            onOpenPdf={(filePath, title, bucket) =>
              void handleOpenCustomTabPdf(filePath, title, bucket)
            }
          />
        </Suspense>
      ) : activeTab === 'google_classroom' ? (
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <GoogleClassroomSection
            subjectId={subject.id}
            subjectName={subject.name}
            isAdmin={canManage}
          />
        </Suspense>
      ) : (
        /* TAB 3: Online MCQ Test */
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <McqTestSection
            mode="subject"
            subjectId={subject.id}
            subjectName={subject.name}
            isAdmin={canManage}
            isSuperAdmin={_isSuperAdmin}
            onBackToDashboard={onGoToDashboard || onBack}
            onActivity={onActivity}
            onStartBoardExam={onStartBoardExam}
            onOpenExamAdmin={onOpenExamAdmin}
          />
        </Suspense>
      )}

      {/* In-App PDF Viewer Modal (95% Viewport + Fallback, Zero New Tab) */}
      {viewingPaper && (
        <Suspense fallback={null}>
          <PdfViewerModal
            title={viewingPaper.title}
            url={viewingPaper.url}
            isAdmin={canManage}
            onRetryUrl={viewingPaper.onRetryUrl}
            onClose={() => setViewingPaper(null)}
          />
        </Suspense>
      )}

      {/* Unsaved Manage Tabs Confirmation Modal */}
      {canManage && unsavedConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unsaved Tab Changes"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-4">
            <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-white">
              Unsaved Tab Changes
            </h3>
            <p className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed">
              You have unsaved changes. Do you want to Save or Discard?
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={tabsSaving}
                onClick={() => {
                  setUnsavedConfirmOpen(false);
                  pendingLeaveActionRef.current = null;
                }}
                className="px-3.5 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={tabsSaving}
                onClick={() => {
                  handleDiscardTabChanges();
                  setManageTabsOpen(false);
                  setUnsavedConfirmOpen(false);
                  const fn = pendingLeaveActionRef.current;
                  pendingLeaveActionRef.current = null;
                  if (fn) fn();
                }}
                className="px-3.5 py-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[12.5px] font-bold text-[#EF4444] cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={tabsSaving}
                onClick={() => {
                  void (async () => {
                    const ok = await handleSaveTabChanges();
                    if (ok) {
                      setUnsavedConfirmOpen(false);
                      const fn = pendingLeaveActionRef.current;
                      pendingLeaveActionRef.current = null;
                      if (fn) fn();
                    } else {
                      setUnsavedConfirmOpen(false);
                      pendingLeaveActionRef.current = null;
                    }
                  })();
                }}
                className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                }}
              >
                {tabsSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Universal Pre-Publish Confirmation & Draft Modal */}
      {pendingPublish && (
        <Suspense fallback={null}>
          <UniversalPublishModal
            open={Boolean(pendingPublish)}
            preview={pendingPublish?.preview || null}
            defaultAnnouncementMessage={pendingPublish?.defaultAnnouncementMessage || ''}
            onPublishWithAnnouncement={(msg) => executePublishPending(msg)}
            onPublishWithoutAnnouncement={() => executePublishPending(null)}
            onSaveAsDraft={(msg) => executeSaveDraftPending(msg)}
            onClose={() => setPendingPublish(null)}
          />
        </Suspense>
      )}

      {/* Admin Edit Paper Title / PDF Modal (PYQ & Sample Practice Paper) */}
      {canManage && editingPaper && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit PDF Paper"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSavePaperEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                Edit Paper Title / PDF
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingPaper(null);
                  setEditPaperFile(null);
                }}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Paper Title (Exam Name & Marks)
              </label>
              <input
                type="text"
                value={editPaperTitle}
                onChange={(e) => setEditPaperTitle(e.target.value)}
                placeholder="e.g. Unit Test, Prelim 2026, 50 Marks Paper"
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Replace PDF File (Optional)
              </label>
              <label className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editPaperFile ? editPaperFile.name : 'Keep existing PDF or choose new PDF'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setEditPaperFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingPaper(null);
                  setEditPaperFile(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPaperEdit}
                className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                {savingPaperEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Edit Internal Evaluation Title / File Modal */}
      {canManage && editingEvalItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${activeSectionLabel}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveEvalEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                Edit {activeSectionLabel}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingEvalItem(null);
                  setEditEvalFile(null);
                }}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Title (Exam Name & Marks)
              </label>
              <input
                type="text"
                value={editEvalTitle}
                onChange={(e) => setEditEvalTitle(e.target.value)}
                placeholder="e.g. Internal Project, 20 Marks Evaluation"
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Replace PDF / File (Optional)
              </label>
              <label className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editEvalFile ? editEvalFile.name : 'Keep existing file or choose new file'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,image/*,.doc,.docx,.txt"
                  onChange={(e) => setEditEvalFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Notes (Optional)
              </label>
              <RichTextEditor
                value={editEvalNotes}
                onChange={setEditEvalNotes}
                placeholder="Optional guidelines..."
                minRows={2}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingEvalItem(null);
                  setEditEvalFile(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEvalEdit}
                className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                {savingEvalEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
