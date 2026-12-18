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
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  GripVertical,
  Pencil,
  Play,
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
  type GoogleClassroomItem,
  type GoogleClassroomTabLabels,
  type VideoUploadProgress,
  clearStaleGcTabsCache,
  deleteGoogleClassroomItem,
  fetchGoogleClassroomItems,
  fetchGoogleClassroomTabLabels,
  getClassroomNoteViewUrl,
  resolveClassroomThumbnailUrl,
  saveGoogleClassroomTabLabels,
  subscribeGoogleClassroom,
  toggleGoogleClassroomPublish,
  updateGoogleClassroomItem,
  uploadGoogleClassroomNotePdf,
  uploadGoogleClassroomVideo,
  validateVideoFile,
} from '../lib/googleClassroom';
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
import VideoPlayerModal from './VideoPlayerModal';
import { sanitizePdfViewUrl, validatePdfFile } from '../lib/pdfUtils';
import { stripPdfExtension } from '../lib/subjectResources';
import { formatCompressionSummary, formatFileSize } from '../lib/pdfCompressor';

const ITEMS_PAGE_SIZE = 9;

interface GoogleClassroomSectionProps {
  subjectId: string;
  subjectName: string;
  isAdmin: boolean;
}

interface MemoNoteCardProps {
  item: GoogleClassroomItem;
  subjectName: string;
  isAdmin: boolean;
  deleting: boolean;
  togglingPublish: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onView: (item: GoogleClassroomItem) => void;
  onEdit: (item: GoogleClassroomItem) => void;
  onTogglePublish: (item: GoogleClassroomItem) => void;
  onDelete: (item: GoogleClassroomItem) => void;
  onMoveLeft: (item: GoogleClassroomItem) => void;
  onMoveRight: (item: GoogleClassroomItem) => void;
  onDragStartItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragOverItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragLeaveItem: () => void;
  onDropItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragEndItem: () => void;
}

