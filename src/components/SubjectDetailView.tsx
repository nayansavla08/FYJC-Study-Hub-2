import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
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
  EyeOff,
  ExternalLink,
  GripHorizontal,
} from 'lucide-react';
import { type SubjectItem } from '../constants/studyData';
import type { ExamAttemptResult, ExamPaper } from '../types/exam';
import { lazyWithRetry } from '../lib/lazyWithRetry';
const McqTestSection = lazyWithRetry(() => import('./McqTestSection'));
const PdfViewerModal = lazyWithRetry(() => import('./PdfViewerModal'));
import PdfCard from './PdfCard';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import { EditableButtonControl } from './EditableButtonLabel';
const CustomTabContentView = lazyWithRetry(() => import('./CustomTabContentView'));
const GoogleClassroomSection = lazyWithRetry(() => import('./GoogleClassroomSection'));
const PyqSubTabsSection = lazyWithRetry(() => import('./PyqSubTabsSection'));
const SubjectAudioMessageSection = lazyWithRetry(
  () => import('./SubjectAudioMessageSection')
);
const YoutubeChannelSection = lazyWithRetry(
  () => import('./YoutubeChannelSection')
);
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import {
  type SubjectDetailTabId,
  type SubjectTabsConfig,
  type SubjectTabsConfigStore,
  getInstantSubjectTabsStore,
  getDefaultSubjectTabsConfig,
  getSubjectTabsConfigForContext,
  fetchSubjectTabsConfigStore,
  saveSubjectTabsForSubject,
  subscribeSubjectTabsConfig,
  getVisibleSubjectTabs,
  isSubjectTabVisible,
  createCustomSubjectTabId,
  isBuiltInSubjectTabId,
  isCustomSubjectTabId,
  isMcqSubjectTab,
  findMcqTabIdForSubject,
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
import {
  applySavedOrder,
  fetchPdfOrder,
  getInstantPdfOrder,
  reorderKeysByIndex,
  reorderKeysByStep,
  savePdfOrder,
  sortSamplePapersDefault,
  subscribePdfOrder,
} from '../lib/pdfOrder';
import { sanitizeStudentExternalUrl, validateExternalUrlInput } from '../lib/urlUtils';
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

interface MemoPaperCardProps {
  paper: SubjectPaper;
  subjectName: string;
  canManage: boolean;
  deleting: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onView: (paper: SubjectPaper) => void;
  onEdit: (paper: SubjectPaper) => void;
  onDownload: (paper: SubjectPaper) => void;
  onDelete: (paper: SubjectPaper) => void;
  onMoveLeft: (id: string) => void;
  onMoveRight: (id: string) => void;
  onDragStartItem: (id: string) => void;
  onDragOverItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragLeaveItem: (id: string) => void;
  onDropOnItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragEndItem: () => void;
}

const MemoSubjectPaperCard = memo(function MemoSubjectPaperCard({
  paper,
  subjectName,
  canManage,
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

  const handleLeft = useCallback(() => {
    onMoveLeft(paper.id);
  }, [onMoveLeft, paper.id]);

  const handleRight = useCallback(() => {
    onMoveRight(paper.id);
  }, [onMoveRight, paper.id]);

  return (
    <PdfCard
      title={cardTitle}
      fileName={paper.fileName}
      cacheKey={`${paper.id}:${paper.path || paper.fileName || ''}`}
      buttonIdPrefix={`subject_paper_${paper.id}`}
      sectionName={subjectName}
      pdfId={paper.id}
      resolveUrl={handleResolveUrl}
      isAdmin={canManage}
      onView={handleView}
      onEdit={canManage ? handleEdit : undefined}
      onDownload={canManage ? handleDownload : undefined}
      onDelete={canManage ? handleDelete : undefined}
      deleting={deleting}
      showReorderControls={canManage}
      canMoveLeft={canMoveLeft}
      canMoveRight={canMoveRight}
      onMoveLeft={canManage ? handleLeft : undefined}
      onMoveRight={canManage ? handleRight : undefined}
      draggable={canManage}
      onDragStart={canManage ? () => onDragStartItem(paper.id) : undefined}
      onDragOver={canManage ? (e) => onDragOverItem(e, paper.id) : undefined}
      onDragLeave={canManage ? () => onDragLeaveItem(paper.id) : undefined}
      onDrop={canManage ? (e) => onDropOnItem(e, paper.id) : undefined}
      onDragEnd={canManage ? onDragEndItem : undefined}
      isDragging={isDragging}
      isDropTarget={isDropTarget}
    />
  );
});

interface MemoPortionPdfCardProps {
  item: ExamPortionItem;
  subjectName: string;
  canManage: boolean;
  deleting: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onView: (item: ExamPortionItem) => void;
  onEdit: (item: ExamPortionItem) => void;
  onDownload: (item: ExamPortionItem) => void;
  onDelete: (item: ExamPortionItem) => void;
  onMoveLeft: (id: string) => void;
  onMoveRight: (id: string) => void;
  onDragStartItem: (id: string) => void;
  onDragOverItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragLeaveItem: (id: string) => void;
  onDropOnItem: (e: DragEvent<HTMLElement>, id: string) => void;
  onDragEndItem: () => void;
}

const MemoPortionPdfCard = memo(function MemoPortionPdfCard({
  item,
  subjectName,
  canManage,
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

  const handleLeft = useCallback(() => {
    onMoveLeft(item.id);
  }, [onMoveLeft, item.id]);

  const handleRight = useCallback(() => {
    onMoveRight(item.id);
  }, [onMoveRight, item.id]);

  return (
    <PdfCard
      title={cardTitle}
      fileName={item.file_name}
      externalUrl={item.linkUrl}
      cacheKey={`${item.id}:${item.file_path || ''}`}
      buttonIdPrefix={`portion_pdf_${item.id}`}
      sectionName={subjectName}
      pdfId={item.id}
      resolveUrl={handleResolveUrl}
      isAdmin={canManage}
      onView={handleView}
      onEdit={canManage ? handleEdit : undefined}
      onDownload={canManage ? handleDownload : undefined}
      onDelete={canManage ? handleDelete : undefined}
      deleting={deleting}
      showReorderControls={canManage}
      canMoveLeft={canMoveLeft}
      canMoveRight={canMoveRight}
      onMoveLeft={canManage ? handleLeft : undefined}
      onMoveRight={canManage ? handleRight : undefined}
      draggable={canManage}
      onDragStart={canManage ? () => onDragStartItem(item.id) : undefined}
      onDragOver={canManage ? (e) => onDragOverItem(e, item.id) : undefined}
      onDragLeave={canManage ? () => onDragLeaveItem(item.id) : undefined}
      onDrop={canManage ? (e) => onDropOnItem(e, item.id) : undefined}
      onDragEnd={canManage ? onDragEndItem : undefined}
      isDragging={isDragging}
      isDropTarget={isDropTarget}
    />
  );
});

interface SubjectDetailViewProps {
  subject: SubjectItem;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  adminIdentifier?: string;
  studentId?: string;
  studentName?: string;
  initialTabRequest?: { kind: 'mcq'; nonce: number } | null;
  onBack: () => void;
  onGoToDashboard?: () => void;
  onActivity?: () => void;
  onStartBoardExam?: (paper: ExamPaper) => void;
  onViewBoardExamResult?: (paper: ExamPaper, result: ExamAttemptResult) => void;
  onOpenExamAdmin?: () => void;
  onGuidedTestModeChange?: (active: boolean) => void;
}

export default function SubjectDetailView({
  subject,
  isAdmin,
  isSuperAdmin: _isSuperAdmin,
  adminIdentifier,
  studentId,
  studentName,
  initialTabRequest,
  onBack,
  onGoToDashboard,
  onActivity,
  onStartBoardExam,
  onViewBoardExamResult,
  onOpenExamAdmin,
  onGuidedTestModeChange,
}: SubjectDetailViewProps) {
  const canManage = isAdmin;
  const isPhysicalEducation = subject.id.toLowerCase() === 'physical-education';
  const [tabsStore, setTabsStore] = useState<SubjectTabsConfigStore>(() =>
    getInstantSubjectTabsStore()
  );
  const [tabsLoading, setTabsLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<SubjectDetailTabId>(() => {
    const initialCfg = getSubjectTabsConfigForContext(
      getInstantSubjectTabsStore(),
      subject.id,
      adminIdentifier
    );
    const initialVisible = getVisibleSubjectTabs(subject.id, initialCfg, {
      includeHidden: canManage,
    });
    return initialVisible[0]?.id ?? 'pyq';
  });
  const userSelectedTabForSubjectRef = useRef<string | null>(null);
  const prevSubjectIdRef = useRef<string>(subject.id);
  const [guidedTestActive, setGuidedTestActive] = useState(false);

  const handleGuidedTestModeChange = useCallback(
    (active: boolean) => {
      setGuidedTestActive(active);
      onGuidedTestModeChange?.(active);
    },
    [onGuidedTestModeChange]
  );

  useEffect(() => {
    setGuidedTestActive(false);
    onGuidedTestModeChange?.(false);
  }, [subject.id, onGuidedTestModeChange]);

  useEffect(() => {
    return () => {
      onGuidedTestModeChange?.(false);
    };
  }, [onGuidedTestModeChange]);

  // Admin-managed tabs per admin + subject (Instant cache hydration + background DB sync)
  const [manageTabsOpen, setManageTabsOpen] = useState(false);
  const [draftTabsConfig, setDraftTabsConfig] = useState<SubjectTabsConfig>(() =>
    getDefaultSubjectTabsConfig(subject.id)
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

  // Super Admin PDF, Info Text & Optional Link upload form state
  const [showAddPdfForm, setShowAddPdfForm] = useState(false);
  const [pyqYear, setPyqYear] = useState('');
  const [pyqTitle, setPyqTitle] = useState('');
  const [pyqNotes, setPyqNotes] = useState('');
  const [pyqFiles, setPyqFiles] = useState<File[]>([]);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleNotes, setSampleNotes] = useState('');
  const [sampleLink, setSampleLink] = useState('');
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

  // Exam Portion / Internal Evaluation / Appreciation state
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
  const [portionLink, setPortionLink] = useState('');
  const [portionFile, setPortionFile] = useState<File | null>(null);
  const [portionSaving, setPortionSaving] = useState(false);
  const [deletingPortionId, setDeletingPortionId] = useState<string | null>(null);
  const [editingEvalItem, setEditingEvalItem] = useState<ExamPortionItem | null>(null);
  const [editEvalTitle, setEditEvalTitle] = useState('');
  const [editEvalNotes, setEditEvalNotes] = useState('');
  const [editEvalLink, setEditEvalLink] = useState('');
  const [editEvalFile, setEditEvalFile] = useState<File | null>(null);
  const [savingEvalEdit, setSavingEvalEdit] = useState(false);

  // Admin PDF order state per tab (Sample Paper & Exam Portion / Eval / Appreciation)
  const [savedPdfOrder, setSavedPdfOrder] = useState<string[]>([]);
  const [orderResolvedScope, setOrderResolvedScope] = useState<string | null>(null);
  const [draftPdfOrder, setDraftPdfOrder] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggingPdfId, setDraggingPdfId] = useState<string | null>(null);
  const [dragOverPdfId, setDragOverPdfId] = useState<string | null>(null);

  // In-app delete confirmation target
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<
    | { kind: 'paperNote'; item: ExamPortionItem }
    | { kind: 'paper'; item: SubjectPaper }
    | { kind: 'portion'; item: ExamPortionItem }
    | { kind: 'subjectTab'; tabId: SubjectDetailTabId; label: string }
    | null
  >(null);

  // PDF viewer modal state
  const [viewingPaper, setViewingPaper] = useState<{
    title: string;
    url: string;
    fileName?: string | null;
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
          linkUrl?: string;
          files: File[];
        }
      | {
          kind: 'portion';
          sectionTab: 'portion' | 'internal_eval' | 'appreciation';
          targetSubjectKey: string;
          sectionLabel: string;
          title: string;
          instructions: string;
          linkUrl?: string;
          file: File | null;
        };
  } | null>(null);

  const subjectTabsConfig = useMemo<SubjectTabsConfig>(
    () => getSubjectTabsConfigForContext(tabsStore, subject.id, adminIdentifier),
    [tabsStore, subject.id, adminIdentifier]
  );

  const visibleTabs = useMemo(
    () =>
      getVisibleSubjectTabs(subject.id, subjectTabsConfig, {
        includeHidden: canManage,
      }),
    [subject.id, subjectTabsConfig, canManage]
  );

  const draftVisibleTabs = useMemo(
    () =>
      getVisibleSubjectTabs(subject.id, draftTabsConfig, {
        includeHidden: true,
      }),
    [subject.id, draftTabsConfig]
  );

  const hasUnsavedTabChanges = useMemo(() => {
    if (!manageTabsOpen) return false;
    const stripMeta = (cfg: SubjectTabsConfig) => ({
      order: cfg.order,
      deletedBuiltInIds: cfg.deletedBuiltInIds,
      hiddenTabIds: cfg.hiddenTabIds ?? [],
      labelOverrides: cfg.labelOverrides,
      customTabs: cfg.customTabs.map((t) => ({
        id: t.id,
        label: t.label,
        is_visible: t.is_visible !== false,
      })),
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

  const orderScopeKey =
    activeTab === 'sample'
      ? `sample::${subject.id}`
      : isTextFileSectionTab
      ? `portion::${activeSectionSubjectKey}`
      : '';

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
      const sampleOrderKey = `sample::${subject.id}`;
      const [pyqRes, sampleRes, prefetchedSampleOrder] = await Promise.all([
        fetchSubjectPapers(subject.id, 'pyq'),
        fetchSubjectPapers(subject.id, 'sample'),
        fetchPdfOrder(sampleOrderKey),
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
      if (orderScopeKey === sampleOrderKey) {
        setSavedPdfOrder(prefetchedSampleOrder);
        setOrderResolvedScope(sampleOrderKey);
      }
      setPapersLoading(false);
    },
    [subject.id, orderScopeKey]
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

  // Instant cache hydration + background sync of tab config from Supabase
  useEffect(() => {
    let active = true;
    const instant = getInstantSubjectTabsStore();
    setTabsStore(instant);
    setTabsLoading(false);

    const syncTabs = async () => {
      const res = await fetchSubjectTabsConfigStore();
      if (!active) return;
      setTabsStore(res.store);
      setTabsLoading(false);
    };
    void syncTabs();
    const unsubscribe = subscribeSubjectTabsConfig(() => {
      void syncTabs();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [subject.id]);

  // Keep draftTabsConfig in sync when Manage Tabs drawer is closed
  useEffect(() => {
    if (!manageTabsOpen) {
      setDraftTabsConfig(subjectTabsConfig);
    }
  }, [manageTabsOpen, subjectTabsConfig]);

  // Always open the FIRST visible tab by default on subject open/switch; preserve manual tab selection afterward
  useEffect(() => {
    const subjectChanged = prevSubjectIdRef.current !== subject.id;
    if (subjectChanged) {
      prevSubjectIdRef.current = subject.id;
      userSelectedTabForSubjectRef.current = null;
    }

    if (tabsLoading || visibleTabs.length === 0) return;

    const firstVisibleId = visibleTabs[0].id;
    const hasExplicitUserSelection = userSelectedTabForSubjectRef.current === subject.id;
    const activeStillVisible = visibleTabs.some((t) => t.id === activeTab);

    if (subjectChanged || !hasExplicitUserSelection || !activeStillVisible) {
      if (activeTab !== firstVisibleId) {
        setActiveTab(firstVisibleId);
      }
    }
  }, [subject.id, tabsLoading, visibleTabs, activeTab]);

  // Honor announcement/deep-link navigation to MCQ Test tab (built-in or custom "MCQ Test")
  const handledTabNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (tabsLoading || !initialTabRequest || initialTabRequest.kind !== 'mcq') return;
    if (handledTabNonceRef.current === initialTabRequest.nonce) return;
    const mcqTabId = findMcqTabIdForSubject(subject.id, subjectTabsConfig);
    if (mcqTabId) {
      handledTabNonceRef.current = initialTabRequest.nonce;
      userSelectedTabForSubjectRef.current = subject.id;
      setActiveTab(mcqTabId);
    }
  }, [tabsLoading, initialTabRequest, subject.id, subjectTabsConfig]);

  useEffect(() => {
    setShowAddPdfForm(false);
    setEditingPaperNoteId(null);
    setPyqNotes('');
    setSampleNotes('');
    setSampleLink('');
    setEditingPortionId(null);
    setPortionTitle('');
    setPortionInstructions('');
    setPortionLink('');
    setPortionFile(null);
    setPaperError(null);
    setPaperSuccess(null);
    setPortionError(null);
    setPortionSuccess(null);
    setPapersVisibleCount(PDF_PAGE_SIZE);
    setEvalVisibleCount(PDF_PAGE_SIZE);
    setConfirmDeleteTarget(null);
  }, [subject.id, activeTab]);

  useEffect(() => {
    let active = true;
    const instantOrder = orderScopeKey ? getInstantPdfOrder(orderScopeKey) : [];
    setSavedPdfOrder(instantOrder);
    setOrderResolvedScope(
      orderScopeKey && instantOrder.length > 0 ? orderScopeKey : null
    );
    setDraftPdfOrder(null);
    setDraggingPdfId(null);
    setDragOverPdfId(null);
    if (!orderScopeKey) return;

    const loadOrder = async () => {
      const order = await fetchPdfOrder(orderScopeKey);
      if (!active) return;
      setSavedPdfOrder(order);
      setOrderResolvedScope(orderScopeKey);
    };
    void loadOrder();
    const unsub = subscribePdfOrder(orderScopeKey, () => {
      void loadOrder();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [orderScopeKey]);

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

  // Fetch Papers once per subject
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

    const linkCheck = validateExternalUrlInput(sampleLink);
    if (!linkCheck.valid) {
      setPaperError(linkCheck.error || 'Please enter a valid http:// or https:// URL.');
      return;
    }

    const hasTitle = Boolean(sampleTitle.trim());
    const hasNotes = Boolean(stripRichText(sampleNotes));
    const hasLink = Boolean(linkCheck.url);
    const hasFiles = sampleFiles.length > 0;

    if (!hasFiles && !hasTitle && !hasNotes && !hasLink && !editingPaperNoteId) {
      setPaperError('Please add Title, Info Text, Link, or a PDF file.');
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
        linkUrl: linkCheck.url,
      });
      setUploading(false);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to update details.');
        return;
      }
      setEditingPaperNoteId(null);
      setSampleTitle('');
      setSampleNotes('');
      setSampleLink('');
      setSampleFiles([]);
      setShowAddPdfForm(false);
      setPaperSuccess('Saved Successfully');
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
        textPreview: hasNotes ? sampleNotes.trim() : linkCheck.url || undefined,
      },
      defaultAnnouncementMessage: `New Sample Practice Paper update added in ${subject.name}: ${displayTitle}`,
      payload: {
        kind: 'paper',
        category: 'sample',
        title: sampleTitle.trim() || (hasFiles ? '' : displayTitle),
        notes: sampleNotes.trim() || undefined,
        linkUrl: linkCheck.url || undefined,
        files: sampleFiles,
      },
    });
  };

  const handleRequestDeletePaperNote = useCallback(
    (item: ExamPortionItem) => {
      if (!canManage) return;
      setConfirmDeleteTarget({ kind: 'paperNote', item });
    },
    [canManage]
  );

  const handlePreviewLocalFile = useCallback((file: File | null) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setViewingPaper({
      title: stripPdfExtension(file.name) || file.name,
      url: objectUrl,
      fileName: file.name,
    });
  }, []);

  const handleViewPaper = useCallback((paper: SubjectPaper) => {
    setPaperError(null);
    let attempt = 0;
    setViewingPaper({
      title: paper.year ? `${paper.title} (${paper.year})` : paper.title,
      url: '',
      fileName: paper.fileName || paper.path,
      onRetryUrl: async () => {
        attempt += 1;
        const res = await getPaperViewUrl(
          paper,
          attempt > 1 ? { bypassCache: true, preferBlob: true } : undefined
        );
        return sanitizePdfViewUrl(res.url);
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

  const handleRequestDeletePaper = useCallback(
    (paper: SubjectPaper) => {
      if (!canManage) return;
      setConfirmDeleteTarget({ kind: 'paper', item: paper });
    },
    [canManage]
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
    setPaperSuccess(`Saved Successfully${compInfo}`);
    await loadAllPapers(true);
  };

  const handleOpenEditEvalItem = useCallback(
    (item: ExamPortionItem) => {
      if (!canManage) return;
      setEditingEvalItem(item);
      setEditEvalTitle(item.display_title || stripPdfExtension(item.title));
      setEditEvalNotes(item.instructions || '');
      setEditEvalLink(item.linkUrl || '');
      setEditEvalFile(null);
      setPortionError(null);
    },
    [canManage]
  );

  const handleSaveEvalEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingEvalItem) return;

    const linkCheck = validateExternalUrlInput(editEvalLink);
    if (!linkCheck.valid) {
      setPortionError(linkCheck.error || 'Please enter a valid http:// or https:// URL.');
      return;
    }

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
      linkUrl: linkCheck.url,
      file: editEvalFile,
    });
    setSavingEvalEdit(false);
    if (!res.ok) {
      setPortionError(res.error || `Unable to update ${activeSectionLabel}.`);
      return;
    }
    setEditingEvalItem(null);
    setEditEvalTitle('');
    setEditEvalNotes('');
    setEditEvalLink('');
    setEditEvalFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setPortionSuccess(`Saved Successfully${compInfo}`);
    await loadExamPortions(activeSectionSubjectKey, true);
  };

  const handleSavePortion = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setPortionError(null);
    setPortionSuccess(null);

    const linkCheck = validateExternalUrlInput(portionLink);
    if (!linkCheck.valid) {
      setPortionError(linkCheck.error || 'Please enter a valid http:// or https:// URL.');
      return;
    }

    const sectionLabel = activeSectionLabel;
    const targetSubjectKey = activeSectionSubjectKey;
    const sectionTab: 'portion' | 'internal_eval' | 'appreciation' =
      activeTab === 'internal_eval' || activeTab === 'appreciation'
        ? activeTab
        : 'portion';

    const hasTitle = Boolean(portionTitle.trim());
    const hasInstructions = Boolean(stripRichText(portionInstructions));
    const hasLink = Boolean(linkCheck.url);

    if (!hasTitle && !hasInstructions && !hasLink && !portionFile && !editingPortionId) {
      setPortionError(`Please add Title, Info Text, Link, or attach a PDF/file.`);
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
        linkUrl: linkCheck.url,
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
      setPortionLink('');
      setPortionFile(null);
      const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
      setPortionSuccess(`Saved Successfully${compInfo}`);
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
        textPreview: portionInstructions.trim() || linkCheck.url || undefined,
      },
      defaultAnnouncementMessage: `${sectionLabel} updated in ${subject.name}: ${resolvedTitle}`,
      payload: {
        kind: 'portion',
        sectionTab,
        targetSubjectKey,
        sectionLabel,
        title: resolvedTitle,
        instructions: portionInstructions.trim(),
        linkUrl: linkCheck.url || undefined,
        file: portionFile,
      },
    });
  };

  const handleRequestDeletePortion = useCallback(
    (item: ExamPortionItem) => {
      if (!canManage) return;
      setConfirmDeleteTarget({ kind: 'portion', item });
    },
    [canManage]
  );

  const handleViewPortionFile = useCallback(
    (item: ExamPortionItem) => {
      if (!item.file_path) return;
      const targetPath = item.file_path;
      setPortionError(null);
      let attempt = 0;
      setViewingPaper({
        title: canManage
          ? item.file_name || item.display_title || stripPdfExtension(item.title)
          : item.display_title || stripPdfExtension(item.title),
        url: '',
        fileName: item.file_name || targetPath,
        onRetryUrl: async () => {
          attempt += 1;
          const res = await getHubFileViewUrl(
            targetPath,
            item.storage_bucket,
            attempt > 1 ? { bypassCache: true, preferBlob: true } : undefined
          );
          return sanitizePdfViewUrl(res.url);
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
    (filePath: string, title: string, storageBucket?: string) => {
      let attempt = 0;
      setViewingPaper({
        title: canManage ? title : stripPdfExtension(title) || 'Document',
        url: '',
        fileName: filePath,
        onRetryUrl: async () => {
          attempt += 1;
          const res = await getHubFileViewUrl(
            filePath,
            storageBucket,
            attempt > 1 ? { bypassCache: true, preferBlob: true } : undefined
          );
          return sanitizePdfViewUrl(res.url);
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

  const handleToggleHideSubjectTab = async (tabId: SubjectDetailTabId, label: string) => {
    if (!canManage || tabsSaving) return;
    const currentlyVisible = isSubjectTabVisible(draftTabsConfig, tabId);
    const nextVisible = !currentlyVisible;
    const existingHidden = new Set(draftTabsConfig.hiddenTabIds ?? []);
    if (nextVisible) {
      existingHidden.delete(tabId);
    } else {
      existingHidden.add(tabId);
    }

    const nextDraft: SubjectTabsConfig = {
      ...draftTabsConfig,
      hiddenTabIds: Array.from(existingHidden),
      customTabs: draftTabsConfig.customTabs.map((t) =>
        t.id === tabId ? { ...t, is_visible: nextVisible } : t
      ),
    };

    setDraftTabsConfig(nextDraft);
    setTabsFeedback(null);

    if (renamingTabId) {
      setTabsFeedback({
        type: 'success',
        text: nextVisible
          ? `"${label}" marked visible. Finish renaming and click Save Changes.`
          : `"${label}" marked hidden. Finish renaming and click Save Changes.`,
      });
      return;
    }

    const validationError = validateSubjectTabsDraft(subject.id, nextDraft);
    if (validationError) {
      setTabsFeedback({ type: 'error', text: validationError });
      return;
    }

    setTabsSaving(true);
    const res = await saveSubjectTabsForSubject(
      subject.id,
      nextDraft,
      adminIdentifier
    );
    setTabsSaving(false);
    setTabsStore(res.store);

    if (!res.ok) {
      setTabsFeedback({
        type: 'error',
        text: res.error || 'Unable to update tab visibility.',
      });
      return;
    }

    const savedCfg = getSubjectTabsConfigForContext(
      res.store,
      subject.id,
      adminIdentifier
    );
    setDraftTabsConfig(savedCfg);
    setTabsFeedback({
      type: 'success',
      text: nextVisible
        ? `"${label}" is now visible to Students with all data restored.`
        : `"${label}" is now hidden from Students. All data is safely preserved.`,
    });
  };

  const handleQuickToggleAudioTabVisibility = async (nextVisible: boolean) => {
    if (!canManage || tabsSaving) return;
    const existingHidden = new Set(subjectTabsConfig.hiddenTabIds ?? []);
    if (nextVisible) {
      existingHidden.delete('audio_message');
    } else {
      existingHidden.add('audio_message');
    }
    const nextCfg: SubjectTabsConfig = {
      ...subjectTabsConfig,
      hiddenTabIds: Array.from(existingHidden),
    };
    setTabsSaving(true);
    const res = await saveSubjectTabsForSubject(
      subject.id,
      nextCfg,
      adminIdentifier
    );
    setTabsSaving(false);
    setTabsStore(res.store);
    if (res.ok) {
      const savedCfg = getSubjectTabsConfigForContext(
        res.store,
        subject.id,
        adminIdentifier
      );
      setDraftTabsConfig(savedCfg);
    }
  };

  const handleQuickToggleYoutubeTabVisibility = async (nextVisible: boolean) => {
    if (!canManage || tabsSaving) return;
    const existingHidden = new Set(subjectTabsConfig.hiddenTabIds ?? []);
    if (nextVisible) {
      existingHidden.delete('youtube_channel');
    } else {
      existingHidden.add('youtube_channel');
    }
    const nextCfg: SubjectTabsConfig = {
      ...subjectTabsConfig,
      hiddenTabIds: Array.from(existingHidden),
    };
    setTabsSaving(true);
    const res = await saveSubjectTabsForSubject(
      subject.id,
      nextCfg,
      adminIdentifier
    );
    setTabsSaving(false);
    setTabsStore(res.store);
    if (res.ok) {
      const savedCfg = getSubjectTabsConfigForContext(
        res.store,
        subject.id,
        adminIdentifier
      );
      setDraftTabsConfig(savedCfg);
    }
  };

  const performDeleteSubjectTab = (tabId: SubjectDetailTabId) => {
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

  const handleDeleteSubjectTab = (tabId: SubjectDetailTabId, label: string) => {
    if (!canManage) return;
    if (draftVisibleTabs.length <= 1) {
      setTabsFeedback({
        type: 'error',
        text: 'At least one tab must remain in a subject.',
      });
      return;
    }
    setConfirmDeleteTarget({ kind: 'subjectTab', tabId, label });
  };

  const handleConfirmDelete = async () => {
    if (!canManage || !confirmDeleteTarget) return;

    if (confirmDeleteTarget.kind === 'subjectTab') {
      performDeleteSubjectTab(confirmDeleteTarget.tabId);
      setConfirmDeleteTarget(null);
      return;
    }

    if (confirmDeleteTarget.kind === 'paperNote') {
      const item = confirmDeleteTarget.item;
      setDeletingPaperNoteId(item.id);
      setPaperError(null);
      setPaperSuccess(null);
      const res = await deleteExamPortion(item);
      setDeletingPaperNoteId(null);
      setConfirmDeleteTarget(null);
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
        setSampleLink('');
      }
      setPaperSuccess('Item deleted.');
      await loadPaperNotes(activeTab === 'sample' ? 'sample' : 'pyq', true);
      return;
    }

    if (confirmDeleteTarget.kind === 'paper') {
      const paper = confirmDeleteTarget.item;
      setPaperError(null);
      setPaperSuccess(null);
      setDeletingPaperId(paper.id);
      const res = await deleteSubjectPaper(paper);
      setDeletingPaperId(null);
      setConfirmDeleteTarget(null);
      if (!res.ok) {
        setPaperError(res.error || 'Unable to delete PDF.');
        return;
      }
      setPaperSuccess('PDF deleted.');
      await loadAllPapers(true);
      return;
    }

    const item = confirmDeleteTarget.item;
    setPortionError(null);
    setPortionSuccess(null);
    setDeletingPortionId(item.id);
    const res = await deleteExamPortion(item);
    setDeletingPortionId(null);
    setConfirmDeleteTarget(null);
    if (!res.ok) {
      setPortionError(res.error || `Unable to delete ${activeSectionLabel}.`);
      return;
    }
    if (editingPortionId === item.id) {
      setEditingPortionId(null);
      setPortionTitle('');
      setPortionInstructions('');
      setPortionLink('');
      setPortionFile(null);
    }
    setPortionSuccess(`${activeSectionLabel} deleted.`);
    await loadExamPortions(activeSectionSubjectKey, true);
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

    setTabsFeedback({ type: 'success', text: 'Saved Successfully' });
    return true;
  };

  const executePublishPending = async (
    announcementMessage: string | null
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'Nothing selected to publish.' };

    if (pendingPublish.payload.kind === 'paper') {
      const { category, year, title, notes, linkUrl, files } = pendingPublish.payload;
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

      if (files.length === 0 || (notes && stripRichText(notes)) || Boolean(linkUrl)) {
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
          linkUrl,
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
        setSampleLink('');
        setSampleFiles([]);
      }
      setShowAddPdfForm(false);
      await Promise.all([
        files.length > 0 ? loadAllPapers(true) : Promise.resolve(),
        files.length === 0 || (notes && stripRichText(notes)) || Boolean(linkUrl)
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
          setPaperSuccess(`Saved Successfully${compInfo}`);
          return {
            ok: true,
            warning:
              annRes.error ||
              'Content was published, but the announcement could not be sent.',
          };
        }
        setPaperSuccess(`Saved Successfully${compInfo}`);
      } else {
        setPaperSuccess(`Saved Successfully${compInfo}`);
      }
      return { ok: true };
    }

    // Exam Portion / Internal Evaluation / English Appreciation
    const {
      targetSubjectKey,
      sectionLabel,
      title,
      instructions,
      linkUrl,
      file,
    } = pendingPublish.payload;
    setPortionSaving(true);
    const res = await saveExamPortion({
      subjectId: targetSubjectKey,
      title,
      instructions,
      linkUrl,
      file,
    });
    setPortionSaving(false);

    if (!res.ok) {
      return { ok: false, error: res.error || `Unable to publish ${sectionLabel}.` };
    }

    setPortionTitle('');
    setPortionInstructions('');
    setPortionLink('');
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
        setPortionSuccess(`Saved Successfully${portionCompInfo}`);
        return {
          ok: true,
          warning:
            annRes.error ||
            `${sectionLabel} was published, but the announcement could not be sent.`,
        };
      }
      setPortionSuccess(`Saved Successfully${portionCompInfo}`);
    } else {
      setPortionSuccess(`Saved Successfully${portionCompInfo}`);
    }

    return { ok: true };
  };

  const executeSaveDraftPending = async (
    announcementMessage: string
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'Nothing selected to save.' };

    if (pendingPublish.payload.kind === 'paper') {
      const { category, year, title, notes, linkUrl, files } = pendingPublish.payload;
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
        content: notes || linkUrl || (year ? `Year: ${year}` : ''),
        metadata: {
          category,
          year: year || '',
          notes: notes || '',
          linkUrl: linkUrl || '',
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
        setSampleLink('');
        setSampleFiles([]);
      }
      setShowAddPdfForm(false);
      setPaperSuccess(
        'Saved as draft. You can review and publish it anytime from Announcements > Saved Drafts.'
      );
      return { ok: true };
    }

    const { targetSubjectKey, sectionLabel, title, instructions, linkUrl, file } =
      pendingPublish.payload;
    let fileMeta: { file_path?: string; file_name?: string; storage_bucket?: string; linkUrl?: string } =
      linkUrl ? { linkUrl } : {};
    if (file) {
      const up = await uploadDraftFile('drafts/exam-portion', file);
      if (!up.ok || !up.path || !up.bucket) {
        return { ok: false, error: up.error || 'Unable to save draft file.' };
      }
      fileMeta = {
        ...fileMeta,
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
    setPortionLink('');
    setPortionFile(null);
    setPortionSuccess(
      `${sectionLabel} saved as draft. You can publish it anytime from Announcements > Saved Drafts.`
    );
    return { ok: true };
  };

  const currentPapers = activeTab === 'pyq' ? pyqPapers : samplePapers;
  const instantScopeOrder = orderScopeKey ? getInstantPdfOrder(orderScopeKey) : [];
  const effectiveSampleOrderKeys =
    draftPdfOrder ?? (savedPdfOrder.length > 0 ? savedPdfOrder : instantScopeOrder);
  const orderedSamplePapers = useMemo(() => {
    if (effectiveSampleOrderKeys.length > 0) {
      return applySavedOrder(
        currentPapers,
        effectiveSampleOrderKeys,
        (paper) => paper.id
      );
    }
    if (activeTab === 'sample') {
      return sortSamplePapersDefault(currentPapers);
    }
    return currentPapers;
  }, [currentPapers, effectiveSampleOrderKeys, activeTab]);
  const visiblePapers = useMemo(
    () => orderedSamplePapers.slice(0, papersVisibleCount),
    [orderedSamplePapers, papersVisibleCount]
  );
  const rawEvalFilePortions = useMemo(
    () => portions.filter((item) => Boolean(item.file_path)),
    [portions]
  );
  const orderedEvalFilePortions = useMemo(
    () =>
      applySavedOrder(
        rawEvalFilePortions,
        effectiveSampleOrderKeys,
        (item) => item.id
      ),
    [rawEvalFilePortions, effectiveSampleOrderKeys]
  );
  const visibleEvalFilePortions = useMemo(
    () => orderedEvalFilePortions.slice(0, evalVisibleCount),
    [orderedEvalFilePortions, evalVisibleCount]
  );
  const evalTextPortions = useMemo(
    () =>
      portions.filter(
        (item) =>
          !item.file_path ||
          Boolean(stripRichText(item.instructions)) ||
          Boolean(item.linkUrl)
      ),
    [portions]
  );

  const activeOrderItems =
    activeTab === 'sample' ? orderedSamplePapers : orderedEvalFilePortions;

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
      if (!canManage) return;
      const baseKeys = activeOrderItems.map((item) => item.id);
      const next = reorderKeysByStep(baseKeys, baseKeys.indexOf(id), direction);
      if (next !== baseKeys) {
        setDraftPdfOrder(next);
        setPaperError(null);
        setPaperSuccess(null);
        setPortionError(null);
        setPortionSuccess(null);
      }
    },
    [canManage, activeOrderItems]
  );

  const handleDragStartPdf = useCallback(
    (id: string) => {
      if (!canManage) return;
      setDraggingPdfId(id);
    },
    [canManage]
  );

  const handleDragOverPdf = useCallback(
    (e: DragEvent<HTMLElement>, id: string) => {
      if (!canManage || !draggingPdfId) return;
      e.preventDefault();
      if (dragOverPdfId !== id) {
        setDragOverPdfId(id);
      }
    },
    [canManage, draggingPdfId, dragOverPdfId]
  );

  const handleDragLeavePdf = useCallback(
    (id: string) => {
      if (dragOverPdfId === id) {
        setDragOverPdfId(null);
      }
    },
    [dragOverPdfId]
  );

  const handleDropOnPdf = useCallback(
    (e: DragEvent<HTMLElement>, targetId: string) => {
      e.preventDefault();
      if (!canManage || !draggingPdfId || draggingPdfId === targetId) {
        setDraggingPdfId(null);
        setDragOverPdfId(null);
        return;
      }
      const baseKeys = activeOrderItems.map((item) => item.id);
      const next = reorderKeysByIndex(
        baseKeys,
        baseKeys.indexOf(draggingPdfId),
        baseKeys.indexOf(targetId)
      );
      setDraftPdfOrder(next);
      setDraggingPdfId(null);
      setDragOverPdfId(null);
    },
    [canManage, draggingPdfId, activeOrderItems]
  );

  const handleDragEndPdf = useCallback(() => {
    setDraggingPdfId(null);
    setDragOverPdfId(null);
  }, []);

  const handleSavePdfOrder = async () => {
    if (!canManage || !orderScopeKey) return;
    const keys = draftPdfOrder ?? activeOrderItems.map((item) => item.id);
    setSavingOrder(true);
    setPaperError(null);
    setPortionError(null);
    const res = await savePdfOrder(orderScopeKey, keys);
    setSavingOrder(false);
    if (!res.ok) {
      if (activeTab === 'sample') {
        setPaperError(res.error || 'Unable to save PDF order.');
      } else {
        setPortionError(res.error || 'Unable to save PDF order.');
      }
      return;
    }
    setSavedPdfOrder(keys);
    setDraftPdfOrder(null);
    if (activeTab === 'sample') {
      setPaperSuccess('Saved Successfully');
    } else {
      setPortionSuccess('Saved Successfully');
    }
  };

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
    <section
      className={`flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] flex flex-col ${
        guidedTestActive
          ? 'p-2.5 sm:p-3.5 gap-2 overflow-hidden'
          : 'p-4 xl:p-5 gap-3.5 overflow-y-auto'
      }`}
    >
      {/* Header matching existing Subject Detail Page design (Hidden during Full Test Mode) */}
      {!guidedTestActive && (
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
            <EditableButtonControl
              buttonId={`subj_${subject.id}__manage_tabs`}
              section={subject.name}
              defaultLabel={manageTabsOpen ? 'Close Tabs Manager' : 'Manage Tabs'}
            >
              {(label) => (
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
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}
        </div>
      )}

      {/* Admin-Only Subject Tabs Management Panel (Add / Rename / Reorder / Delete + Explicit Save Changes) */}
      {!guidedTestActive && canManage && manageTabsOpen && (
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
              (draftTabsConfig.hiddenTabIds?.length ?? 0) > 0 ||
              Object.keys(draftTabsConfig.labelOverrides).length > 0 ||
              draftTabsConfig.customTabs.length > 0) && (
              <EditableButtonControl
                buttonId={`subj_${subject.id}__reset_default_tabs`}
                section={subject.name}
                defaultLabel="Reset Default Tabs"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={tabsSaving}
                    onClick={handleResetSubjectTabs}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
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
            <EditableButtonControl
              buttonId={`subj_${subject.id}__add_tab_submit`}
              section={subject.name}
              defaultLabel="Add Tab"
            >
              {(label) => (
                <button
                  type="submit"
                  disabled={tabsSaving}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                  style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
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
              const isHidden = !tab.isVisible;
              return (
                <div
                  key={tab.id}
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                    isHidden
                      ? 'bg-amber-50/40 dark:bg-[#10173D]/80 border-amber-300/70 dark:border-amber-700/70'
                      : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B]'
                  }`}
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
                      <>
                        <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate">
                          {tab.label}
                        </span>
                        {isHidden && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                            Hidden
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {!isRenaming && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                              userSelectedTabForSubjectRef.current = subject.id;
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
                        disabled={tabsSaving}
                        onClick={() => void handleToggleHideSubjectTab(tab.id, tab.label)}
                        aria-label={
                          isHidden ? `Unhide ${tab.label}` : `Hide ${tab.label}`
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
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
                        onClick={() => handleDeleteSubjectTab(tab.id, tab.label)}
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
                <EditableButtonControl
                  buttonId={`subj_${subject.id}__tabs_discard`}
                  section={subject.name}
                  defaultLabel="Discard"
                >
                  {(label) => (
                    <button
                      type="button"
                      disabled={tabsSaving}
                      onClick={handleDiscardTabChanges}
                      className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
              )}
              <EditableButtonControl
                buttonId={`subj_${subject.id}__tabs_save_changes`}
                section={subject.name}
                defaultLabel="Save Changes"
              >
                {(label) => (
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
                    <span>{tabsSaving ? 'Saving...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs side-by-side at the top (Hidden during Full Test Mode) */}
      {!guidedTestActive && (tabsLoading ? (
        <div
          role="tablist"
          aria-label={`Loading ${subject.name} tabs`}
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0"
        >
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-9 rounded-lg bg-slate-200/80 dark:bg-[#253066] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div
          role="tablist"
          aria-label={`${subject.name} resources`}
          className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${tabGridColsClass} gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0`}
        >
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const isHidden = canManage && !tab.isVisible;
            return (
              <div key={tab.id} className="flex items-center gap-1 min-w-0">
                <EditableButtonControl
                  buttonId={`subj_${subject.id}__tab_${tab.id}`}
                  section={subject.name}
                  defaultLabel={tab.label}
                  wrapperClassName="flex items-center gap-1 flex-1 min-w-0"
                >
                  {(label) => (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() =>
                        attemptProtectedAction(() => {
                          userSelectedTabForSubjectRef.current = subject.id;
                          setActiveTab(tab.id);
                          setShowAddPdfForm(false);
                          setEditingPortionId(null);
                          setPortionTitle('');
                          setPortionInstructions('');
                          setPortionLink('');
                          setPortionFile(null);
                          setPaperError(null);
                          setPaperSuccess(null);
                          setPortionError(null);
                          setPortionSuccess(null);
                        })
                      }
                      className={`flex-1 min-w-0 px-2.5 py-2 rounded-lg text-[11.5px] xl:text-[12px] font-bold transition-all cursor-pointer text-center leading-tight flex items-center justify-center gap-1.5 ${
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
              </div>
            );
          })}
        </div>
      ))}

      {tabsLoading ? (
        <div className="flex-1 min-h-[240px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3 animate-pulse">
          <div className="h-5 w-44 rounded bg-slate-200 dark:bg-[#253066]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-52 rounded-xl bg-white/80 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]"
              />
            ))}
          </div>
        </div>
      ) : !canManage && visibleTabs.length === 0 ? (
        <div className="flex-1 min-h-[200px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center p-6 text-center text-[13.5px] font-medium text-[#64748B] dark:text-slate-300">
          No sections are currently visible for {subject.name}.
        </div>
      ) : activeTab === 'pyq' ? (
        /* TAB 1: Previous Year Question Papers (Sub-Tabs managed via Supabase) */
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
              <EditableButtonControl
                buttonId={`subj_${subject.id}__add_pdf_text`}
                section={subject.name}
                defaultLabel={showAddPdfForm ? 'Close Add Form' : 'Add PDF / Text'}
              >
                {(label) => (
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
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          {/* Super Admin Multi-PDF, Optional Info Text & Optional Link Publish Form */}
          {canManage && showAddPdfForm && (
            <form
              onSubmit={handleUploadSample}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
            >
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                {editingPaperNoteId
                  ? 'Edit Details & Link'
                  : 'Add Sample Practice Paper (Title / Info Text / Link / PDF)'}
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
                    editingPaperNoteId ? 'sm:col-span-6' : 'sm:col-span-4'
                  } h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white`}
                />

                <input
                  type="url"
                  value={sampleLink}
                  onChange={(e) => setSampleLink(e.target.value)}
                  placeholder="Link URL (Optional, https://...)"
                  aria-label="Optional Link URL"
                  className={`${
                    editingPaperNoteId ? 'sm:col-span-6' : 'sm:col-span-4'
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
                      accept={isPhysicalEducation ? undefined : 'application/pdf,.pdf'}
                      multiple
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const picked = e.target.files
                          ? Array.from(e.target.files)
                          : [];
                        setPaperError(null);
                        for (const f of picked) {
                          const isPdf =
                            f.type === 'application/pdf' ||
                            f.name.toLowerCase().endsWith('.pdf');
                          if (!isPhysicalEducation || isPdf) {
                            const v = await validatePdfFile(f);
                            if (!v.valid) {
                              setPaperError(v.error || 'Invalid PDF file.');
                              e.target.value = '';
                              return;
                            }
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
                placeholder="Write info text, instructions, or paper details (Optional)..."
                minRows={2}
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                {sampleFiles.length > 0 && (
                  <>
                    <EditableButtonControl
                      buttonId={`subj_${subject.id}__preview_pdf`}
                      section={subject.name}
                      defaultLabel="Preview PDF"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => handlePreviewLocalFile(sampleFiles[0])}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      )}
                    </EditableButtonControl>
                    <EditableButtonControl
                      buttonId={`subj_${subject.id}__clear_pdf`}
                      section={subject.name}
                      defaultLabel="Clear PDF"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => setSampleFiles([])}
                          className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                  </>
                )}
                {editingPaperNoteId && (
                  <EditableButtonControl
                    buttonId={`subj_${subject.id}__cancel`}
                    section={subject.name}
                    defaultLabel="Cancel"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPaperNoteId(null);
                          setSampleTitle('');
                          setSampleNotes('');
                          setSampleLink('');
                        }}
                        className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                )}
                <EditableButtonControl
                  buttonId={`subj_${subject.id}__${editingPaperNoteId ? 'save_changes' : 'publish'}`}
                  section={subject.name}
                  defaultLabel={editingPaperNoteId ? 'Save Changes' : 'Publish'}
                >
                  {(label) => (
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
                      <span>{uploading ? 'Saving...' : label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </form>
          )}

          {/* Info Text + Links ON TOP, PDFs BELOW */}
          <div>
            {(papersLoading && orderedSamplePapers.length === 0 && paperTextNotes.length === 0) ||
            (Boolean(orderScopeKey) &&
              orderResolvedScope !== orderScopeKey &&
              effectiveSampleOrderKeys.length === 0 &&
              currentPapers.length > 1) ? (
              canManage ? (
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
            ) : orderedSamplePapers.length === 0 && paperTextNotes.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                No Sample Practice Papers uploaded yet.
              </div>
            ) : (
              <div className="space-y-4">
                {paperTextNotes.length > 0 && (
                  <div className="space-y-2.5">
                    {paperTextNotes.map((noteItem) => {
                      const safeNoteLink = sanitizeStudentExternalUrl(noteItem.linkUrl, canManage);
                      return (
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
                                    setSampleLink(noteItem.linkUrl || '');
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
                                  onClick={() => handleRequestDeletePaperNote(noteItem)}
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
                          {safeNoteLink && (
                            <div>
                              <EditableButtonControl
                                buttonId={`subj_note_${noteItem.id}__open_link`}
                                section={subject.name}
                                pdfId={noteItem.id}
                                defaultLabel="Open Link"
                              >
                                {(label) => (
                                  <a
                                    href={safeNoteLink}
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

                {orderedSamplePapers.length > 0 && (
                  <div className="space-y-3">
                    {canManage && orderedSamplePapers.length > 1 && (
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
                              buttonId={`subj_${subject.id}__discard_order`}
                              section={subject.name}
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
                              buttonId={`subj_${subject.id}__save_order`}
                              section={subject.name}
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
                        canManage
                          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                          : 'flex flex-col gap-2'
                      }
                    >
                      {visiblePapers.map((paper, idx) => (
                        <MemoSubjectPaperCard
                          key={paper.id}
                          paper={paper}
                          subjectName={subject.name}
                          canManage={canManage}
                          deleting={deletingPaperId === paper.id}
                          canMoveLeft={canManage && idx > 0}
                          canMoveRight={canManage && idx < orderedSamplePapers.length - 1}
                          isDragging={draggingPdfId === paper.id}
                          isDropTarget={dragOverPdfId === paper.id && draggingPdfId !== paper.id}
                          onView={handleViewPaper}
                          onEdit={handleOpenEditPaper}
                          onDownload={handleDownloadPaper}
                          onDelete={handleRequestDeletePaper}
                          onMoveLeft={(id) => handleMovePdfStep(id, -1)}
                          onMoveRight={(id) => handleMovePdfStep(id, 1)}
                          onDragStartItem={handleDragStartPdf}
                          onDragOverItem={handleDragOverPdf}
                          onDragLeaveItem={handleDragLeavePdf}
                          onDropOnItem={handleDropOnPdf}
                          onDragEndItem={handleDragEndPdf}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {orderedSamplePapers.length > PDF_PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                      Showing {visiblePapers.length} of {orderedSamplePapers.length} PDFs
                    </span>
                    {papersVisibleCount < orderedSamplePapers.length && (
                      <EditableButtonControl
                        buttonId={`subj_${subject.id}__load_more_pdfs`}
                        section={subject.name}
                        defaultLabel="Load More PDFs"
                      >
                        {(label) => (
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
                            {label} ({orderedSamplePapers.length - papersVisibleCount} more)
                          </button>
                        )}
                      </EditableButtonControl>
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
                      ? 'Title / Heading (Optional, e.g. Internal Assessment Project)'
                      : activeTab === 'appreciation'
                      ? 'Title / Heading (Optional, e.g. Poem Appreciation)'
                      : 'Title / Heading (Optional, e.g. 2nd Unit Test Portion)'
                  }
                  className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
                <input
                  type="url"
                  value={portionLink}
                  onChange={(e) => setPortionLink(e.target.value)}
                  placeholder="Link URL (Optional, https://...)"
                  aria-label="Optional Link URL"
                  className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
                <label className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                  <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                  <span className="truncate">
                    {portionFile?.name || 'Upload PDF / File (Optional)'}
                  </span>
                  <input
                    type="file"
                    accept={
                      isPhysicalEducation
                        ? undefined
                        : 'application/pdf,.pdf,image/*,.doc,.docx,.txt'
                    }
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
                    ? 'Write Internal Evaluation info text, topics, marks distribution, or guidelines (Optional)...'
                    : activeTab === 'appreciation'
                    ? 'Write English Appreciation notes, poetic devices, theme, or explanation (Optional)...'
                    : 'Write Exam Portion, included chapters, or omitted portion updates (Optional)...'
                }
                minRows={3}
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                {portionFile &&
                  (portionFile.type === 'application/pdf' ||
                    portionFile.name.toLowerCase().endsWith('.pdf')) && (
                    <EditableButtonControl
                      buttonId={`subj_${subject.id}__portion_preview_pdf`}
                      section={subject.name}
                      defaultLabel="Preview PDF"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => handlePreviewLocalFile(portionFile)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                {editingPortionId && (
                  <EditableButtonControl
                    buttonId={`subj_${subject.id}__portion_cancel`}
                    section={subject.name}
                    defaultLabel="Cancel"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPortionId(null);
                          setPortionTitle('');
                          setPortionInstructions('');
                          setPortionLink('');
                          setPortionFile(null);
                        }}
                        className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                )}
                <EditableButtonControl
                  buttonId={`subj_${subject.id}__${editingPortionId ? 'portion_save' : 'portion_publish'}`}
                  section={subject.name}
                  defaultLabel={editingPortionId ? 'Save Changes' : 'Publish'}
                >
                  {(label) => (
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
                      <span>{portionSaving ? 'Saving...' : label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </form>
          )}

          {/* Display: Info Text + Link ON TOP, PDFs BELOW */}
          <div className="space-y-4">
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
                {/* Info Text + Links ON TOP */}
                {evalTextPortions.length > 0 && (
                  <div className="space-y-2.5">
                    {evalTextPortions.map((item) => {
                      const safeItemLink = sanitizeStudentExternalUrl(item.linkUrl, canManage);
                      return (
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
                                      setPortionLink(item.linkUrl || '');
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
                                  onClick={() => handleRequestDeletePortion(item)}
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
                          {safeItemLink && (
                            <div>
                              <EditableButtonControl
                                buttonId={`portion_${item.id}__open_link`}
                                section={subject.name}
                                pdfId={item.id}
                                defaultLabel="Open Link"
                              >
                                {(label) => (
                                  <a
                                    href={safeItemLink}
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

                {/* PDFs BELOW */}
                {orderedEvalFilePortions.length > 0 && (
                  <div className="space-y-4">
                    {canManage && orderedEvalFilePortions.length > 1 && (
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
                              buttonId={`subj_${subject.id}__portion_discard_order`}
                              section={subject.name}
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
                              buttonId={`subj_${subject.id}__portion_save_order`}
                              section={subject.name}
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
                        canManage
                          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                          : 'flex flex-col gap-2'
                      }
                    >
                      {visibleEvalFilePortions.map((item, idx) => (
                        <MemoPortionPdfCard
                          key={item.id}
                          item={item}
                          subjectName={subject.name}
                          canManage={canManage}
                          deleting={deletingPortionId === item.id}
                          canMoveLeft={canManage && idx > 0}
                          canMoveRight={canManage && idx < orderedEvalFilePortions.length - 1}
                          isDragging={draggingPdfId === item.id}
                          isDropTarget={dragOverPdfId === item.id && draggingPdfId !== item.id}
                          onView={handleViewPortionFile}
                          onEdit={handleOpenEditEvalItem}
                          onDownload={handleDownloadPortionFile}
                          onDelete={handleRequestDeletePortion}
                          onMoveLeft={(id) => handleMovePdfStep(id, -1)}
                          onMoveRight={(id) => handleMovePdfStep(id, 1)}
                          onDragStartItem={handleDragStartPdf}
                          onDragOverItem={handleDragOverPdf}
                          onDragLeaveItem={handleDragLeavePdf}
                          onDropOnItem={handleDropOnPdf}
                          onDragEndItem={handleDragEndPdf}
                        />
                      ))}
                    </div>

                    {orderedEvalFilePortions.length > PDF_PAGE_SIZE && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                          Showing {visibleEvalFilePortions.length} of {orderedEvalFilePortions.length} PDFs
                        </span>
                        {evalVisibleCount < orderedEvalFilePortions.length && (
                          <EditableButtonControl
                            buttonId={`subj_${subject.id}__portion_load_more`}
                            section={subject.name}
                            defaultLabel="Load More PDFs"
                          >
                            {(label) => (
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
                                {label} ({orderedEvalFilePortions.length - evalVisibleCount} more)
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : isMcqSubjectTab(subjectTabsConfig, activeTab) ? (
        /* MCQ Test Tab (Built-in 'mcq' OR custom/renamed 'MCQ Test' tab) */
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
            studentId={studentId}
            studentName={studentName}
            onBackToDashboard={onGoToDashboard || onBack}
            onActivity={onActivity}
            onStartBoardExam={onStartBoardExam}
            onViewBoardExamResult={onViewBoardExamResult}
            onOpenExamAdmin={onOpenExamAdmin}
            onGuidedTestModeChange={handleGuidedTestModeChange}
          />
        </Suspense>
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
      ) : activeTab === 'youtube_channel' ? (
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <YoutubeChannelSection
            subjectId={subject.id}
            subjectName={subject.name}
            isAdmin={canManage}
            isTabVisibleToStudents={isSubjectTabVisible(
              subjectTabsConfig,
              'youtube_channel'
            )}
            onToggleTabVisibility={
              canManage ? handleQuickToggleYoutubeTabVisibility : undefined
            }
            tabVisibilitySaving={tabsSaving}
          />
        </Suspense>
      ) : activeTab === 'audio_message' ? (
        <Suspense
          fallback={
            <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
              <div className="w-6 h-6 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
            </div>
          }
        >
          <SubjectAudioMessageSection
            subjectId={subject.id}
            subjectName={subject.name}
            isAdmin={canManage}
            isTabVisibleToStudents={isSubjectTabVisible(
              subjectTabsConfig,
              'audio_message'
            )}
            onToggleTabVisibility={
              canManage ? handleQuickToggleAudioTabVisibility : undefined
            }
            tabVisibilitySaving={tabsSaving}
          />
        </Suspense>
      ) : (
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
            studentId={studentId}
            studentName={studentName}
            onBackToDashboard={onGoToDashboard || onBack}
            onActivity={onActivity}
            onStartBoardExam={onStartBoardExam}
            onViewBoardExamResult={onViewBoardExamResult}
            onOpenExamAdmin={onOpenExamAdmin}
            onGuidedTestModeChange={handleGuidedTestModeChange}
          />
        </Suspense>
      )}

      {/* In-App PDF Viewer Modal (95% Viewport + Fallback, Zero New Tab) */}
      {viewingPaper && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
              <div className="w-full h-full max-w-[1280px] rounded-2xl overflow-hidden bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] flex flex-col shadow-2xl">
                <div className="h-14 px-4 border-b border-[#E2E8F0] dark:border-[#232D61] flex items-center justify-between gap-3">
                  <div className="h-4 w-48 rounded bg-slate-200 dark:bg-[#1E295A] animate-pulse" />
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-white">
                    <div className="w-4 h-4 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
                    <span>Opening PDF...</span>
                  </div>
                </div>
                <div className="flex-1 bg-slate-100 dark:bg-[#0B102B] p-4 sm:p-8 flex justify-center overflow-hidden">
                  <div className="w-full max-w-[790px] rounded-xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-6 sm:p-10 space-y-5 animate-pulse">
                    <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-[#1E295A]" />
                    <div className="h-3 w-1/3 rounded bg-slate-200/80 dark:bg-[#1A2452]" />
                    <div className="h-px w-full bg-slate-200/80 dark:bg-[#232D61]" />
                    <div className="space-y-2.5">
                      <div className="h-3 w-full rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-11/12 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                      <div className="h-3 w-4/5 rounded bg-slate-200/90 dark:bg-[#1D2856]" />
                    </div>
                    <div className="h-48 w-full rounded-lg bg-slate-200/70 dark:bg-[#18224C]" />
                  </div>
                </div>
              </div>
            </div>
          }
        >
          <PdfViewerModal
            title={viewingPaper.title}
            url={viewingPaper.url}
            fileName={viewingPaper.fileName}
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
                  accept={isPhysicalEducation ? undefined : 'application/pdf,.pdf'}
                  onChange={(e) => setEditPaperFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId={`subj_${subject.id}__paper_edit_cancel`}
                section={subject.name}
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPaper(null);
                      setEditPaperFile(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`subj_${subject.id}__paper_edit_save`}
                section={subject.name}
                defaultLabel="Save Changes"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingPaperEdit}
                    className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {savingPaperEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      {/* Admin Edit Internal Evaluation / Section Item Modal */}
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
                  setEditEvalLink('');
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
                Title (Optional)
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
                Link URL (Optional)
              </label>
              <input
                type="url"
                value={editEvalLink}
                onChange={(e) => setEditEvalLink(e.target.value)}
                placeholder="https://... (Optional)"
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
                  accept={
                    isPhysicalEducation
                      ? undefined
                      : 'application/pdf,.pdf,image/*,.doc,.docx,.txt'
                  }
                  onChange={(e) => setEditEvalFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Info Text / Notes (Optional)
              </label>
              <RichTextEditor
                value={editEvalNotes}
                onChange={setEditEvalNotes}
                placeholder="Optional guidelines..."
                minRows={2}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId={`subj_${subject.id}__eval_edit_cancel`}
                section={subject.name}
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEvalItem(null);
                      setEditEvalLink('');
                      setEditEvalFile(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={`subj_${subject.id}__eval_edit_save`}
                section={subject.name}
                defaultLabel="Save Changes"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingEvalEdit}
                    className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {savingEvalEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      {/* Admin Delete Confirmation Modal */}
      {canManage && (
        <ConfirmDeleteModal
          open={Boolean(confirmDeleteTarget)}
          title={
            confirmDeleteTarget?.kind === 'subjectTab'
              ? 'Delete Tab'
              : confirmDeleteTarget?.kind === 'paper'
              ? 'Delete PDF'
              : 'Delete Item'
          }
          message="Are you sure?"
          itemLabel={
            confirmDeleteTarget?.kind === 'subjectTab'
              ? confirmDeleteTarget.label
              : confirmDeleteTarget?.kind === 'paper'
              ? confirmDeleteTarget.item.title
              : confirmDeleteTarget?.kind === 'paperNote' ||
                confirmDeleteTarget?.kind === 'portion'
              ? confirmDeleteTarget.item.display_title || confirmDeleteTarget.item.title
              : undefined
          }
          confirmText="Yes"
          cancelText="No"
          loading={Boolean(
            deletingPaperNoteId || deletingPaperId || deletingPortionId
          )}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => {
            if (!deletingPaperNoteId && !deletingPaperId && !deletingPortionId) {
              setConfirmDeleteTarget(null);
            }
          }}
        />
      )}
    </section>
  );
}