const MemoClassroomNoteCard = memo(function MemoClassroomNoteCard({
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
  onTogglePublish,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropItem,
  onDragEndItem,
}: MemoNoteCardProps) {
  const handleResolveUrl = useCallback(async () => {
    const res = await getClassroomNoteViewUrl(item);
    return res.url;
  }, [item]);

  const handleView = useCallback(() => onView(item), [onView, item]);
  const handleEdit = useCallback(() => onEdit(item), [onEdit, item]);
  const handleToggle = useCallback(() => onTogglePublish(item), [onTogglePublish, item]);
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

  const noteSnippet = item.noteHtml ? stripRichText(item.noteHtml) : '';

  return (
    <PdfCard
      title={stripPdfExtension(item.title)}
      fileName={item.fileName}
      cacheKey={`gc-note:${item.id}:${item.filePath}`}
      buttonIdPrefix={`gc_note_${item.id}`}
      sectionName={subjectName}
      pdfId={item.id}
      resolveUrl={handleResolveUrl}
      isAdmin={isAdmin}
      onView={handleView}
      onEdit={isAdmin ? handleEdit : undefined}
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
});

interface MemoVideoCardProps {
  item: GoogleClassroomItem;
  subjectName: string;
  isAdmin: boolean;
  deleting: boolean;
  togglingPublish: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onWatch: (item: GoogleClassroomItem) => void;
  onEdit: (item: GoogleClassroomItem) => void;
  onTogglePublish: (item: GoogleClassroomItem) => void;
  onDelete: (item: GoogleClassroomItem) => void;
  onMoveLeft: (item: GoogleClassroomItem) => void;
  onMoveRight: (item: GoogleClassroomItem) => void;
  onDragStartItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragOverItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragLeaveItem: () => void;
  onDropItem: (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => void;
  onDragEndItem: () => void;
}

const MemoClassroomVideoCard = memo(function MemoClassroomVideoCard({
  item,
  subjectName,
  isAdmin,
  deleting,
  togglingPublish,
  canMoveLeft,
  canMoveRight,
  isDragging,
  isDropTarget,
  onWatch,
  onEdit,
  onTogglePublish,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropItem,
  onDragEndItem,
}: MemoVideoCardProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [thumbLoaded, setThumbLoaded] = useState<boolean>(!item.thumbnailPath);
  const safeExternalUrl = sanitizeStudentExternalUrl(item.linkUrl, isAdmin);

  useEffect(() => {
    let cancelled = false;
    if (!item.thumbnailPath) {
      setThumbUrl(null);
      setThumbLoaded(true);
      return;
    }
    setThumbLoaded(false);
    void resolveClassroomThumbnailUrl(item).then((url) => {
      if (cancelled) return;
      setThumbUrl(url);
      setThumbLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [item]);

  return (
    <div
      draggable={isAdmin}
      onDragStart={isAdmin ? (e) => onDragStartItem(item, e) : undefined}
      onDragOver={isAdmin ? (e) => onDragOverItem(item, e) : undefined}
      onDragLeave={isAdmin ? onDragLeaveItem : undefined}
      onDrop={isAdmin ? (e) => onDropItem(item, e) : undefined}
      onDragEnd={isAdmin ? onDragEndItem : undefined}
      onContextMenu={(e) => e.preventDefault()}
      className={`w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border px-2.5 pt-2.5 pb-2.5 flex flex-col gap-2 shadow-sm hover:shadow-md transition-all select-none ${
        isDropTarget
          ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/40 scale-[1.01]'
          : 'border-[#E2E8F0] dark:border-[#253066] hover:border-[#7C3AED]/40'
      } ${isDragging ? 'opacity-50' : ''} ${
        isAdmin ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Admin-only Reorder / Shuffle Bar */}
      {isAdmin && (
        <div className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-lg bg-white/90 dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B]">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-300 select-none">
            <GripVertical className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>Reorder</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onMoveLeft(item)}
              disabled={!canMoveLeft}
              title="Move Left"
              aria-label={`Move ${item.title} left`}
              className="w-6 h-6 rounded border border-[#CBD5E1] dark:border-[#2A356B] bg-white dark:bg-[#161F4D] text-[#334155] dark:text-slate-200 hover:border-[#7C3AED] hover:text-[#7C3AED] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveRight(item)}
              disabled={!canMoveRight}
              title="Move Right"
              aria-label={`Move ${item.title} right`}
              className="w-6 h-6 rounded border border-[#CBD5E1] dark:border-[#2A356B] bg-white dark:bg-[#161F4D] text-[#334155] dark:text-slate-200 hover:border-[#7C3AED] hover:text-[#7C3AED] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 1. TOP: Exact same preview box dimensions & styling as PdfCard */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onWatch(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onWatch(item);
          }
        }}
        aria-label={`Watch ${item.title}`}
        className="relative w-full h-[238px] sm:h-[256px] rounded-lg bg-white border border-[#E2E8F0] dark:border-[#2A356B] overflow-hidden shadow-inner cursor-pointer group flex items-center justify-center"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={item.title}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="w-full h-full object-cover select-none pointer-events-none transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : !thumbLoaded ? (
          <div className="w-full h-full bg-gradient-to-b from-slate-50 to-slate-100/90 animate-pulse" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#F5F3FF] to-[#EDE9FE]">
            <Film className="w-11 h-11 text-[#7C3AED]/70" />
          </div>
        )}

        {/* Centered Play Overlay Icon */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/15 group-hover:bg-black/25 transition-colors pointer-events-none">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg group-hover:scale-105 transition-transform"
            style={{
              background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
            }}
          >
            <Play className="w-5 h-5 fill-white ml-0.5" />
          </div>
        </div>
      </div>

      {/* 2. BELOW PREVIEW: Video Title + Related To / Topic + Optional Link */}
      <div className="w-full flex flex-col items-center justify-center px-1 dark:bg-white/95 dark:rounded-md dark:py-0.5">
        <h3 className="w-full text-center text-[14px] font-bold text-[#0A2463] leading-snug line-clamp-2 break-words">
          {item.title}
        </h3>
        {item.relatedTopic && (
          <p className="w-full text-center text-[11px] font-semibold text-[#475569] mt-0.5 line-clamp-1 break-words">
            Related to: {item.relatedTopic}
          </p>
        )}
        {safeExternalUrl && (
          <EditableButtonControl
            buttonId={`gc_video_${item.id}__open_link`}
            section={subjectName}
            pdfId={item.id}
            defaultLabel="Open Link"
          >
            {(label) => (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-[11px] font-semibold text-[#7C3AED] hover:bg-violet-100 max-w-full truncate"
              >
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span className="truncate">{label}</span>
              </a>
            )}
          </EditableButtonControl>
        )}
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

      {/* 3. BELOW TITLE: Watch Button + Admin Edit / ON-OFF Publish Toggle / Delete (Zero Download) */}
      {isAdmin ? (
        <div className="space-y-1.5 pt-0.5">
          {/* Instant ON / OFF Publish Toggle */}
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
              aria-label={`Toggle publish for ${item.title}`}
              disabled={togglingPublish}
              onClick={() => onTogglePublish(item)}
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
              buttonId={`gc_video_${item.id}__watch`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="Watch"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => onWatch(item)}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                >
                  <Play className="w-3 h-3 text-[#7C3AED] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId={`gc_video_${item.id}__edit`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="Edit"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                >
                  <Pencil className="w-3 h-3 text-[#7C3AED] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>

            <EditableButtonControl
              buttonId={`gc_video_${item.id}__delete`}
              section={subjectName}
              pdfId={item.id}
              defaultLabel="Delete"
              wrapperClassName="flex items-center gap-0.5 min-w-0"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => onDelete(item)}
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
            buttonId={`gc_video_${item.id}__watch`}
            section={subjectName}
            pdfId={item.id}
            defaultLabel="Watch"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => onWatch(item)}
                className="inline-flex items-center justify-center gap-1.5 px-6 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_3px_10px_rgba(124,58,237,0.26)]"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      )}
    </div>
  );
});

export default function GoogleClassroomSection({
  subjectId,
  subjectName,
  isAdmin,
}: GoogleClassroomSectionProps) {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [tabLabels, setTabLabels] = useState<GoogleClassroomTabLabels | null>(null);
  const [tabsLoading, setTabsLoading] = useState(true);
  const [editingSubTabs, setEditingSubTabs] = useState(false);
  const [notesTabInput, setNotesTabInput] = useState('');
  const [videosTabInput, setVideosTabInput] = useState('');
  const [notesTabVisibleInput, setNotesTabVisibleInput] = useState(true);
  const [videosTabVisibleInput, setVideosTabVisibleInput] = useState(true);
  const [savingTabNames, setSavingTabNames] = useState(false);

  const [items, setItems] = useState<GoogleClassroomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'notes' | 'videos'>('notes');
  const [notesVisibleCount, setNotesVisibleCount] = useState(ITEMS_PAGE_SIZE);
  const [videosVisibleCount, setVideosVisibleCount] = useState(ITEMS_PAGE_SIZE);

  // Order state for Admin shuffle + SAVE ORDER
  const [savedNotesOrder, setSavedNotesOrder] = useState<string[]>(() =>
    getInstantPdfOrder(`gc::${subjectId}::notes`)
  );
  const [draftNotesOrder, setDraftNotesOrder] = useState<string[] | null>(null);
  const [savedVideosOrder, setSavedVideosOrder] = useState<string[]>(() =>
    getInstantPdfOrder(`gc::${subjectId}::videos`)
  );
  const [draftVideosOrder, setDraftVideosOrder] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  // Admin upload forms (ALL fields OPTIONAL)
  const [showAddForm, setShowAddForm] = useState(false);
  const [noteTitleInput, setNoteTitleInput] = useState('');
  const [noteInfoHtml, setNoteInfoHtml] = useState('');
  const [noteLinkInput, setNoteLinkInput] = useState('');
  const [noteFiles, setNoteFiles] = useState<File[]>([]);
  const [notePublishNow, setNotePublishNow] = useState(true);

  const [videoTitleInput, setVideoTitleInput] = useState('');
  const [videoTopicInput, setVideoTopicInput] = useState('');
  const [videoLinkInput, setVideoLinkInput] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPublishNow, setVideoPublishNow] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] =
    useState<VideoUploadProgress | null>(null);

  // Admin Edit / Delete / Publish states
  const [editingItem, setEditingItem] = useState<GoogleClassroomItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editNoteHtml, setEditNoteHtml] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [editFile, setEditFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editUploadProgress, setEditUploadProgress] =
    useState<VideoUploadProgress | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<GoogleClassroomItem | null>(null);
  const [togglingPublishId, setTogglingPublishId] = useState<string | null>(null);

  // Viewers (100% inside-website modals, zero downloads)
  const [viewingNote, setViewingNote] = useState<{
    title: string;
    url: string;
    onRetryUrl?: () => Promise<string | null>;
  } | null>(null);
  const [watchingVideo, setWatchingVideo] = useState<GoogleClassroomItem | null>(null);

  const notesOrderScopeKey = `gc::${subjectId}::notes`;
  const videosOrderScopeKey = `gc::${subjectId}::videos`;

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    clearStaleGcTabsCache();
    const [labelsRes, itemsRes] = await Promise.all([
      fetchGoogleClassroomTabLabels(subjectId),
      fetchGoogleClassroomItems(subjectId, isAdmin),
    ]);
    if (!mountedRef.current) return;
    setTabLabels(labelsRes);
    setTabsLoading(false);
    setNotesTabInput(labelsRes.notesTabLabel);
    setVideosTabInput(labelsRes.videosTabLabel);
    setNotesTabVisibleInput(labelsRes.notesTabVisible !== false);
    setVideosTabVisibleInput(labelsRes.videosTabVisible !== false);
    if (itemsRes.ok) {
      setItems(itemsRes.items);
    } else if (itemsRes.error) {
      setErrorMsg(itemsRes.error);
    }
    setLoading(false);
  }, [subjectId, isAdmin]);

  useEffect(() => {
    setTabLabels(null);
    setTabsLoading(true);
    setLoading(true);
    setShowAddForm(false);
    setNotesVisibleCount(ITEMS_PAGE_SIZE);
    setVideosVisibleCount(ITEMS_PAGE_SIZE);
    setDraftNotesOrder(null);
    setDraftVideosOrder(null);
    setPendingDeleteItem(null);
    void loadData();
    return subscribeGoogleClassroom(subjectId, () => {
      void loadData();
    });
  }, [subjectId, loadData]);

  useEffect(() => {
    let active = true;
    setSavedNotesOrder(getInstantPdfOrder(notesOrderScopeKey));
    setSavedVideosOrder(getInstantPdfOrder(videosOrderScopeKey));
    const syncNotesOrder = async () => {
      const order = await fetchPdfOrder(notesOrderScopeKey);
      if (active && mountedRef.current) setSavedNotesOrder(order);
    };
    const syncVideosOrder = async () => {
      const order = await fetchPdfOrder(videosOrderScopeKey);
      if (active && mountedRef.current) setSavedVideosOrder(order);
    };
    void syncNotesOrder();
    void syncVideosOrder();
    const u1 = subscribePdfOrder(notesOrderScopeKey, () => void syncNotesOrder());
    const u2 = subscribePdfOrder(videosOrderScopeKey, () => void syncVideosOrder());
    return () => {
      active = false;
      u1();
      u2();
    };
  }, [notesOrderScopeKey, videosOrderScopeKey]);

  const notesList = useMemo(
    () => items.filter((item) => item.itemType === 'note' && (isAdmin || item.isPublished)),
    [items, isAdmin]
  );

  // Rule: Info Text + Link ON TOP, PDF cards BELOW inside Notes tab
  const noteInfoItems = useMemo(
    () =>
      notesList.filter(
        (item) =>
          !item.filePath ||
          Boolean(stripRichText(item.noteHtml || '')) ||
          Boolean(sanitizeStudentExternalUrl(item.linkUrl, isAdmin))
      ),
    [notesList, isAdmin]
  );

  const rawNotePdfItems = useMemo(
    () => notesList.filter((item) => Boolean(item.filePath)),
    [notesList]
  );

  const orderedNotePdfItems = useMemo(
    () => applySavedOrder(rawNotePdfItems, draftNotesOrder ?? savedNotesOrder, (it) => it.id),
    [rawNotePdfItems, draftNotesOrder, savedNotesOrder]
  );

  const rawVideosList = useMemo(
    () => items.filter((item) => item.itemType === 'video' && (isAdmin || item.isPublished)),
    [items, isAdmin]
  );

  const orderedVideosList = useMemo(
    () => applySavedOrder(rawVideosList, draftVideosOrder ?? savedVideosOrder, (it) => it.id),
    [rawVideosList, draftVideosOrder, savedVideosOrder]
  );

  // Student Visibility Logic:
  // - Wait for DB tab labels before rendering tab names
  // - Only show sub-tabs that are is_visible !== false AND contain at least 1 PUBLISHED item for Students
  // - Admin always sees both sub-tabs (with Hidden badge when hidden) so they can upload/manage anytime
  const visibleSubTabs = useMemo(() => {
    if (!tabLabels) return [];
    const notesVisible = tabLabels.notesTabVisible !== false;
    const videosVisible = tabLabels.videosTabVisible !== false;
    if (isAdmin) {
      return [
        { id: 'notes' as const, label: tabLabels.notesTabLabel, isVisible: notesVisible },
        { id: 'videos' as const, label: tabLabels.videosTabLabel, isVisible: videosVisible },
      ];
    }
    const tabs: Array<{ id: 'notes' | 'videos'; label: string; isVisible: boolean }> = [];
    if (notesVisible && notesList.length > 0) {
      tabs.push({ id: 'notes', label: tabLabels.notesTabLabel, isVisible: true });
    }
    if (videosVisible && rawVideosList.length > 0) {
      tabs.push({ id: 'videos', label: tabLabels.videosTabLabel, isVisible: true });
    }
    return tabs;
  }, [isAdmin, tabLabels, notesList.length, rawVideosList.length]);

  useEffect(() => {
    if (visibleSubTabs.length === 0) return;
    if (!visibleSubTabs.some((t) => t.id === activeSubTab)) {
      setActiveSubTab(visibleSubTabs[0].id);
    }
  }, [visibleSubTabs, activeSubTab]);

  const handleToggleGcSubTabVisibility = async (target: 'notes' | 'videos') => {
    if (!isAdmin || savingTabNames || !tabLabels) return;
    const nextNotesVisible =
      target === 'notes' ? !notesTabVisibleInput : notesTabVisibleInput;
    const nextVideosVisible =
      target === 'videos' ? !videosTabVisibleInput : videosTabVisibleInput;

    setNotesTabVisibleInput(nextNotesVisible);
    setVideosTabVisibleInput(nextVideosVisible);
    setSavingTabNames(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await saveGoogleClassroomTabLabels(
      subjectId,
      notesTabInput.trim() || tabLabels.notesTabLabel,
      videosTabInput.trim() || tabLabels.videosTabLabel,
      {
        notesTabVisible: nextNotesVisible,
        videosTabVisible: nextVideosVisible,
      }
    );
    setSavingTabNames(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to update sub-tab visibility.');
      return;
    }
    setTabLabels(res.labels);
    setNotesTabVisibleInput(res.labels.notesTabVisible !== false);
    setVideosTabVisibleInput(res.labels.videosTabVisible !== false);
    const toggledLabel =
      target === 'notes' ? res.labels.notesTabLabel : res.labels.videosTabLabel;
    const nowVisible =
      target === 'notes'
        ? res.labels.notesTabVisible !== false
        : res.labels.videosTabVisible !== false;
    setSuccessMsg(
      nowVisible
        ? `"${toggledLabel}" is now visible to Students with all data intact.`
        : `"${toggledLabel}" is now hidden from Students. All data is safely preserved.`
    );
  };

  const handleSaveSubTabNames = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingTabNames) return;
    setSavingTabNames(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await saveGoogleClassroomTabLabels(
      subjectId,
      notesTabInput,
      videosTabInput,
      {
        notesTabVisible: notesTabVisibleInput,
        videosTabVisible: videosTabVisibleInput,
      }
    );
    setSavingTabNames(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to update sub-tab names.');
      return;
    }
    setTabLabels(res.labels);
    setEditingSubTabs(false);
    setSuccessMsg('Saved Successfully');
  };

  const handleUploadNotes = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || uploading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const linkCheck = validateExternalUrlInput(noteLinkInput);
    if (!linkCheck.valid) {
      setErrorMsg(linkCheck.error || 'Invalid link URL.');
      return;
    }

    const hasTitle = Boolean(noteTitleInput.trim());
    const hasInfo = Boolean(stripRichText(noteInfoHtml));
    const hasLink = Boolean(linkCheck.url);

    if (noteFiles.length === 0 && !hasTitle && !hasInfo && !hasLink) {
      setErrorMsg('Please enter Title, Info Text, Link, or choose a PDF.');
      return;
    }

    setUploading(true);
    if (noteFiles.length === 0) {
      const res = await uploadGoogleClassroomNotePdf({
        subjectId,
        title: noteTitleInput.trim() || 'Class Notes',
        noteHtml: noteInfoHtml,
        linkUrl: linkCheck.url,
        file: null,
        isPublished: notePublishNow,
      });
      setUploading(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Failed to save note.');
        return;
      }
      setNoteTitleInput('');
      setNoteInfoHtml('');
      setNoteLinkInput('');
      setShowAddForm(false);
      setSuccessMsg('Saved Successfully');
      await loadData();
      return;
    }

    let uploadedCount = 0;
    let totalBefore = 0;
    let totalAfter = 0;
    for (let i = 0; i < noteFiles.length; i++) {
      const f = noteFiles[i];
      const titleForFile =
        noteFiles.length === 1 && noteTitleInput.trim()
          ? noteTitleInput.trim()
          : noteTitleInput.trim()
          ? `${noteTitleInput.trim()} - ${stripPdfExtension(f.name)}`
          : stripPdfExtension(f.name);
      const res = await uploadGoogleClassroomNotePdf({
        subjectId,
        title: titleForFile,
        noteHtml: i === 0 ? noteInfoHtml : '',
        linkUrl: i === 0 ? linkCheck.url : '',
        file: f,
        isPublished: notePublishNow,
      });
      if (!res.ok) {
        setUploading(false);
        setErrorMsg(res.error || 'Failed to upload PDF.');
        return;
      }
      if (res.compression) {
        totalBefore += res.compression.originalBytes;
        totalAfter += res.compression.compressedBytes;
      } else {
        totalBefore += f.size;
        totalAfter += f.size;
      }
      uploadedCount += 1;
    }
    setUploading(false);
    setNoteTitleInput('');
    setNoteInfoHtml('');
    setNoteLinkInput('');
    setNoteFiles([]);
    setShowAddForm(false);
    const savedPct =
      totalBefore > 0 ? Math.max(0, Math.round(((totalBefore - totalAfter) / totalBefore) * 100)) : 0;
    const compInfo =
      totalBefore > 0
        ? ` (Before: ${formatFileSize(totalBefore)} -> After: ${formatFileSize(totalAfter)} | Saved: ${savedPct}%)`
        : '';
    setSuccessMsg(`Saved Successfully (${uploadedCount} uploaded)${compInfo}`);
    await loadData();
  };

  const handleUploadVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || uploading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const linkCheck = validateExternalUrlInput(videoLinkInput);
    if (!linkCheck.valid) {
      setErrorMsg(linkCheck.error || 'Invalid link URL.');
      return;
    }

    setUploading(true);
    setVideoUploadProgress(
      videoFile
        ? {
            stage: 'preparing',
            percent: 1,
            label: 'Starting upload...',
          }
        : {
            stage: 'saving',
            percent: 60,
            label: 'Saving video entry...',
          }
    );
    const res = await uploadGoogleClassroomVideo({
      subjectId,
      title: videoTitleInput.trim(),
      relatedTopic: videoTopicInput.trim(),
      linkUrl: linkCheck.url,
      file: videoFile,
      isPublished: videoPublishNow,
      onProgress: (p) => {
        if (mountedRef.current) setVideoUploadProgress(p);
      },
    });
    setUploading(false);
    setVideoUploadProgress(null);

    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to upload video.');
      return;
    }

    setVideoTitleInput('');
    setVideoTopicInput('');
    setVideoLinkInput('');
    setVideoFile(null);
    setShowAddForm(false);
    setSuccessMsg('Saved Successfully');
    await loadData();
  };

  const handleViewNote = useCallback((item: GoogleClassroomItem) => {
    setErrorMsg(null);
    let attempt = 0;
    setViewingNote({
      title: item.title,
      url: '',
      onRetryUrl: async () => {
        attempt += 1;
        const res = await getClassroomNoteViewUrl(
          item,
          attempt > 1 ? { bypassCache: true } : undefined
        );
        return sanitizePdfViewUrl(res.url);
      },
    });
  }, []);

  const handleWatchVideo = useCallback(
    (item: GoogleClassroomItem) => {
      setErrorMsg(null);
      if (!item.filePath) {
        setErrorMsg(
          isAdmin
            ? `No video file attached to "${item.title}" yet. Click Edit to upload a video.`
            : 'Video file has not been uploaded for this item yet.'
        );
        return;
      }
      setWatchingVideo(item);
    },
    [isAdmin]
  );

  const handleOpenEdit = useCallback((item: GoogleClassroomItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditTopic(item.relatedTopic || '');
    setEditNoteHtml(item.noteHtml || '');
    setEditLink(item.linkUrl || '');
    setEditPublished(item.isPublished);
    setEditFile(null);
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
    setEditUploadProgress(
      editFile && editingItem.itemType === 'video'
        ? { stage: 'preparing', percent: 1, label: 'Starting video replacement...' }
        : null
    );

    const res = await updateGoogleClassroomItem({
      item: editingItem,
      title: editTitle,
      relatedTopic: editingItem.itemType === 'video' ? editTopic : undefined,
      noteHtml: editingItem.itemType === 'note' ? editNoteHtml : undefined,
      linkUrl: linkCheck.url,
      isPublished: editPublished,
      replacementFile: editFile,
      onProgress: (p) => {
        if (mountedRef.current) setEditUploadProgress(p);
      },
    });

    setSavingEdit(false);
    setEditUploadProgress(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save changes.');
      return;
    }

    setEditingItem(null);
    setEditFile(null);
    const compInfo = res.compression ? ` (${formatCompressionSummary(res.compression)})` : '';
    setSuccessMsg(`Saved Successfully${compInfo}`);
    await loadData();
  };

  const handleTogglePublish = useCallback(
    async (item: GoogleClassroomItem) => {
      if (!isAdmin) return;
      setTogglingPublishId(item.id);
      setErrorMsg(null);
      setSuccessMsg(null);
      const res = await toggleGoogleClassroomPublish(item, !item.isPublished);
      setTogglingPublishId(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to change publish status.');
        return;
      }
      setSuccessMsg(
        !item.isPublished
          ? `"${item.title}" is now Published and visible to students.`
          : `"${item.title}" moved to Draft (hidden from students).`
      );
      await loadData();
    },
    [isAdmin, loadData]
  );

  const handleRequestDelete = useCallback(
    (item: GoogleClassroomItem) => {
      if (!isAdmin) return;
      setPendingDeleteItem(item);
    },
    [isAdmin]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!isAdmin || !pendingDeleteItem) return;
    const target = pendingDeleteItem;
    setDeletingId(target.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await deleteGoogleClassroomItem(target);
    setDeletingId(null);
    setPendingDeleteItem(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to delete item.');
      return;
    }
    setSuccessMsg('Deleted successfully.');
    await loadData();
  }, [isAdmin, pendingDeleteItem, loadData]);

  // Reorder handlers for Notes PDFs & Videos
  const activeOrderedList = activeSubTab === 'notes' ? orderedNotePdfItems : orderedVideosList;
  const setActiveDraftOrder =
    activeSubTab === 'notes' ? setDraftNotesOrder : setDraftVideosOrder;
  const activeDraftOrder = activeSubTab === 'notes' ? draftNotesOrder : draftVideosOrder;

  const handleMoveItem = useCallback(
    (item: GoogleClassroomItem, direction: -1 | 1) => {
      if (!isAdmin) return;
      const list = item.itemType === 'note' ? orderedNotePdfItems : orderedVideosList;
      const keys = list.map((it) => it.id);
      const idx = keys.indexOf(item.id);
      const next = reorderKeysByStep(keys, idx, direction);
      if (next !== keys) {
        if (item.itemType === 'note') {
          setDraftNotesOrder(next);
        } else {
          setDraftVideosOrder(next);
        }
        setSuccessMsg(null);
      }
    },
    [isAdmin, orderedNotePdfItems, orderedVideosList]
  );

  const handleMoveItemLeft = useCallback(
    (item: GoogleClassroomItem) => handleMoveItem(item, -1),
    [handleMoveItem]
  );
  const handleMoveItemRight = useCallback(
    (item: GoogleClassroomItem) => handleMoveItem(item, 1),
    [handleMoveItem]
  );

  const handleDragStartItem = useCallback(
    (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin) return;
      setDraggedId(item.id);
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', item.id);
      } catch {
        // Ignore
      }
    },
    [isAdmin]
  );

  const handleDragOverItem = useCallback(
    (item: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin || !draggedId || draggedId === item.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dropTargetId !== item.id) {
        setDropTargetId(item.id);
      }
    },
    [isAdmin, draggedId, dropTargetId]
  );

  const handleDragLeaveItem = useCallback(() => {
    setDropTargetId(null);
  }, []);

  const handleDropItem = useCallback(
    (targetItem: GoogleClassroomItem, e: DragEvent<HTMLDivElement>) => {
      if (!isAdmin) return;
      e.preventDefault();
      const sourceId =
        draggedId ||
        (() => {
          try {
            return e.dataTransfer.getData('text/plain');
          } catch {
            return '';
          }
        })();
      setDraggedId(null);
      setDropTargetId(null);
      if (!sourceId || sourceId === targetItem.id) return;
      const list = targetItem.itemType === 'note' ? orderedNotePdfItems : orderedVideosList;
      const keys = list.map((it) => it.id);
      const fromIdx = keys.indexOf(sourceId);
      const toIdx = keys.indexOf(targetItem.id);
      const next = reorderKeysByIndex(keys, fromIdx, toIdx);
      if (next !== keys) {
        if (targetItem.itemType === 'note') {
          setDraftNotesOrder(next);
        } else {
          setDraftVideosOrder(next);
        }
        setSuccessMsg(null);
      }
    },
    [isAdmin, draggedId, orderedNotePdfItems, orderedVideosList]
  );

  const handleDragEndItem = useCallback(() => {
    setDraggedId(null);
    setDropTargetId(null);
  }, []);

  const handleSaveOrder = async () => {
    const scopeKey = activeSubTab === 'notes' ? notesOrderScopeKey : videosOrderScopeKey;
    const draft = activeSubTab === 'notes' ? draftNotesOrder : draftVideosOrder;
    if (!isAdmin || !draft || savingOrder) return;
    setSavingOrder(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await savePdfOrder(scopeKey, draft);
    setSavingOrder(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save order.');
      return;
    }
    if (activeSubTab === 'notes') {
      setSavedNotesOrder(draft);
      setDraftNotesOrder(null);
    } else {
      setSavedVideosOrder(draft);
      setDraftVideosOrder(null);
    }
    setSuccessMsg('Saved Successfully');
  };

  const visibleNotePdfs = useMemo(
    () => orderedNotePdfItems.slice(0, notesVisibleCount),
    [orderedNotePdfItems, notesVisibleCount]
  );
  const visibleVideos = useMemo(
    () => orderedVideosList.slice(0, videosVisibleCount),
    [orderedVideosList, videosVisibleCount]
  );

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

      {/* Sub-Tabs Bar + Admin Edit Sub-Tab Names Button */}
      {tabsLoading ? (
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex-1 min-w-[220px]">
            <div className="h-9 rounded-lg bg-slate-200 dark:bg-[#253066] animate-pulse" />
            <div className="h-9 rounded-lg bg-slate-200 dark:bg-[#253066] animate-pulse" />
          </div>
        </div>
      ) : (
        visibleSubTabs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div
              role="tablist"
              aria-label={`${subjectName} Google Classroom sections`}
              className={`grid ${
                visibleSubTabs.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              } gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex-1 min-w-[220px]`}
            >
              {visibleSubTabs.map((subTab) => {
                const isActive = activeSubTab === subTab.id;
                const isHidden = isAdmin && !subTab.isVisible;
                return (
                  <EditableButtonControl
                    key={subTab.id}
                    buttonId={`gc_${subjectId}__subtab_${subTab.id}`}
                    section={subjectName}
                    defaultLabel={subTab.label}
                    wrapperClassName="flex items-center gap-1 min-w-0"
                  >
                    {(label) => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => {
                          setActiveSubTab(subTab.id);
                          setShowAddForm(false);
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className={`flex-1 min-w-0 px-3 py-2 rounded-lg text-[12px] font-bold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                          isActive
                            ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                            : isHidden
                            ? 'text-[#64748B] dark:text-slate-400 hover:bg-white/70 dark:hover:bg-white/10'
                            : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                        }`}
                        style={
                          isActive
                            ? {
                                background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                              }
                            : undefined
                        }
                      >
                        {subTab.id === 'notes' ? (
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Film className="w-3.5 h-3.5 shrink-0" />
                        )}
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
              })}
            </div>

            {isAdmin && tabLabels && (
              <div className="flex items-center gap-2 shrink-0">
                <EditableButtonControl
                  buttonId={`gc_${subjectId}__${editingSubTabs ? 'close_subtabs' : 'manage_subtabs'}`}
                  section={subjectName}
                  defaultLabel={editingSubTabs ? 'Close Sub-Tabs' : 'Manage Sub-Tabs'}
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubTabs((prev) => !prev);
                        setNotesTabInput(tabLabels.notesTabLabel);
                        setVideosTabInput(tabLabels.videosTabLabel);
                        setNotesTabVisibleInput(tabLabels.notesTabVisible !== false);
                        setVideosTabVisibleInput(tabLabels.videosTabVisible !== false);
                        setErrorMsg(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>

                <EditableButtonControl
                  buttonId={`gc_${subjectId}__${
                    showAddForm
                      ? 'close_add_form'
                      : activeSubTab === 'notes'
                      ? 'add_pdf_note'
                      : 'upload_video'
                  }`}
                  section={subjectName}
                  defaultLabel={
                    showAddForm
                      ? 'Close Add Form'
                      : activeSubTab === 'notes'
                      ? 'Add PDF Note'
                      : 'Upload Video'
                  }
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
        )
      )}

      {/* Admin: Manage Sub-Tabs (Rename + Hide / Unhide) */}
      {isAdmin && editingSubTabs && (
        <form
          onSubmit={handleSaveSubTabNames}
          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3 shrink-0"
        >
          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
            Manage Sub-Tabs for {subjectName}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300">
                    Sub-Tab 1 Name (Notes)
                  </label>
                  {!notesTabVisibleInput && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      Hidden
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={savingTabNames}
                  onClick={() => void handleToggleGcSubTabVisibility('notes')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    !notesTabVisibleInput
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {!notesTabVisibleInput ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>{!notesTabVisibleInput ? 'Unhide Tab' : 'Hide Tab'}</span>
                </button>
              </div>
              <input
                type="text"
                value={notesTabInput}
                onChange={(e) => setNotesTabInput(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300">
                    Sub-Tab 2 Name (Videos)
                  </label>
                  {!videosTabVisibleInput && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      Hidden
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={savingTabNames}
                  onClick={() => void handleToggleGcSubTabVisibility('videos')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    !videosTabVisibleInput
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {!videosTabVisibleInput ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>{!videosTabVisibleInput ? 'Unhide Tab' : 'Hide Tab'}</span>
                </button>
              </div>
              <input
                type="text"
                value={videosTabInput}
                onChange={(e) => setVideosTabInput(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <EditableButtonControl
              buttonId={`gc_${subjectId}__subtabs_cancel`}
              section={subjectName}
              defaultLabel="Cancel"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setEditingSubTabs(false)}
                  className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId={`gc_${subjectId}__subtabs_save`}
              section={subjectName}
              defaultLabel="Update & Save"
            >
              {(label) => (
                <button
                  type="submit"
                  disabled={savingTabNames}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingTabNames ? 'Saving...' : label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        </form>
      )}

      {/* Admin: Upload Notes PDF OR Upload HD Video Form (ALL fields optional) */}
      {isAdmin && showAddForm && tabLabels && (
        activeSubTab === 'notes' ? (
          <form
            onSubmit={handleUploadNotes}
            className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
          >
            <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
              Add to {tabLabels.notesTabLabel} (All fields optional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={noteTitleInput}
                onChange={(e) => setNoteTitleInput(e.target.value)}
                placeholder={
                  noteFiles.length > 1
                    ? 'Base title (Optional)'
                    : 'Title (Optional)'
                }
                className="sm:col-span-7 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <label className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {noteFiles.length === 0
                    ? 'Choose PDF(s) (Optional)'
                    : noteFiles.length === 1
                    ? noteFiles[0].name
                    : `${noteFiles.length} PDFs selected`}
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
                    setNoteFiles(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <RichTextEditor
              value={noteInfoHtml}
              onChange={setNoteInfoHtml}
              placeholder="Information / Notes Text (Optional)..."
              minRows={2}
            />

            <input
              type="url"
              value={noteLinkInput}
              onChange={(e) => setNoteLinkInput(e.target.value)}
              placeholder="External Link (Optional, e.g. https://...)"
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notePublishNow}
                  onChange={(e) => setNotePublishNow(e.target.checked)}
                  className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
                />
                <span>Publish immediately for students</span>
              </label>

              <EditableButtonControl
                buttonId={`gc_${subjectId}__notes_${notePublishNow ? 'save_publish' : 'save_draft'}`}
                section={subjectName}
                defaultLabel={notePublishNow ? 'Save & Publish' : 'Save as Draft'}
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Saving...' : label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleUploadVideo}
            className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
          >
            <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
              Add / Upload Video to {tabLabels.videosTabLabel} (All fields optional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={videoTitleInput}
                onChange={(e) => setVideoTitleInput(e.target.value)}
                placeholder="1) Video Name / Title (Optional)"
                className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <input
                type="text"
                value={videoTopicInput}
                onChange={(e) => setVideoTopicInput(e.target.value)}
                placeholder="2) Related To / Subject / Topic (Optional)"
                className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <label className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {videoFile ? videoFile.name : 'Choose Video (Optional)'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    const picked = e.target.files?.[0] || null;
                    setErrorMsg(null);
                    if (picked) {
                      const check = validateVideoFile(picked);
                      if (!check.valid) {
                        setErrorMsg(check.error || 'Invalid video file.');
                        e.target.value = '';
                        return;
                      }
                    }
                    setVideoFile(picked);
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <input
              type="url"
              value={videoLinkInput}
              onChange={(e) => setVideoLinkInput(e.target.value)}
              placeholder="External Link (Optional, e.g. https://...)"
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                All fields are optional. Videos up to 500 MB (150+ MB supported) automatically optimize to crisp 720p HD.
              </p>
              {videoFile && !uploading && (
                <button
                  type="button"
                  onClick={() => setVideoFile(null)}
                  className="text-[11.5px] font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                >
                  Clear Video
                </button>
              )}
            </div>

            {uploading && videoUploadProgress && (
              <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#0F172A] dark:text-slate-200">
                  <span className="truncate">{videoUploadProgress.label}</span>
                  <span className="text-[#7C3AED] shrink-0 ml-2">
                    {videoUploadProgress.percent}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] dark:bg-[#253066] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${videoUploadProgress.percent}%`,
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoPublishNow}
                  onChange={(e) => setVideoPublishNow(e.target.checked)}
                  className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
                />
                <span>Publish ON immediately for students (you can toggle ON/OFF anytime)</span>
              </label>

              <EditableButtonControl
                buttonId={`gc_${subjectId}__videos_${videoPublishNow ? 'save_publish' : 'save_draft'}`}
                section={subjectName}
                defaultLabel={videoPublishNow ? 'Save & Publish' : 'Save as Draft'}
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploading
                        ? `${videoUploadProgress?.percent ?? 0}% Processing...`
                        : label}
                    </span>
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        )
      )}

      {/* Admin-only SAVE ORDER bar when reordering Notes PDFs or Videos */}
      {isAdmin && activeDraftOrder !== null && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[12px] font-bold text-amber-900 dark:text-amber-200">
            Order changed ({activeOrderedList.length} items). Click SAVE ORDER so students see this order.
          </span>
          <div className="flex items-center gap-2">
            <EditableButtonControl
              buttonId={`gc_${subjectId}__discard_order`}
              section={subjectName}
              defaultLabel="Discard"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={savingOrder}
                  onClick={() => setActiveDraftOrder(null)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#CBD5E1] dark:border-[#2A356B] text-[12px] font-semibold text-[#475569] dark:text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId={`gc_${subjectId}__save_order`}
              section={subjectName}
              defaultLabel="SAVE ORDER"
            >
              {(label) => (
                <button
                  type="button"
                  disabled={savingOrder}
                  onClick={() => void handleSaveOrder()}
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

      {/* Content Area */}
      {(tabsLoading || loading) && items.length === 0 ? (
        isAdmin || activeSubTab === 'videos' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="w-full max-w-[288px] rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 space-y-2.5 animate-pulse"
              >
                <div className="w-full h-[238px] rounded-lg bg-slate-200 dark:bg-[#253066]" />
                <div className="h-4 w-3/4 mx-auto rounded bg-slate-200 dark:bg-[#253066]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2" aria-label="Loading notes">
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
      ) : visibleSubTabs.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
          No Google Classroom Notes or Videos published for {subjectName} yet.
        </div>
      ) : activeSubTab === 'notes' ? (
        notesList.length === 0 ? (
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
            No notes uploaded in {tabLabels?.notesTabLabel || 'Notes'} yet.
          </div>
        ) : (
          <div className="space-y-4">
            {/* 1) Info Text + Link ON TOP */}
            {noteInfoItems.length > 0 && (
              <div className="space-y-2.5">
                {noteInfoItems.map((item) => {
                  const safeUrl = sanitizeStudentExternalUrl(item.linkUrl, isAdmin);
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
                            {stripPdfExtension(item.title)}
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
                              disabled={togglingPublishId === item.id}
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
                              aria-label={`Edit ${item.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleRequestDelete(item)}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                              aria-label={`Delete ${item.title}`}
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

            {/* 2) Ordered Note PDF Cards BELOW */}
            {orderedNotePdfItems.length > 0 && (
              <div
                className={
                  isAdmin
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                    : 'flex flex-col gap-2'
                }
              >
                {visibleNotePdfs.map((item) => {
                  const fullIdx = orderedNotePdfItems.findIndex((x) => x.id === item.id);
                  return (
                    <MemoClassroomNoteCard
                      key={item.id}
                      item={item}
                      subjectName={subjectName}
                      isAdmin={isAdmin}
                      deleting={deletingId === item.id}
                      togglingPublish={togglingPublishId === item.id}
                      canMoveLeft={fullIdx > 0}
                      canMoveRight={fullIdx >= 0 && fullIdx < orderedNotePdfItems.length - 1}
                      isDragging={draggedId === item.id}
                      isDropTarget={dropTargetId === item.id}
                      onView={handleViewNote}
                      onEdit={handleOpenEdit}
                      onTogglePublish={handleTogglePublish}
                      onDelete={handleRequestDelete}
                      onMoveLeft={handleMoveItemLeft}
                      onMoveRight={handleMoveItemRight}
                      onDragStartItem={handleDragStartItem}
                      onDragOverItem={handleDragOverItem}
                      onDragLeaveItem={handleDragLeaveItem}
                      onDropItem={handleDropItem}
                      onDragEndItem={handleDragEndItem}
                    />
                  );
                })}
              </div>
            )}

            {orderedNotePdfItems.length > ITEMS_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                  Showing {visibleNotePdfs.length} of {orderedNotePdfItems.length} PDFs
                </span>
                {notesVisibleCount < orderedNotePdfItems.length && (
                  <EditableButtonControl
                    buttonId={`gc_${subjectId}__load_more_notes`}
                    section={subjectName}
                    defaultLabel="Load More"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() =>
                          setNotesVisibleCount((prev) => prev + ITEMS_PAGE_SIZE)
                        }
                        className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        {label} ({orderedNotePdfItems.length - notesVisibleCount} more)
                      </button>
                    )}
                  </EditableButtonControl>
                )}
              </div>
            )}
          </div>
        )
      ) : orderedVideosList.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
          No videos uploaded in {tabLabels?.videosTabLabel || 'Videos'} yet.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleVideos.map((item) => {
              const fullIdx = orderedVideosList.findIndex((x) => x.id === item.id);
              return (
                <MemoClassroomVideoCard
                  key={item.id}
                  item={item}
                  subjectName={subjectName}
                  isAdmin={isAdmin}
                  deleting={deletingId === item.id}
                  togglingPublish={togglingPublishId === item.id}
                  canMoveLeft={fullIdx > 0}
                  canMoveRight={fullIdx >= 0 && fullIdx < orderedVideosList.length - 1}
                  isDragging={draggedId === item.id}
                  isDropTarget={dropTargetId === item.id}
                  onWatch={handleWatchVideo}
                  onEdit={handleOpenEdit}
                  onTogglePublish={handleTogglePublish}
                  onDelete={handleRequestDelete}
                  onMoveLeft={handleMoveItemLeft}
                  onMoveRight={handleMoveItemRight}
                  onDragStartItem={handleDragStartItem}
                  onDragOverItem={handleDragOverItem}
                  onDragLeaveItem={handleDragLeaveItem}
                  onDropItem={handleDropItem}
                  onDragEndItem={handleDragEndItem}
                />
              );
            })}
          </div>

          {orderedVideosList.length > ITEMS_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                Showing {visibleVideos.length} of {orderedVideosList.length} Videos
              </span>
              {videosVisibleCount < orderedVideosList.length && (
                <EditableButtonControl
                  buttonId={`gc_${subjectId}__load_more_videos`}
                  section={subjectName}
                  defaultLabel="Load More"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() =>
                        setVideosVisibleCount((prev) => prev + ITEMS_PAGE_SIZE)
                      }
                      className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {label} ({orderedVideosList.length - videosVisibleCount} more)
                    </button>
                  )}
                </EditableButtonControl>
              )}
            </div>
          )}
        </div>
      )}

      {/* Admin Edit Note / Video Modal */}
      {isAdmin && editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editingItem.itemType === 'video' ? 'Video' : 'PDF Note'}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                {editingItem.itemType === 'video' ? 'Edit Video Details' : 'Edit PDF Note'}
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

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                {editingItem.itemType === 'video' ? 'Video Name / Title (Optional)' : 'Title (Optional)'}
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Optional"
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            {editingItem.itemType === 'video' ? (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                  Related To / Subject / Topic (Optional)
                </label>
                <input
                  type="text"
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                  Information / Notes Text (Optional)
                </label>
                <RichTextEditor
                  value={editNoteHtml}
                  onChange={setEditNoteHtml}
                  placeholder="Optional notes or details..."
                  minRows={2}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                External Link (Optional)
              </label>
              <input
                type="url"
                value={editLink}
                onChange={(e) => setEditLink(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                {editingItem.itemType === 'video'
                  ? 'Upload / Replace Video File (Optional)'
                  : 'Replace PDF File (Optional)'}
              </label>
              <label className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editFile
                    ? editFile.name
                    : editingItem.fileName
                    ? `Keep existing (${editingItem.fileName})`
                    : 'Choose Video (Optional)'}
                </span>
                <input
                  type="file"
                  accept={
                    editingItem.itemType === 'video'
                      ? 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v'
                      : 'application/pdf,.pdf'
                  }
                  onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                    const picked = e.target.files?.[0] || null;
                    setErrorMsg(null);
                    if (picked) {
                      if (editingItem.itemType === 'note') {
                        const v = await validatePdfFile(picked);
                        if (!v.valid) {
                          setErrorMsg(v.error || 'Invalid PDF file.');
                          e.target.value = '';
                          return;
                        }
                      } else {
                        const v = validateVideoFile(picked);
                        if (!v.valid) {
                          setErrorMsg(v.error || 'Invalid video file.');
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

            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editPublished}
                onChange={(e) => setEditPublished(e.target.checked)}
                className="w-4 h-4 accent-[#7C3AED] cursor-pointer"
              />
              <span>Published (Visible to Students)</span>
            </label>

            {savingEdit && editUploadProgress && (
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#0F172A] dark:text-slate-200">
                  <span className="truncate">{editUploadProgress.label}</span>
                  <span className="text-[#7C3AED] shrink-0 ml-2">
                    {editUploadProgress.percent}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] dark:bg-[#253066] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${editUploadProgress.percent}%`,
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId={`gc_${subjectId}__edit_cancel`}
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
                buttonId={`gc_${subjectId}__edit_save`}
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
                    {savingEdit
                      ? editUploadProgress
                        ? `${editUploadProgress.percent}% Saving...`
                        : 'Saving...'
                      : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      {/* Non-Downloadable In-App PDF Viewer Modal for Google Classroom Notes */}
      {viewingNote && (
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
            title={viewingNote.title}
            url={viewingNote.url}
            isAdmin={isAdmin}
            hideDownload={true}
            onRetryUrl={viewingNote.onRetryUrl}
            onClose={() => setViewingNote(null)}
          />
        </Suspense>
      )}

      {/* Non-Downloadable Stream-Only In-App Video Player Modal */}
      {watchingVideo && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 text-white text-sm font-semibold">
              <div className="px-5 py-3 rounded-xl bg-[#11183C] border border-white/15 flex items-center gap-2.5 shadow-xl">
                <div className="w-5 h-5 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
                <span>Loading Video...</span>
              </div>
            </div>
          }
        >
          <VideoPlayerModal
            item={watchingVideo}
            isAdmin={isAdmin}
            onClose={() => setWatchingVideo(null)}
          />
        </Suspense>
      )}

      {/* Admin Delete Confirmation Modal */}
      <ConfirmDeleteModal
        open={Boolean(isAdmin && pendingDeleteItem)}
        title="Delete Item"
        message="Are you sure?"
        itemLabel={pendingDeleteItem?.title}
        confirmText="Yes"
        cancelText="No"
        loading={Boolean(deletingId)}
        onCancel={() => {
          if (!deletingId) setPendingDeleteItem(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
