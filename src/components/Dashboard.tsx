import { Component, Fragment, Suspense, useState, useEffect, useMemo, useRef, useCallback, memo, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import {
  Home,
  BookOpen,
  Bell,
  GraduationCap,
  MessageSquare,
  User,
  LogOut,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  ArrowRight,
  Users,
  Megaphone,
  Zap,
  Calendar,
  Menu,
  X,
  ArrowLeft,
  Star,
  ShieldCheck,
  Trash2,
  Plus,
  Pencil,
  ClipboardCheck,
  ClipboardList,
  Award,
  FileText,
  Upload,
  Eye,
  Download,
  Send,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Bookmark,
  RotateCcw,
  XCircle,
  Paperclip,
  GripVertical,
  GripHorizontal,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  EyeOff,
  SlidersHorizontal,
  Check,
  ShieldBan,
  Archive,
  Radio,
  Fingerprint,
  Music,
  Activity,
  ShieldAlert,
  Video,
  Play,
} from 'lucide-react';
const SubjectDetailView = lazyWithRetry(() => import('./SubjectDetailView'));
import { EditableButtonControl } from './EditableButtonLabel';
const SubjectAudioMessageSection = lazyWithRetry(() => import('./SubjectAudioMessageSection'));
const CustomTabContentView = lazyWithRetry(() => import('./CustomTabContentView'));
const StudentResultView = lazyWithRetry(() => import('./StudentResultView'));
const SuperAdminView = lazyWithRetry(() => import('./SuperAdminView'));
const AdminPdfCompressorPanel = lazyWithRetry(() => import('./AdminPdfCompressorPanel'));
const AdminLiveAnnouncementSection = lazyWithRetry(() => import('./AdminLiveAnnouncementSection'));
const AdminDashboardAnnouncementSection = lazyWithRetry(() => import('./AdminDashboardAnnouncementSection'));
const AdminAudioClipSection = lazyWithRetry(() => import('./AdminAudioClipSection'));
const AdminProfileInstructionEditor = lazyWithRetry(() => import('./AdminProfileInstructionEditor'));
const AdminAdvertisementSection = lazyWithRetry(() => import('./AdminAdvertisementSection'));
const AdminMcqInstructionsSection = lazyWithRetry(() => import('./AdminMcqInstructionsSection'));
const AdminAccountTrackingSection = lazyWithRetry(() => import('./AdminAccountTrackingSection'));
const AdminSecurityAlertsSection = lazyWithRetry(() => import('./AdminSecurityAlertsSection'));
const FoundersSignatureSection = lazyWithRetry(() => import('./FoundersSignatureSection'));
const MeetingSection = lazyWithRetry(() => import('./meetings/MeetingSection'));
import {
  fetchMeetingSettings,
  subscribeMeetingSettings,
  type MeetingSettings,
} from '../lib/meetings';
import StudentDashboardAudioButton, {
  DASHBOARD_CLIP_TRACK_KEY,
} from './StudentDashboardAudioButton';
import { RichTextEditor, RichTextDisplay, stripRichText } from './RichText';
import { ExamLoginScreen } from './exam/ExamLoginScreen';
import { ExamInstructionsScreen } from './exam/ExamInstructionsScreen';
import { ExamInterface } from './exam/ExamInterface';
import { ExamResultScreen } from './exam/ExamResultScreen';
import type {
  ExamAttemptResult,
  ExamPaper,
  SavedExamProgress,
  StudentSession,
} from '../types/exam';
import {
  formatSeatNoFromRoll,
  getSavedProgress,
  getStudentProfile,
} from '../utils/examStorage';
import type {
  UniversalPublishPreview,
  UniversalPublishActionResult,
} from './UniversalPublishModal';
const UniversalPublishModal = lazyWithRetry(() => import('./UniversalPublishModal'));
import LicenseTab from './LicenseTab';
const AdminLicensePanel = lazyWithRetry(() => import('./AdminLicensePanel'));
import {
  ensureOrHeartbeatStudentTracking,
  getActiveTrackingSession,
} from '../lib/accountTracking';
import {
  DEFAULT_LICENSE_VALID_TILL,
  fetchMyLicense,
  fetchAdminStudentLicenses,
  formatLicenseValidityDisplay,
  approveStudentLicense,
  rejectStudentLicense,
  updateStudentLicense,
} from '../lib/license';
import type {
  AdminStudentLicenseRecord,
  StudentLicenseView,
} from '../types/license';
import {
  buildStudentProfilePayload,
  fetchResultNotificationsFromServer,
  markResultNotificationsReadOnServer,
  RESULT_UPDATES_CHANNEL,
  syncStudentProfileToStorage,
} from '../lib/storage';
import type { ResultUpdateNotification } from '../types/result';
import {
  ATTACHED_HOLIDAY_RECORDS,
  fetchHolidays,
  createHoliday,
  updateHoliday,
  withdrawHoliday,
  restoreHoliday,
  subscribeHolidays,
  type HolidayRecord,
} from '../lib/holidays';
import {
  DEFAULT_MENU_ORDER,
  readLocalSidebarMenuConfig,
  fetchSidebarMenuConfig,
  saveSidebarMenuConfig,
  subscribeSidebarMenuConfig,
  normalizeSidebarMenuConfig,
  createCustomMenuTabId,
  isCustomMenuId,
  resolveSidebarTabLabel,
  type CustomMenuTabId,
  type CustomSidebarTab,
  type SidebarMenuConfig,
  type SidebarMenuTabId,
} from '../lib/menuConfig';
import { deleteAllContentForTabs } from '../lib/customTabContent';
import {
  fetchSubjectTabsConfigStore,
  getInstantSubjectTabsStore,
  getSubjectTabsConfigForContext,
  isSubjectTabVisible,
  prefetchSubjectTabsConfigStore,
  saveSubjectTabsForSubject,
  subscribeSubjectTabsConfig,
  type SubjectTabsConfigStore,
} from '../lib/subjectTabsConfig';
import {
  fetchApprovedAnnouncements,
  fetchAllAnnouncements,
  createApprovedAnnouncement,
  approveAnnouncement,
  rejectAnnouncement,
  revokeAnnouncement,
  updateAnnouncementMessage,
  deleteAnnouncement,
  fetchMyReadAnnouncementIds,
  markAnnouncementRead,
  markAllAnnouncementsRead,
  subscribeAnnouncements,
  subscribeAnnouncementReads,
  type AnnouncementRecord,
} from '../lib/announcements';
import {
  type EvsProjectItem,
  type ExaminationTimetable,
  type ExamTimetableType,
  type StudentQueryRecord,
  fetchEvsProjectItems,
  createEvsInstruction,
  updateEvsInstruction,
  uploadEvsProjectFile,
  updateEvsProjectFile,
  createEvsFileFromExisting,
  deleteEvsProjectItem,
  saveEvsItemsDisplayOrder,
  subscribeEvsProjectItems,
  fetchExaminationTimetables,
  uploadExaminationTimetable,
  updateExaminationTimetable,
  createExaminationTimetableFromExisting,
  deleteExaminationTimetable,
  subscribeExaminationTimetables,
  saveExamPortionFromExisting,
  fetchPrivateQueries,
  sendPrivateStudentQuery,
  replyToStudentQuery,
  updateDoubtQueryAttachmentAdmin,
  getDoubtAttachmentViewUrl,
  validateDoubtAttachmentFile,
  markStudentQueryAdminSeen,
  markStudentQueryReplySeen,
  subscribePrivateQueries,
  getStudentQueryStatus,
  normalizeDoubtTextInput,
  sortStudentQueriesChronological,
  upsertStudentQueryRecord,
  getHubFileViewUrl,
  downloadHubFile,
  isVideoFile,
  isVideoFilePath,
  stripMediaExtension,
} from '../lib/hubContent';
import {
  isExternalVideoRedirectUrl,
  normalizeVideoMimeType,
} from '../lib/mediaOptimizer';
import type { GoogleClassroomItem } from '../lib/googleClassroom';
const PdfViewerModal = lazyWithRetry(() => import('./PdfViewerModal'));
const VideoPlayerModal = lazyWithRetry(() => import('./VideoPlayerModal'));
import ProtectedCanvasImage from './ProtectedCanvasImage';
import PdfCard from './PdfCard';
import {
  stripPdfExtension,
  publishSubjectPaperFromDraft,
  createMcqTest,
  type McqQuestion,
  type PaperCategory,
} from '../lib/subjectResources';
import {
  fetchContentDrafts,
  saveContentDraft,
  updateContentDraft,
  deleteContentDraft,
  subscribeContentDrafts,
  uploadDraftFile,
  type ContentDraftRecord,
} from '../lib/drafts';
import {
  supabase,
  type StudentProfile,
  type AdminProfile,
  type RuleRegulation,
  PROFILE_DIVISIONS,
  PROFILE_BATCHES,
  deriveSeatNumberFromRollInput,
  validateStudentProfileInput,
  calculateProgressPercent,
  getStoredCompletedChapterIds,
  syncStudentActivity,
  updateStudentProfileDetails,
  unlockStudentProfile,
  setStudentApprovalStatus,
  superAdminUpdateStudentProfile,
  fetchRulesRegulations,
  subscribeRulesRegulations,
  createRuleRegulation,
  updateRuleRegulation,
  deleteRuleRegulation,
  fetchAllStudents,
  subscribeAllStudents,
  deleteStudentRecord,
  isExplicitAdminRole,
} from '../lib/supabase';
import {
  fetchBlockedStudents,
  readLocalBlockedStudents,
  isStudentBlockedInStore,
  blockStudentAccount,
  unblockStudentAccount,
  syncBlockedStudentStorageEntry,
  removeLocalBlockedStudent,
  subscribeBlockedStudents,
  fetchAdminAuditLogs,
  type BlockedStudentsStore,
  type AdminAuditLogEntry,
} from '../lib/blockedStudents';
import {
  fetchLoginRestrictions,
  readLocalLoginRestrictions,
  isEmailRestrictedInMap,
  setStudentLoginRestriction,
  removeStudentLoginRestriction,
  subscribeLoginRestrictions,
  type LoginRestrictionsMap,
} from '../lib/loginRestrictions';
import { sanitizePdfViewUrl, validatePdfFile } from '../lib/pdfUtils';
import {
  type SubjectItem,
} from '../constants/studyData';
import {
  fetchSubjectsCatalog,
  readLocalSubjectsCatalog,
  saveSubjectsCatalog,
  slugifySubjectId,
  subscribeSubjectsCatalog,
  SUBJECT_COLOR_PRESETS,
  SUBJECT_ICON_OPTIONS,
} from '../lib/subjectsCatalog';
import SubjectLogo from './SubjectLogo';
import {
  DEFAULT_GLOBAL_THEME,
  fetchGlobalThemeMode,
  readLocalGlobalThemeMode,
  saveGlobalThemeMode,
  subscribeGlobalThemeMode,
  type GlobalThemeMode,
} from '../lib/themeConfig';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import { clearStaleSubjectTabsCache } from '../lib/subjectTabsConfig';
import { syncAllChapterMcqTestsForAdmin } from '../lib/subjectResources';
import { clearStalePyqTabsCache } from '../lib/pyqSubTabs';
import { clearStaleGcTabsCache } from '../lib/googleClassroom';
import { clearStaleCustomTabCache } from '../lib/customTabContent';
import {
  applySavedOrder,
  fetchPdfOrder,
  getInstantPdfOrder,
  reorderKeysByIndex,
  reorderKeysByStep,
  savePdfOrder,
  subscribePdfOrder,
} from '../lib/pdfOrder';
import {
  parseContentWithLink,
  sanitizeExternalUrl,
  sanitizeStudentExternalUrl,
  validateExternalUrlInput,
} from '../lib/urlUtils';
import {
  fetchLiveTickerConfig,
  getPublishedTickerLinesForDisplay,
  readLocalLiveTickerConfig,
  subscribeLiveTickerConfig,
  type LiveTickerConfig,
} from '../lib/liveTicker';
import LiveTickerBar from './LiveTickerBar';
import {
  fetchDashboardAnnouncementConfig,
  getPublishedDashboardAnnouncements,
  readLocalDashboardAnnouncementConfig,
  subscribeDashboardAnnouncementConfig,
  type DashboardAnnouncementConfig,
} from '../lib/dashboardAnnouncement';
import {
  fetchProfileInstructionConfig,
  readLocalProfileInstructionConfig,
  subscribeProfileInstructionConfig,
  type ProfileInstructionConfig,
} from '../lib/profileInstruction';
import {
  fetchAudioClipConfig,
  isStudentAudioPlayable,
  readLocalAudioClipConfig,
  revokeCachedAudioClipBlobUrls,
  subscribeAudioClipConfig,
  type AudioClipConfig,
} from '../lib/audioClip';
import { revokeSubjectAudioBlobUrls } from '../lib/subjectAudioMessages';
import {
  stopAllBackgroundAudio,
  stopBackgroundAudioIfMatches,
} from '../lib/backgroundAudioManager';
import {
  fetchUnreviewedSecurityAlertCount,
  SECURITY_EVENT_META,
  subscribeSecurityAlerts,
  type SecurityAlertEventType,
} from '../lib/securityAlerts';

type NavTab =
  | SidebarMenuTabId
  | 'founders_signature'
  | 'evs_project'
  | 'rules'
  | 'dashboard_announcement'
  | 'audio_clip'
  | 'live_announcement'
  | 'advertisement'
  | 'mcq_instructions'
  | 'account_tracking'
  | 'security_alerts';

type DashboardProps =
  | {
      role?: 'student';
      student: StudentProfile;
      onStudentChange: (updated: StudentProfile) => void;
      onLogout: () => void;
    }
  | {
      role: 'admin';
      admin: AdminProfile;
      onLogout: () => void;
    };

const BANNER_IMAGE = '/src/assets/images/dashboard_banner_campus_1795871019126.jpg';
const EVS_PDF_PAGE_SIZE = 9;

function DashboardSubViewFallback() {
  return (
    <div className="flex-1 min-h-[240px] flex items-center justify-center rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61]">
      <div className="w-7 h-7 rounded-full border-3 border-[#2979FF] border-t-transparent animate-spin" />
    </div>
  );
}

class ExamOverlayErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void; onExit: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; onRetry: () => void; onExit: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unable to load the test screen. Please tap Retry.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#dce4f0] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border-2 border-[#7f9db9] shadow-2xl p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Unable to start test</h2>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onRetry();
                }}
                className="px-5 py-2 rounded-lg bg-[#0a368a] hover:bg-[#082c70] text-white text-sm font-bold cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={this.props.onExit}
                className="px-5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface MemoEvsPdfCardProps {
  item: EvsProjectItem;
  isAdmin: boolean;
  deleting: boolean;
  onOpenHubFile: (filePath: string, title: string, storageBucket?: string) => void;
  onEdit: (item: EvsProjectItem) => void;
  onDelete: (item: EvsProjectItem) => void;
  showReorderControls?: boolean;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  draggable?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: DragEvent<HTMLElement>) => void;
  onDragLeave?: () => void;
  onDrop?: (e: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
  isDropTarget?: boolean;
}

const MemoEvsPdfCard = memo(function MemoEvsPdfCard({
  item,
  isAdmin,
  deleting,
  onOpenHubFile,
  onEdit,
  onDelete,
  showReorderControls = false,
  canMoveLeft = false,
  canMoveRight = false,
  onMoveLeft,
  onMoveRight,
  draggable = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  isDragging = false,
  isDropTarget = false,
}: MemoEvsPdfCardProps) {
  const cardTitle = item.display_title || stripPdfExtension(item.title);
  const handleResolveUrl = useCallback(async () => {
    if (!item.file_path) return null;
    const res = await getHubFileViewUrl(item.file_path, item.storage_bucket);
    return res.url;
  }, [item.file_path, item.storage_bucket]);

  const handleView = useCallback(() => {
    if (!item.file_path) return;
    onOpenHubFile(item.file_path, isAdmin ? item.title : cardTitle, item.storage_bucket);
  }, [item.file_path, item.title, item.storage_bucket, isAdmin, cardTitle, onOpenHubFile]);

  const handleEdit = useCallback(() => {
    onEdit(item);
  }, [item, onEdit]);

  const handleDownload = useCallback(() => {
    if (!item.file_path) return;
    void downloadHubFile(
      item.file_path,
      item.file_name || `${item.title}.pdf`,
      item.storage_bucket
    );
  }, [item.file_path, item.file_name, item.title, item.storage_bucket]);

  const handleDelete = useCallback(() => {
    onDelete(item);
  }, [item, onDelete]);

  return (
    <PdfCard
      title={cardTitle}
      fileName={item.file_name}
      externalUrl={item.linkUrl}
      cacheKey={`${item.id}:${item.file_path || ''}`}
      buttonIdPrefix={`evs_pdf_${item.id}`}
      sectionName="EVS"
      pdfId={item.id}
      resolveUrl={handleResolveUrl}
      isAdmin={isAdmin}
      onView={handleView}
      onEdit={isAdmin ? handleEdit : undefined}
      onDownload={isAdmin && item.file_path ? handleDownload : undefined}
      onDelete={isAdmin ? handleDelete : undefined}
      deleting={deleting}
      showReorderControls={showReorderControls}
      canMoveLeft={canMoveLeft}
      canMoveRight={canMoveRight}
      onMoveLeft={onMoveLeft}
      onMoveRight={onMoveRight}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      isDragging={isDragging}
      isDropTarget={isDropTarget}
    />
  );
});

interface MemoExamTimetablePdfCardProps {
  item: ExaminationTimetable;
  isAdmin: boolean;
  deleting: boolean;
  onOpenHubFile: (filePath: string, title: string, storageBucket?: string) => void;
  onEdit: (item: ExaminationTimetable) => void;
  onDelete: (item: ExaminationTimetable) => void;
}

const MemoExamTimetablePdfCard = memo(function MemoExamTimetablePdfCard({
  item,
  isAdmin,
  deleting,
  onOpenHubFile,
  onEdit,
  onDelete,
}: MemoExamTimetablePdfCardProps) {
  const cardTitle = item.display_title || stripPdfExtension(item.title);
  const handleResolveUrl = useCallback(async () => {
    if (!item.file_path) return null;
    const res = await getHubFileViewUrl(item.file_path, item.storage_bucket);
    return res.url;
  }, [item.file_path, item.storage_bucket]);

  const handleView = useCallback(() => {
    if (!item.file_path) return;
    onOpenHubFile(item.file_path, isAdmin ? item.title : cardTitle, item.storage_bucket);
  }, [item.file_path, item.title, item.storage_bucket, isAdmin, cardTitle, onOpenHubFile]);

  const handleEdit = useCallback(() => {
    onEdit(item);
  }, [item, onEdit]);

  const handleDownload = useCallback(() => {
    if (!item.file_path) return;
    void downloadHubFile(
      item.file_path,
      item.file_name || `${item.title}.pdf`,
      item.storage_bucket
    );
  }, [item.file_path, item.file_name, item.title, item.storage_bucket]);

  const handleDelete = useCallback(() => {
    onDelete(item);
  }, [item, onDelete]);

  return (
    <PdfCard
      title={cardTitle}
      fileName={item.file_name}
      cacheKey={`${item.id}:${item.file_path || ''}`}
      buttonIdPrefix={`exam_timetable_${item.id}`}
      sectionName="Examination"
      pdfId={item.id}
      resolveUrl={handleResolveUrl}
      isAdmin={isAdmin}
      onView={handleView}
      onEdit={isAdmin ? handleEdit : undefined}
      onDownload={isAdmin && item.file_path ? handleDownload : undefined}
      onDelete={isAdmin ? handleDelete : undefined}
      deleting={deleting}
    />
  );
});

function SubjectCardLogo({ iconKey, size = 'md' }: { iconKey: SubjectItem['iconKey']; size?: 'sm' | 'md' }) {
  return <SubjectLogo iconKey={iconKey} size={size} />;
}

export default function Dashboard(props: DashboardProps) {
  const admin: AdminProfile | null =
    props.role === 'admin' && isExplicitAdminRole(props.admin.role)
      ? props.admin
      : null;
  const isAdmin = Boolean(admin);
  const isSuperAdmin = (admin?.role || '').toLowerCase() === 'super_admin';
  const student: StudentProfile | null = props.role === 'admin' ? null : props.student;
  const onStudentChange = props.role === 'admin' ? undefined : props.onStudentChange;
  const onLogout = props.onLogout;

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [mcqFullTestMode, setMcqFullTestMode] = useState(false);
  const [subjectTabRequest, setSubjectTabRequest] = useState<{
    kind: 'mcq';
    nonce: number;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [unreviewedSecurityAlertsCount, setUnreviewedSecurityAlertsCount] = useState(0);
  const [meetingSettings, setMeetingSettings] = useState<MeetingSettings>({
    id: 'default',
    tabName: 'Meeting',
    isPublished: false,
  });

  useEffect(() => {
    let active = true;
    void fetchMeetingSettings().then((res) => {
      if (active && res.ok) setMeetingSettings(res.settings);
    });
    const unsub = subscribeMeetingSettings((next) => {
      if (active) setMeetingSettings(next);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'subjects' || !selectedSubjectId) {
      setMcqFullTestMode(false);
    }
    if (!isAdmin && student && !getActiveTrackingSession()) {
      void ensureOrHeartbeatStudentTracking(student);
    }
  }, [activeTab, selectedSubjectId, isAdmin, student]);

  // Background warmup for My Subjects (Change 2: instant subject open without loading stall)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const warmSubjects = () => {
      if (cancelled) return;
      prefetchSubjectTabsConfigStore();
      void import('./SubjectDetailView').catch(() => {});
      void import('./PyqSubTabsSection').catch(() => {});
      void import('./CustomTabContentView').catch(() => {});
      void import('./McqTestSection').catch(() => {});
    };
    const timer = window.setTimeout(warmSubjects, activeTab === 'subjects' ? 0 : 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab]);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [globalTheme, setGlobalTheme] = useState<GlobalThemeMode>(() =>
    readLocalGlobalThemeMode()
  );
  const [draftGlobalTheme, setDraftGlobalTheme] = useState<GlobalThemeMode>(() =>
    readLocalGlobalThemeMode()
  );
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeFeedback, setThemeFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const isDark = globalTheme === 'dark';

  // Admin-controlled News-Style Live Announcement Ticker
  const [liveTickerConfig, setLiveTickerConfig] = useState<LiveTickerConfig>(() =>
    readLocalLiveTickerConfig()
  );
  const publishedTickerLines = useMemo(
    () => getPublishedTickerLinesForDisplay(liveTickerConfig),
    [liveTickerConfig]
  );

  // Admin-controlled Dashboard Announcement (between Your Subjects & Latest Announcements)
  const [dashboardAnnouncementConfig, setDashboardAnnouncementConfig] =
    useState<DashboardAnnouncementConfig>(() =>
      readLocalDashboardAnnouncementConfig()
    );
  const publishedDashboardAnnouncements = useMemo(
    () => getPublishedDashboardAnnouncements(dashboardAnnouncementConfig),
    [dashboardAnnouncementConfig]
  );

  // Admin-controlled Student My Profile Important Instruction box
  const [profileInstructionConfig, setProfileInstructionConfig] =
    useState<ProfileInstructionConfig>(() =>
      readLocalProfileInstructionConfig()
    );
  const [profileInstructionModalOpen, setProfileInstructionModalOpen] =
    useState(false);

  // Admin-controlled Dashboard Audio Clip (Student Play/Pause beside greeting)
  const [audioClipConfig, setAudioClipConfig] = useState<AudioClipConfig>(() =>
    readLocalAudioClipConfig()
  );

  // Admin-managed Left Sidebar Menu Order, Visibility, Labels & Custom Tabs
  const [menuConfig, setMenuConfig] = useState<SidebarMenuConfig>(() =>
    readLocalSidebarMenuConfig()
  );
  const [menuEditorOpen, setMenuEditorOpen] = useState(false);
  const [draftMenuOrder, setDraftMenuOrder] = useState<SidebarMenuTabId[]>(
    () => readLocalSidebarMenuConfig().order
  );
  const [draftHiddenIds, setDraftHiddenIds] = useState<SidebarMenuTabId[]>(
    () => readLocalSidebarMenuConfig().hiddenIds
  );
  const [draftLabelOverrides, setDraftLabelOverrides] = useState<Record<string, string>>(
    () => readLocalSidebarMenuConfig().labelOverrides
  );
  const [draftCustomTabs, setDraftCustomTabs] = useState<CustomSidebarTab[]>(
    () => readLocalSidebarMenuConfig().customTabs
  );
  const [newCustomTabName, setNewCustomTabName] = useState('');
  const [editingMenuTabId, setEditingMenuTabId] = useState<SidebarMenuTabId | null>(null);
  const [editingMenuTabLabel, setEditingMenuTabLabel] = useState('');
  const [draggedMenuId, setDraggedMenuId] = useState<SidebarMenuTabId | null>(null);
  const [dragOverMenuId, setDragOverMenuId] = useState<SidebarMenuTabId | null>(null);
  const [menuSaving, setMenuSaving] = useState(false);
  const [menuFeedback, setMenuFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [boardExamFlow, setBoardExamFlow] = useState<{
    step: 'preparing' | 'error' | 'login' | 'instructions' | 'active' | 'result';
    paper: ExamPaper;
    session: StudentSession | null;
    progress: SavedExamProgress | null;
    result: ExamAttemptResult | null;
    protectedView?: boolean;
    noticeMessage?: string | null;
    errorMessage?: string | null;
  } | null>(null);
  const [boardExamSubmitError, setBoardExamSubmitError] = useState<string | null>(null);

  const examStudentName = useMemo(() => {
    if (student) {
      return (
        [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
        student.full_name ||
        'Student'
      );
    }
    return admin?.name || 'Admin Preview';
  }, [student, admin]);

  const examRollDigits = useMemo(() => {
    const rawDigits = (student?.roll_no || '').replace(/\D/g, '');
    if (rawDigits) {
      return rawDigits.slice(-3).padStart(3, '0');
    }
    const stored = getStudentProfile().rollNumber.replace(/\D/g, '');
    return stored ? stored.slice(-3).padStart(3, '0') : '001';
  }, [student?.roll_no]);

  const examAutoSeatNo = useMemo(
    () => formatSeatNoFromRoll(examRollDigits),
    [examRollDigits]
  );

  const handleStartBoardExam = async (paper: ExamPaper) => {
    setBoardExamSubmitError(null);
    // Show "Starting Test..." overlay IMMEDIATELY on first click (never blank screen)
    setBoardExamFlow({
      step: 'preparing',
      paper,
      session: null,
      progress: null,
      result: null,
      protectedView: false,
      noticeMessage: null,
      errorMessage: null,
    });

    try {
      const {
        fetchAdminItExamPapers,
        fetchMyItExamSubmissions,
        fetchStudentItExamPapers,
      } = await import('../lib/itExamPortal');

      // 1. Ensure Supabase session is awake (if configured) before checking attempts/papers
      if (supabase) {
        await supabase.auth.getSession().catch(() => null);
      }

      // 2. Ensure paper sections are ready in memory before opening UI
      let readyPaper = paper;
      if (!Array.isArray(readyPaper?.sections) || readyPaper.sections.length === 0) {
        const freshList = isAdmin
          ? await fetchAdminItExamPapers()
          : await fetchStudentItExamPapers();
        const found = freshList.find((p) => p.paperId === paper.paperId);
        if (found && Array.isArray(found.sections) && found.sections.length > 0) {
          readyPaper = found;
        }
      }

      if (!Array.isArray(readyPaper?.sections) || readyPaper.sections.length === 0) {
        setBoardExamFlow({
          step: 'error',
          paper: readyPaper,
          session: null,
          progress: null,
          result: null,
          errorMessage: 'Test questions are still loading. Please tap Retry.',
        });
        return;
      }

      // 3. Enforce one-attempt rule for non-admins before opening login screen
      if (!isAdmin) {
        try {
          const attempts = await fetchMyItExamSubmissions(examAutoSeatNo);
          const existing = attempts[readyPaper.paperId];
          if (existing) {
            setBoardExamFlow({
              step: 'result',
              paper: readyPaper,
              session: null,
              progress: null,
              result: existing,
              protectedView: true,
              noticeMessage: 'You have already attempted this test.',
              errorMessage: null,
            });
            return;
          }
        } catch {
          // Backend submit endpoint/RPC still enforces one-attempt rule
        }
      }

      // 4. Everything is verified & ready — open test login immediately!
      setBoardExamFlow({
        step: 'login',
        paper: readyPaper,
        session: null,
        progress: null,
        result: null,
        protectedView: false,
        noticeMessage: null,
        errorMessage: null,
      });
    } catch (err) {
      setBoardExamFlow({
        step: 'error',
        paper,
        session: null,
        progress: null,
        result: null,
        errorMessage:
          err instanceof Error && err.message
            ? err.message
            : 'Unable to prepare test right now. Please tap Retry.',
      });
    }
  };

  const handleViewBoardExamResult = (
    paper: ExamPaper,
    result: ExamAttemptResult
  ) => {
    setBoardExamSubmitError(null);
    setBoardExamFlow({
      step: 'result',
      paper,
      session: null,
      progress: null,
      result,
      protectedView: true,
      noticeMessage: null,
    });
  };

  const handleOpenExamAdmin = () => {
    if (typeof window !== 'undefined') {
      window.location.hash = 'admin';
    }
  };

  // Live Rules & Regulations from Supabase
  const [rules, setRules] = useState<RuleRegulation[]>([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleContent, setRuleContent] = useState('');
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleSubmitting, setRuleSubmitting] = useState(false);
  const [ruleFeedback, setRuleFeedback] = useState<string | null>(null);
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);

  // Live Students list for Super Admin
  const [allStudents, setAllStudents] = useState<StudentProfile[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Holiday List table state (from Supabase 'holidays' table)
  const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [holidayDateInput, setHolidayDateInput] = useState('');
  const [holidayDayInput, setHolidayDayInput] = useState('');
  const [holidayNameInput, setHolidayNameInput] = useState('');
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [holidaySubmitting, setHolidaySubmitting] = useState(false);
  const [holidayFeedback, setHolidayFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [deletingHolidayId, setDeletingHolidayId] = useState<string | null>(
    null
  );
  const [restoringHolidayId, setRestoringHolidayId] = useState<string | null>(
    null
  );
  const [confirmWithdrawHoliday, setConfirmWithdrawHoliday] =
    useState<HolidayRecord | null>(null);

  // Live Announcements & Read Tracking state
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);
  const [pendingDrafts, setPendingDrafts] = useState<Record<string, string>>({});
  const [announcementActionId, setAnnouncementActionId] = useState<string | null>(
    null
  );
  const [announcementFeedback, setAnnouncementFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(
    null
  );
  const [editAnnouncementText, setEditAnnouncementText] = useState('');
  const [editAnnouncementFile, setEditAnnouncementFile] = useState<File | null>(null);
  const [removeEditAnnouncementFile, setRemoveEditAnnouncementFile] = useState(false);
  const [newAnnouncementTitle, setNewAnnouncementTitle] = useState('');
  const [newAnnouncementText, setNewAnnouncementText] = useState('');
  const [newAnnouncementFile, setNewAnnouncementFile] = useState<File | null>(null);
  const [publishingAnnouncement, setPublishingAnnouncement] = useState(false);
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<string[]>([]);
  const readIdsRef = useRef<string[]>([]);
  const [liveAnnouncementPopup, setLiveAnnouncementPopup] =
    useState<AnnouncementRecord | null>(null);
  const [liveResultNotifPopup, setLiveResultNotifPopup] =
    useState<ResultUpdateNotification | null>(null);
  const knownResultNotifIdsRef = useRef<Set<string>>(new Set());
  const knownAnnouncementIdsRef = useRef<Set<string>>(new Set());
  const announcementsInitializedRef = useRef(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const pollResultNotifications = async () => {
      const list = await fetchResultNotificationsFromServer();
      if (!active) return;
      const unread = list.find(
        (n) => !n.read && !knownResultNotifIdsRef.current.has(n.id)
      );
      for (const n of list) {
        knownResultNotifIdsRef.current.add(n.id);
      }
      if (unread) {
        setLiveResultNotifPopup(unread);
      }
    };

    void pollResultNotifications();

    const onResultEvent = () => {
      void pollResultNotifications();
    };
    window.addEventListener('fyjc-result-updated', onResultEvent);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(RESULT_UPDATES_CHANNEL);
        channel.onmessage = () => {
          void pollResultNotifications();
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      active = false;
      window.removeEventListener('fyjc-result-updated', onResultEvent);
      channel?.close();
    };
  }, [isAdmin]);

  // Student Account License (never stored in localStorage/sessionStorage)
  const [studentLicense, setStudentLicense] = useState<StudentLicenseView>({
    status: 'AWAITING',
    licenseKey: '',
    validTill: '',
  });
  const [studentLicenseLoading, setStudentLicenseLoading] = useState(false);
  const [adminLicensesMap, setAdminLicensesMap] = useState<
    Record<string, AdminStudentLicenseRecord>
  >({});
  const [updatingLicenseStudentId, setUpdatingLicenseStudentId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showDashboardToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        setToastMessage(null);
      }, 3500);
    }
  }, []);

  // Live Manage Subjects catalog state
  const [subjectsCatalog, setSubjectsCatalog] = useState<SubjectItem[]>(() =>
    readLocalSubjectsCatalog()
  );
  const [subjectsSubTab, setSubjectsSubTab] = useState<'list' | 'manage' | 'pdf_compress'>('list');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectIconKey, setNewSubjectIconKey] =
    useState<SubjectItem['iconKey']>('bookkeeping');
  const [newSubjectGradient, setNewSubjectGradient] = useState<string>(
    SUBJECT_COLOR_PRESETS[0].gradient
  );
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editSubjectIconKey, setEditSubjectIconKey] =
    useState<SubjectItem['iconKey']>('bookkeeping');
  const [editSubjectGradient, setEditSubjectGradient] = useState<string>(
    SUBJECT_COLOR_PRESETS[0].gradient
  );
  const [subjectCatalogSaving, setSubjectCatalogSaving] = useState(false);
  const [subjectCatalogFeedback, setSubjectCatalogFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Saved Drafts & Universal Pre-Publish Confirmation state
  const [contentDrafts, setContentDrafts] = useState<ContentDraftRecord[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [showDraftsSection, setShowDraftsSection] = useState(true);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftEditTitle, setDraftEditTitle] = useState('');
  const [draftEditContent, setDraftEditContent] = useState('');
  const [draftEditAnnouncement, setDraftEditAnnouncement] = useState('');
  const [draftActionId, setDraftActionId] = useState<string | null>(null);
  const [draftFeedback, setDraftFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [pendingPublish, setPendingPublish] = useState<
    | {
        kind: 'evs_instruction';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        title: string;
        content: string;
        linkUrl?: string;
        file?: File | null;
      }
    | {
        kind: 'evs_file';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        title: string;
        notes?: string;
        linkUrl?: string;
        file: File | null;
      }
    | {
        kind: 'exam_timetable';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        examType: ExamTimetableType;
        title: string;
        notes: string;
        file: File | null;
      }
    | {
        kind: 'holiday';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        date: string;
        day: string;
        holiday_name: string;
      }
    | {
        kind: 'rule';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        title: string;
        content: string;
      }
    | {
        kind: 'from_draft';
        preview: UniversalPublishPreview;
        defaultMessage: string;
        draft: ContentDraftRecord;
      }
    | null
  >(null);

  // My Profile Mandatory Form + One-Time Save Lock
  const getNormalizedDivision = (raw?: string): string => {
    const upper = (raw || '').trim().toUpperCase();
    return (PROFILE_DIVISIONS as readonly string[]).includes(upper) ? upper : '';
  };
  const getNormalizedBatch = (raw?: string): string => {
    const upper = (raw || '').trim().toUpperCase();
    return (PROFILE_BATCHES as readonly string[]).includes(upper) ? upper : '';
  };
  const isStudentProfileCompleted = (target?: StudentProfile | null): boolean => {
    if (!target) return false;
    if (target.profile_completed || target.is_profile_saved || target.profile_locked) {
      return true;
    }
    return Boolean(
      (target.first_name || '').trim() &&
        (target.surname || '').trim() &&
        (target.division || target.class_name || '').trim() &&
        (target.roll_no || '').trim() &&
        (target.phone || '').trim()
    );
  };
  const [editFirstName, setEditFirstName] = useState(student?.first_name || '');
  const [editSurname, setEditSurname] = useState(student?.surname || '');
  const [editDivision, setEditDivision] = useState(() =>
    getNormalizedDivision(student?.division || student?.class_name)
  );
  const [editRollNo, setEditRollNo] = useState(student?.roll_no || '');
  const [editPhone, setEditPhone] = useState(student?.phone || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccessModalOpen, setProfileSuccessModalOpen] = useState(false);
  const [completeProfilePopupOpen, setCompleteProfilePopupOpen] = useState(true);
  const [profileApprovedPopupOpen, setProfileApprovedPopupOpen] = useState(false);
  const prevApprovalStatusRef = useRef<string | null>(null);

  // Super Admin student profile edit/unlock/approve/reject/delete state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [adminEditFirstName, setAdminEditFirstName] = useState('');
  const [adminEditSurname, setAdminEditSurname] = useState('');
  const [adminEditClass, setAdminEditClass] = useState('');
  const [adminEditBatch, setAdminEditBatch] = useState('');
  const [adminEditRollNo, setAdminEditRollNo] = useState('');
  const [adminEditPhone, setAdminEditPhone] = useState('');
  const [adminEditSubjectStream, setAdminEditSubjectStream] = useState('');
  const [adminStudentSaving, setAdminStudentSaving] = useState(false);
  const [unlockingStudentId, setUnlockingStudentId] = useState<string | null>(null);
  const [approvingStudentId, setApprovingStudentId] = useState<string | null>(null);
  const [rejectingStudentId, setRejectingStudentId] = useState<string | null>(null);
  const [blockingStudentId, setBlockingStudentId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [confirmBlockAction, setConfirmBlockAction] = useState<{
    student: StudentProfile;
    mode: 'block' | 'unblock';
  } | null>(null);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [exportingStudentsExcel, setExportingStudentsExcel] = useState(false);
  const [blockedStudentsStore, setBlockedStudentsStore] = useState<BlockedStudentsStore>(() =>
    readLocalBlockedStudents()
  );
  const [loginRestrictionsMap, setLoginRestrictionsMap] = useState<LoginRestrictionsMap>(() =>
    readLocalLoginRestrictions()
  );
  const [loginRestrictionSchemaMissing, setLoginRestrictionSchemaMissing] = useState(false);
  const [togglingRestrictionEmail, setTogglingRestrictionEmail] = useState<string | null>(null);
  const [restrictionPanelOpen, setRestrictionPanelOpen] = useState(false);
  const [newRestrictionEmail, setNewRestrictionEmail] = useState('');
  const [newRestrictionName, setNewRestrictionName] = useState('');
  const [restrictionSaving, setRestrictionSaving] = useState(false);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<StudentProfile | null>(null);
  const [studentsFeedback, setStudentsFeedback] = useState<string | null>(null);

  // Completed chapter IDs tracked per student
  const [completedChapterIds, setCompletedChapterIds] = useState<string[]>(() =>
    student ? getStoredCompletedChapterIds(student.email) : []
  );

  // EVS Project state
  const [evsTab, setEvsTab] = useState<'instructions' | 'files' | 'audio_message'>('instructions');
  const [evsStudentTab, setEvsStudentTab] = useState<'info' | 'audio_message'>('info');
  const [evsTabsStore, setEvsTabsStore] = useState<SubjectTabsConfigStore>(() =>
    getInstantSubjectTabsStore()
  );
  const [evsAudioTabSaving, setEvsAudioTabSaving] = useState(false);
  const [evsItems, setEvsItems] = useState<EvsProjectItem[]>([]);
  const [evsLoading, setEvsLoading] = useState(false);
  const evsLoadedOnceRef = useRef(false);
  const [evsFilesVisibleCount, setEvsFilesVisibleCount] = useState(EVS_PDF_PAGE_SIZE);
  const [evsFeedback, setEvsFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [evsTitle, setEvsTitle] = useState('');
  const [evsContent, setEvsContent] = useState('');
  const [evsLink, setEvsLink] = useState('');
  const [evsInstructionFile, setEvsInstructionFile] = useState<File | null>(null);
  const [editingEvsId, setEditingEvsId] = useState<string | null>(null);
  const [evsFileTitle, setEvsFileTitle] = useState('');
  const [evsFileNotes, setEvsFileNotes] = useState('');
  const [evsFileLink, setEvsFileLink] = useState('');
  const [evsFile, setEvsFile] = useState<File | null>(null);
  const [evsSaving, setEvsSaving] = useState(false);
  const [evsUploadStatus, setEvsUploadStatus] = useState<{ label: string; percent: number } | null>(null);
  const [deletingEvsId, setDeletingEvsId] = useState<string | null>(null);
  const [confirmEvsDeleteItem, setConfirmEvsDeleteItem] = useState<EvsProjectItem | null>(null);
  const [editingEvsFileItem, setEditingEvsFileItem] = useState<EvsProjectItem | null>(null);
  const [editEvsFileTitle, setEditEvsFileTitle] = useState('');
  const [editEvsFileLink, setEditEvsFileLink] = useState('');
  const [editEvsNewFile, setEditEvsNewFile] = useState<File | null>(null);
  const [savingEvsFileEdit, setSavingEvsFileEdit] = useState(false);
  const [savedEvsPdfOrder, setSavedEvsPdfOrder] = useState<string[]>(() =>
    getInstantPdfOrder('evs::files')
  );
  const [draftEvsPdfOrder, setDraftEvsPdfOrder] = useState<string[] | null>(null);
  const [savingEvsOrder, setSavingEvsOrder] = useState(false);
  const [draggingEvsId, setDraggingEvsId] = useState<string | null>(null);
  const [dragOverEvsId, setDragOverEvsId] = useState<string | null>(null);
  const [savedEvsAllOrder, setSavedEvsAllOrder] = useState<string[]>(() =>
    getInstantPdfOrder('evs::all')
  );
  const [draftEvsAllOrder, setDraftEvsAllOrder] = useState<string[] | null>(null);
  const [evsReorderMode, setEvsReorderMode] = useState(false);
  const [savingEvsAllOrder, setSavingEvsAllOrder] = useState(false);

  // Examination Time Tables state
  const [examTab, setExamTab] = useState<ExamTimetableType>('unit_test_2');
  const [examTimetables, setExamTimetables] = useState<ExaminationTimetable[]>([]);
  const [examLoading, setExamLoading] = useState(false);
  const examLoadedOnceRef = useRef(false);
  const [examFeedback, setExamFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examNotes, setExamNotes] = useState('');
  const [examFile, setExamFile] = useState<File | null>(null);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examSaving, setExamSaving] = useState(false);
  const [deletingExamId, setDeletingExamId] = useState<string | null>(null);

  // Hub File Preview modal state (EVS, Examination PDFs)
  const [viewingHubFile, setViewingHubFile] = useState<{
    title: string;
    url: string;
    fileName?: string | null;
    onRetryUrl?: () => Promise<string | null>;
    onDownload?: () => Promise<void>;
  } | null>(null);
  const [viewingHubVideo, setViewingHubVideo] = useState<{
    item: GoogleClassroomItem;
    localFile?: File | null;
    onDownload?: () => void;
  } | null>(null);

  // Private 1-to-1 Queries state ("My Queries" / Super Admin Nayan)
  const [querySubjectInput, setQuerySubjectInput] = useState('');
  const [queryInput, setQueryInput] = useState('');
  const [privateQueries, setPrivateQueries] = useState<StudentQueryRecord[]>([]);
  const [queriesLoading, setQueriesLoading] = useState(false);
  const queriesLoadedOnceRef = useRef(false);
  const [querySending, setQuerySending] = useState(false);
  const [queryFeedback, setQueryFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [selectedQueryStudentId, setSelectedQueryStudentId] = useState<string | null>(null);
  const [adminReplyInputs, setAdminReplyInputs] = useState<Record<string, string>>({});
  const [replySubmittingId, setReplySubmittingId] = useState<string | null>(null);
  const [activeReplyQueryId, setActiveReplyQueryId] = useState<string | null>(null);
  const [querySearch, setQuerySearch] = useState('');
  const [dismissedReplyIds, setDismissedReplyIds] = useState<string[]>([]);
  const [dismissedAdminQueryIds, setDismissedAdminQueryIds] = useState<string[]>([]);
  const [studentQueryFile, setStudentQueryFile] = useState<File | null>(null);
  const [adminReplyFiles, setAdminReplyFiles] = useState<Record<string, File | null>>({});
  const [doubtAttachmentUrls, setDoubtAttachmentUrls] = useState<Record<string, string>>({});
  const [viewingDoubtImage, setViewingDoubtImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [editingDoubtAttachment, setEditingDoubtAttachment] = useState<{
    queryId: string;
    replyId?: string;
    file: File | null;
  } | null>(null);
  const [savingDoubtAttachment, setSavingDoubtAttachment] = useState(false);
  const adminChatScrollRef = useRef<HTMLDivElement | null>(null);
  const studentChatScrollRef = useRef<HTMLDivElement | null>(null);
  const adminReplyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const studentQueryInputRef = useRef<HTMLTextAreaElement | null>(null);
  const headerAttachInputRef = useRef<HTMLInputElement | null>(null);
  const prevQueriesTabOpenRef = useRef(false);

  useEffect(() => {
    if (student) {
      syncStudentProfileToStorage(student);
      setCompletedChapterIds(getStoredCompletedChapterIds(student.email));
      setEditFirstName(student.first_name || '');
      setEditSurname(student.surname || '');
      setEditDivision(getNormalizedDivision(student.division || student.class_name));
      setEditRollNo(student.roll_no || '');
      setEditPhone(student.phone || '');
    }
  }, [
    student?.email,
    student?.first_name,
    student?.surname,
    student?.division,
    student?.class_name,
    student?.roll_no,
    student?.phone,
    student?.profile_locked,
    student?.is_profile_saved,
  ]);

  const isApprovedStudent = Boolean(
    student &&
      (student.role || '').toLowerCase() === 'student' &&
      !student.is_blocked &&
      (student.approval_status || '').toLowerCase() === 'approved' &&
      (student.license_status || '').toLowerCase() === 'activated'
  );
  const isProfileCompleted = isStudentProfileCompleted(student);
  const isRejectedStudent = Boolean(
    student && (student.approval_status || '').toLowerCase() === 'rejected'
  );
  const isBlockedStudent = Boolean(
    !isAdmin &&
      student &&
      (student.is_blocked === true ||
        (student.license_status || '').toLowerCase() === 'deactivated')
  );
  const hasLiveAccount = isAdmin || (isApprovedStudent && !isBlockedStudent);

  const profileApprovedStorageKey =
    !isAdmin && student && (student.id !== undefined || student.email)
      ? `fyjc_profile_approved_seen:${String(student.id ?? student.email)}`
      : null;

  // Strict Student Role & URL Protection: immediately normalize any tampered Admin URL back to '/'
  useEffect(() => {
    if (isAdmin) return;
    const guardStudentUrl = () => {
      if (typeof window === 'undefined') return;
      const path = window.location.pathname.replace(/\/+$/, '');
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const hasTamperedParam =
        params.has('admin') ||
        params.has('studentId') ||
        params.has('role') ||
        path === '/admin' ||
        path.startsWith('/admin/') ||
        hash === '#admin' ||
        hash.includes('admin');
      if (hasTamperedParam) {
        window.history.replaceState(null, '', '/');
        setActiveTab('dashboard');
      }
    };
    guardStudentUrl();
    window.addEventListener('hashchange', guardStudentUrl);
    window.addEventListener('popstate', guardStudentUrl);
    return () => {
      window.removeEventListener('hashchange', guardStudentUrl);
      window.removeEventListener('popstate', guardStudentUrl);
    };
  }, [isAdmin]);

  // Keep a 60s ticker so 24-hour announcements expire live without page reload
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Wipe stale tab-name caches on load so Supabase DB acts as Single Source of Truth
  useEffect(() => {
    clearStaleSubjectTabsCache();
    clearStalePyqTabsCache();
    clearStaleGcTabsCache();
    clearStaleCustomTabCache();
  }, []);

  // Load & live-sync Manage Subjects catalog
  useEffect(() => {
    let active = true;
    const refreshSubjects = async () => {
      const list = await fetchSubjectsCatalog();
      if (!active) return;
      setSubjectsCatalog((prev) =>
        JSON.stringify(prev) === JSON.stringify(list) ? prev : list
      );
    };
    void refreshSubjects();
    const unsub = subscribeSubjectsCatalog(() => {
      void refreshSubjects();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(
        () => {
          void import('./PdfViewerModal');
        },
        { timeout: 2200 }
      );
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleId);
        }
      };
    }
    const timer = window.setTimeout(() => {
      void import('./PdfViewerModal');
    }, 1000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isBlockedStudent) return;
    setActiveTab((prev) => (prev === 'license' ? 'license' : 'profile'));
    setSelectedSubjectId(null);
    setViewingHubFile(null);
    setCompleteProfilePopupOpen(false);
    const enforceProfileRoute = () => {
      setActiveTab((prev) => (prev === 'license' ? 'license' : 'profile'));
      setSelectedSubjectId(null);
    };
    window.addEventListener('hashchange', enforceProfileRoute);
    window.addEventListener('popstate', enforceProfileRoute);
    return () => {
      window.removeEventListener('hashchange', enforceProfileRoute);
      window.removeEventListener('popstate', enforceProfileRoute);
    };
  }, [isBlockedStudent]);

  useEffect(() => {
    if (!isAdmin && student && !isApprovedStudent && !isBlockedStudent) {
      const keepProfileFormOpen =
        activeTab === 'profile' && (!isProfileCompleted || profileSuccessModalOpen);
      if (activeTab !== 'dashboard' && activeTab !== 'license' && !keepProfileFormOpen) {
        setActiveTab('dashboard');
      }
      if (!isProfileCompleted && activeTab === 'dashboard') {
        setCompleteProfilePopupOpen(true);
      }
    }
  }, [
    isAdmin,
    student,
    isApprovedStudent,
    isBlockedStudent,
    isProfileCompleted,
    profileSuccessModalOpen,
    activeTab,
  ]);

  // Fetch & live-sync Student's own License securely from authenticated backend endpoint
  useEffect(() => {
    if (isAdmin || !student) return;

    let active = true;
    const refreshLicense = async (showSpinner = false) => {
      if (showSpinner && active) setStudentLicenseLoading(true);
      const res = await fetchMyLicense();
      if (!active) return;
      if (res.ok) {
        setStudentLicense(res.license);
      }
      if (showSpinner) setStudentLicenseLoading(false);
    };

    void refreshLicense(activeTab === 'license');

    const client = supabase;
    const channel = client && student.id
      ? client
          .channel(`student-license-live-${String(student.id)}-${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'student_licenses',
              filter: `student_id=eq.${String(student.id)}`,
            },
            () => {
              void refreshLicense(false);
            }
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'profiles',
              filter: `id=eq.${String(student.id)}`,
            },
            () => {
              void refreshLicense(false);
            }
          )
          .subscribe()
      : null;

    return () => {
      active = false;
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [
    isAdmin,
    student?.id,
    student?.approval_status,
    student?.is_blocked,
    student?.profile_completed,
    student?.license_status,
    student?.license_key,
    student?.license_validity,
    activeTab,
  ]);

  const effectiveStudentLicense: StudentLicenseView = useMemo(() => {
    if (!student) return studentLicense;
    const rawProfileStatus = (student.license_status || '').toLowerCase();
    const resolvedStatus: StudentLicenseView['status'] =
      student.is_blocked || rawProfileStatus === 'deactivated'
        ? 'DEACTIVATED'
        : rawProfileStatus === 'awaiting'
        ? 'AWAITING'
        : rawProfileStatus === 'activated'
        ? 'ACTIVATED'
        : studentLicense.status === 'ACTIVATED'
        ? 'ACTIVATED'
        : studentLicense.status === 'REJECTED' ||
          (student.approval_status || '').toLowerCase() === 'rejected'
        ? 'REJECTED'
        : 'AWAITING';

    if (resolvedStatus !== 'ACTIVATED') {
      return {
        status: resolvedStatus,
        licenseKey: '',
        validTill: '',
      };
    }

    return {
      status: 'ACTIVATED',
      licenseKey: studentLicense.licenseKey || student.license_key || '',
      validTill:
        formatLicenseValidityDisplay(
          studentLicense.validTill || student.license_validity
        ) || DEFAULT_LICENSE_VALID_TILL,
    };
  }, [student, studentLicense]);

  useEffect(() => {
    if (isAdmin || !student) {
      prevApprovalStatusRef.current = null;
      return;
    }

    const currentStatus = (student.approval_status || '').trim().toLowerCase();
    const prevStatus = prevApprovalStatusRef.current;
    prevApprovalStatusRef.current = currentStatus;

    if (currentStatus === 'pending' || currentStatus === 'rejected') {
      if (typeof window !== 'undefined' && profileApprovedStorageKey) {
        try {
          window.localStorage.removeItem(profileApprovedStorageKey);
        } catch {
          // ignore storage errors
        }
      }
      setProfileApprovedPopupOpen(false);
      return;
    }

    if (currentStatus === 'approved') {
      let alreadySeen = false;
      if (typeof window !== 'undefined' && profileApprovedStorageKey) {
        try {
          alreadySeen = window.localStorage.getItem(profileApprovedStorageKey) === '1';
        } catch {
          alreadySeen = false;
        }
      }
      if ((prevStatus && prevStatus !== 'approved') || !alreadySeen) {
        setProfileApprovedPopupOpen(true);
      }
    }
  }, [
    isAdmin,
    student?.id,
    student?.email,
    student?.approval_status,
    profileApprovedStorageKey,
  ]);

  // Live subscription for rules_regulations table
  useEffect(() => {
    if (!hasLiveAccount) {
      setRules([]);
      setRulesError(null);
      setRulesLoading(false);
      return;
    }

    let active = true;
    async function loadRules(showSpinner = false) {
      if (showSpinner && active) setRulesLoading(true);
      const res = await fetchRulesRegulations();
      if (!active) return;
      if (res.ok) {
        setRules((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.rules) ? prev : res.rules
        );
        setRulesError(null);
      } else {
        setRules([]);
        setRulesError(res.error || 'Unable to load rules.');
      }
      setRulesLoading(false);
    }

    void loadRules(true);
    const unsubscribe = subscribeRulesRegulations(() => {
      void loadRules(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hasLiveAccount]);

  // Live subscription for Admin / Super Admin full students list + license sync
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function loadAdminLicensesMap() {
      const licRes = await fetchAdminStudentLicenses();
      if (!active || !licRes.ok) return;
      const nextMap: Record<string, AdminStudentLicenseRecord> = {};
      for (const rec of licRes.records) {
        nextMap[rec.studentId] = rec;
      }
      setAdminLicensesMap((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextMap) ? prev : nextMap
      );
    }

    async function loadStudents(showSpinner = false) {
      if (showSpinner && active) setStudentsLoading(true);
      const [res] = await Promise.all([fetchAllStudents(), loadAdminLicensesMap()]);
      if (!active) return;
      if (res.ok) {
        setAllStudents((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.students) ? prev : res.students
        );
        setStudentsError(null);
      } else {
        setAllStudents([]);
        setStudentsError(res.error || 'Unable to load students.');
      }
      setStudentsLoading(false);
    }

    void loadStudents(true);
    const unsubscribe = subscribeAllStudents(() => {
      void loadStudents(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isAdmin]);

  // Live subscription for Admin-blocked student accounts
  useEffect(() => {
    let active = true;
    const syncBlocked = async () => {
      const res = await fetchBlockedStudents();
      if (!active) return;
      setBlockedStudentsStore((prev) =>
        JSON.stringify(prev) === JSON.stringify(res.store) ? prev : res.store
      );
    };
    void syncBlocked();
    const unsubscribe = subscribeBlockedStudents(() => {
      void syncBlocked();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Live subscription for Admin-controlled student login restrictions
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const syncRestrictions = async () => {
      const res = await fetchLoginRestrictions();
      if (!active) return;
      setLoginRestrictionSchemaMissing(Boolean(res.schemaMissing));
      setLoginRestrictionsMap((prev) =>
        JSON.stringify(prev) === JSON.stringify(res.map) ? prev : res.map
      );
    };
    void syncRestrictions();
    const unsubscribe = subscribeLoginRestrictions(() => {
      void syncRestrictions();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [isAdmin]);

  // Live subscription for Holidays table
  useEffect(() => {
    if (!hasLiveAccount) {
      setHolidays([]);
      setHolidaysLoading(false);
      return;
    }

    let active = true;
    async function loadHolidays(showSpinner = false) {
      if (showSpinner && active) setHolidaysLoading(true);
      const res = await fetchHolidays({ includeWithdrawn: isAdmin });
      if (!active) return;
      if (res.ok) {
        setHolidays((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.holidays) ? prev : res.holidays
        );
      }
      setHolidaysLoading(false);
    }

    void loadHolidays(true);
    const unsubscribe = subscribeHolidays(() => {
      void loadHolidays(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isAdmin, hasLiveAccount]);

  // Live subscription for Admin-managed Sidebar Menu Order & Visibility
  useEffect(() => {
    let active = true;
    async function loadMenuConfig() {
      const res = await fetchSidebarMenuConfig();
      if (!active) return;
      if (res.ok) {
        setMenuConfig((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.config) ? prev : res.config
        );
      }
    }

    void loadMenuConfig();
    const unsubscribe = subscribeSidebarMenuConfig(() => {
      void loadMenuConfig();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Ensure OCM, Economics, and Secretarial Practice chapter MCQ tests are synced for Students when Admin opens Dashboard
  useEffect(() => {
    if (!isAdmin || !hasLiveAccount) return;
    void syncAllChapterMcqTestsForAdmin();
  }, [isAdmin, hasLiveAccount]);

  // Live subscription for Announcements & Per-Student Read Tracking
  useEffect(() => {
    announcementsInitializedRef.current = false;
    knownAnnouncementIdsRef.current = new Set();
    setLiveAnnouncementPopup(null);

    if (!hasLiveAccount) {
      setAnnouncements([]);
      setReadAnnouncementIds([]);
      readIdsRef.current = [];
      setAnnouncementsLoading(false);
      return;
    }

    let active = true;
    const studentKey = student?.id ? String(student.id) : undefined;

    async function loadReadState() {
      if (isAdmin || !studentKey) return;
      const readRes = await fetchMyReadAnnouncementIds(studentKey);
      if (!active) return;
      readIdsRef.current = readRes.readIds;
      setReadAnnouncementIds((prev) =>
        JSON.stringify(prev) === JSON.stringify(readRes.readIds) ? prev : readRes.readIds
      );
    }

    async function loadAnnouncements(showSpinner = false) {
      if (showSpinner && active) setAnnouncementsLoading(true);
      const res = isAdmin
        ? await fetchAllAnnouncements()
        : await fetchApprovedAnnouncements();
      if (!active) return;
      if (res.ok) {
        setAnnouncements((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.announcements)
            ? prev
            : res.announcements
        );
        setPendingDrafts((prev) => {
          const next = { ...prev };
          for (const item of res.announcements) {
            if (item.status === 'pending' && !(item.id in next)) {
              next[item.id] = item.message;
            }
          }
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });

        if (!isAdmin && isApprovedStudent) {
          const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
          const approvedList = res.announcements.filter((a) => {
            if (a.status !== 'approved') return false;
            const ts = Date.parse(a.created_at);
            return !Number.isFinite(ts) || ts >= cutoffMs;
          });
          if (!announcementsInitializedRef.current) {
            for (const item of approvedList) {
              knownAnnouncementIdsRef.current.add(item.id);
            }
            announcementsInitializedRef.current = true;
          } else {
            const newlyArrived = approvedList.filter(
              (item) =>
                !knownAnnouncementIdsRef.current.has(item.id) &&
                !readIdsRef.current.includes(item.id)
            );
            for (const item of approvedList) {
              knownAnnouncementIdsRef.current.add(item.id);
            }
            if (newlyArrived.length > 0) {
              setLiveAnnouncementPopup(newlyArrived[0]);
            }
          }
        }
      }
      setAnnouncementsLoading(false);
    }

    void (async () => {
      await loadReadState();
      await loadAnnouncements(true);
    })();

    const unsubscribeAnn = subscribeAnnouncements(() => {
      void loadAnnouncements(false);
    });
    const unsubscribeReads = subscribeAnnouncementReads(studentKey, () => {
      void loadReadState();
    });

    return () => {
      active = false;
      unsubscribeAnn();
      unsubscribeReads();
    };
  }, [isAdmin, isApprovedStudent, hasLiveAccount, student?.id]);

  // Live Admin-only Security Alerts count & discreet high-severity toast (never runs for students)
  useEffect(() => {
    if (!isAdmin) {
      setUnreviewedSecurityAlertsCount(0);
      return;
    }
    let active = true;
    const refreshAlertCount = () => {
      void fetchUnreviewedSecurityAlertCount().then((res) => {
        if (!active) return;
        setUnreviewedSecurityAlertsCount(res.count);
      });
    };
    refreshAlertCount();
    const unsub = subscribeSecurityAlerts(({ eventType, record }) => {
      refreshAlertCount();
      if (eventType === 'INSERT' && record?.severity === 'high') {
        const evLabel =
          (record.event_type &&
            SECURITY_EVENT_META[record.event_type as SecurityAlertEventType]?.label) ||
          'Unusual Activity';
        const who = record.student_name || record.student_email || 'A student';
        showDashboardToast(`Security Alert: ${who} — ${evLabel}`);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [isAdmin, showDashboardToast]);

  // Live subscription for Admin Saved Drafts
  useEffect(() => {
    if (!isAdmin) {
      setContentDrafts([]);
      setDraftsLoading(false);
      return;
    }

    let active = true;
    async function loadDrafts(showSpinner = false) {
      if (showSpinner && active) setDraftsLoading(true);
      const res = await fetchContentDrafts();
      if (!active) return;
      if (res.ok) {
        setContentDrafts((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.drafts) ? prev : res.drafts
        );
      }
      setDraftsLoading(false);
    }

    void loadDrafts(true);
    const unsubscribe = subscribeContentDrafts(() => {
      void loadDrafts(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isAdmin]);

  // Load EVS Project items & PDF order when viewing EVS Project section (skeleton only on first load)
  useEffect(() => {
    if (activeTab !== 'evs_project') return;
    if (!hasLiveAccount) {
      setEvsItems([]);
      setSavedEvsPdfOrder([]);
      setDraftEvsPdfOrder(null);
      setSavedEvsAllOrder([]);
      setDraftEvsAllOrder(null);
      setEvsLoading(false);
      return;
    }
    let active = true;
    async function loadEvs(showSpinner = false) {
      if (showSpinner && active && !evsLoadedOnceRef.current) setEvsLoading(true);
      const [res, order, allOrder] = await Promise.all([
        fetchEvsProjectItems(),
        fetchPdfOrder('evs::files'),
        fetchPdfOrder('evs::all'),
      ]);
      if (!active) return;
      evsLoadedOnceRef.current = true;
      if (res.ok) {
        setEvsItems((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.items) ? prev : res.items
        );
      } else if (res.error) {
        setEvsFeedback({ type: 'error', text: res.error });
      }
      setSavedEvsPdfOrder(order);
      setDraftEvsPdfOrder(null);
      setSavedEvsAllOrder(allOrder);
      setDraftEvsAllOrder(null);
      setEvsLoading(false);
    }
    void loadEvs(!evsLoadedOnceRef.current);
    const unsubscribe = subscribeEvsProjectItems(() => {
      void loadEvs(false);
    });
    const unsubOrder = subscribePdfOrder('evs::files', () => {
      void fetchPdfOrder('evs::files').then((nextOrder) => {
        if (!active) return;
        setSavedEvsPdfOrder(nextOrder);
        setDraftEvsPdfOrder(null);
      });
    });
    const unsubAllOrder = subscribePdfOrder('evs::all', () => {
      void fetchPdfOrder('evs::all').then((nextAllOrder) => {
        if (!active) return;
        setSavedEvsAllOrder(nextAllOrder);
        setDraftEvsAllOrder(null);
      });
    });
    return () => {
      active = false;
      unsubscribe();
      unsubOrder();
      unsubAllOrder();
    };
  }, [activeTab, hasLiveAccount]);

  const adminEvsIdentifier = isAdmin ? admin?.email || String(admin?.id || '') : undefined;
  const evsSubjectTabsConfig = useMemo(
    () => getSubjectTabsConfigForContext(evsTabsStore, 'evs-project', adminEvsIdentifier),
    [evsTabsStore, adminEvsIdentifier]
  );
  const isEvsAudioTabVisible = isSubjectTabVisible(evsSubjectTabsConfig, 'audio_message');

  useEffect(() => {
    if (!isEvsAudioTabVisible && evsStudentTab === 'audio_message') {
      setEvsStudentTab('info');
    }
  }, [isEvsAudioTabVisible, evsStudentTab]);

  useEffect(() => {
    if (activeTab !== 'evs_project') return;
    let active = true;
    const syncEvsTabs = async () => {
      const res = await fetchSubjectTabsConfigStore();
      if (!active) return;
      setEvsTabsStore(res.store);
    };
    void syncEvsTabs();
    const unsubscribe = subscribeSubjectTabsConfig(() => {
      void syncEvsTabs();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [activeTab]);

  const handleToggleEvsAudioTabVisibility = useCallback(
    async (nextVisible: boolean) => {
      if (!isAdmin || evsAudioTabSaving) return;
      const existingHidden = new Set(evsSubjectTabsConfig.hiddenTabIds ?? []);
      if (nextVisible) {
        existingHidden.delete('audio_message');
      } else {
        existingHidden.add('audio_message');
      }
      setEvsAudioTabSaving(true);
      const res = await saveSubjectTabsForSubject(
        'evs-project',
        {
          ...evsSubjectTabsConfig,
          hiddenTabIds: Array.from(existingHidden),
        },
        adminEvsIdentifier
      );
      setEvsAudioTabSaving(false);
      setEvsTabsStore(res.store);
    },
    [isAdmin, evsAudioTabSaving, evsSubjectTabsConfig, adminEvsIdentifier]
  );

  // Load Examination Time Tables when viewing Examination section (skeleton only on first load)
  useEffect(() => {
    if (activeTab !== 'examination') return;
    if (!hasLiveAccount) {
      setExamTimetables([]);
      setExamLoading(false);
      return;
    }
    let active = true;
    async function loadExams(showSpinner = false) {
      if (showSpinner && active && !examLoadedOnceRef.current) setExamLoading(true);
      const res = await fetchExaminationTimetables();
      if (!active) return;
      examLoadedOnceRef.current = true;
      if (res.ok) {
        setExamTimetables((prev) =>
          JSON.stringify(prev) === JSON.stringify(res.items) ? prev : res.items
        );
      } else if (res.error) {
        setExamFeedback({ type: 'error', text: res.error });
      }
      setExamLoading(false);
    }
    void loadExams(!examLoadedOnceRef.current);
    const unsubscribe = subscribeExaminationTimetables(() => {
      void loadExams(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [activeTab, hasLiveAccount]);

  // Live subscription for Private 1-to-1 Queries (only for Approved Student or Super Admin)
  useEffect(() => {
    if (!isSuperAdmin && !isApprovedStudent) {
      return;
    }
    let active = true;
    async function loadQueries(showSpinner = false) {
      if (showSpinner && active && !queriesLoadedOnceRef.current) setQueriesLoading(true);
      const res = await fetchPrivateQueries();
      if (!active) return;
      queriesLoadedOnceRef.current = true;
      if (res.ok) {
        const list =
          !isSuperAdmin && student?.id
            ? res.queries.filter((q) => q.student_id === String(student.id))
            : res.queries;
        setPrivateQueries((prev) =>
          JSON.stringify(prev) === JSON.stringify(list) ? prev : list
        );
      }
      setQueriesLoading(false);
    }
    void loadQueries(!queriesLoadedOnceRef.current);
    const unsubscribe = subscribePrivateQueries(() => {
      void loadQueries(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [isSuperAdmin, isApprovedStudent, student?.id]);

  // Doubt Desk UX: When opened, always open LAST/LATEST conversation, auto-scroll to bottom & auto-focus input
  useEffect(() => {
    if (activeTab !== 'queries') {
      prevQueriesTabOpenRef.current = false;
      return;
    }
    const justOpened = !prevQueriesTabOpenRef.current;
    prevQueriesTabOpenRef.current = true;

    if (isSuperAdmin && privateQueries.length > 0 && justOpened) {
      const grouped = new Map<string, number>();
      for (const q of privateQueries) {
        const ts = new Date(q.replied_at || q.created_at).getTime();
        const prevTs = grouped.get(q.student_id) ?? 0;
        if (ts > prevTs) grouped.set(q.student_id, ts);
      }
      const sortedIds = Array.from(grouped.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([sid]) => sid);
      if (sortedIds.length > 0) {
        setSelectedQueryStudentId(sortedIds[0]);
        setActiveReplyQueryId(null);
      }
    }

    const timer = window.setTimeout(() => {
      if (adminChatScrollRef.current) {
        adminChatScrollRef.current.scrollTop = adminChatScrollRef.current.scrollHeight;
      }
      if (studentChatScrollRef.current) {
        studentChatScrollRef.current.scrollTop = studentChatScrollRef.current.scrollHeight;
      }
      if (isSuperAdmin) {
        adminReplyInputRef.current?.focus({ preventScroll: true });
      } else {
        studentQueryInputRef.current?.focus({ preventScroll: true });
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [activeTab, isSuperAdmin, privateQueries.length, selectedQueryStudentId, queriesLoading]);

  // Resolve inline image thumbnail URLs for visible Doubt Desk attachments
  useEffect(() => {
    if (activeTab !== 'queries' || privateQueries.length === 0) return;
    let active = true;

    const candidates: Array<{ key: string; path: string; bucket?: string | null }> = [];
    for (const q of privateQueries) {
      if (q.student_attachment_path && q.student_attachment_type === 'image') {
        const key = `${q.student_attachment_bucket || ''}::${q.student_attachment_path}`;
        if (!doubtAttachmentUrls[key]) {
          candidates.push({
            key,
            path: q.student_attachment_path,
            bucket: q.student_attachment_bucket,
          });
        }
      }
      if (q.admin_attachment_path && q.admin_attachment_type === 'image') {
        const key = `${q.admin_attachment_bucket || ''}::${q.admin_attachment_path}`;
        if (!doubtAttachmentUrls[key]) {
          candidates.push({
            key,
            path: q.admin_attachment_path,
            bucket: q.admin_attachment_bucket,
          });
        }
      }
      for (const rep of q.admin_replies) {
        if (rep.attachment_path && rep.attachment_type === 'image') {
          const key = `${rep.attachment_bucket || ''}::${rep.attachment_path}`;
          if (!doubtAttachmentUrls[key]) {
            candidates.push({
              key,
              path: rep.attachment_path,
              bucket: rep.attachment_bucket,
            });
          }
        }
      }
    }

    if (candidates.length === 0) return;
    void (async () => {
      const updates: Record<string, string> = {};
      for (const item of candidates.slice(0, 30)) {
        const res = await getDoubtAttachmentViewUrl(item.path, item.bucket);
        if (active && res.url) {
          updates[item.key] = res.url;
        }
      }
      if (active && Object.keys(updates).length > 0) {
        setDoubtAttachmentUrls((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      active = false;
    };
  }, [activeTab, privateQueries, doubtAttachmentUrls]);

  // Mark student queries as Seen when Super Admin views a student's conversation thread
  useEffect(() => {
    if (!isSuperAdmin || activeTab !== 'queries' || privateQueries.length === 0) return;
    const threadIds = Array.from(new Set(privateQueries.map((q) => q.student_id)));
    const activeSid =
      selectedQueryStudentId && threadIds.includes(selectedQueryStudentId)
        ? selectedQueryStudentId
        : threadIds[0] || null;
    if (!activeSid) return;

    const unseenInThread = privateQueries.filter(
      (q) =>
        q.student_id === activeSid &&
        !q.admin_seen_at &&
        !q.admin_reply.trim() &&
        !q.admin_attachment_path &&
        q.admin_replies.length === 0
    );
    if (unseenInThread.length === 0) return;

    const nowIso = new Date().toISOString();
    const unseenIds = new Set(unseenInThread.map((q) => q.id));
    setPrivateQueries((prev) =>
      prev.map((q) => (unseenIds.has(q.id) ? { ...q, admin_seen_at: nowIso } : q))
    );
    for (const q of unseenInThread) {
      void markStudentQueryAdminSeen(q.id);
    }
  }, [isSuperAdmin, activeTab, selectedQueryStudentId, privateQueries]);

  // Live subscription for Admin-controlled global Day / Night theme (default Night Mode)
  useEffect(() => {
    let active = true;
    const applyResolved = (mode: GlobalThemeMode) => {
      if (!active) return;
      setGlobalTheme(mode);
      setDraftGlobalTheme(mode);
    };

    void fetchGlobalThemeMode().then((mode) => {
      applyResolved(mode || DEFAULT_GLOBAL_THEME);
    });

    const unsubscribe = subscribeGlobalThemeMode((mode) => {
      applyResolved(mode);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Live subscription for Admin-controlled Student Dashboard News Ticker
  useEffect(() => {
    let active = true;
    void fetchLiveTickerConfig().then((res) => {
      if (active && res.ok) {
        setLiveTickerConfig(res.config);
      }
    });

    const unsubscribe = subscribeLiveTickerConfig((nextCfg) => {
      if (active) {
        setLiveTickerConfig(nextCfg);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hasLiveAccount, student?.id, isAdmin]);

  // Live subscription for Admin-controlled Student Dashboard Announcement
  useEffect(() => {
    let active = true;
    void fetchDashboardAnnouncementConfig().then((res) => {
      if (active && res.ok) {
        setDashboardAnnouncementConfig(res.config);
      }
    });

    const unsubscribe = subscribeDashboardAnnouncementConfig((nextCfg) => {
      if (active) {
        setDashboardAnnouncementConfig(nextCfg);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hasLiveAccount, student?.id, isAdmin]);

  // Live subscription for Admin-controlled Student My Profile Important Instruction
  useEffect(() => {
    let active = true;
    void fetchProfileInstructionConfig().then((res) => {
      if (active && res.ok) {
        setProfileInstructionConfig(res.config);
      }
    });

    const unsubscribe = subscribeProfileInstructionConfig((nextCfg) => {
      if (active) {
        setProfileInstructionConfig(nextCfg);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hasLiveAccount, student?.id, isAdmin]);

  // Live subscription for Admin-controlled Dashboard Audio Clip
  useEffect(() => {
    let active = true;
    void fetchAudioClipConfig().then((res) => {
      if (active && res.ok) {
        setAudioClipConfig(res.config);
      }
    });

    const unsubscribe = subscribeAudioClipConfig((nextCfg) => {
      if (active) {
        setAudioClipConfig(nextCfg);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hasLiveAccount, student?.id, isAdmin]);

  // Stop & clear all background audio strictly when leaving Dashboard (logout / session end)
  useEffect(() => {
    return () => {
      stopAllBackgroundAudio();
      revokeCachedAudioClipBlobUrls();
      revokeSubjectAudioBlobUrls();
    };
  }, []);

  // Immediately stop active Dashboard background audio if Admin deletes, hides, or replaces it
  useEffect(() => {
    if (!isStudentAudioPlayable(audioClipConfig)) {
      stopBackgroundAudioIfMatches((s) => s.trackKey === DASHBOARD_CLIP_TRACK_KEY);
      return;
    }
    stopBackgroundAudioIfMatches(
      (s) =>
        s.trackKey === DASHBOARD_CLIP_TRACK_KEY &&
        s.sourceVersion !== audioClipConfig.version
    );
  }, [audioClipConfig]);

  const handleSaveGlobalTheme = async () => {
    if (!isAdmin || themeSaving) return;
    setThemeSaving(true);
    setThemeFeedback(null);
    const res = await saveGlobalThemeMode(draftGlobalTheme);
    setThemeSaving(false);
    setGlobalTheme(res.mode);
    setDraftGlobalTheme(res.mode);
    if (res.ok) {
      setThemeFeedback({
        type: 'success',
        text: `Saved! All students are now in ${res.mode === 'dark' ? 'Night Mode' : 'Day Mode'}.`,
      });
      window.setTimeout(() => setThemeFeedback(null), 3500);
    } else {
      setThemeFeedback({
        type: 'error',
        text: res.error || 'Unable to save theme setting.',
      });
    }
  };

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [isDark]);

  // Dynamic progress calculation: (Completed Chapters / Total Chapters) * 100
  const totalChapters = useMemo(() => {
    const catalogTotal = subjectsCatalog.reduce((sum, s) => sum + s.chapters.length, 0);
    return student && student.total_chapters > 0
      ? student.total_chapters
      : catalogTotal;
  }, [student, subjectsCatalog]);

  const completedChapters = useMemo(() => {
    if (!student) return 0;
    if (completedChapterIds.length > 0) {
      return completedChapterIds.length;
    }
    return student.completed_chapters;
  }, [completedChapterIds.length, student]);

  const progressPercent = calculateProgressPercent(completedChapters, totalChapters);

  const savedFullName = student
    ? [student.first_name, student.surname].filter(Boolean).join(' ').trim() || student.full_name
    : '';

  const displayName = isAdmin
    ? admin?.name || 'Super Admin'
    : savedFullName || 'Student';

  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return isAdmin ? 'Admin' : 'Student';
    return trimmed.split(/\s+/)[0];
  }, [displayName, isAdmin]);

  const avatarInitial = firstName.charAt(0).toUpperCase() || 'S';

  const isProfileSaved = Boolean(student?.profile_locked || student?.is_profile_saved);
  const classLabel = student?.division || student?.class_name || '';
  const divisionDisplay = classLabel
    ? (PROFILE_DIVISIONS as readonly string[]).includes(classLabel.trim().toUpperCase())
      ? `Division ${classLabel.trim().toUpperCase()}`
      : classLabel
    : '';

  const topBarSubtitle = isAdmin ? admin?.email || 'Super Admin' : '';

  const filteredSubjects = subjectsCatalog;
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return allStudents;
    return allStudents.filter((item) => {
      const fullName = [item.first_name, item.surname, item.full_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const email = (item.email || '').toLowerCase();
      const phone = (item.phone || '').toLowerCase();
      const roll = (item.roll_no || '').toLowerCase();
      const division = (item.division || item.class_name || '').toLowerCase();
      const subjectStream = (item.subject_stream || '').toLowerCase();
      const isBlocked = isStudentBlockedInStore(
        blockedStudentsStore,
        item.id,
        item.email,
        item.is_blocked,
        item.license_status
      );
      const statusText = isBlocked
        ? 'blocked'
        : (item.approval_status || 'pending').toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        roll.includes(q) ||
        division.includes(q) ||
        subjectStream.includes(q) ||
        statusText.includes(q)
      );
    });
  }, [allStudents, studentSearch, blockedStudentsStore]);

  const handleOpenSubject = (subjectId: string) => {
    if (isBlockedStudent) {
      setActiveTab('profile');
      setSelectedSubjectId(null);
      setMobileMenuOpen(false);
      return;
    }
    if (!isAdmin && !isApprovedStudent) {
      if (!isProfileCompleted) {
        setCompleteProfilePopupOpen(true);
      }
      setActiveTab('dashboard');
      setMobileMenuOpen(false);
      return;
    }
    setSelectedSubjectId(subjectId);
    setActiveTab('subjects');
    setMobileMenuOpen(false);
    if (student && onStudentChange) {
      void syncStudentActivity(student, {
        completedChapters,
        totalChapters,
      }).then((updated) => {
        onStudentChange(updated);
      });
    }
  };

  const handleSelectNav = (tab: NavTab) => {
    if (
      !isAdmin &&
      (tab === 'live_announcement' ||
        tab === 'advertisement' ||
        tab === 'mcq_instructions' ||
        tab === 'account_tracking' ||
        tab === 'security_alerts')
    ) {
      setActiveTab('dashboard');
      setSelectedSubjectId(null);
      setMobileMenuOpen(false);
      return;
    }
    if (isBlockedStudent) {
      setActiveTab(tab === 'license' ? 'license' : 'profile');
      setSelectedSubjectId(null);
      setMobileMenuOpen(false);
      return;
    }
    const canOpenProfile = tab === 'profile' && (!isProfileCompleted || isApprovedStudent);
    if (
      !isAdmin &&
      !isApprovedStudent &&
      tab !== 'dashboard' &&
      tab !== 'license' &&
      !canOpenProfile
    ) {
      if (!isProfileCompleted) {
        setCompleteProfilePopupOpen(true);
      }
      setActiveTab('dashboard');
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    if (tab !== 'subjects') {
      setSelectedSubjectId(null);
    }
    setMobileMenuOpen(false);
  };

  const handleSubmitQuery = async (e: FormEvent) => {
    e.preventDefault();
    if (!student || isAdmin || querySending) return;
    const trimmed = normalizeDoubtTextInput(queryInput);
    if (!trimmed && !studentQueryFile) return;
    setQueryFeedback(null);

    if (!student.id) {
      setQueryFeedback({ type: 'error', text: 'Unable to send query right now.' });
      return;
    }

    setQuerySending(true);
    const res = await sendPrivateStudentQuery({
      studentId: String(student.id),
      subject: normalizeDoubtTextInput(querySubjectInput) || 'General',
      message: trimmed,
      file: studentQueryFile,
    });
    setQuerySending(false);

    if (!res.ok) {
      setQueryFeedback({ type: 'error', text: res.error || 'Unable to send query.' });
      return;
    }

    setQueryInput('');
    setQuerySubjectInput('');
    setStudentQueryFile(null);
    if (res.query) {
      setPrivateQueries((prev) => upsertStudentQueryRecord(prev, res.query));
    }
    setQueryFeedback({
      type: 'success',
      text: 'Your private query has been sent to Nayan (Super Admin).',
    });
    const refreshed = await fetchPrivateQueries();
    if (refreshed.ok) {
      const own = refreshed.queries.filter((q) => q.student_id === String(student.id));
      setPrivateQueries((prev) =>
        res.query && !own.some((item) => item.id === res.query?.id)
          ? upsertStudentQueryRecord(own, res.query)
          : own
      );
    }
    window.setTimeout(() => {
      if (studentChatScrollRef.current) {
        studentChatScrollRef.current.scrollTop = studentChatScrollRef.current.scrollHeight;
      }
      studentQueryInputRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  const handleSendAdminReply = async (queryId: string, targetStudentId?: string) => {
    if (!isSuperAdmin || replySubmittingId === queryId) return;
    const replyText = normalizeDoubtTextInput(adminReplyInputs[queryId] || '');
    const replyFile = adminReplyFiles[queryId] || null;
    if (!replyText && !replyFile) {
      setQueryFeedback({
        type: 'error',
        text: 'Please type a reply or attach a JPG, PNG, or PDF file before sending.',
      });
      return;
    }
    setReplySubmittingId(queryId);
    setQueryFeedback(null);
    const res = await replyToStudentQuery(queryId, replyText, replyFile, targetStudentId);
    setReplySubmittingId(null);
    if (!res.ok) {
      setQueryFeedback({ type: 'error', text: res.error || 'Unable to send reply.' });
      return;
    }
    setAdminReplyInputs((prev) => ({ ...prev, [queryId]: '' }));
    setAdminReplyFiles((prev) => ({ ...prev, [queryId]: null }));
    setActiveReplyQueryId(null);
    if (res.query) {
      setPrivateQueries((prev) => upsertStudentQueryRecord(prev, res.query));
    }
    setQueryFeedback({ type: 'success', text: 'Reply sent to student.' });
    const refreshed = await fetchPrivateQueries();
    if (refreshed.ok) {
      setPrivateQueries((prev) =>
        res.query
          ? upsertStudentQueryRecord(refreshed.queries, res.query)
          : refreshed.queries.length > 0 || prev.length === 0
          ? refreshed.queries
          : prev
      );
    }
    window.setTimeout(() => {
      if (adminChatScrollRef.current) {
        adminChatScrollRef.current.scrollTop = adminChatScrollRef.current.scrollHeight;
      }
      adminReplyInputRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  const handleSelectDoubtComposerFile = async (
    file: File | null,
    targetQueryId?: string
  ) => {
    if (!file) return;
    setQueryFeedback(null);
    const check = await validateDoubtAttachmentFile(file);
    if (!check.valid) {
      setQueryFeedback({
        type: 'error',
        text: check.error || 'Only JPG, PNG images and PDF files are allowed.',
      });
      return;
    }
    if (isSuperAdmin && targetQueryId) {
      setAdminReplyFiles((prev) => ({ ...prev, [targetQueryId]: file }));
    } else if (!isAdmin) {
      setStudentQueryFile(file);
    }
  };

  const handleSaveDoubtAttachmentEdit = async (query: StudentQueryRecord) => {
    if (!isSuperAdmin || !editingDoubtAttachment || !editingDoubtAttachment.file) return;
    setSavingDoubtAttachment(true);
    setQueryFeedback(null);
    const res = await updateDoubtQueryAttachmentAdmin({
      query,
      replyId: editingDoubtAttachment.replyId,
      file: editingDoubtAttachment.file,
    });
    setSavingDoubtAttachment(false);
    if (!res.ok) {
      setQueryFeedback({
        type: 'error',
        text: res.error || 'Unable to save chat attachment.',
      });
      return;
    }
    setEditingDoubtAttachment(null);
    if (res.query) {
      setPrivateQueries((prev) => upsertStudentQueryRecord(prev, res.query));
    }
    setQueryFeedback({
      type: 'success',
      text: 'Doubt Desk attachment saved.',
    });
    const refreshed = await fetchPrivateQueries();
    if (refreshed.ok) {
      setPrivateQueries(
        res.query ? upsertStudentQueryRecord(refreshed.queries, res.query) : refreshed.queries
      );
    }
  };

  const handleOpenDoubtAttachment = async (
    filePath: string,
    fileName: string,
    fileType: 'image' | 'pdf' | null,
    bucket?: string | null
  ) => {
    const resolved = await getDoubtAttachmentViewUrl(filePath, bucket, { bypassCache: true });
    if (!resolved.url) {
      setQueryFeedback({
        type: 'error',
        text: resolved.error || 'Unable to open attachment right now.',
      });
      return;
    }
    if (fileType === 'image') {
      setViewingDoubtImage({
        url: resolved.url,
        title: fileName || 'Image Attachment',
      });
    } else {
      handleOpenHubFile(filePath, fileName || 'PDF Attachment', bucket || undefined);
    }
  };

  const handleAddSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || subjectCatalogSaving) return;
    const cleanName = newSubjectName.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      setSubjectCatalogFeedback({ type: 'error', text: 'Please enter a subject name.' });
      return;
    }
    setSubjectCatalogSaving(true);
    setSubjectCatalogFeedback(null);
    const existingIds = new Set(subjectsCatalog.map((s) => s.id));
    const newId = slugifySubjectId(cleanName, existingIds);
    const nextList: SubjectItem[] = [
      ...subjectsCatalog,
      {
        id: newId,
        name: cleanName,
        iconKey: newSubjectIconKey,
        gradient: newSubjectGradient,
        chapters: [
          { id: `${newId}-ch-1`, title: `${cleanName} - Unit 1` },
          { id: `${newId}-ch-2`, title: `${cleanName} - Unit 2` },
        ],
      },
    ];
    const res = await saveSubjectsCatalog(nextList);
    setSubjectCatalogSaving(false);
    if (!res.ok) {
      setSubjectCatalogFeedback({
        type: 'error',
        text: res.error || 'Unable to add subject.',
      });
      return;
    }
    setSubjectsCatalog(res.subjects);
    setNewSubjectName('');
    setSubjectCatalogFeedback({
      type: 'success',
      text: `Subject "${cleanName}" added and synced across Dashboard.`,
    });
  };

  const handleSaveEditedSubject = async (subjectId: string) => {
    if (!isAdmin || subjectCatalogSaving) return;
    const cleanName = editSubjectName.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      setSubjectCatalogFeedback({ type: 'error', text: 'Subject name cannot be empty.' });
      return;
    }
    setSubjectCatalogSaving(true);
    setSubjectCatalogFeedback(null);
    const nextList = subjectsCatalog.map((s) =>
      s.id === subjectId
        ? {
            ...s,
            name: cleanName,
            iconKey: editSubjectIconKey,
            gradient: editSubjectGradient,
          }
        : s
    );
    const res = await saveSubjectsCatalog(nextList);
    setSubjectCatalogSaving(false);
    if (!res.ok) {
      setSubjectCatalogFeedback({
        type: 'error',
        text: res.error || 'Unable to update subject.',
      });
      return;
    }
    setSubjectsCatalog(res.subjects);
    setEditingSubjectId(null);
    setSubjectCatalogFeedback({
      type: 'success',
      text: `Subject "${cleanName}" updated.`,
    });
  };

  const handleDeleteSubject = async (subject: SubjectItem) => {
    if (!isAdmin || subjectCatalogSaving) return;
    if (subjectsCatalog.length <= 1) {
      setSubjectCatalogFeedback({
        type: 'error',
        text: 'At least one subject must remain in the Study Hub.',
      });
      return;
    }
    setSubjectCatalogSaving(true);
    setSubjectCatalogFeedback(null);
    const nextList = subjectsCatalog.filter((s) => s.id !== subject.id);
    const res = await saveSubjectsCatalog(nextList);
    setSubjectCatalogSaving(false);
    if (!res.ok) {
      setSubjectCatalogFeedback({
        type: 'error',
        text: res.error || 'Unable to delete subject.',
      });
      return;
    }
    setSubjectsCatalog(res.subjects);
    if (selectedSubjectId === subject.id) {
      setSelectedSubjectId(null);
    }
    setSubjectCatalogFeedback({
      type: 'success',
      text: `Subject "${subject.name}" deleted.`,
    });
  };

  const handleDismissReplyNotification = async (queryId: string) => {
    setDismissedReplyIds((prev) => (prev.includes(queryId) ? prev : [...prev, queryId]));
    setPrivateQueries((prev) =>
      prev.map((q) =>
        q.id === queryId ? { ...q, reply_seen_at: new Date().toISOString() } : q
      )
    );
    await markStudentQueryReplySeen(queryId);
  };

  const handleOpenReplyNotification = async (queryId: string) => {
    await handleDismissReplyNotification(queryId);
    handleSelectNav('queries');
  };

  const handleDismissAdminQueryNotification = async (queryId: string, markSeen = false) => {
    setDismissedAdminQueryIds((prev) => (prev.includes(queryId) ? prev : [...prev, queryId]));
    if (markSeen) {
      setPrivateQueries((prev) =>
        prev.map((q) =>
          q.id === queryId && !q.admin_seen_at
            ? { ...q, admin_seen_at: new Date().toISOString() }
            : q
        )
      );
      await markStudentQueryAdminSeen(queryId);
    }
  };

  const handleOpenAdminQueryNotification = async (query: StudentQueryRecord) => {
    setSelectedQueryStudentId(query.student_id);
    await handleDismissAdminQueryNotification(query.id, true);
    handleSelectNav('queries');
  };

  // Universal Pre-Publish Execute & Save Draft Helpers
  const executePendingPublish = async (
    announcementMessage?: string
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'No content selected.' };
    const cleanAnnouncement = announcementMessage?.trim() || '';
    const item = pendingPublish;

    if (item.kind === 'evs_instruction') {
      const res = await createEvsInstruction({
        title: item.title,
        content: item.content,
        linkUrl: item.linkUrl,
        file: item.file ?? null,
        onProgress: (p) => setEvsUploadStatus({ label: p.label, percent: p.percent }),
      });
      setEvsUploadStatus(null);
      if (!res.ok) return { ok: false, error: res.error || 'Unable to save instruction.' };
      let warning: string | undefined;
      if (cleanAnnouncement) {
        const annRes = await createApprovedAnnouncement({
          section_name: 'EVS Project',
          title: item.title || item.file?.name || 'EVS Project - Information',
          target_tab: 'evs_project',
          message: cleanAnnouncement,
        });
        if (!annRes.ok) {
          warning = annRes.error || 'Content published, but announcement broadcast failed.';
        }
      }
      setEvsTitle('');
      setEvsContent('');
      setEvsLink('');
      setEvsInstructionFile(null);
      setEvsFeedback({
        type: 'success',
        text: 'Saved Successfully',
      });
      showDashboardToast('Saved Successfully');
      const refreshed = await fetchEvsProjectItems();
      if (refreshed.ok) setEvsItems(refreshed.items);
      return { ok: true, warning };
    }

    if (item.kind === 'evs_file') {
      if (item.file) {
        const res = await uploadEvsProjectFile({
          title: item.title,
          content: item.notes || '',
          linkUrl: item.linkUrl,
          file: item.file,
          onProgress: (p) => setEvsUploadStatus({ label: p.label, percent: p.percent }),
        });
        setEvsUploadStatus(null);
        if (!res.ok) return { ok: false, error: res.error || 'Unable to upload file.' };
      }
      if ((item.notes && stripRichText(item.notes)) || item.linkUrl || !item.file) {
        const textRes = await createEvsInstruction({
          title: item.title,
          content: item.notes || '',
          linkUrl: item.linkUrl,
        });
        if (!textRes.ok) {
          return { ok: false, error: textRes.error || 'Unable to save EVS details.' };
        }
      }
      let warning: string | undefined;
      if (cleanAnnouncement) {
        const annRes = await createApprovedAnnouncement({
          section_name: 'EVS Project',
          title: item.title,
          target_tab: 'evs_project',
          message: cleanAnnouncement,
        });
        if (!annRes.ok) {
          warning = annRes.error || 'Content published, but announcement broadcast failed.';
        }
      }
      setEvsFileTitle('');
      setEvsFileNotes('');
      setEvsFileLink('');
      setEvsFile(null);
      setEvsFeedback({
        type: 'success',
        text: 'Saved Successfully',
      });
      showDashboardToast('Saved Successfully');
      const refreshed = await fetchEvsProjectItems();
      if (refreshed.ok) setEvsItems(refreshed.items);
      return { ok: true, warning };
    }

    if (item.kind === 'exam_timetable') {
      const res = await uploadExaminationTimetable({
        examType: item.examType,
        title: item.title,
        notes: item.notes,
        file: item.file,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to save time table.' };
      let warning: string | undefined;
      if (cleanAnnouncement) {
        const annRes = await createApprovedAnnouncement({
          section_name: 'Examination',
          title: item.title,
          target_tab: 'examination',
          message: cleanAnnouncement,
        });
        if (!annRes.ok) {
          warning = annRes.error || 'Content published, but announcement broadcast failed.';
        }
      }
      setExamTitle('');
      setExamNotes('');
      setExamFile(null);
      setExamFeedback({
        type: 'success',
        text: cleanAnnouncement
          ? 'Time table published and announced to students.'
          : 'Time table published.',
      });
      const refreshed = await fetchExaminationTimetables();
      if (refreshed.ok) setExamTimetables(refreshed.items);
      return { ok: true, warning };
    }

    if (item.kind === 'holiday') {
      const res = await createHoliday({
        date: item.date,
        day: item.day,
        holiday_name: item.holiday_name,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to save holiday.' };
      let warning: string | undefined;
      if (cleanAnnouncement) {
        const annRes = await createApprovedAnnouncement({
          section_name: 'Holiday List',
          title: item.holiday_name,
          target_tab: 'holidays',
          message: cleanAnnouncement,
        });
        if (!annRes.ok) {
          warning = annRes.error || 'Holiday published, but announcement broadcast failed.';
        }
      }
      setHolidayDateInput('');
      setHolidayDayInput('');
      setHolidayNameInput('');
      setHolidayFeedback({
        type: 'success',
        text: cleanAnnouncement
          ? 'Holiday added and announced to students.'
          : 'Holiday added.',
      });
      const refreshed = await fetchHolidays({ includeWithdrawn: isAdmin });
      if (refreshed.ok) setHolidays(refreshed.holidays);
      return { ok: true, warning };
    }

    if (item.kind === 'rule') {
      const res = await createRuleRegulation({
        title: item.title,
        content: item.content,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to save rule.' };
      let warning: string | undefined;
      if (cleanAnnouncement) {
        const annRes = await createApprovedAnnouncement({
          section_name: 'Rules & Regulations',
          title: item.title,
          target_tab: 'rules',
          message: cleanAnnouncement,
        });
        if (!annRes.ok) {
          warning = annRes.error || 'Rule published, but announcement broadcast failed.';
        }
      }
      setRuleTitle('');
      setRuleContent('');
      setRuleFeedback(
        cleanAnnouncement ? 'Rule added and announced to students.' : 'Rule added.'
      );
      const refreshed = await fetchRulesRegulations();
      if (refreshed.ok) {
        setRules(refreshed.rules);
        setRulesError(null);
      }
      return { ok: true, warning };
    }

    // Publish from an existing Saved Draft
    const draft = item.draft;
    const meta = draft.metadata || {};
    let targetTab: string = 'announcements';
    let targetSubjectId: string | undefined = draft.subject_id || undefined;
    let subjectName: string | undefined = draft.subject_name || undefined;
    let sectionNameForAnn = draft.section_label || 'Announcement';
    let keepStorageFile = true;

    if (draft.section_type === 'paper_pyq' || draft.section_type === 'paper_sample') {
      const category: PaperCategory =
        draft.section_type === 'paper_pyq' || meta.category === 'pyq' ? 'pyq' : 'sample';
      const filesArr = Array.isArray(meta.files)
        ? (meta.files as Array<Record<string, unknown>>)
        : meta.file_path
        ? [
            {
              title: draft.title,
              year: typeof meta.year === 'string' ? meta.year : '',
              file_path: meta.file_path,
              storage_bucket: meta.storage_bucket,
            },
          ]
        : [];
      const draftNotes = typeof meta.notes === 'string' ? meta.notes : draft.content;
      for (const f of filesArr) {
        const pub = await publishSubjectPaperFromDraft({
          subjectId: draft.subject_id || 'book-keeping',
          category,
          title: typeof f.title === 'string' && f.title.trim() ? f.title.trim() : draft.title,
          year: typeof f.year === 'string' ? f.year : typeof meta.year === 'string' ? meta.year : undefined,
          draftPath: String(f.file_path || ''),
          draftBucket: String(f.storage_bucket || 'fyfc-files'),
        });
        if (!pub.ok) {
          return { ok: false, error: pub.error || 'Unable to publish draft paper.' };
        }
      }
      if (filesArr.length === 0 || (draftNotes && stripRichText(draftNotes))) {
        const textRes = await saveExamPortionFromExisting({
          subjectId: `${draft.subject_id || 'book-keeping'}__${category}`,
          title: draft.title,
          instructions: draftNotes || '',
        });
        if (!textRes.ok) {
          return { ok: false, error: textRes.error || 'Unable to publish draft text.' };
        }
      }
      targetTab = 'subjects';
      sectionNameForAnn = draft.subject_name
        ? `${draft.subject_name} - ${category === 'pyq' ? 'Previous Year Paper' : 'Sample Paper'}`
        : draft.section_label;
    } else if (draft.section_type === 'exam_portion') {
      const res = await saveExamPortionFromExisting({
        subjectId: draft.subject_id || 'book-keeping',
        title: draft.title,
        instructions: draft.content,
        filePath: typeof meta.file_path === 'string' ? meta.file_path : null,
        fileName: typeof meta.file_name === 'string' ? meta.file_name : null,
        storageBucket: typeof meta.storage_bucket === 'string' ? meta.storage_bucket : undefined,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish Exam Portion draft.' };
      targetTab = 'subjects';
      targetSubjectId = draft.subject_id ? draft.subject_id.split('__')[0] : undefined;
      sectionNameForAnn = draft.subject_name
        ? `${draft.subject_name} - ${draft.section_label || 'Exam Portion'}`
        : draft.section_label || 'Exam Portion';
    } else if (draft.section_type === 'evs_instruction') {
      const parsedDraft = parseContentWithLink(draft.content);
      const draftLink = typeof meta.link_url === 'string' && meta.link_url ? meta.link_url : parsedDraft.linkUrl;
      const res = await createEvsInstruction({
        title: draft.title,
        content: parsedDraft.content,
        linkUrl: draftLink,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish EVS Instruction.' };
      if (typeof meta.file_path === 'string' && meta.file_path) {
        await createEvsFileFromExisting({
          title: draft.title,
          notes: parsedDraft.content,
          linkUrl: draftLink,
          filePath: meta.file_path,
          fileName: typeof meta.file_name === 'string' ? meta.file_name : `${draft.title}.pdf`,
          storageBucket: typeof meta.storage_bucket === 'string' ? meta.storage_bucket : undefined,
        });
      }
      targetTab = 'evs_project';
      sectionNameForAnn = 'EVS Project';
    } else if (draft.section_type === 'evs_file') {
      const parsedDraft = parseContentWithLink(draft.content);
      const draftLink = typeof meta.link_url === 'string' && meta.link_url ? meta.link_url : parsedDraft.linkUrl;
      if (typeof meta.file_path === 'string' && meta.file_path) {
        const res = await createEvsFileFromExisting({
          title: draft.title,
          notes: parsedDraft.content,
          linkUrl: draftLink,
          filePath: meta.file_path,
          fileName: String(meta.file_name || `${draft.title}.pdf`),
          storageBucket: typeof meta.storage_bucket === 'string' ? meta.storage_bucket : undefined,
        });
        if (!res.ok) return { ok: false, error: res.error || 'Unable to publish EVS file.' };
      }
      if (parsedDraft.content || draftLink || !(typeof meta.file_path === 'string' && meta.file_path)) {
        const textRes = await createEvsInstruction({
          title: draft.title,
          content: parsedDraft.content,
          linkUrl: draftLink,
        });
        if (!textRes.ok) return { ok: false, error: textRes.error || 'Unable to publish EVS info.' };
      }
      targetTab = 'evs_project';
      sectionNameForAnn = 'EVS Project';
    } else if (draft.section_type === 'exam_timetable') {
      const hasFile = typeof meta.file_path === 'string' && meta.file_path.trim().length > 0;
      const res = await createExaminationTimetableFromExisting({
        examType: meta.exam_type === 'annual_exam' ? 'annual_exam' : 'unit_test_2',
        title: draft.title,
        notes: typeof meta.notes === 'string' ? meta.notes : draft.content,
        filePath: hasFile ? String(meta.file_path) : '',
        fileName: hasFile ? String(meta.file_name || `${draft.title}.pdf`) : '',
        storageBucket: typeof meta.storage_bucket === 'string' ? meta.storage_bucket : undefined,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish time table.' };
      targetTab = 'examination';
      sectionNameForAnn = 'Examination';
    } else if (draft.section_type === 'holiday') {
      const res = await createHoliday({
        date: String(meta.date || ''),
        day: String(meta.day || ''),
        holiday_name: draft.title,
        type:
          meta.type === 'National' || meta.type === 'Vacation'
            ? meta.type
            : 'Festival',
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish holiday.' };
      targetTab = 'holidays';
      sectionNameForAnn = 'Holiday List';
    } else if (draft.section_type === 'rule') {
      const res = await createRuleRegulation({ title: draft.title, content: draft.content });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish rule.' };
      targetTab = 'rules';
      sectionNameForAnn = 'Rules & Regulations';
      keepStorageFile = false;
    } else if (draft.section_type === 'mcq_test') {
      const questions = Array.isArray(meta.questions)
        ? (meta.questions as McqQuestion[])
        : [];
      const timeLimit =
        typeof meta.timeLimitMinutes === 'number' && meta.timeLimitMinutes > 0
          ? meta.timeLimitMinutes
          : 15;
      const res = await createMcqTest({
        subjectId: draft.subject_id || 'english',
        title: draft.title,
        timeLimitMinutes: timeLimit,
        questions,
      });
      if (!res.ok) return { ok: false, error: res.error || 'Unable to publish MCQ Test.' };
      targetTab = 'subjects';
      sectionNameForAnn = 'Online MCQ Test';
      keepStorageFile = false;
    }

    await deleteContentDraft(draft, { keepStorageFile });
    let warning: string | undefined;
    if (cleanAnnouncement) {
      const annRes = await createApprovedAnnouncement({
        section_name: sectionNameForAnn,
        title: draft.title,
        subject_name: subjectName,
        target_tab: targetTab,
        target_subject_id: targetSubjectId,
        message: cleanAnnouncement,
      });
      if (!annRes.ok) {
        warning = annRes.error || 'Draft published, but announcement broadcast failed.';
      }
    }

    setDraftFeedback({
      type: 'success',
      text: cleanAnnouncement
        ? `"${draft.title}" published and announced to students.`
        : `"${draft.title}" published.`,
    });
    const refreshedDrafts = await fetchContentDrafts();
    if (refreshedDrafts.ok) setContentDrafts(refreshedDrafts.drafts);
    const refreshedAnn = await fetchAllAnnouncements();
    if (refreshedAnn.ok) setAnnouncements(refreshedAnn.announcements);
    return { ok: true, warning };
  };

  const executeSavePendingAsDraft = async (
    draftAnnouncementMessage: string
  ): Promise<UniversalPublishActionResult> => {
    if (!pendingPublish) return { ok: false, error: 'No content selected.' };
    const item = pendingPublish;
    if (item.kind === 'from_draft') {
      return { ok: true };
    }

    if (item.kind === 'evs_instruction') {
      let fileMeta: { file_path?: string; file_name?: string; storage_bucket?: string; link_url?: string } = {
        ...(item.linkUrl ? { link_url: item.linkUrl } : {}),
      };
      if (item.file) {
        const up = await uploadDraftFile('drafts/evs-files', item.file);
        if (!up.ok || !up.path || !up.bucket) {
          return { ok: false, error: up.error || 'Unable to save draft file.' };
        }
        fileMeta = {
          ...fileMeta,
          file_path: up.path,
          file_name: up.fileName || item.file.name,
          storage_bucket: up.bucket,
        };
      }
      const res = await saveContentDraft({
        sectionType: 'evs_instruction',
        sectionLabel: 'EVS Instruction',
        title: item.title,
        content: item.content,
        metadata: fileMeta,
        announcementMessage: draftAnnouncementMessage,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setEvsTitle('');
      setEvsContent('');
      setEvsLink('');
      setEvsInstructionFile(null);
      setEvsFeedback({ type: 'success', text: 'EVS Instruction saved to Drafts (Admins only).' });
    } else if (item.kind === 'evs_file') {
      let fileMeta: { file_path?: string; file_name?: string; storage_bucket?: string; link_url?: string } = {
        ...(item.linkUrl ? { link_url: item.linkUrl } : {}),
      };
      if (item.file) {
        const up = await uploadDraftFile('drafts/evs-files', item.file);
        if (!up.ok || !up.path || !up.bucket) {
          return { ok: false, error: up.error || 'Unable to save draft file.' };
        }
        fileMeta = {
          ...fileMeta,
          file_path: up.path,
          file_name: up.fileName || item.file.name,
          storage_bucket: up.bucket,
        };
      }
      const res = await saveContentDraft({
        sectionType: 'evs_file',
        sectionLabel: 'EVS Project File',
        title: item.title,
        content: item.notes || '',
        metadata: fileMeta,
        announcementMessage: draftAnnouncementMessage,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setEvsFileTitle('');
      setEvsFileNotes('');
      setEvsFileLink('');
      setEvsFile(null);
      setEvsFeedback({ type: 'success', text: 'EVS File saved to Drafts (Admins only).' });
    } else if (item.kind === 'exam_timetable') {
      let fileMeta: { file_path?: string; file_name?: string; storage_bucket?: string } = {};
      if (item.file) {
        const up = await uploadDraftFile('drafts/exam-timetables', item.file);
        if (!up.ok || !up.path || !up.bucket) {
          return { ok: false, error: up.error || 'Unable to save draft PDF.' };
        }
        fileMeta = {
          file_path: up.path,
          file_name: up.fileName || item.file.name,
          storage_bucket: up.bucket,
        };
      }
      const res = await saveContentDraft({
        sectionType: 'exam_timetable',
        sectionLabel:
          item.examType === 'annual_exam'
            ? 'Annual Exam Time Table'
            : '2nd Unit Test Time Table',
        title: item.title,
        content: item.notes,
        metadata: {
          exam_type: item.examType,
          notes: item.notes,
          ...fileMeta,
        },
        announcementMessage: draftAnnouncementMessage,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setExamTitle('');
      setExamNotes('');
      setExamFile(null);
      setExamFeedback({ type: 'success', text: 'Time table saved to Drafts (Admins only).' });
    } else if (item.kind === 'holiday') {
      const res = await saveContentDraft({
        sectionType: 'holiday',
        sectionLabel: 'Holiday List',
        title: item.holiday_name,
        content: `${item.date} (${item.day})`,
        metadata: {
          date: item.date,
          day: item.day,
        },
        announcementMessage: draftAnnouncementMessage,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setHolidayDateInput('');
      setHolidayDayInput('');
      setHolidayNameInput('');
      setHolidayFeedback({ type: 'success', text: 'Holiday saved to Drafts (Admins only).' });
    } else if (item.kind === 'rule') {
      const res = await saveContentDraft({
        sectionType: 'rule',
        sectionLabel: 'Rules & Regulations',
        title: item.title,
        content: item.content,
        announcementMessage: draftAnnouncementMessage,
      });
      if (!res.ok) return { ok: false, error: res.error };
      setRuleTitle('');
      setRuleContent('');
      setRuleFeedback('Rule saved to Drafts (Admins only).');
    }

    const refreshedDrafts = await fetchContentDrafts();
    if (refreshedDrafts.ok) setContentDrafts(refreshedDrafts.drafts);
    return { ok: true };
  };

  const handleStartPublishDraft = (draft: ContentDraftRecord) => {
    const meta = draft.metadata || {};
    setPendingPublish({
      kind: 'from_draft',
      draft,
      preview: {
        contentTitle: draft.title,
        sectionName: draft.section_label,
        subjectName: draft.subject_name || undefined,
        fileName: typeof meta.file_name === 'string' ? meta.file_name : undefined,
        textPreview: draft.content || undefined,
      },
      defaultMessage:
        draft.announcement_message ||
        `New ${draft.section_label} uploaded${
          draft.subject_name ? ` for ${draft.subject_name}` : ''
        }: ${draft.title}`,
    });
  };

  const handleSaveDraftEdit = async (draftId: string) => {
    if (!isAdmin) return;
    if (
      !draftEditTitle.trim() &&
      !stripRichText(draftEditContent) &&
      !stripRichText(draftEditAnnouncement)
    ) {
      setDraftFeedback({ type: 'error', text: 'Please enter a title or content.' });
      return;
    }
    setDraftActionId(draftId);
    setDraftFeedback(null);
    const res = await updateContentDraft(draftId, {
      title: draftEditTitle.trim() || 'Draft',
      content: draftEditContent,
      announcement_message: draftEditAnnouncement,
    });
    setDraftActionId(null);
    if (!res.ok) {
      setDraftFeedback({ type: 'error', text: res.error || 'Unable to update draft.' });
      return;
    }
    setEditingDraftId(null);
    setDraftFeedback({ type: 'success', text: 'Draft updated.' });
    const refreshed = await fetchContentDrafts();
    if (refreshed.ok) setContentDrafts(refreshed.drafts);
  };

  const handleDiscardDraft = async (draft: ContentDraftRecord) => {
    if (!isAdmin) return;
    setDraftActionId(draft.id);
    setDraftFeedback(null);
    const res = await deleteContentDraft(draft, { keepStorageFile: false });
    setDraftActionId(null);
    if (!res.ok) {
      setDraftFeedback({ type: 'error', text: res.error || 'Unable to discard draft.' });
      return;
    }
    setDraftFeedback({ type: 'success', text: 'Draft discarded.' });
    const refreshed = await fetchContentDrafts();
    if (refreshed.ok) setContentDrafts(refreshed.drafts);
  };

  const handleNavigateFromAnnouncement = async (item: AnnouncementRecord) => {
    if (!isAdmin && isApprovedStudent) {
      setReadAnnouncementIds((prev) => {
        if (prev.includes(item.id)) return prev;
        const next = [...prev, item.id];
        readIdsRef.current = next;
        return next;
      });
      await markAnnouncementRead(
        item.id,
        student?.id ? String(student.id) : undefined
      );
    }

    setLiveAnnouncementPopup(null);
    const tab = (item.target_tab || '').toLowerCase();
    const sec = (item.section_name || '').toLowerCase();

    if (tab === 'mcq_tests' || sec.includes('mcq')) {
      const baseSubjectId = item.target_subject_id
        ? item.target_subject_id.split('__')[0]
        : null;
      setSelectedSubjectId(baseSubjectId);
      setSubjectTabRequest({ kind: 'mcq', nonce: Date.now() });
      setActiveTab('subjects');
    } else if (
      tab === 'subjects' ||
      sec.includes('paper') ||
      sec.includes('portion') ||
      sec.includes('internal') ||
      sec.includes('appreciation')
    ) {
      const baseSubjectId = item.target_subject_id
        ? item.target_subject_id.split('__')[0]
        : null;
      setSelectedSubjectId(baseSubjectId);
      setSubjectTabRequest(null);
      setActiveTab('subjects');
    } else if (isCustomMenuId(tab)) {
      setActiveTab(tab);
    } else if (tab === 'holidays' || sec.includes('holiday')) {
      setActiveTab('holidays');
    } else if (tab === 'evs_project' || sec.includes('evs')) {
      setActiveTab('evs_project');
    } else if (tab === 'examination' || sec.includes('exam') || sec.includes('timetable')) {
      setActiveTab('examination');
    } else if (tab === 'rules' || sec.includes('rule')) {
      setActiveTab('rules');
    } else {
      setActiveTab('announcements');
    }
    setMobileMenuOpen(false);
  };

  const handleMarkAllAnnouncementsAsRead = async () => {
    if (isAdmin || !isApprovedStudent || approvedAnnouncements.length === 0) return;
    const ids = approvedAnnouncements.map((a) => a.id);
    const merged = Array.from(new Set([...readAnnouncementIds, ...ids]));
    readIdsRef.current = merged;
    setReadAnnouncementIds(merged);
    await markAllAnnouncementsRead(
      ids,
      student?.id ? String(student.id) : undefined
    );
  };

  // EVS Project Handlers (Admin & Super Admin write)
  const handleSaveEvsInstruction = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const linkCheck = validateExternalUrlInput(evsLink);
    if (!linkCheck.valid) {
      setEvsFeedback({
        type: 'error',
        text: linkCheck.error || 'Please enter a valid http:// or https:// link.',
      });
      return;
    }
    const cleanLink = linkCheck.url || undefined;
    const hasTitle = Boolean(evsTitle.trim());
    const hasContent = Boolean(stripRichText(evsContent));
    if (!hasTitle && !hasContent && !cleanLink && !evsInstructionFile && !editingEvsId) {
      setEvsFeedback({
        type: 'error',
        text: 'Please add a title, info text, link, or PDF file.',
      });
      return;
    }
    const cleanTitle =
      evsTitle.trim() ||
      (evsInstructionFile ? evsInstructionFile.name.replace(/\.[^.]+$/, '') : '') ||
      'EVS Project - Information';

    if (editingEvsId) {
      setEvsSaving(true);
      setEvsFeedback(null);
      const res = await updateEvsInstruction(editingEvsId, {
        title: cleanTitle,
        content: evsContent,
        linkUrl: cleanLink ?? '',
        file: evsInstructionFile,
        onProgress: (p) => setEvsUploadStatus({ label: p.label, percent: p.percent }),
      });
      setEvsUploadStatus(null);
      setEvsSaving(false);
      if (!res.ok) {
        setEvsFeedback({ type: 'error', text: res.error || 'Unable to save instruction.' });
        return;
      }
      setEvsTitle('');
      setEvsContent('');
      setEvsLink('');
      setEvsInstructionFile(null);
      setEditingEvsId(null);
      setEvsFeedback({ type: 'success', text: 'Saved Successfully' });
      showDashboardToast('Saved Successfully');
      const refreshed = await fetchEvsProjectItems();
      if (refreshed.ok) setEvsItems(refreshed.items);
      return;
    }

    setEvsFeedback(null);
    setPendingPublish({
      kind: 'evs_instruction',
      title: cleanTitle,
      content: evsContent.trim(),
      linkUrl: cleanLink,
      file: evsInstructionFile,
      preview: {
        contentTitle: cleanTitle,
        sectionName: 'EVS Project Instruction',
        fileName: evsInstructionFile?.name,
        textPreview: [evsContent.trim(), cleanLink].filter(Boolean).join('\n') || undefined,
      },
      defaultMessage: `New EVS Project update posted: ${cleanTitle}`,
    });
  };

  const handleUploadEvsFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const linkCheck = validateExternalUrlInput(evsFileLink);
    if (!linkCheck.valid) {
      setEvsFeedback({
        type: 'error',
        text: linkCheck.error || 'Please enter a valid http:// or https:// link.',
      });
      return;
    }
    const cleanLink = linkCheck.url || undefined;
    const hasTitle = Boolean(evsFileTitle.trim());
    const hasNotes = Boolean(stripRichText(evsFileNotes));
    if (!evsFile && !hasTitle && !hasNotes && !cleanLink) {
      setEvsFeedback({
        type: 'error',
        text: 'Please add a title, info text, link, or PDF file.',
      });
      return;
    }
    const cleanTitle =
      evsFileTitle.trim() ||
      (evsFile ? evsFile.name.replace(/\.[^.]+$/, '') : '') ||
      'EVS Project - Information';
    setEvsFeedback(null);
    setPendingPublish({
      kind: 'evs_file',
      title: cleanTitle,
      notes: evsFileNotes.trim(),
      linkUrl: cleanLink,
      file: evsFile,
      preview: {
        contentTitle: cleanTitle,
        sectionName: evsFile ? 'EVS Project File / PDF' : 'EVS Project Information',
        fileName: evsFile?.name,
        textPreview: [evsFileNotes.trim(), cleanLink].filter(Boolean).join('\n') || undefined,
      },
      defaultMessage: `New EVS Project update posted: ${cleanTitle}`,
    });
  };

  const handleDeleteEvsItem = useCallback(
    (item: EvsProjectItem) => {
      if (!isAdmin) return;
      setConfirmEvsDeleteItem(item);
    },
    [isAdmin]
  );

  const handleConfirmDeleteEvsItem = useCallback(async () => {
    if (!isAdmin || !confirmEvsDeleteItem) return;
    const target = confirmEvsDeleteItem;
    setDeletingEvsId(target.id);
    setEvsFeedback(null);
    const res = await deleteEvsProjectItem(target);
    setDeletingEvsId(null);
    setConfirmEvsDeleteItem(null);
    if (!res.ok) {
      setEvsFeedback({ type: 'error', text: res.error || 'Unable to delete item.' });
      return;
    }
    setEvsFeedback({ type: 'success', text: 'Item deleted.' });
    const refreshed = await fetchEvsProjectItems();
    if (refreshed.ok) setEvsItems(refreshed.items);
  }, [isAdmin, confirmEvsDeleteItem]);

  const handleOpenEditEvsFile = useCallback(
    (item: EvsProjectItem) => {
      if (!isAdmin) return;
      setEditingEvsFileItem(item);
      setEditEvsFileTitle(item.display_title || stripPdfExtension(item.title));
      setEditEvsFileLink(item.linkUrl || '');
      setEditEvsNewFile(null);
      setEvsFeedback(null);
    },
    [isAdmin]
  );

  const handleSaveEvsFileEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingEvsFileItem) return;
    const linkCheck = validateExternalUrlInput(editEvsFileLink);
    if (!linkCheck.valid) {
      setEvsFeedback({
        type: 'error',
        text: linkCheck.error || 'Please enter a valid http:// or https:// link.',
      });
      return;
    }
    setSavingEvsFileEdit(true);
    setEvsFeedback(null);
    const res = await updateEvsProjectFile(editingEvsFileItem, {
      title:
        editEvsFileTitle.trim() ||
        editEvsNewFile?.name.replace(/\.[^.]+$/, '') ||
        editingEvsFileItem.display_title ||
        editingEvsFileItem.title,
      linkUrl: linkCheck.url,
      file: editEvsNewFile,
      onProgress: (p) => setEvsUploadStatus({ label: p.label, percent: p.percent }),
    });
    setEvsUploadStatus(null);
    setSavingEvsFileEdit(false);
    if (!res.ok) {
      setEvsFeedback({ type: 'error', text: res.error || 'Unable to update EVS PDF.' });
      return;
    }
    setEditingEvsFileItem(null);
    setEditEvsFileTitle('');
    setEditEvsFileLink('');
    setEditEvsNewFile(null);
    setEvsFeedback({ type: 'success', text: 'Saved Successfully' });
    showDashboardToast('Saved Successfully');
    const refreshed = await fetchEvsProjectItems();
    if (refreshed.ok) setEvsItems(refreshed.items);
  };

  // Examination Time Table Handlers (Admin & Super Admin write)
  const handleSaveExamTimetable = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const hasTitle = Boolean(examTitle.trim());
    const hasNotes = Boolean(stripRichText(examNotes));

    if (!hasTitle && !hasNotes && !examFile && !editingExamId) {
      setExamFeedback({
        type: 'error',
        text: 'Please write time table details/title or attach a PDF.',
      });
      return;
    }

    const fallbackSectionTitle =
      examTab === 'annual_exam' ? 'Annual Exam Time Table' : '2nd Unit Test Time Table';
    const resolvedTitle =
      examTitle.trim() ||
      (examFile ? stripPdfExtension(examFile.name) : '') ||
      fallbackSectionTitle;

    if (editingExamId) {
      const existingItem = examTimetables.find((i) => i.id === editingExamId);
      setExamSaving(true);
      setExamFeedback(null);
      const res = await updateExaminationTimetable(editingExamId, {
        title: resolvedTitle,
        notes: examNotes,
        file: examFile,
        existingItem,
      });
      setExamSaving(false);
      if (!res.ok) {
        setExamFeedback({ type: 'error', text: res.error || 'Unable to save time table.' });
        return;
      }
      setEditingExamId(null);
      setExamTitle('');
      setExamNotes('');
      setExamFile(null);
      setExamFeedback({ type: 'success', text: 'Time table updated.' });
      const refreshed = await fetchExaminationTimetables();
      if (refreshed.ok) setExamTimetables(refreshed.items);
      return;
    }

    setExamFeedback(null);
    setPendingPublish({
      kind: 'exam_timetable',
      examType: examTab,
      title: resolvedTitle,
      notes: examNotes.trim(),
      file: examFile,
      preview: {
        contentTitle: resolvedTitle,
        sectionName: fallbackSectionTitle,
        fileName: examFile?.name,
        textPreview: examNotes.trim() || undefined,
      },
      defaultMessage: `${
        examTab === 'annual_exam' ? 'Annual Exam' : '2nd Unit Test'
      } Time Table updated: ${resolvedTitle}`,
    });
  };

  const handleStartEditExamTimetable = useCallback((item: ExaminationTimetable) => {
    setEditingExamId(item.id);
    setExamTitle(item.title);
    setExamNotes(item.notes);
    setExamFile(null);
  }, []);

  const handleDeleteExamTimetable = useCallback(
    async (item: ExaminationTimetable) => {
      if (!isAdmin) return;
      setDeletingExamId(item.id);
      setExamFeedback(null);
      const res = await deleteExaminationTimetable(item);
      setDeletingExamId(null);
      if (!res.ok) {
        setExamFeedback({ type: 'error', text: res.error || 'Unable to delete time table.' });
        return;
      }
      setExamFeedback({ type: 'success', text: 'Time table deleted.' });
      const refreshed = await fetchExaminationTimetables();
      if (refreshed.ok) setExamTimetables(refreshed.items);
    },
    [isAdmin]
  );

  const handlePreviewLocalHubFile = useCallback((file: File | null) => {
    if (!file) return;
    if (isVideoFile(file)) {
      const nowIso = new Date().toISOString();
      setViewingHubVideo({
        localFile: file,
        item: {
          id: `local-preview-${file.name}-${file.size}`,
          subjectId: 'evs-project',
          itemType: 'video',
          title: stripMediaExtension(file.name) || file.name,
          relatedTopic: 'Preview',
          filePath: file.name,
          fileName: file.name,
          storageBucket: 'fyfc-files',
          thumbnailPath: null,
          mimeType: normalizeVideoMimeType(file.name, file.type),
          fileSize: file.size,
          isPublished: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      });
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setViewingHubFile({
      title: stripPdfExtension(file.name) || file.name,
      url: objectUrl,
      fileName: file.name,
    });
  }, []);

  const handleOpenHubFile = useCallback(
    (filePath: string, title: string, storageBucket?: string) => {
      if (isVideoFilePath(filePath, title)) {
        const cleanTitle = stripMediaExtension(title) || 'Video';
        const nowIso = new Date().toISOString();
        setViewingHubVideo({
          item: {
            id: `hub-video-${filePath}`,
            subjectId: 'evs-project',
            itemType: 'video',
            title: cleanTitle,
            relatedTopic: 'EVS Project',
            filePath,
            fileName: filePath.split('/').pop() || `${cleanTitle}.mp4`,
            storageBucket: storageBucket || 'fyfc-files',
            thumbnailPath: null,
            mimeType: normalizeVideoMimeType(filePath),
            fileSize: 0,
            isPublished: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          onDownload: isAdmin
            ? () => {
                const baseTitle = stripMediaExtension(title) || 'video';
                const extMatch = (filePath || '').match(/(\.(?:mp4|webm|mov|m4v|mkv|avi))(\?|$)/i);
                const ext = extMatch ? extMatch[1] : '.mp4';
                const dlName = baseTitle.toLowerCase().endsWith(ext.toLowerCase())
                  ? baseTitle
                  : `${baseTitle}${ext}`;
                void downloadHubFile(filePath, dlName, storageBucket);
              }
            : undefined,
        });
        return;
      }
      let attempt = 0;
      setViewingHubFile({
        title: isAdmin ? title : stripPdfExtension(title) || 'Document',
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
        onDownload: isAdmin
          ? async () => {
              const baseTitle = stripPdfExtension(title) || 'document';
              const extMatch = (filePath || '').match(/(\.[a-zA-Z0-9]{1,10})(\?|$)/);
              const ext = extMatch ? extMatch[1] : '.pdf';
              const dlName = baseTitle.toLowerCase().endsWith(ext.toLowerCase())
                ? baseTitle
                : `${baseTitle}${ext}`;
              await downloadHubFile(filePath, dlName, storageBucket);
            }
          : undefined,
      });
    },
    [isAdmin]
  );

  const handleSubmitRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const rawTitle = ruleTitle.trim();
    const trimmedContent = ruleContent.trim();
    if (!rawTitle && !stripRichText(trimmedContent)) {
      setRuleFeedback('Please enter a rule title or content.');
      return;
    }
    const trimmedTitle = rawTitle || 'Rule';

    if (editingRuleId) {
      setRuleSubmitting(true);
      setRuleFeedback(null);
      const res = await updateRuleRegulation(editingRuleId, {
        title: trimmedTitle,
        content: trimmedContent,
      });
      if (res.ok) {
        setRuleTitle('');
        setRuleContent('');
        setEditingRuleId(null);
        setRuleFeedback('Rule updated.');
        const refreshed = await fetchRulesRegulations();
        if (refreshed.ok) {
          setRules(refreshed.rules);
          setRulesError(null);
        }
      } else {
        setRuleFeedback(res.error || 'Unable to save rule.');
      }
      setRuleSubmitting(false);
      return;
    }

    setRuleFeedback(null);
    setPendingPublish({
      kind: 'rule',
      title: trimmedTitle,
      content: trimmedContent,
      preview: {
        contentTitle: trimmedTitle,
        sectionName: 'Rules & Regulations',
        textPreview: trimmedContent || undefined,
      },
      defaultMessage: `New Rule & Regulation updated: ${trimmedTitle}`,
    });
  };

  const handleStartEditRule = (rule: RuleRegulation) => {
    setEditingRuleId(rule.id);
    setRuleTitle(rule.title);
    setRuleContent(rule.description || '');
    setRuleFeedback(null);
  };

  const handleCancelEditRule = () => {
    setEditingRuleId(null);
    setRuleTitle('');
    setRuleContent('');
    setRuleFeedback(null);
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!isAdmin) return;
    setDeletingRuleId(ruleId);
    setRuleFeedback(null);
    const res = await deleteRuleRegulation(ruleId);
    if (res.ok) {
      if (editingRuleId === ruleId) {
        handleCancelEditRule();
      }
      const refreshed = await fetchRulesRegulations();
      if (refreshed.ok) {
        setRules(refreshed.rules);
        setRulesError(null);
      }
    } else {
      setRuleFeedback(res.error || 'Unable to delete rule.');
    }
    setDeletingRuleId(null);
  };

  const handleLockedProfileAttempt = () => {
    if (isProfileSaved) {
      setProfileError('Your Data Is Already Saved. You Cannot Change It Again.');
    }
  };

  const handleSaveProfileDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!student || !onStudentChange) return;
    if (isProfileSaved) {
      setProfileError('Your Data Is Already Saved. You Cannot Change It Again.');
      return;
    }

    const validationError = validateStudentProfileInput({
      firstName: editFirstName,
      surname: editSurname,
      division: editDivision,
      rollNo: editRollNo,
      phone: editPhone,
    });
    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setProfileSaving(true);
    setProfileError(null);
    const res = await updateStudentProfileDetails(student, {
      firstName: editFirstName,
      surname: editSurname,
      division: editDivision,
      rollNo: editRollNo,
      phone: editPhone,
    });
    setProfileSaving(false);
    if (res.ok && res.student) {
      syncStudentProfileToStorage(res.student);
      onStudentChange(res.student);
      setProfileError(null);
      setCompleteProfilePopupOpen(false);
      setProfileSuccessModalOpen(true);
    } else {
      setProfileError(res.error || 'Unable to save profile details right now. Please try again.');
    }
  };

  const loadAuditLogs = async () => {
    if (!isAdmin) return;
    setAuditLogsLoading(true);
    const logs = await fetchAdminAuditLogs();
    setAuditLogs(logs);
    setAuditLogsLoading(false);
  };

  const handleUnlockStudent = async (target: StudentProfile) => {
    if (!isAdmin || !target.id) return;
    const key = String(target.id);
    setUnlockingStudentId(key);
    setStudentsError(null);
    setStudentsFeedback(null);
    const res = await unlockStudentProfile(target.id);
    setUnlockingStudentId(null);
    if (res.ok) {
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === key
            ? { ...s, profile_locked: false, is_profile_saved: false }
            : s
        )
      );
      setStudentsFeedback(`${target.full_name || target.email} profile unlocked for editing.`);
    } else {
      setStudentsError(res.error || 'Unable to unlock student profile.');
    }
  };

  const handleApproveStudent = async (target: StudentProfile) => {
    if (!isAdmin || !target.id) return;
    setStudentsError(null);
    setStudentsFeedback(null);

    const studentName =
      [target.first_name, target.surname].filter(Boolean).join(' ') ||
      target.full_name ||
      target.email;
    const key = String(target.id);
    setApprovingStudentId(key);
    const res = await setStudentApprovalStatus(target.id, 'approved', {
      email: target.email,
      name: studentName,
    });
    if (res.ok) {
      removeLocalBlockedStudent(target.id, target.email);
      void syncBlockedStudentStorageEntry({
        id: target.id,
        email: target.email,
        blocked: false,
      }).then((syncRes) => setBlockedStudentsStore(syncRes.store));
      const licRes = await approveStudentLicense(key, {
        validTill: DEFAULT_LICENSE_VALID_TILL,
      });
      if (licRes.ok && licRes.license) {
        const lic = licRes.license;
        setAdminLicensesMap((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || {
              studentId: key,
              name: studentName,
              email: target.email || '',
              rollNo: target.roll_no || '',
              division: target.division || target.class_name || '',
              phone: target.phone || '',
              profileCompleted: true,
              approvalStatus: 'approved',
              isBlocked: false,
              createdAt: target.created_at || null,
            }),
            approvalStatus: 'approved',
            isBlocked: false,
            status: lic.status,
            licenseKey: lic.licenseKey,
            validTill:
              formatLicenseValidityDisplay(lic.validTill) ||
              DEFAULT_LICENSE_VALID_TILL,
            approvedAt: lic.approvedAt || new Date().toISOString(),
            updatedAt: lic.updatedAt || new Date().toISOString(),
          },
        }));
      }
      const allLic = await fetchAdminStudentLicenses();
      if (allLic.ok) {
        const nextMap: Record<string, AdminStudentLicenseRecord> = {};
        for (const rec of allLic.records) nextMap[rec.studentId] = rec;
        setAdminLicensesMap(nextMap);
      }
    }
    setApprovingStudentId(null);

    if (res.ok) {
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === key
            ? {
                ...s,
                approval_status: 'approved',
                is_blocked: false,
                license_status: 'activated',
              }
            : s
        )
      );
      setStudentsFeedback(`${studentName} approved and account license activated.`);
      if (auditLogsOpen) void loadAuditLogs();
      void fetchAllStudents().then((fresh) => {
        if (fresh.ok && fresh.students.length > 0) setAllStudents(fresh.students);
      });
    } else {
      setStudentsError(res.error || 'Unable to approve student right now.');
    }
  };

  const handleRejectStudent = async (target: StudentProfile) => {
    if (!isAdmin || !target.id) return;
    setStudentsError(null);
    setStudentsFeedback(null);

    const studentName =
      [target.first_name, target.surname].filter(Boolean).join(' ') ||
      target.full_name ||
      target.email;
    const key = String(target.id);
    setRejectingStudentId(key);
    const res = await setStudentApprovalStatus(target.id, 'rejected', {
      email: target.email,
      name: studentName,
    });
    if (res.ok) {
      const rejRes = await rejectStudentLicense(key);
      if (rejRes.ok) {
        const allLic = await fetchAdminStudentLicenses();
        if (allLic.ok) {
          const nextMap: Record<string, AdminStudentLicenseRecord> = {};
          for (const rec of allLic.records) nextMap[rec.studentId] = rec;
          setAdminLicensesMap(nextMap);
        }
      }
    }
    setRejectingStudentId(null);

    if (res.ok) {
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === key
            ? { ...s, approval_status: 'rejected' }
            : s
        )
      );
      setStudentsFeedback(`${studentName} marked as rejected.`);
      if (auditLogsOpen) void loadAuditLogs();
    } else {
      setStudentsError(res.error || 'Unable to reject student right now.');
    }
  };

  const handleSaveAdminStudentEdit = async (target: StudentProfile) => {
    if (!isAdmin || !target.id) return;
    const validationError = validateStudentProfileInput({
      firstName: adminEditFirstName,
      surname: adminEditSurname,
      division: adminEditClass,
      batch: adminEditBatch,
      rollNo: adminEditRollNo,
      phone: adminEditPhone,
    });
    if (validationError) {
      setStudentsError(validationError);
      return;
    }

    setAdminStudentSaving(true);
    setStudentsError(null);
    setStudentsFeedback(null);
    const cleanSubject = adminEditSubjectStream.trim();
    const res = await superAdminUpdateStudentProfile(target.id, {
      firstName: adminEditFirstName,
      surname: adminEditSurname,
      className: adminEditClass,
      batch: adminEditBatch,
      rollNo: adminEditRollNo,
      phone: adminEditPhone,
      subjectStream: cleanSubject,
      profileLocked: target.profile_locked ?? true,
      email: target.email,
    });
    setAdminStudentSaving(false);
    if (res.ok) {
      const nextFirst = adminEditFirstName.trim().replace(/\s+/g, ' ');
      const nextSurname = adminEditSurname.trim().replace(/\s+/g, ' ');
      const nextDiv = adminEditClass.trim().toUpperCase();
      const nextBatch = adminEditBatch.trim().toUpperCase();
      const nextRoll = adminEditRollNo.trim().toUpperCase();
      const nextSeat = deriveSeatNumberFromRollInput(nextRoll);
      const nextPhone = adminEditPhone.trim();
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === String(target.id)
            ? {
                ...s,
                first_name: nextFirst,
                surname: nextSurname,
                full_name: `${nextFirst} ${nextSurname}`,
                class_name: nextDiv,
                division: nextDiv,
                batch: nextBatch,
                roll_no: nextRoll,
                seat_no: nextSeat,
                phone: nextPhone,
                subject_stream: cleanSubject,
                profile_completed: true,
              }
            : s
        )
      );
      setEditingStudentId(null);
      setStudentsFeedback(`${nextFirst} ${nextSurname}'s details updated.`);
      if (auditLogsOpen) void loadAuditLogs();
    } else {
      setStudentsError(res.error || 'Unable to update student details.');
    }
  };

  const handleDeleteStudent = async (target: StudentProfile) => {
    if (!admin || admin.role !== 'super_admin') {
      setStudentsError('Only the Super Admin can remove student accounts.');
      return;
    }
    const key = String(target.id ?? target.email);
    setDeletingKey(key);
    setStudentsError(null);
    setStudentsFeedback(null);
    const res = await deleteStudentRecord(target);
    setDeletingKey(null);
    setConfirmDeleteStudent(null);
    if (res.ok) {
      setAllStudents((prev) =>
        prev.filter((item) => String(item.id ?? item.email) !== key)
      );
      setStudentsFeedback(`${target.full_name || target.email} removed successfully.`);
      if (auditLogsOpen) void loadAuditLogs();
    } else {
      setStudentsError(res.error || 'Unable to delete student.');
    }
  };

  const handleBlockStudent = async (target: StudentProfile) => {
    if (!isAdmin || (!target.id && !target.email)) return;
    const key = String(target.id ?? target.email);
    const studentName =
      [target.first_name, target.surname].filter(Boolean).join(' ') ||
      target.full_name ||
      target.email;
    setBlockingStudentId(key);
    setStudentsError(null);
    setStudentsFeedback(null);
    const res = await blockStudentAccount({
      id: target.id,
      email: target.email,
      name: studentName,
    });
    setBlockingStudentId(null);
    setConfirmBlockAction(null);
    setBlockedStudentsStore(res.store);
    if (res.ok) {
      if (target.id) {
        await updateStudentLicense(String(target.id), { status: 'DEACTIVATED' });
      }
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === key
            ? {
                ...s,
                is_blocked: true,
                license_status: 'deactivated',
                license_key: '',
                license_validity: null,
              }
            : s
        )
      );
      if (target.id) {
        setAdminLicensesMap((prev) => {
          const idKey = String(target.id);
          const existing = prev[idKey];
          if (!existing) return prev;
          return {
            ...prev,
            [idKey]: {
              ...existing,
              status: 'DEACTIVATED',
              isBlocked: true,
              licenseKey: '',
              validTill: '',
            },
          };
        });
      }
      setStudentsFeedback(`${studentName} has been blocked.`);
      if (auditLogsOpen) void loadAuditLogs();
    } else {
      setStudentsError(res.error || 'Unable to block student account.');
    }
  };

  const handleUnblockStudent = async (target: StudentProfile) => {
    if (!isAdmin || (!target.id && !target.email)) return;
    const key = String(target.id ?? target.email);
    const studentName =
      [target.first_name, target.surname].filter(Boolean).join(' ') ||
      target.full_name ||
      target.email;
    setBlockingStudentId(key);
    setStudentsError(null);
    setStudentsFeedback(null);
    const res = await unblockStudentAccount({
      id: target.id,
      email: target.email,
      name: studentName,
    });
    setBlockingStudentId(null);
    setConfirmBlockAction(null);
    setBlockedStudentsStore(res.store);
    if (res.ok) {
      if (target.id) {
        const licRes = await updateStudentLicense(String(target.id), {
          status: 'ACTIVATED',
          validTill: DEFAULT_LICENSE_VALID_TILL,
        });
        if (licRes.ok && licRes.license) {
          const updatedLic = licRes.license;
          setAdminLicensesMap((prev) => {
            const idKey = String(target.id);
            const existing = prev[idKey];
            if (!existing) return prev;
            return {
              ...prev,
              [idKey]: {
                ...existing,
                status: 'ACTIVATED',
                isBlocked: false,
                approvalStatus: 'approved',
                licenseKey: updatedLic.licenseKey,
                validTill:
                  formatLicenseValidityDisplay(updatedLic.validTill) ||
                  DEFAULT_LICENSE_VALID_TILL,
              },
            };
          });
        }
      }
      setAllStudents((prev) =>
        prev.map((s) =>
          String(s.id ?? s.email) === key
            ? {
                ...s,
                is_blocked: false,
                approval_status: 'approved',
                license_status: 'activated',
              }
            : s
        )
      );
      setStudentsFeedback(`${studentName} has been unblocked.`);
      if (auditLogsOpen) void loadAuditLogs();
    } else {
      setStudentsError(res.error || 'Unable to unblock student account.');
    }
  };

  const handleToggleStudentLoginRestriction = async (
    email: string,
    studentName: string,
    nextRestricted: boolean
  ) => {
    if (!isAdmin) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    setStudentsError(null);
    setStudentsFeedback(null);
    setTogglingRestrictionEmail(cleanEmail);
    const res = await setStudentLoginRestriction(cleanEmail, studentName, nextRestricted);
    setTogglingRestrictionEmail(null);
    if (res.ok) {
      setLoginRestrictionsMap(res.map);
      if (res.schemaMissing) setLoginRestrictionSchemaMissing(true);
      setAllStudents((prev) =>
        prev.map((s) =>
          (s.email || '').trim().toLowerCase() === cleanEmail
            ? { ...s, login_restricted: nextRestricted }
            : s
        )
      );
      setStudentsFeedback(
        `Login Restriction turned ${nextRestricted ? 'ON' : 'OFF'} for ${studentName || cleanEmail}.`
      );
    } else {
      setStudentsError(res.error || 'Unable to update login restriction.');
    }
  };

  const handleAddStudentToRestrictionList = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanEmail = newRestrictionEmail.trim().toLowerCase();
    const cleanName = newRestrictionName.trim() || cleanEmail;
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setStudentsError('Enter a valid student email ID.');
      return;
    }
    setRestrictionSaving(true);
    await handleToggleStudentLoginRestriction(cleanEmail, cleanName, true);
    setRestrictionSaving(false);
    setNewRestrictionEmail('');
    setNewRestrictionName('');
  };

  const handleRemoveFromRestrictionList = async (email: string) => {
    if (!isAdmin) return;
    const cleanEmail = email.trim().toLowerCase();
    setStudentsError(null);
    setStudentsFeedback(null);
    setTogglingRestrictionEmail(cleanEmail);
    const res = await removeStudentLoginRestriction(cleanEmail);
    setTogglingRestrictionEmail(null);
    if (res.ok) {
      setLoginRestrictionsMap(res.map);
      setAllStudents((prev) =>
        prev.map((s) =>
          (s.email || '').trim().toLowerCase() === cleanEmail
            ? { ...s, login_restricted: false }
            : s
        )
      );
      setStudentsFeedback(`Removed ${cleanEmail} from Login Restriction list.`);
    } else {
      setStudentsError(res.error || 'Unable to remove student from restriction list.');
    }
  };

  const handleChangeStudentLicenseStatus = async (
    target: StudentProfile,
    nextStatus: 'awaiting' | 'activated' | 'deactivated'
  ) => {
    if (!isAdmin || !target.id) return;
    const studentId = String(target.id);
    const studentName =
      [target.first_name, target.surname].filter(Boolean).join(' ') ||
      target.full_name ||
      target.email;

    setUpdatingLicenseStudentId(studentId);
    setStudentsError(null);
    setStudentsFeedback(null);

    const apiStatus = nextStatus.toUpperCase() as
      | 'AWAITING'
      | 'ACTIVATED'
      | 'DEACTIVATED';
    const res = await updateStudentLicense(studentId, {
      status: apiStatus,
      validTill:
        nextStatus === 'activated' ? DEFAULT_LICENSE_VALID_TILL : undefined,
    });

    if (!res.ok || !res.license) {
      setUpdatingLicenseStudentId(null);
      setStudentsError(res.error || 'Unable to update license status.');
      return;
    }

    const syncRes = await syncBlockedStudentStorageEntry({
      id: target.id,
      email: target.email,
      blocked: nextStatus === 'deactivated',
    });
    setBlockedStudentsStore(syncRes.store);

    setUpdatingLicenseStudentId(null);

    const updated = res.license;
    const hideSensitive = updated.status !== 'ACTIVATED';
    const nextKey = hideSensitive ? '' : updated.licenseKey || '';
    const nextValidTill = hideSensitive
      ? ''
      : formatLicenseValidityDisplay(updated.validTill) ||
        DEFAULT_LICENSE_VALID_TILL;

    setAdminLicensesMap((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {
          studentId,
          name: studentName,
          email: target.email || '',
          rollNo: target.roll_no || '',
          division: target.division || target.class_name || '',
          phone: target.phone || '',
          profileCompleted: Boolean(target.profile_completed),
          approvalStatus:
            nextStatus === 'activated'
              ? 'approved'
              : nextStatus === 'awaiting'
              ? 'pending'
              : 'approved',
          isBlocked: nextStatus === 'deactivated',
          createdAt: target.created_at || null,
        }),
        approvalStatus:
          nextStatus === 'activated'
            ? 'approved'
            : nextStatus === 'awaiting'
            ? 'pending'
            : prev[studentId]?.approvalStatus || 'approved',
        isBlocked: nextStatus === 'deactivated',
        status: updated.status,
        licenseKey: nextKey,
        validTill: nextValidTill,
        updatedAt: updated.updatedAt || new Date().toISOString(),
      },
    }));

    setAllStudents((prev) =>
      prev.map((s) =>
        String(s.id ?? s.email) === studentId
          ? {
              ...s,
              license_status: nextStatus,
              license_key: nextKey,
              license_validity:
                nextStatus === 'activated' ? '2027-04-10' : null,
              is_blocked: nextStatus === 'deactivated',
              approval_status:
                nextStatus === 'activated'
                  ? 'approved'
                  : nextStatus === 'awaiting'
                  ? 'pending'
                  : s.approval_status,
            }
          : s
      )
    );

    showDashboardToast('License status updated');
    if (auditLogsOpen) void loadAuditLogs();

    // Re-fetch authoritative map & profiles in background
    void fetchAdminStudentLicenses().then((allLic) => {
      if (!allLic.ok) return;
      const nextMap: Record<string, AdminStudentLicenseRecord> = {};
      for (const rec of allLic.records) nextMap[rec.studentId] = rec;
      setAdminLicensesMap(nextMap);
    });
    void fetchAllStudents().then((fresh) => {
      if (fresh.ok && fresh.students.length > 0) setAllStudents(fresh.students);
    });
  };

  const handleExportStudentsExcel = async () => {
    if (!isAdmin || exportingStudentsExcel) return;
    setExportingStudentsExcel(true);
    setStudentsError(null);
    try {
      const [studentsRes, blockedRes] = await Promise.all([
        fetchAllStudents(),
        fetchBlockedStudents(),
      ]);
      const latestStudents =
        studentsRes.ok && studentsRes.students.length > 0
          ? studentsRes.students
          : filteredStudents;
      if (studentsRes.ok) {
        setAllStudents(studentsRes.students);
      }
      setBlockedStudentsStore(blockedRes.store);
      const { downloadStudentsWorkbookExcel } = await import(
        '../utils/studentExcelExport'
      );
      downloadStudentsWorkbookExcel(latestStudents, blockedRes.store);
    } finally {
      setExportingStudentsExcel(false);
    }
  };

  const handleSubmitHoliday = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanDate = holidayDateInput.trim();
    const cleanDay = holidayDayInput.trim();
    const cleanName = holidayNameInput.trim();
    if (!cleanDate && !cleanDay && !cleanName) {
      setHolidayFeedback({
        type: 'error',
        text: 'Please enter holiday details before saving.',
      });
      return;
    }
    const resolvedName = cleanName || cleanDate || cleanDay || 'Holiday';

    if (editingHolidayId) {
      setHolidaySubmitting(true);
      setHolidayFeedback(null);
      const res = await updateHoliday(editingHolidayId, {
        date: cleanDate,
        day: cleanDay,
        holiday_name: resolvedName,
      });

      if (res.ok) {
        setHolidayDateInput('');
        setHolidayDayInput('');
        setHolidayNameInput('');
        setEditingHolidayId(null);
        setHolidayFeedback({ type: 'success', text: 'Holiday updated.' });
        const refreshed = await fetchHolidays({ includeWithdrawn: isAdmin });
        if (refreshed.ok) {
          setHolidays(refreshed.holidays);
        }
      } else {
        setHolidayFeedback({
          type: 'error',
          text: res.error || 'Unable to save holiday.',
        });
      }
      setHolidaySubmitting(false);
      return;
    }

    setHolidayFeedback(null);
    const datePreview = [cleanDate, cleanDay ? `(${cleanDay})` : ''].filter(Boolean).join(' ');
    setPendingPublish({
      kind: 'holiday',
      date: cleanDate,
      day: cleanDay,
      holiday_name: resolvedName,
      preview: {
        contentTitle: resolvedName,
        sectionName: 'Holiday List',
        textPreview: datePreview || undefined,
      },
      defaultMessage: datePreview
        ? `Holiday Added: ${resolvedName} (${datePreview})`
        : `Holiday Added: ${resolvedName}`,
    });
  };

  const handleStartEditHoliday = (item: HolidayRecord) => {
    setEditingHolidayId(item.id);
    setHolidayDateInput(item.date);
    setHolidayDayInput(item.day);
    setHolidayNameInput(item.holiday_name);
    setHolidayFeedback(null);
  };

  const handleCancelEditHoliday = () => {
    setEditingHolidayId(null);
    setHolidayDateInput('');
    setHolidayDayInput('');
    setHolidayNameInput('');
    setHolidayFeedback(null);
  };

  const handleWithdrawHoliday = async (id: string) => {
    if (!isAdmin) return;
    setDeletingHolidayId(id);
    setHolidayFeedback(null);
    const res = await withdrawHoliday(id);
    if (res.ok) {
      if (editingHolidayId === id) {
        handleCancelEditHoliday();
      }
      const refreshed = await fetchHolidays({ includeWithdrawn: isAdmin });
      if (refreshed.ok) {
        setHolidays(refreshed.holidays);
      }
      setHolidayFeedback({
        type: 'success',
        text: 'Holiday withdrawn and hidden from students. You can restore it anytime.',
      });
    } else {
      setHolidayFeedback({
        type: 'error',
        text: res.error || 'Unable to withdraw holiday.',
      });
    }
    setDeletingHolidayId(null);
  };

  const handleRestoreHoliday = async (id: string) => {
    if (!isAdmin) return;
    setRestoringHolidayId(id);
    setHolidayFeedback(null);
    const res = await restoreHoliday(id);
    if (res.ok) {
      const refreshed = await fetchHolidays({ includeWithdrawn: isAdmin });
      if (refreshed.ok) {
        setHolidays(refreshed.holidays);
      }
      setHolidayFeedback({
        type: 'success',
        text: 'Holiday restored and visible to approved students.',
      });
    } else {
      setHolidayFeedback({
        type: 'error',
        text: res.error || 'Unable to restore holiday.',
      });
    }
    setRestoringHolidayId(null);
  };

  const isAnnouncementWithin24Hours = useCallback(
    (createdAt?: string): boolean => {
      if (!createdAt) return false;
      const ts = Date.parse(createdAt);
      if (!Number.isFinite(ts)) return true;
      return nowTick - ts <= 24 * 60 * 60 * 1000;
    },
    [nowTick]
  );

  const pendingAnnouncements = useMemo(
    () => announcements.filter((a) => a.status === 'pending'),
    [announcements]
  );

  const approvedAnnouncements = useMemo(
    () =>
      announcements.filter((a) => {
        if (a.status !== 'approved') return false;
        return isAdmin ? true : isAnnouncementWithin24Hours(a.created_at);
      }),
    [announcements, isAdmin, isAnnouncementWithin24Hours]
  );

  const unreadApprovedAnnouncements = useMemo(() => {
    if (isAdmin || !isApprovedStudent) return [];
    return approvedAnnouncements.filter((a) => !readAnnouncementIds.includes(a.id));
  }, [isAdmin, isApprovedStudent, approvedAnnouncements, readAnnouncementIds]);

  const managedAnnouncements = useMemo(
    () =>
      announcements.filter(
        (a) => a.status === 'approved' || a.status === 'rejected'
      ),
    [announcements]
  );

  const handleApproveAnnouncement = async (item: AnnouncementRecord) => {
    if (!isAdmin) return;
    const editedText = (pendingDrafts[item.id] ?? item.message).trim();
    if (!stripRichText(editedText) && !item.title && !item.attachment_path) {
      setAnnouncementFeedback({
        type: 'error',
        text: 'Please enter an announcement message or title before approving.',
      });
      return;
    }
    setAnnouncementActionId(item.id);
    setAnnouncementFeedback(null);
    const res = await approveAnnouncement(
      item.id,
      stripRichText(editedText) ? editedText : item.title || item.attachment_name || 'Announcement'
    );
    if (res.ok) {
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement approved and published to Students.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to approve announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const handleRejectAnnouncement = async (id: string) => {
    if (!isAdmin) return;
    setAnnouncementActionId(id);
    setAnnouncementFeedback(null);
    const res = await rejectAnnouncement(id);
    if (res.ok) {
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement rejected.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to reject announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const handleRevokeAnnouncement = async (id: string) => {
    if (!isAdmin) return;
    setAnnouncementActionId(id);
    setAnnouncementFeedback(null);
    const res = await revokeAnnouncement(id);
    if (res.ok) {
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement revoked and hidden from Students.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to revoke announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const handleApproveAgainAnnouncement = async (item: AnnouncementRecord) => {
    if (!isAdmin) return;
    setAnnouncementActionId(item.id);
    setAnnouncementFeedback(null);
    const res = await approveAnnouncement(item.id, item.message);
    if (res.ok) {
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement approved again and visible to Students.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to approve announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const handlePublishDirectAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const trimmed = newAnnouncementText.trim();
    const cleanTitle = newAnnouncementTitle.trim();
    if (!stripRichText(trimmed) && !cleanTitle && !newAnnouncementFile) {
      setAnnouncementFeedback({
        type: 'error',
        text: 'Please write an announcement or attach a file before publishing.',
      });
      return;
    }

    setPublishingAnnouncement(true);
    setAnnouncementFeedback(null);
    const res = await createApprovedAnnouncement({
      section_name: 'Announcement',
      title: cleanTitle || undefined,
      target_tab: 'announcements',
      message: trimmed,
      attachment_file: newAnnouncementFile,
    });
    setPublishingAnnouncement(false);

    if (!res.ok) {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to publish announcement.',
      });
      return;
    }

    setNewAnnouncementTitle('');
    setNewAnnouncementText('');
    setNewAnnouncementFile(null);
    setAnnouncementFeedback({
      type: 'success',
      text: 'Announcement published and sent to Students.',
    });
    const refreshed = await fetchAllAnnouncements();
    if (refreshed.ok) {
      setAnnouncements(refreshed.announcements);
    }
  };

  const handleSaveEditedAnnouncement = async (item: AnnouncementRecord) => {
    if (!isAdmin) return;
    const trimmed = editAnnouncementText.trim();
    const keepsAttachment =
      Boolean(editAnnouncementFile) ||
      (Boolean(item.attachment_path) && !removeEditAnnouncementFile);
    if (!stripRichText(trimmed) && !item.title && !keepsAttachment) {
      setAnnouncementFeedback({
        type: 'error',
        text: 'Please write text or keep/attach a file.',
      });
      return;
    }
    setAnnouncementActionId(item.id);
    setAnnouncementFeedback(null);
    const res = await updateAnnouncementMessage(item.id, trimmed, {
      attachmentFile: editAnnouncementFile,
      removeAttachment: removeEditAnnouncementFile,
      existingItem: item,
    });
    if (res.ok) {
      setEditingAnnouncementId(null);
      setEditAnnouncementText('');
      setEditAnnouncementFile(null);
      setRemoveEditAnnouncementFile(false);
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement updated.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to update announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const handleDeleteAnnouncement = async (item: AnnouncementRecord) => {
    if (!isAdmin) return;
    setAnnouncementActionId(item.id);
    setAnnouncementFeedback(null);
    const res = await deleteAnnouncement(item);
    if (res.ok) {
      if (editingAnnouncementId === item.id) {
        setEditingAnnouncementId(null);
        setEditAnnouncementText('');
        setEditAnnouncementFile(null);
        setRemoveEditAnnouncementFile(false);
      }
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement deleted.',
      });
      const refreshed = await fetchAllAnnouncements();
      if (refreshed.ok) {
        setAnnouncements(refreshed.announcements);
      }
    } else {
      setAnnouncementFeedback({
        type: 'error',
        text: res.error || 'Unable to delete announcement.',
      });
    }
    setAnnouncementActionId(null);
  };

  const activeSubject = useMemo(
    () => subjectsCatalog.find((s) => s.id === selectedSubjectId) || null,
    [selectedSubjectId, subjectsCatalog]
  );

  const evsInstructionItems = useMemo(
    () => evsItems.filter((i) => i.item_type === 'instruction'),
    [evsItems]
  );

  const evsFileItems = useMemo(
    () => evsItems.filter((i) => i.item_type === 'file'),
    [evsItems]
  );

  const orderedEvsFileItems = useMemo(
    () => applySavedOrder(evsFileItems, draftEvsPdfOrder ?? savedEvsPdfOrder, (item) => item.id),
    [evsFileItems, draftEvsPdfOrder, savedEvsPdfOrder]
  );

  const hasEvsOrderChanges = useMemo(() => {
    if (!draftEvsPdfOrder) return false;
    const baseline = applySavedOrder(evsFileItems, savedEvsPdfOrder, (i) => i.id).map((i) => i.id);
    return JSON.stringify(draftEvsPdfOrder) !== JSON.stringify(baseline);
  }, [draftEvsPdfOrder, evsFileItems, savedEvsPdfOrder]);

  const handleMoveEvsPdf = useCallback(
    (id: string, direction: 'left' | 'right') => {
      if (!isAdmin) return;
      const currentKeys = orderedEvsFileItems.map((i) => i.id);
      const next = reorderKeysByStep(
        currentKeys,
        currentKeys.indexOf(id),
        direction === 'left' ? -1 : 1
      );
      setDraftEvsPdfOrder(next);
      setEvsFeedback(null);
    },
    [isAdmin, orderedEvsFileItems]
  );

  const handleDropEvsPdf = useCallback(
    (targetId: string) => {
      if (!isAdmin || !draggingEvsId || draggingEvsId === targetId) {
        setDraggingEvsId(null);
        setDragOverEvsId(null);
        return;
      }
      const currentKeys = orderedEvsFileItems.map((i) => i.id);
      const fromIndex = currentKeys.indexOf(draggingEvsId);
      const toIndex = currentKeys.indexOf(targetId);
      setDraggingEvsId(null);
      setDragOverEvsId(null);
      if (fromIndex < 0 || toIndex < 0) return;
      setDraftEvsPdfOrder(reorderKeysByIndex(currentKeys, fromIndex, toIndex));
      setEvsFeedback(null);
    },
    [isAdmin, draggingEvsId, orderedEvsFileItems]
  );

  const hasDbEvsDisplayOrder = useMemo(() => {
    const vals = evsItems
      .map((i) => i.display_order)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return vals.length === evsItems.length && new Set(vals).size > 1;
  }, [evsItems]);

  const evsBaselineAllItems = useMemo(() => {
    if (hasDbEvsDisplayOrder) {
      return [...evsItems].sort((a, b) => {
        const orderA = typeof a.display_order === 'number' ? a.display_order : 0;
        const orderB = typeof b.display_order === 'number' ? b.display_order : 0;
        if (orderA !== orderB) return orderA - orderB;
        return (b.created_at || '').localeCompare(a.created_at || '');
      });
    }
    if (savedEvsAllOrder.length > 0) {
      return applySavedOrder(evsItems, savedEvsAllOrder, (item) => item.id);
    }
    return [...evsInstructionItems, ...applySavedOrder(evsFileItems, savedEvsPdfOrder, (item) => item.id)];
  }, [evsItems, hasDbEvsDisplayOrder, savedEvsAllOrder, evsInstructionItems, evsFileItems, savedEvsPdfOrder]);

  const orderedEvsAllItems = useMemo(() => {
    if (draftEvsAllOrder) {
      return applySavedOrder(evsItems, draftEvsAllOrder, (item) => item.id);
    }
    return evsBaselineAllItems;
  }, [draftEvsAllOrder, evsItems, evsBaselineAllItems]);

  const orderedEvsInstructionItems = useMemo(
    () => orderedEvsAllItems.filter((i) => i.item_type === 'instruction'),
    [orderedEvsAllItems]
  );

  const hasEvsAllOrderChanges = useMemo(() => {
    if (!draftEvsAllOrder) return false;
    const baseline = evsBaselineAllItems.map((i) => i.id);
    return JSON.stringify(draftEvsAllOrder) !== JSON.stringify(baseline);
  }, [draftEvsAllOrder, evsBaselineAllItems]);

  const handleMoveEvsAllItem = useCallback(
    (id: string, direction: 'up' | 'down') => {
      if (!isAdmin) return;
      const currentKeys = orderedEvsAllItems.map((i) => i.id);
      const fromIndex = currentKeys.indexOf(id);
      if (fromIndex < 0) return;
      const targetIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
      if (targetIndex < 0 || targetIndex >= currentKeys.length) return;
      const next = reorderKeysByStep(currentKeys, fromIndex, direction === 'up' ? -1 : 1);
      setDraftEvsAllOrder(next);
      setEvsFeedback(null);
    },
    [isAdmin, orderedEvsAllItems]
  );

  const handleSaveEvsAllOrder = async () => {
    if (!isAdmin || !hasEvsAllOrderChanges || savingEvsAllOrder) return;
    const keys = orderedEvsAllItems.map((i) => i.id);
    setSavingEvsAllOrder(true);
    setEvsFeedback(null);
    const [tableRes, fallbackRes] = await Promise.all([
      saveEvsItemsDisplayOrder(keys),
      savePdfOrder('evs::all', keys),
    ]);
    setSavingEvsAllOrder(false);
    if (!tableRes.ok && !fallbackRes.ok) {
      setEvsFeedback({
        type: 'error',
        text: tableRes.error || fallbackRes.error || 'Unable to save EVS order.',
      });
      return;
    }
    if (!tableRes.persistedInTable && !fallbackRes.ok) {
      setEvsFeedback({
        type: 'error',
        text: fallbackRes.error || 'Unable to save EVS order. Please run Migration 053.',
      });
      return;
    }
    setEvsItems((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      const next: EvsProjectItem[] = [];
      keys.forEach((id, idx) => {
        const found = byId.get(id);
        if (found) {
          next.push({ ...found, display_order: idx });
          byId.delete(id);
        }
      });
      byId.forEach((rest) => next.push(rest));
      return next;
    });
    setSavedEvsAllOrder(keys);
    setDraftEvsAllOrder(null);
    setEvsFeedback({
      type: 'success',
      text: 'Order saved! Students will see the updated order immediately.',
    });
    showDashboardToast('Order saved!');
  };

  const handleSaveEvsOrder = async () => {
    if (!isAdmin || !hasEvsOrderChanges || savingEvsOrder) return;
    const keys = orderedEvsFileItems.map((i) => i.id);
    setSavingEvsOrder(true);
    setEvsFeedback(null);
    const res = await savePdfOrder('evs::files', keys);
    if (!res.ok) {
      setSavingEvsOrder(false);
      setEvsFeedback({ type: 'error', text: res.error || 'Unable to save PDF order.' });
      return;
    }
    // Keep unified display order aligned with the newly saved PDF sequence
    const fileIdSet = new Set(keys);
    let fileCursor = 0;
    const nextAllKeys = orderedEvsAllItems.map((item) =>
      fileIdSet.has(item.id) ? keys[fileCursor++] : item.id
    );
    await Promise.all([
      saveEvsItemsDisplayOrder(nextAllKeys),
      savePdfOrder('evs::all', nextAllKeys),
    ]);
    setSavingEvsOrder(false);
    setSavedEvsPdfOrder(keys);
    setDraftEvsPdfOrder(null);
    setSavedEvsAllOrder(nextAllKeys);
    setDraftEvsAllOrder(null);
    setEvsFeedback({ type: 'success', text: 'Saved Successfully' });
    showDashboardToast('Saved Successfully');
  };

  const unseenReplyQuery = useMemo(() => {
    if (isAdmin || !student) return null;
    return (
      privateQueries.find(
        (q) =>
          q.student_id === String(student.id ?? '') &&
          (q.admin_replies.length > 0 ||
            q.admin_reply.trim().length > 0 ||
            Boolean(q.admin_attachment_path)) &&
          !q.reply_seen_at &&
          !dismissedReplyIds.includes(q.id)
      ) || null
    );
  }, [isAdmin, student, privateQueries, dismissedReplyIds]);

  const unseenRepliesCount = useMemo(() => {
    if (isAdmin || !student) return 0;
    return privateQueries.filter(
      (q) =>
        q.student_id === String(student.id ?? '') &&
        (q.admin_replies.length > 0 ||
          q.admin_reply.trim().length > 0 ||
          Boolean(q.admin_attachment_path)) &&
        !q.reply_seen_at
    ).length;
  }, [isAdmin, student, privateQueries]);

  const unseenAdminQuery = useMemo(() => {
    if (!isSuperAdmin) return null;
    return (
      privateQueries.find(
        (q) =>
          !q.admin_seen_at &&
          !q.admin_reply.trim() &&
          !q.admin_attachment_path &&
          q.admin_replies.length === 0 &&
          !dismissedAdminQueryIds.includes(q.id)
      ) || null
    );
  }, [isSuperAdmin, privateQueries, dismissedAdminQueryIds]);

  const unrepliedQueriesCount = useMemo(() => {
    if (!isSuperAdmin) return 0;
    return privateQueries.filter(
      (q) => !q.admin_reply.trim() && !q.admin_attachment_path && q.admin_replies.length === 0
    ).length;
  }, [isSuperAdmin, privateQueries]);

  const studentNameMap = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    for (const s of allStudents) {
      if (s.id !== undefined) map.set(String(s.id), s);
    }
    return map;
  }, [allStudents]);

  const navItems = useMemo(() => {
    const baseNavItems: Array<{
      id: SidebarMenuTabId;
      label: string;
      icon: typeof Home;
      badge?: number;
    }> = [
      { id: 'dashboard', label: resolveSidebarTabLabel(menuConfig, 'dashboard'), icon: Home },
      { id: 'subjects', label: resolveSidebarTabLabel(menuConfig, 'subjects'), icon: BookOpen },
      { id: 'meeting', label: meetingSettings.tabName || resolveSidebarTabLabel(menuConfig, 'meeting'), icon: Video },
      { id: 'examination', label: resolveSidebarTabLabel(menuConfig, 'examination'), icon: ClipboardCheck },
      { id: 'my_result', label: resolveSidebarTabLabel(menuConfig, 'my_result'), icon: Award },
      { id: 'holidays', label: resolveSidebarTabLabel(menuConfig, 'holidays'), icon: Calendar },
      {
        id: 'announcements',
        label: resolveSidebarTabLabel(menuConfig, 'announcements'),
        icon: Bell,
        badge: isAdmin
          ? pendingAnnouncements.length > 0
            ? pendingAnnouncements.length
            : undefined
          : unreadApprovedAnnouncements.length > 0
          ? unreadApprovedAnnouncements.length
          : undefined,
      },
      { id: 'svv', label: resolveSidebarTabLabel(menuConfig, 'svv'), icon: GraduationCap },
      {
        id: 'queries',
        label: resolveSidebarTabLabel(menuConfig, 'queries'),
        icon: MessageSquare,
        badge: isSuperAdmin
          ? unrepliedQueriesCount > 0
            ? unrepliedQueriesCount
            : undefined
          : !isAdmin && unseenRepliesCount > 0
          ? unseenRepliesCount
          : undefined,
      },
      { id: 'license', label: resolveSidebarTabLabel(menuConfig, 'license'), icon: ShieldCheck },
      { id: 'profile', label: resolveSidebarTabLabel(menuConfig, 'profile'), icon: User },
      ...(menuConfig.customTabs || []).map((cTab) => ({
        id: cTab.id as SidebarMenuTabId,
        label: resolveSidebarTabLabel(menuConfig, cTab.id, cTab.label),
        icon: FileText,
      })),
    ];

    const baseNavItemMap = new Map(baseNavItems.map((item) => [item.id, item]));
    if (isBlockedStudent) {
      const blockedAllowedIds: SidebarMenuTabId[] = ['license', 'profile'];
      const orderedBlocked = menuConfig.order
        .filter((id) => blockedAllowedIds.includes(id))
        .map((id) => baseNavItemMap.get(id))
        .filter((item): item is (typeof baseNavItems)[number] => Boolean(item));
      return orderedBlocked.length > 0
        ? orderedBlocked
        : [
            { id: 'license' as SidebarMenuTabId, label: 'License', icon: ShieldCheck },
            { id: 'profile' as SidebarMenuTabId, label: 'My Profile', icon: User },
          ];
    }
    const orderedItems: Array<{
      id: NavTab;
      label: string;
      icon: typeof Home;
      badge?: number;
    }> = menuConfig.order
      .map((id) => baseNavItemMap.get(id))
      .filter((item): item is (typeof baseNavItems)[number] => Boolean(item))
      .filter((item) => {
        if (item.id === 'meeting') {
          // Meeting tab is ALWAYS visible to Admin, hidden from Student by default until Admin publishes
          return isAdmin ? true : meetingSettings.isPublished;
        }
        return !menuConfig.hiddenIds.includes(item.id);
      });

    if (isAdmin) {
      const dashboardIdx = orderedItems.findIndex((item) => item.id === 'dashboard');
      const dashboardAnnouncementItem = {
        id: 'dashboard_announcement' as NavTab,
        label: 'Dashboard Announcement',
        icon: Megaphone,
      };
      const audioClipItem = {
        id: 'audio_clip' as NavTab,
        label: 'Audio Clip',
        icon: Music,
      };
      const liveItem = {
        id: 'live_announcement' as NavTab,
        label: 'Live Announcement',
        icon: Radio,
      };
      const adItem = {
        id: 'advertisement' as NavTab,
        label: 'Advertisement',
        icon: Megaphone,
      };
      const mcqInstItem = {
        id: 'mcq_instructions' as NavTab,
        label: 'Online MCQ Test Instructions',
        icon: ClipboardList,
      };
      const accountTrackingItem = {
        id: 'account_tracking' as NavTab,
        label: 'Account Tracking',
        icon: Activity,
      };
      const securityAlertsItem = {
        id: 'security_alerts' as NavTab,
        label: 'Security Alerts',
        icon: ShieldAlert,
        badge:
          unreviewedSecurityAlertsCount > 0
            ? unreviewedSecurityAlertsCount
            : undefined,
      };
      if (dashboardIdx >= 0) {
        orderedItems.splice(
          dashboardIdx + 1,
          0,
          accountTrackingItem,
          securityAlertsItem,
          dashboardAnnouncementItem,
          audioClipItem,
          liveItem,
          adItem,
          mcqInstItem
        );
      } else {
        orderedItems.unshift(
          accountTrackingItem,
          securityAlertsItem,
          dashboardAnnouncementItem,
          audioClipItem,
          liveItem,
          adItem,
          mcqInstItem
        );
      }
    }

    return orderedItems;
  }, [
    menuConfig,
    isAdmin,
    isSuperAdmin,
    isBlockedStudent,
    pendingAnnouncements.length,
    unreadApprovedAnnouncements.length,
    unrepliedQueriesCount,
    unseenRepliesCount,
    unreviewedSecurityAlertsCount,
    meetingSettings.tabName,
    meetingSettings.isPublished,
  ]);

  useEffect(() => {
    if (isBlockedStudent) {
      if (activeTab !== 'profile' && activeTab !== 'license') {
        setActiveTab('profile');
      }
      return;
    }
    if (
      !isAdmin &&
      (activeTab === 'dashboard_announcement' ||
        activeTab === 'audio_clip' ||
        activeTab === 'live_announcement' ||
        activeTab === 'advertisement' ||
        activeTab === 'mcq_instructions' ||
        activeTab === 'account_tracking' ||
        activeTab === 'security_alerts')
    ) {
      setActiveTab('dashboard');
      return;
    }
    if (
      isCustomMenuId(activeTab) &&
      !(menuConfig.customTabs || []).some((t) => t.id === activeTab)
    ) {
      setActiveTab('dashboard');
      return;
    }
    if (isAdmin) return;
    if (activeTab === 'meeting' && !meetingSettings.isPublished) {
      setActiveTab('dashboard');
      return;
    }
    if (
      activeTab !== 'rules' &&
      activeTab !== 'evs_project' &&
      activeTab !== 'license' &&
      activeTab !== 'meeting' &&
      menuConfig.hiddenIds.includes(activeTab as SidebarMenuTabId)
    ) {
      const fallback = navItems[0]?.id ?? 'dashboard';
      if (fallback !== activeTab) {
        setActiveTab(fallback);
      }
    }
  }, [isAdmin, isBlockedStudent, activeTab, menuConfig.hiddenIds, menuConfig.customTabs, navItems, meetingSettings.isPublished]);

  const handleOpenMenuEditor = () => {
    if (!isAdmin) return;
    const normalized = normalizeSidebarMenuConfig(menuConfig);
    setDraftMenuOrder(normalized.order);
    setDraftHiddenIds(normalized.hiddenIds);
    setDraftLabelOverrides(normalized.labelOverrides);
    setDraftCustomTabs(normalized.customTabs);
    setNewCustomTabName('');
    setEditingMenuTabId(null);
    setEditingMenuTabLabel('');
    setMenuFeedback(null);
    setDraggedMenuId(null);
    setDragOverMenuId(null);
    setMenuEditorOpen(true);
  };

  const getDraftTabIcon = (tabId: SidebarMenuTabId): typeof Home => {
    switch (tabId) {
      case 'dashboard':
        return Home;
      case 'subjects':
        return BookOpen;
      case 'meeting':
        return Video;
      case 'examination':
        return ClipboardCheck;
      case 'my_result':
        return Award;
      case 'holidays':
        return Calendar;
      case 'announcements':
        return Bell;
      case 'svv':
        return GraduationCap;
      case 'queries':
        return MessageSquare;
      case 'license':
        return ShieldCheck;
      case 'profile':
        return User;
      default:
        return FileText;
    }
  };

  const getDraftTabLabel = (tabId: SidebarMenuTabId): string => {
    const tempConfig: SidebarMenuConfig = {
      order: draftMenuOrder,
      hiddenIds: draftHiddenIds,
      labelOverrides: draftLabelOverrides,
      customTabs: draftCustomTabs,
    };
    return resolveSidebarTabLabel(tempConfig, tabId);
  };

  const handleAddDraftCustomTab = (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!isAdmin) return;
    const trimmed = newCustomTabName.trim();
    if (!trimmed) {
      setMenuFeedback({ type: 'error', text: 'Please enter a tab name.' });
      return;
    }
    const newId = createCustomMenuTabId(trimmed);
    const nextTab: CustomSidebarTab = {
      id: newId,
      label: trimmed,
      createdAt: new Date().toISOString(),
    };
    setDraftCustomTabs((prev) => [...prev, nextTab]);
    setDraftMenuOrder((prev) => {
      const profileIdx = prev.indexOf('profile');
      if (profileIdx >= 0) {
        const next = [...prev];
        next.splice(profileIdx, 0, newId);
        return next;
      }
      return [...prev, newId];
    });
    setNewCustomTabName('');
    setMenuFeedback({
      type: 'success',
      text: `Tab "${trimmed}" added. Click "Save Menu" to publish.`,
    });
  };

  const handleStartRenameDraftTab = (tabId: SidebarMenuTabId) => {
    setEditingMenuTabId(tabId);
    setEditingMenuTabLabel(getDraftTabLabel(tabId));
    setMenuFeedback(null);
  };

  const handleCommitRenameDraftTab = () => {
    if (!editingMenuTabId) return;
    const trimmed = editingMenuTabLabel.trim();
    if (!trimmed) {
      setMenuFeedback({ type: 'error', text: 'Tab name cannot be empty.' });
      return;
    }
    const targetId = editingMenuTabId;
    setDraftLabelOverrides((prev) => ({ ...prev, [targetId]: trimmed }));
    if (isCustomMenuId(targetId)) {
      setDraftCustomTabs((prev) =>
        prev.map((t) => (t.id === targetId ? { ...t, label: trimmed } : t))
      );
    }
    setEditingMenuTabId(null);
    setEditingMenuTabLabel('');
    setMenuFeedback(null);
  };

  const handleDeleteCustomDraftTab = (tabId: CustomMenuTabId) => {
    setDraftCustomTabs((prev) => prev.filter((t) => t.id !== tabId));
    setDraftMenuOrder((prev) => prev.filter((id) => id !== tabId));
    setDraftHiddenIds((prev) => prev.filter((id) => id !== tabId));
    setDraftLabelOverrides((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
    if (editingMenuTabId === tabId) {
      setEditingMenuTabId(null);
      setEditingMenuTabLabel('');
    }
    setMenuFeedback(null);
  };

  const handleMoveDraftMenu = (id: SidebarMenuTabId, direction: -1 | 1) => {
    setDraftMenuOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleDropDraftMenu = (targetId: SidebarMenuTabId) => {
    if (!draggedMenuId || draggedMenuId === targetId) {
      setDraggedMenuId(null);
      setDragOverMenuId(null);
      return;
    }
    setDraftMenuOrder((prev) => {
      const fromIdx = prev.indexOf(draggedMenuId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedMenuId(null);
    setDragOverMenuId(null);
  };

  const handleToggleDraftMenuHidden = (id: SidebarMenuTabId) => {
    setDraftHiddenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleResetDraftMenu = () => {
    setDraftMenuOrder([
      ...DEFAULT_MENU_ORDER,
      ...draftCustomTabs.map((t) => t.id),
    ]);
    setDraftHiddenIds([]);
    setDraftLabelOverrides({});
    setEditingMenuTabId(null);
    setEditingMenuTabLabel('');
    setMenuFeedback(null);
  };

  const handleSaveMenuOrder = async () => {
    if (!isAdmin) return;
    let nextLabelOverrides = { ...draftLabelOverrides };
    let nextCustomTabs = [...draftCustomTabs];
    if (editingMenuTabId && editingMenuTabLabel.trim()) {
      const trimmed = editingMenuTabLabel.trim();
      const targetId = editingMenuTabId;
      nextLabelOverrides[targetId] = trimmed;
      if (isCustomMenuId(targetId)) {
        nextCustomTabs = nextCustomTabs.map((t) =>
          t.id === targetId ? { ...t, label: trimmed } : t
        );
      }
      setEditingMenuTabId(null);
      setEditingMenuTabLabel('');
    }

    const previousCustomIds = (menuConfig.customTabs || []).map((t) => t.id);
    const remainingCustomSet = new Set(nextCustomTabs.map((t) => t.id));
    const removedCustomIds = previousCustomIds.filter((id) => !remainingCustomSet.has(id));

    setMenuSaving(true);
    setMenuFeedback(null);
    const res = await saveSidebarMenuConfig({
      order: draftMenuOrder,
      hiddenIds: draftHiddenIds,
      labelOverrides: nextLabelOverrides,
      customTabs: nextCustomTabs,
    });
    setMenuSaving(false);
    setMenuConfig(res.config);
    if (removedCustomIds.length > 0) {
      void deleteAllContentForTabs(removedCustomIds);
    }
    if (res.ok) {
      setMenuFeedback({
        type: 'success',
        text: 'Menu changes saved and synced to all students.',
      });
      window.setTimeout(() => {
        setMenuEditorOpen(false);
      }, 400);
    } else {
      setMenuFeedback({
        type: 'error',
        text: res.error || 'Saved locally, but server sync failed.',
      });
    }
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-3.5 xl:p-4 bg-white dark:bg-[#10173D] text-[#0F172A] dark:text-white border-r border-[#E2E8F0] dark:border-[#232D61]">
      {/* Top Logo + Scrollable Nav */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between px-1.5 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-[14px] font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                FYJC
              </div>
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Study Hub
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Exact Menu Items */}
        <nav aria-label="Dashboard Navigation" className="space-y-1 min-h-0 overflow-y-auto pr-0.5 shrink">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isTabLocked =
              !isAdmin &&
              !isApprovedStudent &&
              item.id !== 'dashboard' &&
              item.id !== 'license' &&
              !(item.id === 'profile' && !isProfileCompleted);
            return (
              <EditableButtonControl
                key={item.id}
                buttonId={`nav_${item.id}`}
                section="Sidebar Navigation"
                defaultLabel={item.label}
                wrapperClassName="w-full flex items-center gap-1"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-disabled={isTabLocked}
                    title={
                      isTabLocked
                        ? 'Available after profile completion and Admin approval'
                        : undefined
                    }
                    className={`flex-1 min-w-0 flex items-center justify-between px-3 py-2 xl:py-2 rounded-xl text-[13px] font-semibold transition-all whitespace-nowrap ${
                      isActive
                        ? 'text-white shadow-[0_6px_18px_rgba(124,58,237,0.35)] cursor-pointer'
                        : isTabLocked
                        ? 'text-[#94A3B8] dark:text-slate-500 cursor-not-allowed opacity-70'
                        : 'text-[#0F172A] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-white/10 cursor-pointer'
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
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive
                            ? 'text-white'
                            : isTabLocked
                            ? 'text-[#94A3B8] dark:text-slate-500'
                            : item.id === 'live_announcement'
                            ? 'text-red-500'
                            : 'text-[#475569] dark:text-slate-300'
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    {isTabLocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#94A3B8] dark:text-slate-500 shrink-0" />
                    ) : item.id === 'live_announcement' && publishedTickerLines.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-extrabold tracking-wider uppercase shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        LIVE
                      </span>
                    ) : item.badge !== undefined ? (
                      <span className="w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                )}
              </EditableButtonControl>
            );
          })}
        </nav>

        {/* Unique Golden 3D Founders Signature Button centered cleanly in the gap between My Profile and Logout */}
        {!isBlockedStudent && (
          <div className="flex-1 min-h-[54px] flex items-center justify-center py-2 shrink-0">
            <EditableButtonControl
              buttonId="nav_founders_signature"
              section="Sidebar Navigation"
              defaultLabel="Founder's Signature"
              wrapperClassName="w-full flex items-center gap-1"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => handleSelectNav('founders_signature')}
                  aria-current={activeTab === 'founders_signature' ? 'page' : undefined}
                  className={`flex-1 min-w-0 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[13px] font-bold text-black whitespace-nowrap cursor-pointer transition-all duration-150 border border-[#B8860B] bg-gradient-to-b from-[#FFF176] via-[#FFD54F] to-[#E6A100] shadow-[0_4px_0_0_#9A6B00,0_8px_18px_-2px_rgba(234,179,8,0.45),inset_0_1px_1px_rgba(255,255,255,0.85)] hover:brightness-105 hover:-translate-y-[1px] active:translate-y-[2px] active:shadow-[0_2px_0_0_#9A6B00,0_4px_10px_-2px_rgba(234,179,8,0.4)] ${
                    activeTab === 'founders_signature'
                      ? 'ring-2 ring-[#9A6B00] ring-offset-1 ring-offset-white dark:ring-offset-[#10173D]'
                      : ''
                  }`}
                >
                  <Fingerprint className="w-[17px] h-[17px] text-black shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>
        )}
      </div>

      {/* Admin-Only Manage Menu & Tabs + Bottom Logout */}
      <div className="pt-2 space-y-1.5">
        {isAdmin && (
          <EditableButtonControl
            buttonId="nav_edit_menu"
            section="Sidebar Navigation"
            defaultLabel="Edit Menu & Tabs"
            wrapperClassName="w-full flex items-center gap-1"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenMenuEditor();
                }}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12.5px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] bg-purple-50/90 dark:bg-[#7C3AED]/15 border border-purple-200 dark:border-[#7C3AED]/35 hover:bg-purple-100/80 dark:hover:bg-[#7C3AED]/25 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {menuConfig.hiddenIds.length > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#7C3AED] text-white tabular-nums shrink-0">
                    {menuConfig.hiddenIds.length} hidden
                  </span>
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            )}
          </EditableButtonControl>
        )}

        <EditableButtonControl
          buttonId="nav_logout"
          section="Sidebar Navigation"
          defaultLabel="Logout"
          wrapperClassName="w-full flex items-center gap-1 border-t border-[#E2E8F0] dark:border-[#232D61] pt-1"
        >
          {(label) => (
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-[17px] h-[17px] text-[#475569] dark:text-slate-300 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          )}
        </EditableButtonControl>
      </div>
    </div>
  );

  const bellUnreadCount = isBlockedStudent
    ? 0
    : isAdmin
    ? pendingAnnouncements.length
    : unreadApprovedAnnouncements.length;

  const isStudentFoundersOneScreen =
    !isAdmin && !isBlockedStudent && activeTab === 'founders_signature';

  return (
    <div
      className={`${
        mcqFullTestMode || isStudentFoundersOneScreen
          ? 'h-[100dvh] w-screen overflow-hidden'
          : 'min-h-screen w-full lg:h-screen lg:w-screen lg:overflow-hidden'
      } flex bg-[#F5F7FA] dark:bg-[#090E2B] text-[#0F172A] dark:text-white transition-colors`}
    >
      {/* Desktop Left Sidebar with Smooth Minimize / Expand Toggle (Hidden in Full Test Mode) */}
      {!mcqFullTestMode && (
        <aside
          aria-hidden={sidebarCollapsed}
          className={`hidden lg:block h-full shrink-0 relative transition-all duration-300 ease-in-out ${
            sidebarCollapsed
              ? 'w-0 overflow-hidden pointer-events-none'
              : 'w-[225px] xl:w-[244px]'
          }`}
        >
          <div
            className={`w-[225px] xl:w-[244px] h-full relative transition-transform duration-300 ease-in-out ${
              sidebarCollapsed ? '-translate-x-full' : 'translate-x-0'
            }`}
          >
            {sidebarContent}
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                aria-label="Minimize sidebar"
                title="Minimize sidebar"
                className="hidden lg:flex items-center justify-center w-6 h-11 rounded-r-xl bg-white dark:bg-[#10173D] border border-l-0 border-[#E2E8F0] dark:border-[#232D61] text-[#475569] dark:text-slate-200 hover:text-[#7C3AED] shadow-md absolute -right-6 top-1/2 -translate-y-1/2 z-30 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Desktop Floating Expand Arrow on Left Edge */}
      {!mcqFullTestMode && sidebarCollapsed && (
        <button
          type="button"
          onClick={() => setSidebarCollapsed(false)}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="hidden lg:flex fixed left-0 top-1/2 -translate-y-1/2 z-40 items-center justify-center w-7 h-12 rounded-r-xl bg-white dark:bg-[#10173D] border border-l-0 border-[#E2E8F0] dark:border-[#232D61] text-[#7C3AED] dark:text-[#C4B5FD] shadow-lg hover:w-8 transition-all cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Mobile / Tablet Collapsible Drawer Sidebar with Slide Animation */}
      {!mcqFullTestMode && (
        <div
          aria-hidden={!mobileMenuOpen}
          className={`fixed inset-0 z-50 lg:hidden flex transition-opacity duration-300 ease-in-out ${
            mobileMenuOpen
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            className={`relative z-10 w-[250px] max-w-[80vw] h-full transition-transform duration-300 ease-in-out ${
              mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {sidebarContent}
            {mobileMenuOpen && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Minimize sidebar"
                title="Minimize sidebar"
                className="flex lg:hidden items-center justify-center w-6 h-11 rounded-r-xl bg-white dark:bg-[#10173D] border border-l-0 border-[#E2E8F0] dark:border-[#232D61] text-[#475569] dark:text-slate-200 hover:text-[#7C3AED] shadow-md absolute -right-6 top-1/2 -translate-y-1/2 z-20 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </aside>
        </div>
      )}

      {/* Mobile / Tablet Floating Expand Arrow on Left Edge */}
      {!mcqFullTestMode && !mobileMenuOpen && (
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="flex lg:hidden fixed left-0 top-1/2 -translate-y-1/2 z-40 items-center justify-center w-6 h-11 rounded-r-xl bg-white dark:bg-[#10173D] border border-l-0 border-[#E2E8F0] dark:border-[#232D61] text-[#7C3AED] dark:text-[#C4B5FD] shadow-lg hover:w-7 transition-all cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Main Workspace */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          mcqFullTestMode
            ? 'h-full px-2 py-2 sm:px-3 sm:py-2.5 lg:px-4 lg:py-3 overflow-hidden'
            : isStudentFoundersOneScreen
            ? 'h-full min-h-0 px-3 pt-1.5 pb-2.5 lg:px-4 lg:pt-1.5 lg:pb-3 xl:px-5 xl:pt-2 xl:pb-3 gap-1.5 xl:gap-2 overflow-hidden'
            : 'lg:h-full px-3 pt-1.5 pb-2.5 lg:px-4 lg:pt-1.5 lg:pb-3 xl:px-5 xl:pt-2 xl:pb-3 gap-1.5 xl:gap-2'
        }`}
      >
        {/* Top Bar (Hidden during Full Test Mode) */}
        {!mcqFullTestMode && (
          <header className="h-[30px] xl:h-[34px] shrink-0 flex items-center justify-between gap-2.5">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden p-1.5 rounded-lg bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#232D61] text-[#0F172A] dark:text-white"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Bell Icon (Hidden for Blocked Student; Golden + Shake Animation on Unread) */}
            {!isBlockedStudent && (
              <button
                type="button"
                onClick={() => handleSelectNav('announcements')}
                aria-label="Announcements"
                className="relative p-1.5 rounded-full bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#253066] text-[#D97706] dark:text-[#FBBF24] hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Bell
                  className={`w-[14px] h-[14px] text-[#D97706] fill-[#FBBF24]/30 dark:text-[#FBBF24] dark:fill-[#FBBF24]/25 ${
                    bellUnreadCount > 0 ? 'animate-bell-shake' : ''
                  }`}
                />
                {bellUnreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#EF4444] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {bellUnreadCount}
                  </span>
                )}
              </button>
            )}

            {/* Profile Cluster */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 cursor-pointer rounded-full py-0.5 px-1 hover:bg-white/80 dark:hover:bg-white/5 transition-colors"
              >
                <div className="w-6 h-6 xl:w-7 xl:h-7 rounded-full bg-[#2563EB] text-white font-bold text-[11px] xl:text-[12px] flex items-center justify-center shrink-0">
                  {avatarInitial}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-[11.5px] xl:text-[12px] font-bold text-[#0F172A] dark:text-white whitespace-nowrap">
                    {displayName}
                  </div>
                  {topBarSubtitle && (
                    <div className="text-[10px] font-medium text-[#64748B] dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {topBarSubtitle}
                    </div>
                  )}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-300 hidden sm:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#253066] shadow-lg py-1 z-30">
                  {!isAdmin && (isBlockedStudent || isApprovedStudent || !isProfileCompleted) && (
                    <EditableButtonControl
                      buttonId="topbar_my_profile"
                      section="Top Bar"
                      defaultLabel="My Profile"
                      wrapperClassName="w-full flex items-center gap-1 pr-1.5"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            handleSelectNav('profile');
                          }}
                          className="flex-1 min-w-0 text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                  {!isBlockedStudent && (isAdmin || isApprovedStudent) && (
                    <EditableButtonControl
                      buttonId="topbar_rules"
                      section="Top Bar"
                      defaultLabel="Rules & Regulations"
                      wrapperClassName="w-full flex items-center gap-1 pr-1.5"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            handleSelectNav('rules');
                          }}
                          className="flex-1 min-w-0 text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                  )}
                  <EditableButtonControl
                    buttonId="topbar_logout"
                    section="Top Bar"
                    defaultLabel="Logout"
                    wrapperClassName="w-full flex items-center gap-1 pr-1.5"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="flex-1 min-w-0 text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#EF4444] hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                      >
                        {label}
                      </button>
                    )}
                  </EditableButtonControl>
                </div>
              )}
            </div>

          </div>
        </header>
        )}

        {/* Main Workspace Content (Full Width) */}
        <div className="flex-1 min-h-0 flex flex-col gap-2 xl:gap-2.5">
            {isBlockedStudent && activeTab !== 'license' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                    My Profile
                  </h2>
                  {student && isProfileSaved && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Profile Saved &amp; Locked</span>
                    </span>
                  )}
                </div>

                <div
                  role="alert"
                  className="rounded-xl bg-red-600 text-white border border-red-700 px-4 py-3 text-[13.5px] font-bold flex items-center gap-2.5 shadow-md shrink-0"
                >
                  <ShieldBan className="w-5 h-5 shrink-0" />
                  <span>Your Account is Blocked. Please contact Admin.</span>
                </div>

                {student && (
                  <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                        Student Name
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-white">
                        {[student.first_name, student.surname].filter(Boolean).join(' ') ||
                          student.full_name ||
                          '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                        Email
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-white">
                        {student.email}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                        Division
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-white">
                        {student.division || student.class_name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                        Roll Number
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-white tabular-nums">
                        {student.roll_no || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                        Mobile Number
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-white tabular-nums">
                        {student.phone || '—'}
                      </span>
                    </div>
                    {student.subject_stream && (
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 block">
                          Subject
                        </span>
                        <span className="font-semibold text-[#0F172A] dark:text-white">
                          {student.subject_stream}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : isAdmin && activeTab === 'dashboard' ? (
              <>
                <div
                  className="relative rounded-2xl overflow-hidden shrink-0 px-4 py-2.5 lg:px-5 lg:py-2.5 xl:py-3 flex flex-wrap items-center justify-between gap-3 text-white shadow-sm"
                  style={{
                    background:
                      'linear-gradient(90deg, #1E1B4B 0%, #3730A3 48%, #6D28D9 100%)',
                  }}
                >
                  <div className="relative z-10 flex-1 min-w-[220px] pr-2">
                    <h1 className="text-[19px] sm:text-[21px] lg:text-[21px] xl:text-[24px] font-extrabold tracking-tight leading-tight text-white">
                      Hello, <span className="text-[#C4B5FD]">{firstName}!</span>
                    </h1>
                    <p className="mt-0.5 text-[11.5px] xl:text-[13px] font-medium text-indigo-100 leading-snug">
                      Super Admin Portal — Manage all registered students live.
                    </p>
                  </div>

                  {/* Admin Global Theme Setting (Controls Day / Night Mode for all Students live) */}
                  <div
                    aria-label="Theme Setting"
                    className="relative z-10 flex flex-col items-end gap-1 shrink-0"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-2.5 py-1.5 backdrop-blur-sm">
                      <span className="text-[11px] font-bold text-indigo-100 mr-1 whitespace-nowrap">
                        Theme Setting:
                      </span>
                      <EditableButtonControl
                        buttonId="admin_theme_night"
                        section="Admin Dashboard"
                        defaultLabel="Night Mode"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftGlobalTheme('dark');
                              setThemeFeedback(null);
                            }}
                            aria-pressed={draftGlobalTheme === 'dark'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors cursor-pointer ${
                              draftGlobalTheme === 'dark'
                                ? 'bg-[#0F172A] text-white shadow-sm ring-1 ring-[#C4B5FD]/60'
                                : 'text-indigo-100 hover:bg-white/10'
                            }`}
                          >
                            <Moon className="w-3.5 h-3.5 text-[#FBBF24]" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                      <EditableButtonControl
                        buttonId="admin_theme_day"
                        section="Admin Dashboard"
                        defaultLabel="Day Mode"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftGlobalTheme('light');
                              setThemeFeedback(null);
                            }}
                            aria-pressed={draftGlobalTheme === 'light'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors cursor-pointer ${
                              draftGlobalTheme === 'light'
                                ? 'bg-white text-[#0F172A] shadow-sm'
                                : 'text-indigo-100 hover:bg-white/10'
                            }`}
                          >
                            <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                      <EditableButtonControl
                        buttonId="admin_theme_save"
                        section="Admin Dashboard"
                        defaultLabel="Save"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => void handleSaveGlobalTheme()}
                            disabled={themeSaving}
                            className="ml-0.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11.5px] font-extrabold text-white bg-[#10B981] hover:bg-[#059669] shadow-sm cursor-pointer disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{themeSaving ? 'Saving...' : label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                    {themeFeedback && (
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                          themeFeedback.type === 'success'
                            ? 'bg-emerald-500/25 text-emerald-100'
                            : 'bg-red-500/30 text-red-100'
                        }`}
                      >
                        {themeFeedback.text}
                      </span>
                    )}
                  </div>
                </div>

                <section
                  aria-label="Manage Students"
                  className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 flex flex-col gap-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 xl:w-5 xl:h-5 text-[#7C3AED] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Manage Students ({filteredStudents.length})
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Search name, email, mobile, status..."
                          aria-label="Search students"
                          className="h-8 pl-8 pr-3 rounded-full bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] text-[#0F172A] dark:text-white w-52 sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                        />
                      </div>

                      <EditableButtonControl
                        buttonId="admin_students_profile_instruction"
                        section="Manage Students"
                        defaultLabel="Profile Instruction"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => setProfileInstructionModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#EA580C]/60 cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 text-[#EA580C]" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>

                      <EditableButtonControl
                        buttonId={auditLogsOpen ? 'admin_students_hide_audit_log' : 'admin_students_audit_log'}
                        section="Manage Students"
                        defaultLabel={auditLogsOpen ? 'Hide Audit Log' : 'Audit Log'}
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => {
                              const next = !auditLogsOpen;
                              setAuditLogsOpen(next);
                              if (next) void loadAuditLogs();
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/60 cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>

                      <button
                        type="button"
                        onClick={() => setRestrictionPanelOpen((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border cursor-pointer transition-colors ${
                          restrictionPanelOpen
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-amber-500/60'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          Login Restriction (
                          {
                            Object.values(loginRestrictionsMap).filter((x) => x.isRestricted)
                              .length
                          }
                          )
                        </span>
                      </button>

                      <EditableButtonControl
                        buttonId="admin_students_download_excel"
                        section="Manage Students"
                        defaultLabel="Download Excel"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => void handleExportStudentsExcel()}
                            disabled={filteredStudents.length === 0 || exportingStudentsExcel}
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
                            style={{
                              background:
                                'linear-gradient(90deg, #059669 0%, #10B981 100%)',
                            }}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {exportingStudentsExcel ? 'Preparing Excel...' : label}
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  </div>

                  {studentsError && !studentsError.toLowerCase().includes('permission denied') && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
                      {studentsError}
                    </div>
                  )}

                  {studentsFeedback && (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                      {studentsFeedback}
                    </div>
                  )}

                  {restrictionPanelOpen && (
                    <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 space-y-2.5 max-h-60 overflow-y-auto shrink-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-[#0F172A] dark:text-white">
                          Silent Login Restriction List (Status stays Approved / Active)
                        </span>
                        {loginRestrictionSchemaMissing && (
                          <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                            Run migration 063 in Supabase SQL Editor for cross-device sync.
                          </span>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => void handleAddStudentToRestrictionList(e)}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={newRestrictionName}
                          onChange={(e) => setNewRestrictionName(e.target.value)}
                          placeholder="Student Name"
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white w-44"
                        />
                        <input
                          type="email"
                          required
                          value={newRestrictionEmail}
                          onChange={(e) => setNewRestrictionEmail(e.target.value)}
                          placeholder="Student Email ID *"
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white w-60"
                        />
                        <button
                          type="submit"
                          disabled={restrictionSaving}
                          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {restrictionSaving ? 'Adding...' : 'Add & Turn ON'}
                        </button>
                      </form>

                      {Object.values(loginRestrictionsMap).length === 0 ? (
                        <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                          No students in login restriction list.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {Object.values(loginRestrictionsMap)
                            .sort((a, b) => Number(b.isRestricted) - Number(a.isRestricted))
                            .map((entry) => {
                              const busy = togglingRestrictionEmail === entry.email;
                              return (
                                <div
                                  key={entry.email}
                                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px]"
                                >
                                  <div className="min-w-0">
                                    <span className="font-bold text-[#0F172A] dark:text-white">
                                      {entry.studentName || entry.email}
                                    </span>
                                    <span className="text-[#64748B] dark:text-slate-300 ml-2 break-all">
                                      {entry.email}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleToggleStudentLoginRestriction(
                                          entry.email,
                                          entry.studentName || entry.email,
                                          !entry.isRestricted
                                        )
                                      }
                                      className={`h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                                        entry.isRestricted
                                          ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      }`}
                                    >
                                      {busy
                                        ? 'Saving...'
                                        : entry.isRestricted
                                        ? 'ON (Turn OFF)'
                                        : 'OFF (Turn ON)'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleRemoveFromRestrictionList(entry.email)
                                      }
                                      className="h-7 px-2 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}

                  {auditLogsOpen && (
                    <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 space-y-2 max-h-44 overflow-y-auto shrink-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#0F172A] dark:text-white">
                          Recent Admin Activity Log
                        </span>
                        <EditableButtonControl
                          buttonId="admin_audit_log_refresh"
                          section="Manage Students"
                          defaultLabel="Refresh"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => void loadAuditLogs()}
                              className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                            >
                              {label}
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                      {auditLogsLoading ? (
                        <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                          Loading audit logs...
                        </div>
                      ) : auditLogs.length === 0 ? (
                        <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                          No admin actions recorded yet.
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {auditLogs.slice(0, 25).map((log) => (
                            <div
                              key={log.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px]"
                            >
                              <div className="min-w-0">
                                <span className="font-bold uppercase text-[#7C3AED] mr-1.5">
                                  [{log.action}]
                                </span>
                                <span className="font-semibold text-[#0F172A] dark:text-white">
                                  {log.targetStudentName}
                                </span>
                                <span className="text-[#64748B] dark:text-slate-300 ml-1.5">
                                  — {log.details}
                                </span>
                              </div>
                              <span className="text-[#64748B] dark:text-slate-400 tabular-nums shrink-0">
                                {log.adminEmail} •{' '}
                                {new Date(log.createdAt).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-[#E2E8F0] dark:border-[#253066]">
                    {studentsLoading ? (
                      <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading students...
                      </div>
                    ) : filteredStudents.length === 0 ? (
                      <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        No students found
                      </div>
                    ) : (
                      <table className="w-full min-w-[780px] text-left border-collapse">
                        <thead className="sticky top-0 z-10 bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#253066]">
                          <tr className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-300">
                            <th className="py-2.5 px-3">Student Name</th>
                            <th className="py-2.5 px-3">Email / Mobile</th>
                            <th className="py-2.5 px-3">Registered Date &amp; Time</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">License Status</th>
                            <th className="py-2.5 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
                          {filteredStudents.map((item) => {
                            const rowKey = String(item.id ?? item.email);
                            const isRemoving = deletingKey === rowKey;
                            const isEditingStudent = editingStudentId === rowKey;
                            const isUnlocking = unlockingStudentId === rowKey;
                            const isApproving = approvingStudentId === rowKey;
                            const isRejecting = rejectingStudentId === rowKey;
                            const isBlocking = blockingStudentId === rowKey;
                            const isUpdatingLicense = updatingLicenseStudentId === rowKey;
                            const lic = item.id ? adminLicensesMap[String(item.id)] : undefined;
                            const isBlocked = isStudentBlockedInStore(
                              blockedStudentsStore,
                              item.id,
                              item.email,
                              item.is_blocked,
                              item.license_status
                            );
                            const approvalState = (item.approval_status || 'pending').toLowerCase();
                            const resolvedLicenseStatus: 'awaiting' | 'activated' | 'deactivated' =
                              isBlocked ||
                              item.license_status === 'deactivated' ||
                              lic?.status === 'DEACTIVATED' ||
                              lic?.status === 'REJECTED'
                                ? 'deactivated'
                                : item.license_status === 'awaiting'
                                ? 'awaiting'
                                : item.license_status === 'activated'
                                ? 'activated'
                                : lic?.status === 'AWAITING'
                                ? 'awaiting'
                                : lic?.status === 'ACTIVATED' ||
                                  approvalState === 'approved'
                                ? 'activated'
                                : 'awaiting';
                            const resolvedLicenseKey =
                              resolvedLicenseStatus === 'activated'
                                ? lic?.licenseKey || item.license_key || ''
                                : '';
                            const resolvedValidTill =
                              resolvedLicenseStatus === 'activated'
                                ? formatLicenseValidityDisplay(
                                    lic?.validTill || item.license_validity
                                  ) || DEFAULT_LICENSE_VALID_TILL
                                : '';
                            const isRowProfileCompleted = Boolean(
                              item.profile_completed ||
                                item.is_profile_saved ||
                                item.profile_locked ||
                                ((item.first_name || '').trim() &&
                                  (item.surname || '').trim() &&
                                  (item.division || item.class_name || '').trim() &&
                                  (item.roll_no || '').trim() &&
                                  (item.phone || '').trim())
                            );
                            const studentDisplayFullName =
                              [item.first_name, item.surname].filter(Boolean).join(' ') ||
                              item.full_name ||
                              'New Registration';
                            const regDate = item.created_at
                              ? new Date(item.created_at).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })
                              : '—';

                            return (
                              <Fragment key={rowKey}>
                                <tr
                                  className="hover:bg-[#F8FAFC] dark:hover:bg-[#161F4D]/60 transition-colors"
                                >
                                  <td className="py-2.5 px-3 align-middle">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                                        {studentDisplayFullName}
                                      </span>
                                      {isRowProfileCompleted && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                          Profile Completed
                                        </span>
                                      )}
                                      {isAdmin &&
                                        (() => {
                                          const rowEmailNorm = (item.email || '')
                                            .trim()
                                            .toLowerCase();
                                          const restrictedNow = isEmailRestrictedInMap(
                                            loginRestrictionsMap,
                                            rowEmailNorm,
                                            item.login_restricted
                                          );
                                          const togglingNow =
                                            togglingRestrictionEmail === rowEmailNorm;
                                          return (
                                            <button
                                              type="button"
                                              disabled={togglingNow || !rowEmailNorm}
                                              onClick={() =>
                                                void handleToggleStudentLoginRestriction(
                                                  rowEmailNorm,
                                                  studentDisplayFullName,
                                                  !restrictedNow
                                                )
                                              }
                                              title="Toggle silent login restriction (keeps student status Approved / Active)"
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors ${
                                                restrictedNow
                                                  ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/70'
                                                  : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                                              }`}
                                            >
                                              <Lock className="w-2.5 h-2.5 shrink-0" />
                                              <span>
                                                {togglingNow
                                                  ? 'Saving...'
                                                  : `Login Restriction: ${restrictedNow ? 'ON' : 'OFF'}`}
                                              </span>
                                            </button>
                                          );
                                        })()}
                                    </div>
                                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                                      {[
                                        item.division || item.class_name
                                          ? `Div ${item.division || item.class_name}`
                                          : null,
                                        item.roll_no ? `Roll ${item.roll_no}` : null,
                                        item.subject_stream || null,
                                      ]
                                        .filter(Boolean)
                                        .join(' • ') || 'Registered • Profile pending'}
                                    </div>
                                  </td>

                                  <td className="py-2.5 px-3 align-middle">
                                    <div className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-200 break-all">
                                      {item.email}
                                    </div>
                                    <div className="text-[11.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
                                      {item.phone || 'Mobile not added'}
                                    </div>
                                  </td>

                                  <td className="py-2.5 px-3 align-middle text-[12px] font-medium text-[#475569] dark:text-slate-300 tabular-nums whitespace-nowrap">
                                    {regDate}
                                  </td>

                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    {isBlocked ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11px] font-extrabold text-red-700 dark:text-red-300">
                                        Blocked
                                      </span>
                                    ) : approvalState === 'rejected' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11px] font-extrabold text-red-700 dark:text-red-300">
                                        Rejected
                                      </span>
                                    ) : approvalState === 'approved' &&
                                      resolvedLicenseStatus === 'activated' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                        Approved / Active
                                      </span>
                                    ) : resolvedLicenseStatus === 'deactivated' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11px] font-extrabold text-red-700 dark:text-red-300">
                                        Deactivated
                                      </span>
                                    ) : isRowProfileCompleted ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                                        License Awaiting
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                                        Pending Profile
                                      </span>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    <div className="space-y-1">
                                      <select
                                        aria-label={`License Status for ${studentDisplayFullName}`}
                                        disabled={!item.id || isUpdatingLicense}
                                        value={resolvedLicenseStatus}
                                        onChange={(e) =>
                                          void handleChangeStudentLicenseStatus(
                                            item,
                                            e.target.value as
                                              | 'awaiting'
                                              | 'activated'
                                              | 'deactivated'
                                          )
                                        }
                                        className={`h-7 px-2 rounded-md border text-[11px] font-extrabold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7C3AED] disabled:opacity-50 ${
                                          resolvedLicenseStatus === 'activated'
                                            ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                            : resolvedLicenseStatus === 'deactivated'
                                            ? 'bg-red-100 dark:bg-red-950/60 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                                            : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                                        }`}
                                      >
                                        <option value="awaiting">Awaiting</option>
                                        <option value="activated">Activated</option>
                                        <option value="deactivated">Deactivated</option>
                                      </select>

                                      {resolvedLicenseStatus === 'activated' && (
                                        <>
                                          {resolvedLicenseKey && (
                                            <div className="font-mono text-[10.5px] font-semibold text-[#0F172A] dark:text-slate-200 tracking-wide">
                                              {resolvedLicenseKey}
                                            </div>
                                          )}
                                          <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
                                            Valid till {resolvedValidTill}
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </td>

                                  <td className="py-2.5 px-3 align-middle">
                                    {isAdmin && (
                                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                                        {approvalState !== 'approved' && !isBlocked && (
                                          <EditableButtonControl
                                            buttonId="admin_student_approve"
                                            section="Manage Students"
                                            defaultLabel="Approve"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={isApproving}
                                                onClick={() => void handleApproveStudent(item)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                              >
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                <span>{isApproving ? 'Approving...' : label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        )}

                                        {approvalState !== 'rejected' && !isBlocked && (
                                          <EditableButtonControl
                                            buttonId="admin_student_reject"
                                            section="Manage Students"
                                            defaultLabel="Reject"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={isRejecting}
                                                onClick={() => void handleRejectStudent(item)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                              >
                                                <XCircle className="w-3.5 h-3.5" />
                                                <span>{isRejecting ? 'Rejecting...' : label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        )}

                                        <EditableButtonControl
                                          buttonId={isEditingStudent ? 'admin_student_close' : 'admin_student_edit'}
                                          section="Manage Students"
                                          defaultLabel={isEditingStudent ? 'Close' : 'Edit'}
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (isEditingStudent) {
                                                  setEditingStudentId(null);
                                                } else {
                                                  const parts = (item.full_name || '').trim().split(/\s+/);
                                                  setEditingStudentId(rowKey);
                                                  setAdminEditFirstName(item.first_name || parts[0] || '');
                                                  setAdminEditSurname(
                                                    item.surname || parts.slice(1).join(' ') || ''
                                                  );
                                                  setAdminEditClass(
                                                    getNormalizedDivision(item.division || item.class_name) || 'A'
                                                  );
                                                  setAdminEditBatch(getNormalizedBatch(item.batch) || '');
                                                  setAdminEditRollNo(item.roll_no || '');
                                                  setAdminEditPhone(item.phone || '');
                                                  setAdminEditSubjectStream(item.subject_stream || '');
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                                            >
                                              <Pencil className="w-3 h-3 text-[#7C3AED]" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>

                                        {isBlocked ? (
                                          <EditableButtonControl
                                            buttonId="admin_student_unblock"
                                            section="Manage Students"
                                            defaultLabel="Unblock"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={isBlocking}
                                                onClick={() =>
                                                  setConfirmBlockAction({ student: item, mode: 'unblock' })
                                                }
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                              >
                                                <ShieldCheck className="w-3.5 h-3.5" />
                                                <span>{label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        ) : (
                                          <EditableButtonControl
                                            buttonId="admin_student_block"
                                            section="Manage Students"
                                            defaultLabel="Block"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={isBlocking}
                                                onClick={() =>
                                                  setConfirmBlockAction({ student: item, mode: 'block' })
                                                }
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                              >
                                                <ShieldBan className="w-3.5 h-3.5" />
                                                <span>{label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        )}

                                        {item.profile_locked && (
                                          <button
                                            type="button"
                                            disabled={isUnlocking}
                                            onClick={() => void handleUnlockStudent(item)}
                                            title="Unlock Profile"
                                            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#2563EB] dark:text-[#60A5FA] cursor-pointer disabled:opacity-45"
                                          >
                                            <Unlock className="w-3.5 h-3.5" />
                                          </button>
                                        )}

                                        {isSuperAdmin && (
                                          <button
                                            type="button"
                                            disabled={isRemoving}
                                            onClick={() => setConfirmDeleteStudent(item)}
                                            title="Delete Student"
                                            className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#DC2626] cursor-pointer disabled:opacity-45"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>

                                {isAdmin && isEditingStudent && (
                                  <tr key={`${rowKey}-edit`} className="bg-[#F5F7FA] dark:bg-[#161F4D]">
                                    <td colSpan={6} className="p-3">
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <input
                                          type="text"
                                          value={adminEditFirstName}
                                          onChange={(e) => setAdminEditFirstName(e.target.value)}
                                          placeholder="Student Name"
                                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        />
                                        <input
                                          type="text"
                                          value={adminEditSurname}
                                          onChange={(e) => setAdminEditSurname(e.target.value)}
                                          placeholder="Student Surname"
                                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        />
                                        <input
                                          type="tel"
                                          value={adminEditPhone}
                                          onChange={(e) => setAdminEditPhone(e.target.value)}
                                          placeholder="Mobile Number"
                                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        />
                                        <input
                                          type="text"
                                          value={adminEditSubjectStream}
                                          onChange={(e) => setAdminEditSubjectStream(e.target.value)}
                                          placeholder="Subject (e.g. Commerce / IT / Maths)"
                                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        />
                                        <select
                                          value={adminEditClass}
                                          onChange={(e) => setAdminEditClass(e.target.value)}
                                          aria-label="Division"
                                          className="sm:col-span-1 h-8 px-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        >
                                          <option value="">Div</option>
                                          {PROFILE_DIVISIONS.map((div) => (
                                            <option key={div} value={div}>
                                              {div}
                                            </option>
                                          ))}
                                        </select>
                                        <select
                                          value={adminEditBatch}
                                          onChange={(e) => setAdminEditBatch(e.target.value)}
                                          aria-label="Batch"
                                          className="sm:col-span-1 h-8 px-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        >
                                          <option value="">Batch</option>
                                          {PROFILE_BATCHES.map((batchOption) => (
                                            <option key={batchOption} value={batchOption}>
                                              {batchOption}
                                            </option>
                                          ))}
                                        </select>
                                        <input
                                          type="text"
                                          value={adminEditRollNo}
                                          onChange={(e) => setAdminEditRollNo(e.target.value)}
                                          placeholder="Roll No"
                                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                        />
                                        <div className="sm:col-span-12 flex justify-end gap-2">
                                          <EditableButtonControl
                                            buttonId="admin_student_edit_cancel"
                                            section="Manage Students"
                                            defaultLabel="Cancel"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                onClick={() => setEditingStudentId(null)}
                                                className="h-8 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer"
                                              >
                                                {label}
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                          <EditableButtonControl
                                            buttonId="admin_student_edit_save"
                                            section="Manage Students"
                                            defaultLabel="Save Changes"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={adminStudentSaving}
                                                onClick={() => handleSaveAdminStudentEdit(item)}
                                                className="h-8 px-4 rounded-lg text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                                                style={{
                                                  background:
                                                    'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                                                }}
                                              >
                                                {adminStudentSaving ? 'Saving...' : label}
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </>
            ) : activeTab === 'dashboard' && !isAdmin && !isApprovedStudent ? (
              <>
                <section
                  aria-label="Account Verification Status"
                  className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-6 xl:p-8 flex items-center justify-center shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                >
                  <div className="max-w-lg w-full text-center space-y-5">
                    {!isProfileCompleted ? (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectNav('profile')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectNav('profile');
                          }
                        }}
                        className="cursor-pointer rounded-2xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-4 hover:brightness-[0.99] transition-all"
                      >
                        <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                          Please Complete Your Profile
                        </h2>
                        <div>
                          <EditableButtonControl
                            buttonId="student_complete_profile"
                            section="Dashboard"
                            defaultLabel="Complete Profile"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectNav('profile');
                                }}
                                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-[13.5px] font-bold text-white shadow-[0_8px_20px_rgba(124,58,237,0.35)] hover:brightness-105 cursor-pointer"
                                style={{
                                  background:
                                    'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                }}
                              >
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                        </div>
                      </div>
                    ) : isRejectedStudent ? (
                      <>
                        <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400">
                          <XCircle className="w-7 h-7" />
                        </div>
                        <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#B91C1C] dark:text-red-300 leading-snug">
                          Profile Approval Rejected
                        </h2>
                        <p className="text-[13.5px] font-medium text-[#475569] dark:text-slate-300 leading-relaxed">
                          Your profile request has been rejected by the Admin. Please contact your Admin for assistance.
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                          Profile Completed Successfully
                        </h2>
                        <p className="text-[13.5px] font-medium text-[#475569] dark:text-slate-300 leading-relaxed">
                          Your access will be activated once your profile is approved by Nayan Savla.
                        </p>
                      </>
                    )}
                    {/* Student License Status Badge (Never shows Key/Date while Awaiting) */}
                    <div className="pt-2 flex items-center justify-center">
                      <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12.5px]">
                        <span className="font-semibold text-[#64748B] dark:text-slate-300">
                          License Status:
                        </span>
                        <span
                          className={`font-extrabold ${
                            effectiveStudentLicense.status === 'DEACTIVATED' ||
                            effectiveStudentLicense.status === 'REJECTED'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {effectiveStudentLicense.status === 'DEACTIVATED'
                            ? 'Deactivated'
                            : effectiveStudentLicense.status === 'REJECTED'
                            ? 'Rejected'
                            : 'Awaiting'}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              </>
            ) : activeTab === 'dashboard' ? (
              <div className="flex-1 min-h-0 flex flex-col overflow-y-auto pr-0.5">
                {/* 1. TOP BANNER (Compact) */}
                <div
                  className="relative rounded-2xl overflow-hidden shrink-0 px-4 py-2 lg:px-5 lg:py-2 xl:py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-3 text-white shadow-sm"
                  style={{
                    background:
                      'linear-gradient(90deg, #1E1B4B 0%, #3730A3 48%, #6D28D9 100%)',
                  }}
                >
                  <div className="relative z-10 min-w-0 pr-2 shrink-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <h1 className="text-[17px] sm:text-[18px] lg:text-[19px] xl:text-[21px] font-extrabold tracking-tight leading-tight text-white">
                        Hello,{' '}
                        <span className="text-[#C4B5FD]">{firstName}!</span>{' '}
                        <span aria-hidden="true">&#x1F44B;</span>
                      </h1>
                      {!isAdmin && (
                        <StudentDashboardAudioButton config={audioClipConfig} />
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="text-[11px] xl:text-[12px] font-medium text-indigo-100 leading-snug">
                        Welcome back to your study hub.
                      </p>
                      <EditableButtonControl
                        buttonId="dashboard_explore_subjects"
                        section="Dashboard"
                        defaultLabel="Explore Subjects"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('subjects')}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] xl:text-[11.5px] font-bold text-white shadow-[0_6px_16px_rgba(124,58,237,0.45)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                            style={{
                              background:
                                'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                            }}
                          >
                            <span>{label}</span>
                            <ArrowRight className="w-3 h-3 shrink-0" />
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  </div>

                  {/* Center of Blue Banner: License Status Pill ONLY (no License Key or Valid Till) */}
                  {!isAdmin && student && (
                    <div
                      aria-label="Student License Status"
                      className="relative z-10 w-full md:w-auto md:flex-1 flex items-center justify-center select-none"
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/95 dark:bg-[#11183C]/95 border border-white/30 dark:border-[#2A356B] shadow-sm whitespace-nowrap">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                        <span className="text-[11.5px] font-bold text-[#64748B] dark:text-slate-300">
                          License Status:
                        </span>
                        {effectiveStudentLicense.status === 'ACTIVATED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                            <Check className="w-3 h-3 stroke-[2.75]" />
                            <span>Activated</span>
                          </span>
                        ) : effectiveStudentLicense.status === 'DEACTIVATED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11px] font-extrabold text-red-700 dark:text-red-300">
                            Deactivated
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                            Awaiting
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Right Side of Banner: Graduation Cap on Books + College Building */}
                  <div className="hidden sm:block relative h-[48px] lg:h-[52px] xl:h-[58px] w-[140px] md:w-[160px] lg:w-[175px] xl:w-[210px] shrink-0 rounded-xl overflow-hidden">
                    {!bannerImgError ? (
                      <img
                        src={BANNER_IMAGE}
                        alt="Graduation cap on books and college building"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setBannerImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-indigo-900/60">
                        <GraduationCap className="w-8 h-8 text-white/80" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#3730A3] to-transparent"
                    />
                  </div>
                </div>

                {/* 2. SCROLLING ANNOUNCEMENT BAR / RESERVED VERTICAL SPACER */}
                {!isAdmin && publishedTickerLines.length > 0 ? (
                  <div className="shrink-0 h-6 sm:h-10 lg:h-14 flex items-center w-full max-w-5xl mx-auto px-1">
                    <LiveTickerBar lines={publishedTickerLines} />
                  </div>
                ) : (
                  <div aria-hidden="true" className="shrink-0 h-6 sm:h-10 lg:h-14" />
                )}

                {/* 3. YOUR SUBJECTS SECTION - Centered on Desktop & Mobile */}
                <section
                  aria-label="Your Subjects"
                  className="w-full max-w-5xl mx-auto shrink-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 xl:w-5 xl:h-5 text-[#7C3AED] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Your Subjects
                      </h2>
                    </div>
                    <EditableButtonControl
                      buttonId="dashboard_subjects_view_all"
                      section="Dashboard"
                      defaultLabel="View All"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => handleSelectNav('subjects')}
                          className="inline-flex items-center gap-1 text-[12px] xl:text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>{label}</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )}
                    </EditableButtonControl>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 xl:gap-6 py-2 sm:py-3">
                    {filteredSubjects.map((subject) => {
                      const isYellow = subject.id === 'physical-education';
                      const isLongName = subject.name.length >= 19;
                      return (
                        <EditableButtonControl
                          key={subject.id}
                          buttonId={`dashboard_subject_${subject.id}`}
                          section="Dashboard"
                          defaultLabel={subject.name}
                          wrapperClassName="relative block"
                          pencilClassName="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-md border border-slate-300/90 bg-white/95 text-slate-700 hover:text-indigo-700 hover:bg-white shadow-sm transition cursor-pointer"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => handleOpenSubject(subject.id)}
                              className={`group relative h-[76px] sm:h-[80px] xl:h-[84px] w-full rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left shadow-sm hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer overflow-hidden ${
                                isYellow ? 'text-[#0F172A]' : 'text-white'
                              }`}
                              style={{ background: subject.gradient }}
                            >
                              <SubjectCardLogo iconKey={subject.iconKey} size="md" />
                              <span
                                className={`font-extrabold leading-tight whitespace-nowrap ${
                                  isLongName
                                    ? 'text-[13px] sm:text-[13.5px] lg:text-[11.5px] xl:text-[12.5px] 2xl:text-[14px] tracking-[-0.02em]'
                                    : 'text-[14.5px] sm:text-[15px] lg:text-[12.5px] xl:text-[14px] 2xl:text-[15.5px] tracking-[-0.01em]'
                                } ${isYellow ? 'text-[#0F172A]' : 'text-white'}`}
                              >
                                {label}
                              </span>
                            </button>
                          )}
                        </EditableButtonControl>
                      );
                    })}
                  </div>
                </section>

                {/* Admin-Published Dashboard Announcement (Only in empty blue zone between Your Subjects and Latest Announcements) */}
                {!isAdmin && publishedDashboardAnnouncements.length > 0 && (
                  <section
                    aria-label="Dashboard Announcement"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onCopy={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onCut={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDragStart={(e) => e.preventDefault()}
                    style={{
                      WebkitUserSelect: 'none',
                      userSelect: 'none',
                      WebkitTouchCallout: 'none',
                    }}
                    className="w-full my-auto py-3 shrink-0 space-y-2.5 student-pdf-protected select-none"
                  >
                    {publishedDashboardAnnouncements.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-[#0E1438]/90 border border-indigo-400/35 px-4 py-3 text-white shadow-sm"
                      >
                        <RichTextDisplay
                          value={item.content}
                          className="text-[13.5px] text-white"
                        />
                      </div>
                    ))}
                  </section>
                )}

                {/* 4. LATEST ANNOUNCEMENTS AT VERY BOTTOM */}
                <div className="w-full mt-auto pt-4 shrink-0">
                  <section
                    aria-label="Latest Announcements"
                    className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Megaphone className="w-4 h-4 xl:w-5 xl:h-5 text-[#F97316] shrink-0" />
                        <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                          Latest Announcements
                        </h2>
                      </div>
                      <EditableButtonControl
                        buttonId="dashboard_announcements_view_all"
                        section="Dashboard"
                        defaultLabel="View All"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('announcements')}
                            className="inline-flex items-center gap-1 text-[12px] xl:text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span>{label}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>

                    <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] divide-y divide-[#E2E8F0] dark:divide-[#253066] relative overflow-hidden">
                      {!isAdmin && !isApprovedStudent ? (
                        <div className="px-3.5 py-3 text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                          Only approved students can view announcements.
                        </div>
                      ) : approvedAnnouncements.length === 0 ? (
                        <div className="px-3.5 py-3 text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                          {isAdmin ? 'No announcements yet.' : 'No announcements in the last 24 hours.'}
                        </div>
                      ) : (
                        approvedAnnouncements.slice(0, 3).map((item) => {
                          const isUnread =
                            !isAdmin &&
                            isApprovedStudent &&
                            !readAnnouncementIds.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleNavigateFromAnnouncement(item)}
                              className="w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-white/60 dark:hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {isUnread && (
                                  <span
                                    aria-label="Unread"
                                    className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0"
                                  />
                                )}
                                <RichTextDisplay
                                  value={item.message}
                                  inline
                                  className="text-[12.5px] xl:text-[13px] font-semibold text-[#0F172A] dark:text-white leading-snug break-words"
                                />
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </section>
                </div>
              </div>
            ) : activeTab === 'evs_project' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('subjects')}
                      className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer shrink-0"
                      aria-label="Back to My Subjects"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white leading-tight">
                      EVS Project and Assignment
                    </h2>
                  </div>
                  {isAdmin && orderedEvsAllItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEvsReorderMode((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-bold border transition-colors cursor-pointer shrink-0 ${
                        evsReorderMode
                          ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-sm'
                          : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white border-[#E2E8F0] dark:border-[#253066] hover:border-[#7C3AED]'
                      }`}
                    >
                      <GripHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>{evsReorderMode ? 'Close Reorder' : 'Manage Order'}</span>
                    </button>
                  )}
                </div>

                {/* EVS Tabs: Students see "EVS Project - Information" (and Audio Message only when published); Admins manage Instructions, Upload File / PDF & Audio Message */}
                {isAdmin ? (
                  <div
                    role="tablist"
                    aria-label="EVS Project tabs"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0"
                  >
                    {[
                      { id: 'instructions' as const, label: 'Instructions', hidden: false },
                      { id: 'files' as const, label: 'Upload File / PDF', hidden: false },
                      {
                        id: 'audio_message' as const,
                        label: 'Audio Message',
                        hidden: !isEvsAudioTabVisible,
                      },
                    ].map((tab) => {
                      const isActive = evsTab === tab.id;
                      return (
                        <div key={tab.id} className="flex items-center gap-1 min-w-0">
                          <EditableButtonControl
                            buttonId={`evs_tab_${tab.id}`}
                            section="EVS"
                            defaultLabel={tab.label}
                            wrapperClassName="flex items-center gap-1 flex-1 min-w-0"
                          >
                            {(label) => (
                              <button
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => {
                                  setEvsTab(tab.id);
                                  setEvsFeedback(null);
                                  setEvsFilesVisibleCount(EVS_PDF_PAGE_SIZE);
                                }}
                                className={`flex-1 min-w-0 px-3 py-2 rounded-lg text-[12.5px] font-bold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                                  isActive
                                    ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                                    : tab.hidden
                                    ? 'text-[#64748B] dark:text-slate-400 hover:bg-white/70 dark:hover:bg-white/10'
                                    : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                                }`}
                                style={
                                  isActive
                                    ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                                    : undefined
                                }
                              >
                                <span className="truncate">{label}</span>
                                {tab.hidden && (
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
                ) : (
                  <div
                    role="tablist"
                    aria-label="EVS Project tabs"
                    className={`grid grid-cols-1 ${
                      isEvsAudioTabVisible ? 'sm:grid-cols-2' : ''
                    } gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0`}
                  >
                    <EditableButtonControl
                      buttonId="evs_student_tab_info"
                      section="EVS"
                      defaultLabel="EVS Assignment and Project Information"
                    >
                      {(label) => (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={evsStudentTab === 'info'}
                          onClick={() => setEvsStudentTab('info')}
                          className={`px-3 py-2 rounded-lg text-[12.5px] font-bold transition-all cursor-pointer text-center ${
                            evsStudentTab === 'info'
                              ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                              : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                          }`}
                          style={
                            evsStudentTab === 'info'
                              ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                              : undefined
                          }
                        >
                          {label}
                        </button>
                      )}
                    </EditableButtonControl>
                    {isEvsAudioTabVisible && (
                      <EditableButtonControl
                        buttonId="evs_tab_audio_message"
                        section="EVS"
                        defaultLabel="Audio Message"
                      >
                        {(label) => (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={evsStudentTab === 'audio_message'}
                            onClick={() => setEvsStudentTab('audio_message')}
                            className={`px-3 py-2 rounded-lg text-[12.5px] font-bold transition-all cursor-pointer text-center ${
                              evsStudentTab === 'audio_message'
                                ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                                : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                            }`}
                            style={
                              evsStudentTab === 'audio_message'
                                ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                                : undefined
                            }
                          >
                            {label}
                          </button>
                        )}
                      </EditableButtonControl>
                    )}
                  </div>
                )}

                {evsFeedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border shrink-0 ${
                      evsFeedback.type === 'error'
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {evsFeedback.text}
                  </div>
                )}

                {evsUploadStatus && (
                  <div className="rounded-xl px-3.5 py-2.5 bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#7C3AED]/40 shrink-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#0F172A] dark:text-white">
                      <span className="truncate">{evsUploadStatus.label}</span>
                      <span className="tabular-nums shrink-0 text-[#7C3AED] dark:text-[#C4B5FD]">
                        {Math.max(0, Math.min(100, evsUploadStatus.percent))}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#232D61] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, Math.min(100, evsUploadStatus.percent))}%`,
                          background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Admin-only Unified Reorder Panel (moves Title + PDF + Information together) */}
                {isAdmin && evsReorderMode && orderedEvsAllItems.length > 0 && (
                  <div
                    className="rounded-2xl bg-[#F8FAFC] dark:bg-[#161F4D] border-2 border-[#7C3AED]/40 dark:border-[#7C3AED]/60 p-3.5 space-y-3 shrink-0"
                    aria-label="Manage EVS item order"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-[13px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                          <GripHorizontal className="w-4 h-4 text-[#7C3AED]" />
                          <span>Manage Order (Admin Only)</span>
                        </div>
                        <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                          Use Up/Down arrows to shuffle items. Each item moves with its Title, PDF, and Information together.
                        </p>
                      </div>
                      {hasEvsAllOrderChanges && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setDraftEvsAllOrder(null)}
                            disabled={savingEvsAllOrder}
                            className="px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer disabled:opacity-50"
                          >
                            Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEvsAllOrder()}
                            disabled={savingEvsAllOrder}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{savingEvsAllOrder ? 'Saving...' : 'Save Order'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {hasEvsAllOrderChanges && (
                      <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1.5 text-[11.5px] font-semibold text-amber-800 dark:text-amber-300">
                        Unsaved order changes — click Save Order to persist in the database for all students.
                      </div>
                    )}

                    <div className="space-y-2">
                      {orderedEvsAllItems.map((item, idx) => {
                        const cleanTitle =
                          stripPdfExtension(item.display_title || item.title) || 'EVS Item';
                        const isFirst = idx === 0;
                        const isLast = idx === orderedEvsAllItems.length - 1;
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/25 dark:text-violet-200 text-[12px] font-extrabold shrink-0">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                                  {cleanTitle}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-[#1B2559] text-slate-600 dark:text-slate-300 uppercase">
                                    {item.item_type === 'instruction' ? 'Info' : 'File'}
                                  </span>
                                  {item.file_path && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                                      {isVideoFilePath(item.file_path, item.file_name) ? (
                                        <>
                                          <Video className="w-2.5 h-2.5" />
                                          Video Attached
                                        </>
                                      ) : (
                                        <>
                                          <FileText className="w-2.5 h-2.5" />
                                          PDF Attached
                                        </>
                                      )}
                                    </span>
                                  )}
                                  {item.content && (
                                    <span className="text-[11px] text-[#64748B] dark:text-slate-400 truncate max-w-[240px]">
                                      {item.content.replace(/\s+/g, ' ').trim().slice(0, 55)}
                                      {item.content.trim().length > 55 ? '…' : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveEvsAllItem(item.id, 'up')}
                                disabled={isFirst || savingEvsAllOrder}
                                aria-label={`Move ${cleanTitle} up`}
                                title={isFirst ? 'Already at top' : 'Move Up'}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveEvsAllItem(item.id, 'down')}
                                disabled={isLast || savingEvsAllOrder}
                                aria-label={`Move ${cleanTitle} down`}
                                title={isLast ? 'Already at bottom' : 'Move Down'}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!isAdmin && isEvsAudioTabVisible && evsStudentTab === 'audio_message' ? (
                  <Suspense fallback={<DashboardSubViewFallback />}>
                    <SubjectAudioMessageSection
                      subjectId="evs-project"
                      subjectName="EVS Project"
                      isAdmin={false}
                    />
                  </Suspense>
                ) : !isAdmin ? (
                  <div className="space-y-3">
                    {evsLoading && orderedEvsAllItems.length === 0 ? (
                      <div className="space-y-3 animate-pulse" aria-label="Loading EVS content">
                        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2">
                          <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-[#232D61]" />
                          <div className="h-3 w-full rounded bg-slate-200 dark:bg-[#232D61]" />
                          <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-[#232D61]" />
                        </div>
                        <div className="flex flex-col gap-2">
                          {[0, 1, 2].map((idx) => (
                            <div
                              key={idx}
                              className="w-full h-11 rounded-xl bg-[#161F4D]/80 border border-[#253066] px-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="h-3.5 w-2/3 rounded bg-white/20" />
                              <div className="h-7 w-[82px] rounded-lg bg-white/30 shrink-0" />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : orderedEvsAllItems.length === 0 ? (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        No EVS Project instructions or PDFs added yet.
                      </div>
                    ) : (
                      <>
                        {/* All EVS items rendered in exact Admin-saved display_order (Title + PDF + Information together) */}
                        <div className="flex flex-col gap-2.5">
                          {orderedEvsAllItems
                            .slice(0, evsFilesVisibleCount)
                            .map((item) => {
                              if (item.item_type === 'file') {
                                return (
                                  <MemoEvsPdfCard
                                    key={item.id}
                                    item={item}
                                    isAdmin={false}
                                    deleting={false}
                                    onOpenHubFile={handleOpenHubFile}
                                    onEdit={handleOpenEditEvsFile}
                                    onDelete={handleDeleteEvsItem}
                                  />
                                );
                              }
                              const rawSafeUrl = sanitizeStudentExternalUrl(item.linkUrl, false);
                              const safeUrl = isExternalVideoRedirectUrl(rawSafeUrl) ? '' : rawSafeUrl;
                              const isInstrVideo = isVideoFilePath(item.file_path, item.file_name);
                              const cleanTitle =
                                stripMediaExtension(item.display_title || item.title) ||
                                'EVS Guidelines';
                              return (
                                <div
                                  key={item.id}
                                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="text-[14px] font-bold text-[#0F172A] dark:text-white min-w-0">
                                      {cleanTitle}
                                    </div>
                                    {item.file_path && (
                                      <EditableButtonControl
                                        buttonId={`evs_instruction_${item.id}__view_guidelines`}
                                        section="EVS"
                                        pdfId={item.id}
                                        defaultLabel={isInstrVideo ? 'Watch Video' : 'View Guidelines'}
                                      >
                                        {(label) => (
                                          <button
                                            type="button"
                                            onMouseEnter={() => {
                                              if (isInstrVideo) return;
                                              void getHubFileViewUrl(
                                                item.file_path as string,
                                                item.storage_bucket
                                              ).catch(() => {});
                                            }}
                                            onTouchStart={() => {
                                              if (isInstrVideo) return;
                                              void getHubFileViewUrl(
                                                item.file_path as string,
                                                item.storage_bucket
                                              ).catch(() => {});
                                            }}
                                            onFocus={() => {
                                              if (isInstrVideo) return;
                                              void getHubFileViewUrl(
                                                item.file_path as string,
                                                item.storage_bucket
                                              ).catch(() => {});
                                            }}
                                            onClick={() =>
                                              handleOpenHubFile(
                                                item.file_path as string,
                                                cleanTitle,
                                                item.storage_bucket
                                              )
                                            }
                                            aria-label={label}
                                            className="shrink-0 inline-flex items-center justify-center gap-1.5 min-w-[82px] px-3.5 py-1.5 rounded-lg bg-[#0A2463] text-white hover:bg-[#161F4D] dark:bg-white dark:text-[#0A2463] dark:hover:bg-slate-100 text-[12px] font-extrabold tracking-wide active:scale-[0.98] transition-all cursor-pointer shadow-sm"
                                          >
                                            {isInstrVideo ? (
                                              <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
                                            ) : (
                                              <Eye className="w-3.5 h-3.5 shrink-0" />
                                            )}
                                            <span>{label}</span>
                                          </button>
                                        )}
                                      </EditableButtonControl>
                                    )}
                                  </div>
                                  {item.content && (
                                    <RichTextDisplay
                                      value={item.content}
                                      className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed"
                                    />
                                  )}
                                  {safeUrl && (
                                    <div className="pt-0.5">
                                      <EditableButtonControl
                                        buttonId={`evs_instruction_${item.id}__open_link`}
                                        section="EVS"
                                        pdfId={item.id}
                                        defaultLabel="Open Link"
                                      >
                                        {(label) => (
                                          <a
                                            href={safeUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#2563EB] dark:text-[#60A5FA] hover:border-[#2563EB] transition-colors"
                                          >
                                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                            <span className="truncate max-w-[260px]">{label}</span>
                                          </a>
                                        )}
                                      </EditableButtonControl>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                        {orderedEvsAllItems.length > evsFilesVisibleCount && (
                          <div className="flex justify-center pt-1">
                            <EditableButtonControl
                              buttonId="evs_load_more_pdfs"
                              section="EVS"
                              defaultLabel="Load More PDFs"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEvsFilesVisibleCount((c) => c + EVS_PDF_PAGE_SIZE)
                                  }
                                  className="px-4 py-2 rounded-full text-[12.5px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED] transition-colors cursor-pointer"
                                >
                                  {label} ({orderedEvsAllItems.length - evsFilesVisibleCount} remaining)
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : evsTab === 'audio_message' ? (
                  <Suspense fallback={<DashboardSubViewFallback />}>
                    <SubjectAudioMessageSection
                      subjectId="evs-project"
                      subjectName="EVS Project"
                      isAdmin={true}
                      isTabVisibleToStudents={isEvsAudioTabVisible}
                      onToggleTabVisibility={handleToggleEvsAudioTabVisibility}
                      tabVisibilitySaving={evsAudioTabSaving}
                    />
                  </Suspense>
                ) : evsTab === 'instructions' ? (
                  <div className="space-y-3">
                    <form
                      onSubmit={handleSaveEvsInstruction}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                    >
                      <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                        {editingEvsId ? 'Edit EVS Instruction / Link' : 'Add EVS Info / PDF / Link'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          value={evsTitle}
                          onChange={(e) => setEvsTitle(e.target.value)}
                          placeholder="Title (Optional)"
                          className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                        />
                        <input
                          type="url"
                          value={evsLink}
                          onChange={(e) => setEvsLink(e.target.value)}
                          placeholder="Link URL (Optional, https://...)"
                          className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                        />
                        <label className="sm:col-span-3 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                          <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                          <span className="truncate">
                            {evsInstructionFile?.name || 'PDF / Video / File'}
                          </span>
                          <input
                            type="file"
                            accept="application/pdf,image/*,video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,.pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.m4v,.mkv,.avi"
                            onChange={async (e) => {
                              const picked = e.target.files?.[0] || null;
                              setEvsFeedback(null);
                              if (
                                picked &&
                                (picked.type === 'application/pdf' ||
                                  picked.name.toLowerCase().endsWith('.pdf'))
                              ) {
                                const v = await validatePdfFile(picked);
                                if (!v.valid) {
                                  setEvsFeedback({
                                    type: 'error',
                                    text: v.error || 'Invalid PDF file.',
                                  });
                                  e.target.value = '';
                                  return;
                                }
                              }
                              setEvsInstructionFile(picked);
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      <RichTextEditor
                        value={evsContent}
                        onChange={setEvsContent}
                        placeholder="Info / Instructions Text (Optional)..."
                        minRows={3}
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {evsInstructionFile &&
                          (evsInstructionFile.type === 'application/pdf' ||
                            evsInstructionFile.name.toLowerCase().endsWith('.pdf') ||
                            isVideoFile(evsInstructionFile)) && (
                            <EditableButtonControl
                              buttonId="evs_preview_pdf"
                              section="EVS"
                              defaultLabel={isVideoFile(evsInstructionFile) ? 'Preview Video' : 'Preview PDF'}
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => handlePreviewLocalHubFile(evsInstructionFile)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                                >
                                  {isVideoFile(evsInstructionFile) ? (
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        {evsInstructionFile && (
                          <EditableButtonControl
                            buttonId="evs_clear_file"
                            section="EVS"
                            defaultLabel="Clear File"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setEvsInstructionFile(null)}
                                className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                        {editingEvsId && (
                          <EditableButtonControl
                            buttonId="evs_cancel_instruction"
                            section="EVS"
                            defaultLabel="Cancel"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEvsId(null);
                                  setEvsTitle('');
                                  setEvsContent('');
                                  setEvsLink('');
                                  setEvsInstructionFile(null);
                                }}
                                className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                        <EditableButtonControl
                          buttonId={editingEvsId ? 'evs_save_instruction' : 'evs_publish_instruction'}
                          section="EVS"
                          defaultLabel={editingEvsId ? 'Save' : 'Publish'}
                        >
                          {(label) => (
                            <button
                              type="submit"
                              disabled={evsSaving}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                              style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{evsSaving ? 'Saving...' : label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                    </form>

                    {evsLoading && evsInstructionItems.length === 0 ? (
                      <div className="space-y-2.5 animate-pulse" aria-label="Loading EVS instructions">
                        {[0, 1].map((idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                          >
                            <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-[#232D61]" />
                            <div className="h-3 w-full rounded bg-slate-200 dark:bg-[#232D61]" />
                            <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-[#232D61]" />
                          </div>
                        ))}
                      </div>
                    ) : evsInstructionItems.length === 0 ? (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        No EVS Project instructions added yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {hasEvsAllOrderChanges && !evsReorderMode && (
                          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#7C3AED]/40 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-[#0F172A] dark:text-white">
                              Order updated — click Save Order to apply for Students.
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setDraftEvsAllOrder(null)}
                                disabled={savingEvsAllOrder}
                                className="px-3 py-1 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer disabled:opacity-50"
                              >
                                Reset
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEvsAllOrder()}
                                disabled={savingEvsAllOrder}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11.5px] font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{savingEvsAllOrder ? 'Saving...' : 'Save Order'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                        {orderedEvsInstructionItems.map((item) => {
                          const safeUrl = sanitizeStudentExternalUrl(item.linkUrl, true);
                          const allIdx = orderedEvsAllItems.findIndex((i) => i.id === item.id);
                          const isFirstOverall = allIdx <= 0;
                          const isLastOverall =
                            allIdx < 0 || allIdx >= orderedEvsAllItems.length - 1;
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[14px] font-bold text-[#0F172A] dark:text-white min-w-0">
                                  {item.title}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {orderedEvsAllItems.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveEvsAllItem(item.id, 'up')}
                                        disabled={isFirstOverall || savingEvsAllOrder}
                                        className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] hover:border-[#7C3AED] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                        aria-label={`Move ${item.title} up`}
                                        title={isFirstOverall ? 'Already at top' : 'Move Up'}
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveEvsAllItem(item.id, 'down')}
                                        disabled={isLastOverall || savingEvsAllOrder}
                                        className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] hover:border-[#7C3AED] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                        aria-label={`Move ${item.title} down`}
                                        title={isLastOverall ? 'Already at bottom' : 'Move Down'}
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingEvsId(item.id);
                                      setEvsTitle(item.title);
                                      setEvsContent(item.content);
                                      setEvsLink(item.linkUrl || '');
                                      setEvsInstructionFile(null);
                                    }}
                                    className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                                    aria-label="Edit instruction"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingEvsId === item.id}
                                    onClick={() => handleDeleteEvsItem(item)}
                                    className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                                    aria-label="Delete instruction"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              {item.content && (
                                <RichTextDisplay
                                  value={item.content}
                                  className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed"
                                />
                              )}
                              {safeUrl && (
                                <div className="pt-0.5">
                                  <EditableButtonControl
                                    buttonId={`evs_instruction_${item.id}__open_link`}
                                    section="EVS"
                                    pdfId={item.id}
                                    defaultLabel="Open Link"
                                  >
                                    {(label) => (
                                      <a
                                        href={safeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#2563EB] dark:text-[#60A5FA] hover:border-[#2563EB] transition-colors"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                        <span className="truncate max-w-[260px]">{label}</span>
                                      </a>
                                    )}
                                  </EditableButtonControl>
                                </div>
                              )}
                              {item.file_path && (() => {
                                const isAdminInstrVideo = isVideoFilePath(item.file_path, item.file_name);
                                return (
                                <div className="pt-0.5 flex flex-wrap items-center justify-end gap-2">
                                  <EditableButtonControl
                                    buttonId={`evs_instruction_${item.id}__view_guidelines`}
                                    section="EVS"
                                    pdfId={item.id}
                                    defaultLabel={isAdminInstrVideo ? 'Watch Video' : 'View Guidelines'}
                                  >
                                    {(label) => (
                                      <button
                                        type="button"
                                        onMouseEnter={() => {
                                          if (isAdminInstrVideo) return;
                                          void getHubFileViewUrl(
                                            item.file_path as string,
                                            item.storage_bucket
                                          ).catch(() => {});
                                        }}
                                        onTouchStart={() => {
                                          if (isAdminInstrVideo) return;
                                          void getHubFileViewUrl(
                                            item.file_path as string,
                                            item.storage_bucket
                                          ).catch(() => {});
                                        }}
                                        onFocus={() => {
                                          if (isAdminInstrVideo) return;
                                          void getHubFileViewUrl(
                                            item.file_path as string,
                                            item.storage_bucket
                                          ).catch(() => {});
                                        }}
                                        onClick={() =>
                                          handleOpenHubFile(
                                            item.file_path as string,
                                            stripMediaExtension(item.display_title || item.title) ||
                                              'EVS Guidelines',
                                            item.storage_bucket
                                          )
                                        }
                                        aria-label={label}
                                        className="inline-flex items-center justify-center gap-1.5 min-w-[82px] px-3.5 py-1.5 rounded-lg bg-[#0A2463] text-white hover:bg-[#161F4D] dark:bg-white dark:text-[#0A2463] dark:hover:bg-slate-100 text-[12px] font-extrabold tracking-wide active:scale-[0.98] transition-all cursor-pointer shadow-sm"
                                      >
                                        {isAdminInstrVideo ? (
                                          <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5 shrink-0" />
                                        )}
                                        <span>{label}</span>
                                      </button>
                                    )}
                                  </EditableButtonControl>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const dlName =
                                          item.file_name ||
                                          `${stripPdfExtension(item.display_title || item.title) || 'EVS_Guidelines'}.pdf`;
                                        void downloadHubFile(
                                          item.file_path as string,
                                          dlName,
                                          item.storage_bucket
                                        );
                                      }}
                                      aria-label={`Download ${stripPdfExtension(item.display_title || item.title) || 'EVS Guidelines'}`}
                                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-extrabold text-white cursor-pointer hover:brightness-105 active:scale-[0.98] transition-all shadow-sm"
                                      style={{
                                        background:
                                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                      }}
                                    >
                                      <Download className="w-3.5 h-3.5 shrink-0" />
                                      <span>Download</span>
                                    </button>
                                  )}
                                </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <form
                      onSubmit={handleUploadEvsFile}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                    >
                      <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                        Upload EVS Project File / Info / Link
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          value={evsFileTitle}
                          onChange={(e) => setEvsFileTitle(e.target.value)}
                          placeholder="Document Title (Optional)"
                          className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                        />
                        <input
                          type="url"
                          value={evsFileLink}
                          onChange={(e) => setEvsFileLink(e.target.value)}
                          placeholder="Link URL (Optional, https://...)"
                          className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                        />
                        <label className="sm:col-span-3 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                          <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                          <span className="truncate">{evsFile?.name || 'PDF / Video / File'}</span>
                          <input
                            type="file"
                            accept="application/pdf,image/*,video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,.pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.m4v,.mkv,.avi"
                            onChange={async (e) => {
                              const picked = e.target.files?.[0] || null;
                              setEvsFeedback(null);
                              if (
                                picked &&
                                (picked.type === 'application/pdf' ||
                                  picked.name.toLowerCase().endsWith('.pdf'))
                              ) {
                                const v = await validatePdfFile(picked);
                                if (!v.valid) {
                                  setEvsFeedback({
                                    type: 'error',
                                    text: v.error || 'Invalid PDF file.',
                                  });
                                  e.target.value = '';
                                  return;
                                }
                              }
                              setEvsFile(picked);
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      <RichTextEditor
                        value={evsFileNotes}
                        onChange={setEvsFileNotes}
                        placeholder="Optional text / instructions..."
                        minRows={2}
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {evsFile &&
                          (evsFile.type === 'application/pdf' ||
                            evsFile.name.toLowerCase().endsWith('.pdf') ||
                            isVideoFile(evsFile)) && (
                            <EditableButtonControl
                              buttonId="evs_preview_pdf"
                              section="EVS"
                              defaultLabel={isVideoFile(evsFile) ? 'Preview Video' : 'Preview PDF'}
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => handlePreviewLocalHubFile(evsFile)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                                >
                                  {isVideoFile(evsFile) ? (
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                  <span>{label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        {evsFile && (
                          <EditableButtonControl
                            buttonId="evs_clear_file"
                            section="EVS"
                            defaultLabel="Clear File"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setEvsFile(null)}
                                className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        )}
                        <EditableButtonControl
                          buttonId="evs_publish_file"
                          section="EVS"
                          defaultLabel="Publish"
                        >
                          {(label) => (
                            <button
                              type="submit"
                              disabled={evsSaving}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                              style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{evsSaving ? 'Saving...' : label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                    </form>

                    {/* Admin PDF Reorder & Save Order Bar */}
                    {orderedEvsFileItems.length > 0 && (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                          <GripHorizontal className="w-4 h-4 text-[#7C3AED]" />
                          <span>Drag PDFs or use Left/Right arrows to reorder, then save.</span>
                        </span>
                        {hasEvsOrderChanges && (
                          <div className="flex items-center gap-2">
                            <EditableButtonControl
                              buttonId="evs_reset_order"
                              section="EVS"
                              defaultLabel="Reset"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => setDraftEvsPdfOrder(null)}
                                  disabled={savingEvsOrder}
                                  className="px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                                >
                                  {label}
                                </button>
                              )}
                            </EditableButtonControl>
                            <EditableButtonControl
                              buttonId="evs_save_order"
                              section="EVS"
                              defaultLabel="SAVE ORDER"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => void handleSaveEvsOrder()}
                                  disabled={savingEvsOrder}
                                  className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full text-[12px] font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer disabled:opacity-60"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{savingEvsOrder ? 'Saving...' : label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        )}
                      </div>
                    )}

                    {evsLoading && orderedEvsFileItems.length === 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse" aria-label="Loading EVS files">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className="rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 space-y-3"
                          >
                            <div className="h-[220px] rounded-xl bg-white dark:bg-[#10173D]" />
                            <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-[#232D61]" />
                            <div className="h-8 w-full rounded-xl bg-slate-200 dark:bg-[#232D61]" />
                          </div>
                        ))}
                      </div>
                    ) : orderedEvsFileItems.length === 0 ? (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        No EVS Project files uploaded yet.
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {orderedEvsFileItems
                            .slice(0, evsFilesVisibleCount)
                            .map((item, idx) => (
                              <MemoEvsPdfCard
                                key={item.id}
                                item={item}
                                isAdmin={true}
                                deleting={deletingEvsId === item.id}
                                onOpenHubFile={handleOpenHubFile}
                                onEdit={handleOpenEditEvsFile}
                                onDelete={handleDeleteEvsItem}
                                showReorderControls={orderedEvsFileItems.length > 1}
                                canMoveLeft={idx > 0}
                                canMoveRight={idx < orderedEvsFileItems.length - 1}
                                onMoveLeft={() => handleMoveEvsPdf(item.id, 'left')}
                                onMoveRight={() => handleMoveEvsPdf(item.id, 'right')}
                                draggable={orderedEvsFileItems.length > 1}
                                onDragStart={() => setDraggingEvsId(item.id)}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  if (draggingEvsId && draggingEvsId !== item.id) {
                                    setDragOverEvsId(item.id);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverEvsId === item.id) setDragOverEvsId(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleDropEvsPdf(item.id);
                                }}
                                onDragEnd={() => {
                                  setDraggingEvsId(null);
                                  setDragOverEvsId(null);
                                }}
                                isDragging={draggingEvsId === item.id}
                                isDropTarget={dragOverEvsId === item.id}
                              />
                            ))}
                        </div>
                        {orderedEvsFileItems.length > evsFilesVisibleCount && (
                          <div className="flex justify-center pt-1">
                            <EditableButtonControl
                              buttonId="evs_load_more_pdfs"
                              section="EVS"
                              defaultLabel="Load More PDFs"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEvsFilesVisibleCount((c) => c + EVS_PDF_PAGE_SIZE)
                                  }
                                  className="px-4 py-2 rounded-full text-[12.5px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED] transition-colors cursor-pointer"
                                >
                                  {label} ({orderedEvsFileItems.length - evsFilesVisibleCount} remaining)
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>
            ) : activeTab === 'examination' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto">
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('dashboard')}
                    className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                    aria-label="Back to Dashboard"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                    {resolveSidebarTabLabel(menuConfig, 'examination')}
                  </h2>
                </div>

                {/* 2 Tabs: 2nd Unit Test Time Table | Annual Exam Time Table */}
                <div
                  role="tablist"
                  aria-label="Examination tabs"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0"
                >
                  {[
                    { id: 'unit_test_2' as const, label: '2nd Unit Test Time Table' },
                    { id: 'annual_exam' as const, label: 'Annual Exam Time Table' },
                  ].map((tab) => {
                    const isActive = examTab === tab.id;
                    return (
                      <EditableButtonControl
                        key={tab.id}
                        buttonId={`exam_tab_${tab.id}`}
                        section="Examination"
                        defaultLabel={tab.label}
                        wrapperClassName="flex items-center gap-1 min-w-0"
                      >
                        {(label) => (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => {
                              setExamTab(tab.id);
                              setEditingExamId(null);
                              setExamTitle('');
                              setExamNotes('');
                              setExamFile(null);
                              setExamFeedback(null);
                            }}
                            className={`flex-1 min-w-0 px-3 py-2 rounded-lg text-[12.5px] font-bold transition-all cursor-pointer text-center truncate ${
                              isActive
                                ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                                : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                            }`}
                            style={
                              isActive
                                ? { background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }
                                : undefined
                            }
                          >
                            {label}
                          </button>
                        )}
                      </EditableButtonControl>
                    );
                  })}
                </div>

                {examFeedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border shrink-0 ${
                      examFeedback.type === 'error'
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {examFeedback.text}
                  </div>
                )}

                {isAdmin && (
                  <form
                    onSubmit={handleSaveExamTimetable}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
                  >
                    <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                      {editingExamId
                        ? 'Edit Time Table Details'
                        : examTab === 'unit_test_2'
                        ? 'Publish 2nd Unit Test Time Table (Text &/or PDF)'
                        : 'Publish Annual Exam Time Table (Text &/or PDF)'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={examTitle}
                        onChange={(e) => setExamTitle(e.target.value)}
                        placeholder="Title (Optional, e.g. FYJC Commerce Time Table)"
                        className="sm:col-span-7 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                      />
                      <label className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                        <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                        <span className="truncate">
                          {examFile?.name ||
                            (editingExamId ? 'Replace / Add PDF (Optional)' : 'Choose PDF (Optional)')}
                        </span>
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={async (e) => {
                            const picked = e.target.files?.[0] || null;
                            setExamFeedback(null);
                            if (picked) {
                              const v = await validatePdfFile(picked);
                              if (!v.valid) {
                                setExamFeedback({
                                  type: 'error',
                                  text: v.error || 'Invalid PDF file.',
                                });
                                e.target.value = '';
                                return;
                              }
                            }
                            setExamFile(picked);
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <RichTextEditor
                      value={examNotes}
                      onChange={setExamNotes}
                      placeholder="Write Time Table schedule, reporting instructions, or notes (Optional)..."
                      minRows={3}
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {examFile && (
                        <>
                          <EditableButtonControl
                            buttonId="exam_preview_pdf"
                            section="Examination"
                            defaultLabel="Preview PDF"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => handlePreviewLocalHubFile(examFile)}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            )}
                          </EditableButtonControl>
                          <EditableButtonControl
                            buttonId="exam_clear_pdf"
                            section="Examination"
                            defaultLabel="Clear PDF"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => setExamFile(null)}
                                className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                              >
                                {label}
                              </button>
                            )}
                          </EditableButtonControl>
                        </>
                      )}
                      {editingExamId && (
                        <EditableButtonControl
                          buttonId="exam_cancel_edit"
                          section="Examination"
                          defaultLabel="Cancel"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExamId(null);
                                setExamTitle('');
                                setExamNotes('');
                                setExamFile(null);
                              }}
                              className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                            >
                              {label}
                            </button>
                          )}
                        </EditableButtonControl>
                      )}
                      <EditableButtonControl
                        buttonId={editingExamId ? 'exam_update_timetable' : 'exam_publish_timetable'}
                        section="Examination"
                        defaultLabel={editingExamId ? 'Update' : 'Publish'}
                      >
                        {(label) => (
                          <button
                            type="submit"
                            disabled={examSaving}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {examSaving ? 'Saving...' : label}
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  </form>
                )}

                {(() => {
                  const tabTimetables = examTimetables.filter((i) => i.exam_type === examTab);
                  const pdfTimetables = tabTimetables.filter((i) => Boolean(i.file_path));
                  const textTimetables = tabTimetables.filter(
                    (i) => !i.file_path || Boolean(stripRichText(i.notes))
                  );

                  if (examLoading && tabTimetables.length === 0) {
                    return (
                      <div className="space-y-2.5 animate-pulse" aria-label="Loading time tables">
                        {[0, 1].map((idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-3 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 flex-1">
                              <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D]" />
                              <div className="space-y-1.5 flex-1">
                                <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-[#232D61]" />
                                <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-[#232D61]" />
                              </div>
                            </div>
                            <div className="h-8 w-20 rounded-lg bg-slate-200 dark:bg-[#232D61]" />
                          </div>
                        ))}
                      </div>
                    );
                  }

                  if (tabTimetables.length === 0) {
                    return (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        {examTab === 'unit_test_2'
                          ? '2nd Unit Test Time Table will appear here once published.'
                          : 'Annual Exam Time Table will appear here once published.'}
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-4">
                      {pdfTimetables.length > 0 && (
                        <div
                          className={
                            isAdmin
                              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                              : 'flex flex-col gap-2'
                          }
                        >
                          {pdfTimetables.map((item) => (
                            <MemoExamTimetablePdfCard
                              key={item.id}
                              item={item}
                              isAdmin={isAdmin}
                              deleting={deletingExamId === item.id}
                              onOpenHubFile={handleOpenHubFile}
                              onEdit={handleStartEditExamTimetable}
                              onDelete={handleDeleteExamTimetable}
                            />
                          ))}
                        </div>
                      )}

                      {textTimetables.length > 0 && (
                        <div className="space-y-2.5">
                          {textTimetables.map((item) => (
                            <div
                              key={`${item.id}-text`}
                              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                                  {item.display_title || stripPdfExtension(item.title)}
                                </div>
                                {isAdmin && !item.file_path && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditExamTimetable(item)}
                                      className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                                      aria-label="Edit time table"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingExamId === item.id}
                                      onClick={() => handleDeleteExamTimetable(item)}
                                      className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                                      aria-label="Delete time table"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                              {item.notes && (
                                <RichTextDisplay
                                  value={item.notes}
                                  className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </section>
            ) : activeTab === 'my_result' ? (
              isAdmin ? (
                <Suspense fallback={<DashboardSubViewFallback />}>
                  <SuperAdminView
                    embeddedInDashboard
                    authenticatedAdmin={admin}
                    onBack={() => handleSelectNav('dashboard')}
                  />
                </Suspense>
              ) : (
                <Suspense fallback={<DashboardSubViewFallback />}>
                  <StudentResultView
                    embeddedInDashboard
                    profileOverride={
                      student ? buildStudentProfilePayload(student) : undefined
                    }
                    onBack={() => handleSelectNav('dashboard')}
                  />
                </Suspense>
              )
            ) : activeTab === 'subjects' ? (
              activeSubject ? (
                <Suspense fallback={<DashboardSubViewFallback />}>
                  <SubjectDetailView
                    subject={activeSubject}
                    isAdmin={isAdmin}
                    isSuperAdmin={isSuperAdmin}
                    adminIdentifier={isAdmin ? admin?.email || String(admin?.id || '') : undefined}
                    studentId={student?.id != null ? String(student.id) : undefined}
                    studentName={examStudentName}
                    initialTabRequest={subjectTabRequest}
                    onBack={() => {
                      setMcqFullTestMode(false);
                      setSelectedSubjectId(null);
                      setSubjectTabRequest(null);
                    }}
                    onGuidedTestModeChange={setMcqFullTestMode}
                    onGoToDashboard={() => handleSelectNav('dashboard')}
                    onStartBoardExam={handleStartBoardExam}
                    onViewBoardExamResult={handleViewBoardExamResult}
                    onOpenExamAdmin={isAdmin ? handleOpenExamAdmin : undefined}
                    onActivity={() => {
                      if (student && onStudentChange) {
                        void syncStudentActivity(student, {
                          completedChapters,
                          totalChapters,
                        }).then(onStudentChange);
                      }
                    }}
                  />
                </Suspense>
              ) : (
                <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectNav('dashboard')}
                        className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:opacity-80 cursor-pointer"
                        aria-label="Back"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                        {isAdmin && subjectsSubTab === 'manage'
                          ? 'Manage Subjects'
                          : isAdmin && subjectsSubTab === 'pdf_compress'
                            ? 'Compress PDFs'
                            : 'Your Subjects'}
                      </h2>
                    </div>

                    {isAdmin && (
                      <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066]">
                        <EditableButtonControl
                          buttonId="subjects_subtab_list"
                          section="Subjects"
                          defaultLabel="Subjects"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => setSubjectsSubTab('list')}
                              className={`px-3 py-1 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                                subjectsSubTab === 'list'
                                  ? 'bg-[#7C3AED] text-white shadow-sm'
                                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                              }`}
                            >
                              {label}
                            </button>
                          )}
                        </EditableButtonControl>
                        <EditableButtonControl
                          buttonId="subjects_subtab_manage"
                          section="Subjects"
                          defaultLabel="Manage Subjects"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => {
                                setSubjectsSubTab('manage');
                                setSubjectCatalogFeedback(null);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                                subjectsSubTab === 'manage'
                                  ? 'bg-[#7C3AED] text-white shadow-sm'
                                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                              }`}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                        <EditableButtonControl
                          buttonId="subjects_subtab_pdf_compress"
                          section="Subjects"
                          defaultLabel="Compress All PDFs"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => {
                                setSubjectsSubTab('pdf_compress');
                                setSubjectCatalogFeedback(null);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                                subjectsSubTab === 'pdf_compress'
                                  ? 'bg-[#7C3AED] text-white shadow-sm'
                                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                              }`}
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>{label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                    )}
                  </div>

                  {isAdmin && subjectsSubTab === 'pdf_compress' ? (
                    <Suspense
                      fallback={
                        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                          Loading All PDFs Compression Manager...
                        </div>
                      }
                    >
                      <AdminPdfCompressorPanel subjects={subjectsCatalog} isAdmin={isAdmin} />
                    </Suspense>
                  ) : isAdmin && subjectsSubTab === 'manage' ? (
                    <div className="space-y-4">
                      {subjectCatalogFeedback && (
                        <div
                          className={`rounded-xl px-3.5 py-2 text-[12px] font-semibold border ${
                            subjectCatalogFeedback.type === 'error'
                              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {subjectCatalogFeedback.text}
                        </div>
                      )}

                      {/* Add New Subject Form */}
                      <form
                        onSubmit={handleAddSubject}
                        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3"
                      >
                        <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                          Add New Subject
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                          <input
                            type="text"
                            value={newSubjectName}
                            onChange={(e) => setNewSubjectName(e.target.value)}
                            placeholder="Enter subject name (e.g. Hindi, French, Computer Science)"
                            className="sm:col-span-6 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                          />
                          <select
                            value={newSubjectIconKey}
                            onChange={(e) =>
                              setNewSubjectIconKey(e.target.value as SubjectItem['iconKey'])
                            }
                            aria-label="Subject Icon"
                            className="sm:col-span-3 h-9 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                          >
                            {SUBJECT_ICON_OPTIONS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <div className="sm:col-span-3 flex items-center justify-end gap-2">
                            <EditableButtonControl
                              buttonId="subjects_add_subject"
                              section="Subjects"
                              defaultLabel="Add Subject"
                              wrapperClassName="w-full sm:w-auto flex items-center gap-1"
                            >
                              {(label) => (
                                <button
                                  type="submit"
                                  disabled={subjectCatalogSaving}
                                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                                  style={{
                                    background:
                                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                  }}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{subjectCatalogSaving ? 'Adding...' : label}</span>
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
                            Card Color:
                          </span>
                          {SUBJECT_COLOR_PRESETS.map((preset) => {
                            const selected = newSubjectGradient === preset.gradient;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setNewSubjectGradient(preset.gradient)}
                                title={preset.label}
                                className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                                  selected
                                    ? 'ring-2 ring-offset-2 ring-[#7C3AED] dark:ring-offset-[#161F4D] scale-110'
                                    : 'opacity-85 hover:opacity-100'
                                }`}
                                style={{ background: preset.gradient }}
                              />
                            );
                          })}
                        </div>
                      </form>

                      {/* Existing Subjects List */}
                      <div className="space-y-2">
                        {subjectsCatalog.map((subject) => {
                          const isEditingThis = editingSubjectId === subject.id;
                          const isYellow =
                            subject.gradient.includes('#FACC15') ||
                            subject.id === 'physical-education';
                          return (
                            <div
                              key={subject.id}
                              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3"
                            >
                              {isEditingThis ? (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                    <input
                                      type="text"
                                      value={editSubjectName}
                                      onChange={(e) => setEditSubjectName(e.target.value)}
                                      placeholder="Subject Name"
                                      className="sm:col-span-6 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                                    />
                                    <select
                                      value={editSubjectIconKey}
                                      onChange={(e) =>
                                        setEditSubjectIconKey(
                                          e.target.value as SubjectItem['iconKey']
                                        )
                                      }
                                      aria-label="Edit Subject Icon"
                                      className="sm:col-span-3 h-9 px-2.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white"
                                    >
                                      {SUBJECT_ICON_OPTIONS.map((opt) => (
                                        <option key={opt.key} value={opt.key}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                                      <EditableButtonControl
                                        buttonId="subjects_edit_save"
                                        section="Subjects"
                                        defaultLabel="Save"
                                      >
                                        {(label) => (
                                          <button
                                            type="button"
                                            disabled={subjectCatalogSaving}
                                            onClick={() => void handleSaveEditedSubject(subject.id)}
                                            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11.5px] font-bold cursor-pointer disabled:opacity-50"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>{label}</span>
                                          </button>
                                        )}
                                      </EditableButtonControl>
                                      <EditableButtonControl
                                        buttonId="subjects_edit_cancel"
                                        section="Subjects"
                                        defaultLabel="Cancel"
                                      >
                                        {(label) => (
                                          <button
                                            type="button"
                                            onClick={() => setEditingSubjectId(null)}
                                            className="h-8 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 cursor-pointer"
                                          >
                                            {label}
                                          </button>
                                        )}
                                      </EditableButtonControl>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
                                      Card Color:
                                    </span>
                                    {SUBJECT_COLOR_PRESETS.map((preset) => {
                                      const selected = editSubjectGradient === preset.gradient;
                                      return (
                                        <button
                                          key={preset.id}
                                          type="button"
                                          onClick={() => setEditSubjectGradient(preset.gradient)}
                                          title={preset.label}
                                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                                            selected
                                              ? 'ring-2 ring-offset-2 ring-[#7C3AED] dark:ring-offset-[#161F4D] scale-110'
                                              : 'opacity-85 hover:opacity-100'
                                          }`}
                                          style={{ background: preset.gradient }}
                                        />
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                        isYellow ? 'text-[#0F172A]' : 'text-white'
                                      }`}
                                      style={{ background: subject.gradient }}
                                    >
                                      <SubjectCardLogo iconKey={subject.iconKey} size="sm" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                                        {subject.name}
                                      </div>
                                      <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                                        {subject.chapters.length} Units / Chapters
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <EditableButtonControl
                                      buttonId="subjects_manage_open"
                                      section="Subjects"
                                      defaultLabel="Open"
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenSubject(subject.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                                        >
                                          <span>{label}</span>
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                    <EditableButtonControl
                                      buttonId="subjects_manage_edit"
                                      section="Subjects"
                                      defaultLabel="Edit"
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingSubjectId(subject.id);
                                            setEditSubjectName(subject.name);
                                            setEditSubjectIconKey(subject.iconKey);
                                            setEditSubjectGradient(subject.gradient);
                                            setSubjectCatalogFeedback(null);
                                          }}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3 text-[#7C3AED]" />
                                          <span>{label}</span>
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                    <EditableButtonControl
                                      buttonId="subjects_manage_delete"
                                      section="Subjects"
                                      defaultLabel="Delete"
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          disabled={subjectCatalogSaving || subjectsCatalog.length <= 1}
                                          onClick={() => void handleDeleteSubject(subject)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11.5px] font-bold text-[#DC2626] cursor-pointer disabled:opacity-45"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>{label}</span>
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      {filteredSubjects.map((subject) => {
                        const isYellow =
                          subject.gradient.includes('#FACC15') ||
                          subject.id === 'physical-education';
                        return (
                          <EditableButtonControl
                            key={subject.id}
                            buttonId={`subjects_card_${subject.id}`}
                            section="Subjects"
                            defaultLabel={subject.name}
                            wrapperClassName="relative block"
                            pencilClassName="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-md border border-slate-300/90 bg-white/95 text-slate-700 hover:text-indigo-700 hover:bg-white shadow-sm transition cursor-pointer"
                          >
                            {(label) => (
                              <button
                                type="button"
                                onClick={() => handleOpenSubject(subject.id)}
                                className={`group w-full rounded-xl px-3 py-4 flex items-center gap-2.5 text-left shadow-sm hover:brightness-105 cursor-pointer overflow-hidden ${
                                  isYellow ? 'text-[#0F172A]' : 'text-white'
                                }`}
                                style={{ background: subject.gradient }}
                              >
                                <SubjectCardLogo iconKey={subject.iconKey} size="sm" />
                                <span
                                  className={`text-[11.5px] xl:text-[12.5px] font-bold leading-none whitespace-nowrap tracking-tight ${
                                    isYellow ? 'text-[#0F172A]' : 'text-white'
                                  }`}
                                >
                                  {label}
                                </span>
                              </button>
                            )}
                          </EditableButtonControl>
                        );
                      })}
                      <EditableButtonControl
                        buttonId="subjects_card_evs_project"
                        section="EVS"
                        defaultLabel="EVS Project and Assignment"
                        wrapperClassName="relative block"
                        pencilClassName="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-md border border-slate-300/90 bg-white/95 text-slate-700 hover:text-indigo-700 hover:bg-white shadow-sm transition cursor-pointer"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('evs_project')}
                            className="group w-full rounded-xl px-3 py-4 flex items-center gap-2.5 text-left shadow-sm hover:brightness-105 cursor-pointer overflow-hidden text-white"
                            style={{
                              background:
                                'linear-gradient(135deg, #059669 0%, #047857 100%)',
                            }}
                          >
                            <SubjectLogo iconKey="evs" size="sm" />
                            <span className="text-[11.5px] xl:text-[12.5px] font-bold leading-tight tracking-tight text-white">
                              {label}
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  )}
                </section>
              )
            ) : isCustomMenuId(activeTab) ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <CustomTabContentView
                  tabId={activeTab}
                  tabTitle={resolveSidebarTabLabel(menuConfig, activeTab as SidebarMenuTabId)}
                  isAdmin={isAdmin}
                  onBack={() => handleSelectNav('dashboard')}
                  onOpenPdf={(filePath, title, bucket) =>
                    handleOpenHubFile(filePath, title, bucket)
                  }
                />
              </Suspense>
            ) : isAdmin && activeTab === 'dashboard_announcement' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminDashboardAnnouncementSection
                  config={dashboardAnnouncementConfig}
                  isAdmin={isAdmin}
                  onConfigChange={setDashboardAnnouncementConfig}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'audio_clip' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminAudioClipSection
                  config={audioClipConfig}
                  isAdmin={isAdmin}
                  onConfigChange={setAudioClipConfig}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'live_announcement' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminLiveAnnouncementSection
                  config={liveTickerConfig}
                  isAdmin={isAdmin}
                  onConfigChange={setLiveTickerConfig}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'advertisement' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminAdvertisementSection
                  isAdmin={isAdmin}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'mcq_instructions' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminMcqInstructionsSection
                  isAdmin={isAdmin}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'account_tracking' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminAccountTrackingSection
                  isAdmin={isAdmin}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : isAdmin && activeTab === 'security_alerts' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <AdminSecurityAlertsSection
                  isAdmin={isAdmin}
                  adminEmail={admin?.email}
                  onBack={() => handleSelectNav('dashboard')}
                  onUnreadCountChange={setUnreviewedSecurityAlertsCount}
                />
              </Suspense>
            ) : activeTab === 'founders_signature' ? (
              <Suspense fallback={<DashboardSubViewFallback />}>
                <FoundersSignatureSection isAdmin={isAdmin} />
              </Suspense>
            ) : activeTab === 'announcements' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('dashboard')}
                      className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                      aria-label="Back to Dashboard"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                      {isAdmin ? 'Announcements & Saved Drafts' : 'Announcements'}
                    </h2>
                    {!isAdmin && unreadApprovedAnnouncements.length > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EF4444] text-white tabular-nums">
                        {unreadApprovedAnnouncements.length} New
                      </span>
                    )}
                  </div>

                  {isAdmin ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <EditableButtonControl
                        buttonId="announcements_live_announcement"
                        section="Announcements"
                        defaultLabel="Live Announcement"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleSelectNav('live_announcement')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                          >
                            <Radio className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                      <EditableButtonControl
                        buttonId="announcements_saved_drafts"
                        section="Announcements"
                        defaultLabel="Saved Drafts"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => setShowDraftsSection((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                          >
                            <Bookmark className="w-3.5 h-3.5 text-[#7C3AED]" />
                            <span>
                              {label} ({contentDrafts.length})
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  ) : (
                    isApprovedStudent &&
                    unreadApprovedAnnouncements.length > 0 && (
                      <EditableButtonControl
                        buttonId="announcements_mark_all_read"
                        section="Announcements"
                        defaultLabel="Mark all as read"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={handleMarkAllAnnouncementsAsRead}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#7C3AED] dark:text-[#C4B5FD] hover:border-[#7C3AED]/50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                    )
                  )}
                </div>

                {isAdmin ? (
                  <>
                    {announcementFeedback && (
                      <div
                        className={`rounded-xl px-3.5 py-2 text-[12.5px] font-medium border ${
                          announcementFeedback.type === 'error'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {announcementFeedback.text}
                      </div>
                    )}

                    {/* Admin Announcement Composer Box */}
                    <form
                      onSubmit={handlePublishDirectAnnouncement}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                    >
                      <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-[#7C3AED]" />
                        <span>Write Announcement</span>
                      </div>
                      <input
                        type="text"
                        value={newAnnouncementTitle}
                        onChange={(e) => setNewAnnouncementTitle(e.target.value)}
                        placeholder="Title (Optional)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                      />
                      <RichTextEditor
                        value={newAnnouncementText}
                        onChange={setNewAnnouncementText}
                        placeholder="Write announcement message for students (shows immediately in Student Dashboard popup)..."
                        minRows={3}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-slate-200 hover:border-[#7C3AED]/50 cursor-pointer max-w-[260px]">
                            <Paperclip className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                            <span className="truncate">
                              {newAnnouncementFile?.name || 'Add Attachment (Optional)'}
                            </span>
                            <input
                              type="file"
                              onChange={(e) =>
                                setNewAnnouncementFile(e.target.files?.[0] || null)
                              }
                              className="sr-only"
                            />
                          </label>
                          {newAnnouncementFile && (
                            <button
                              type="button"
                              onClick={() => setNewAnnouncementFile(null)}
                              aria-label="Remove attachment"
                              className="p-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <EditableButtonControl
                          buttonId="announcements_publish"
                          section="Announcements"
                          defaultLabel="PUBLISH"
                        >
                          {(label) => (
                            <button
                              type="submit"
                              disabled={publishingAnnouncement}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                              style={{
                                background:
                                  'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                              }}
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{publishingAnnouncement ? 'Publishing...' : label}</span>
                            </button>
                          )}
                        </EditableButtonControl>
                      </div>
                    </form>

                    {/* Saved Drafts (Admins Only) */}
                    {showDraftsSection && (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Bookmark className="w-4 h-4 text-[#7C3AED]" />
                            <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                              Saved Drafts ({contentDrafts.length})
                            </h3>
                          </div>
                          <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
                            Visible to Admins only until published
                          </span>
                        </div>

                        {draftFeedback && (
                          <div
                            className={`rounded-xl px-3 py-2 text-[12px] font-medium border ${
                              draftFeedback.type === 'error'
                                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {draftFeedback.text}
                          </div>
                        )}

                        {draftsLoading ? (
                          <p className="text-[12.5px] text-[#64748B] dark:text-slate-300">
                            Loading saved drafts...
                          </p>
                        ) : contentDrafts.length === 0 ? (
                          <p className="text-[12.5px] text-[#64748B] dark:text-slate-300">
                            No saved drafts yet. When you choose &ldquo;Save As Draft&rdquo; in any upload dialog, it will appear here.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {contentDrafts.map((draft) => {
                              const isBusy = draftActionId === draft.id;
                              const isEditingThis = editingDraftId === draft.id;
                              const meta = draft.metadata || {};
                              const fileName =
                                typeof meta.file_name === 'string' ? meta.file_name : '';

                              return (
                                <div
                                  key={draft.id}
                                  className="rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] p-3 space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
                                        {draft.section_label}
                                      </span>
                                      {draft.subject_name && (
                                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-slate-200">
                                          {draft.subject_name}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                                      Draft (Hidden from Students)
                                    </span>
                                  </div>

                                  {isEditingThis ? (
                                    <div className="space-y-2">
                                      <input
                                        type="text"
                                        value={draftEditTitle}
                                        onChange={(e) => setDraftEditTitle(e.target.value)}
                                        placeholder="Draft title..."
                                        className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                                      />
                                      <RichTextEditor
                                        value={draftEditContent}
                                        onChange={setDraftEditContent}
                                        placeholder="Draft content or notes..."
                                        minRows={2}
                                      />
                                      <RichTextEditor
                                        value={draftEditAnnouncement}
                                        onChange={setDraftEditAnnouncement}
                                        placeholder="Planned announcement message for students..."
                                        minRows={2}
                                      />
                                      <div className="flex flex-wrap items-center gap-2">
                                        <EditableButtonControl
                                          buttonId="announcements_draft_save"
                                          section="Announcements"
                                          defaultLabel="Save Draft"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleSaveDraftEdit(draft.id)}
                                              className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                                              style={{
                                                background:
                                                  'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                              }}
                                            >
                                              {label}
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                        <EditableButtonControl
                                          buttonId="announcements_draft_cancel"
                                          section="Announcements"
                                          defaultLabel="Cancel"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => setEditingDraftId(null)}
                                              className="px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                                            >
                                              {label}
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
                                        {draft.title}
                                      </div>
                                      {draft.content && (
                                        <RichTextDisplay
                                          value={draft.content}
                                          className="text-[12.5px] text-[#475569] dark:text-slate-300"
                                        />
                                      )}
                                      {fileName && (
                                        <div className="flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-slate-300">
                                          <FileText className="w-3.5 h-3.5 text-[#7C3AED]" />
                                          <span className="truncate">{fileName}</span>
                                        </div>
                                      )}
                                      {draft.announcement_message && (
                                        <div className="text-[11.5px] text-[#64748B] dark:text-slate-300 flex flex-wrap items-baseline gap-1">
                                          <span>Planned announcement:</span>
                                          <RichTextDisplay value={draft.announcement_message} />
                                        </div>
                                      )}
                                      <div className="flex flex-wrap items-center gap-2 pt-1">
                                        <EditableButtonControl
                                          buttonId="announcements_draft_publish_now"
                                          section="Announcements"
                                          defaultLabel="Publish Now"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleStartPublishDraft(draft)}
                                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                                              style={{
                                                background:
                                                  'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                              }}
                                            >
                                              <Send className="w-3 h-3" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                        <EditableButtonControl
                                          buttonId="announcements_draft_edit"
                                          section="Announcements"
                                          defaultLabel="Edit"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => {
                                                setEditingDraftId(draft.id);
                                                setDraftEditTitle(draft.title);
                                                setDraftEditContent(draft.content);
                                                setDraftEditAnnouncement(draft.announcement_message);
                                              }}
                                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                                            >
                                              <Pencil className="w-3 h-3" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                        <EditableButtonControl
                                          buttonId="announcements_draft_discard"
                                          section="Announcements"
                                          defaultLabel="Discard"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleDiscardDraft(draft)}
                                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer disabled:opacity-50"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {announcementsLoading ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading announcements...
                      </p>
                    ) : pendingAnnouncements.length === 0 ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        No pending announcements.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingAnnouncements.map((item) => {
                          const isBusy = announcementActionId === item.id;
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
                                  {item.section_name}
                                </span>
                                <span className="text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24]">
                                  Pending
                                </span>
                              </div>
                              <RichTextEditor
                                value={pendingDrafts[item.id] ?? item.message}
                                onChange={(val) =>
                                  setPendingDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: val,
                                  }))
                                }
                                placeholder="Type announcement line to show students..."
                                minRows={2}
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <EditableButtonControl
                                  buttonId="announcements_pending_publish"
                                  section="Announcements"
                                  defaultLabel="PUBLISH"
                                >
                                  {(label) => (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleApproveAnnouncement(item)}
                                      className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                                      style={{
                                        background:
                                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                      }}
                                    >
                                      {label}
                                    </button>
                                  )}
                                </EditableButtonControl>
                                <EditableButtonControl
                                  buttonId="announcements_pending_reject"
                                  section="Announcements"
                                  defaultLabel="REJECT"
                                >
                                  {(label) => (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRejectAnnouncement(item.id)}
                                      className="px-4 py-1.5 rounded-full text-[12px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-60"
                                    >
                                      {label}
                                    </button>
                                  )}
                                </EditableButtonControl>
                                <EditableButtonControl
                                  buttonId="announcements_pending_delete"
                                  section="Announcements"
                                  defaultLabel="DELETE"
                                >
                                  {(label) => (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteAnnouncement(item)}
                                      className="px-4 py-1.5 rounded-full text-[12px] font-bold bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-60"
                                    >
                                      {label}
                                    </button>
                                  )}
                                </EditableButtonControl>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {managedAnnouncements.length > 0 && (
                      <div className="pt-2 space-y-2.5">
                        <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                          Announcements List
                        </h3>
                        <div className="space-y-2.5">
                          {managedAnnouncements.map((item) => {
                            const isBusy = announcementActionId === item.id;
                            const isEditingThis = editingAnnouncementId === item.id;
                            const isRevoked = item.status === 'rejected';
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
                                      {item.section_name || 'Announcement'}
                                    </span>
                                    {item.subject_name && (
                                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-slate-200">
                                        {item.subject_name}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {!isRevoked && !isAnnouncementWithin24Hours(item.created_at) && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                        Expired (&gt;24h — Hidden from Students)
                                      </span>
                                    )}
                                    <span
                                      className={`text-[11px] font-bold ${
                                        isRevoked
                                          ? 'text-[#EF4444]'
                                          : 'text-emerald-600 dark:text-emerald-400'
                                      }`}
                                    >
                                      {isRevoked ? 'Unpublished (Hidden)' : 'Published'}
                                    </span>
                                  </div>
                                </div>

                                {isEditingThis ? (
                                  <div className="space-y-2">
                                    <RichTextEditor
                                      value={editAnnouncementText}
                                      onChange={setEditAnnouncementText}
                                      placeholder="Edit announcement message..."
                                      minRows={2}
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-slate-200 cursor-pointer max-w-[240px]">
                                        <Paperclip className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                                        <span className="truncate">
                                          {editAnnouncementFile?.name ||
                                            (item.attachment_path && !removeEditAnnouncementFile
                                              ? `Replace: ${item.attachment_name || 'Attachment'}`
                                              : 'Add Attachment (Optional)')}
                                        </span>
                                        <input
                                          type="file"
                                          onChange={(e) => {
                                            setEditAnnouncementFile(e.target.files?.[0] || null);
                                            setRemoveEditAnnouncementFile(false);
                                          }}
                                          className="sr-only"
                                        />
                                      </label>
                                      {item.attachment_path && !removeEditAnnouncementFile && !editAnnouncementFile && (
                                        <EditableButtonControl
                                          buttonId="announcements_edit_remove_attachment"
                                          section="Announcements"
                                          defaultLabel="Remove Attachment"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() => setRemoveEditAnnouncementFile(true)}
                                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer"
                                            >
                                              {label}
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      )}
                                      {editAnnouncementFile && (
                                        <EditableButtonControl
                                          buttonId="announcements_edit_clear_file"
                                          section="Announcements"
                                          defaultLabel="Clear File"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() => setEditAnnouncementFile(null)}
                                              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] cursor-pointer"
                                            >
                                              {label}
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <EditableButtonControl
                                        buttonId="announcements_edit_save"
                                        section="Announcements"
                                        defaultLabel="SAVE"
                                      >
                                        {(label) => (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              handleSaveEditedAnnouncement(item)
                                            }
                                            className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                                            style={{
                                              background:
                                                'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                            }}
                                          >
                                            {label}
                                          </button>
                                        )}
                                      </EditableButtonControl>
                                      <EditableButtonControl
                                        buttonId="announcements_edit_cancel"
                                        section="Announcements"
                                        defaultLabel="CANCEL"
                                      >
                                        {(label) => (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => {
                                              setEditingAnnouncementId(null);
                                              setEditAnnouncementText('');
                                              setEditAnnouncementFile(null);
                                              setRemoveEditAnnouncementFile(false);
                                            }}
                                            className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                                          >
                                            {label}
                                          </button>
                                        )}
                                      </EditableButtonControl>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {item.title && item.title !== item.message && (
                                      <div className="text-[12px] font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                                        {item.title}
                                      </div>
                                    )}
                                    <RichTextDisplay
                                      value={item.message}
                                      className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white"
                                    />
                                    {item.attachment_path && (
                                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569] dark:text-slate-300">
                                          <Paperclip className="w-3.5 h-3.5 text-[#7C3AED]" />
                                          <span className="truncate max-w-[240px]">
                                            {item.attachment_name || 'Attachment'}
                                          </span>
                                        </span>
                                        <EditableButtonControl
                                          buttonId={`announcements_managed_${item.id}__view`}
                                          section="Announcements"
                                          defaultLabel="View"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleOpenHubFile(
                                                  item.attachment_path!,
                                                  item.attachment_name || 'Attachment',
                                                  item.attachment_bucket
                                                )
                                              }
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                                            >
                                              <Eye className="w-3 h-3 text-[#7C3AED]" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                        <EditableButtonControl
                                          buttonId={`announcements_managed_${item.id}__download`}
                                          section="Announcements"
                                          defaultLabel="Download"
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                downloadHubFile(
                                                  item.attachment_path!,
                                                  item.attachment_name || 'Attachment',
                                                  item.attachment_bucket
                                                )
                                              }
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                                            >
                                              <Download className="w-3 h-3" />
                                              <span>{label}</span>
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      </div>
                                    )}
                                  </>
                                )}

                                {!isEditingThis && (
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <EditableButtonControl
                                      buttonId={
                                        isRevoked
                                          ? 'announcements_managed_publish'
                                          : 'announcements_managed_published_hide'
                                      }
                                      section="Announcements"
                                      defaultLabel={isRevoked ? 'PUBLISH' : 'PUBLISHED (HIDE)'}
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            isRevoked
                                              ? handleApproveAgainAnnouncement(item)
                                              : handleRevokeAnnouncement(item.id)
                                          }
                                          className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-45"
                                          style={{
                                            background: isRevoked
                                              ? 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)'
                                              : 'linear-gradient(90deg, #059669 0%, #10B981 100%)',
                                          }}
                                        >
                                          {label}
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                    <EditableButtonControl
                                      buttonId="announcements_managed_edit"
                                      section="Announcements"
                                      defaultLabel="EDIT"
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => {
                                            setEditingAnnouncementId(item.id);
                                            setEditAnnouncementText(item.message);
                                            setEditAnnouncementFile(null);
                                            setRemoveEditAnnouncementFile(false);
                                          }}
                                          className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-60"
                                        >
                                          {label}
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                    <EditableButtonControl
                                      buttonId="announcements_managed_delete"
                                      section="Announcements"
                                      defaultLabel="DELETE"
                                    >
                                      {(label) => (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleDeleteAnnouncement(item)}
                                          className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-45"
                                        >
                                          {label}
                                        </button>
                                      )}
                                    </EditableButtonControl>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                ) : !isApprovedStudent ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    Only approved students can view announcements.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {announcementsLoading ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading announcements...
                      </p>
                    ) : approvedAnnouncements.length === 0 ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        No announcements in the last 24 hours.
                      </p>
                    ) : (
                      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] divide-y divide-[#E2E8F0] dark:divide-[#253066] overflow-hidden">
                        {approvedAnnouncements.map((item) => {
                      const isUnread = !readAnnouncementIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`w-full px-4 py-3 space-y-2 transition-colors ${
                            isUnread ? 'bg-[#7C3AED]/[0.05] dark:bg-[#7C3AED]/[0.12]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleNavigateFromAnnouncement(item)}
                            className="w-full text-left flex items-center justify-between gap-3 hover:opacity-90 cursor-pointer"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {isUnread && (
                                  <span
                                    aria-label="Unread announcement"
                                    className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0"
                                  />
                                )}
                                {item.section_name && (
                                  <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
                                    {item.section_name}
                                  </span>
                                )}
                                {item.subject_name && (
                                  <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-slate-200">
                                    {item.subject_name}
                                  </span>
                                )}
                              </div>
                              <RichTextDisplay
                                value={item.message}
                                className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white break-words"
                              />
                              {item.title && item.title !== item.message && (
                                <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                                  {item.title}
                                </div>
                              )}
                            </div>
                            <ArrowRight className="w-4 h-4 text-[#7C3AED] shrink-0" />
                          </button>

                          {item.attachment_path && (
                            <div className="flex flex-wrap items-center gap-2 pl-0.5">
                              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569] dark:text-slate-300">
                                <Paperclip className="w-3.5 h-3.5 text-[#7C3AED]" />
                                <span className="truncate max-w-[240px]">
                                  {item.attachment_name || 'Attachment'}
                                </span>
                              </span>
                              <EditableButtonControl
                                buttonId={`announcements_student_${item.id}__view_attachment`}
                                section="Announcements"
                                defaultLabel="View Attachment"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenHubFile(
                                        item.attachment_path!,
                                        item.attachment_name || 'Attachment',
                                        item.attachment_bucket
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3 text-[#7C3AED]" />
                                    <span>{label}</span>
                                  </button>
                                )}
                              </EditableButtonControl>
                            </div>
                          )}
                        </div>
                      );
                    })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : activeTab === 'svv' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('dashboard')}
                    className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                    aria-label="Back to Dashboard"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                    Somaiya SVV Login
                  </h2>
                </div>
                <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                        Student SVV Login
                      </div>
                      <div className="text-[12.5px] text-[#64748B] dark:text-slate-300">
                        Open Official Portal
                      </div>
                    </div>
                  </div>
                  <EditableButtonControl
                    buttonId="svv_open_official_portal"
                    section="Somaiya SVV Login"
                    defaultLabel="Open Official Portal"
                  >
                    {(label) => (
                      <a
                        href="https://myaccount.somaiya.edu/#/login"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-bold text-white shrink-0"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        <span>{label}</span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    )}
                  </EditableButtonControl>
                </div>
              </section>
            ) : activeTab === 'queries' ? (
              (() => {
                const groupedByStudentGlobal = new Map<string, StudentQueryRecord[]>();
                if (isSuperAdmin) {
                  for (const q of privateQueries) {
                    const arr = groupedByStudentGlobal.get(q.student_id) || [];
                    arr.push(q);
                    groupedByStudentGlobal.set(q.student_id, arr);
                  }
                }
                const normalizedSearchGlobal = querySearch.trim().toLowerCase();
                const allThreadIdsGlobal = isSuperAdmin
                  ? Array.from(groupedByStudentGlobal.keys()).sort((a, b) => {
                      const listA = groupedByStudentGlobal.get(a) || [];
                      const listB = groupedByStudentGlobal.get(b) || [];
                      const latestA = Math.max(
                        ...listA.map((item) => new Date(item.replied_at || item.created_at).getTime())
                      );
                      const latestB = Math.max(
                        ...listB.map((item) => new Date(item.replied_at || item.created_at).getTime())
                      );
                      return latestB - latestA;
                    })
                  : [];
                const filteredIdsGlobal =
                  isSuperAdmin && normalizedSearchGlobal
                    ? allThreadIdsGlobal.filter((sid) => {
                        const sProfile = studentNameMap.get(sid);
                        const list = groupedByStudentGlobal.get(sid) || [];
                        const hay = [
                          sProfile?.full_name || 'Student',
                          sProfile?.email || '',
                          sProfile?.division || '',
                          sProfile?.roll_no || '',
                          ...list.map((m) => `${m.subject} ${m.message} ${m.admin_reply}`),
                        ]
                          .join(' ')
                          .toLowerCase();
                        return hay.includes(normalizedSearchGlobal);
                      })
                    : allThreadIdsGlobal;
                const activeThreadStudentIdGlobal =
                  isSuperAdmin &&
                  selectedQueryStudentId &&
                  groupedByStudentGlobal.has(selectedQueryStudentId)
                    ? selectedQueryStudentId
                    : filteredIdsGlobal[0] || allThreadIdsGlobal[0] || null;
                const activeThreadRawGlobal = activeThreadStudentIdGlobal
                  ? groupedByStudentGlobal.get(activeThreadStudentIdGlobal) || []
                  : [];
                const activeThreadGlobal = sortStudentQueriesChronological(activeThreadRawGlobal);
                const defaultTargetQueryGlobal =
                  [...activeThreadGlobal]
                    .reverse()
                    .find(
                      (item) =>
                        !item.admin_reply.trim() &&
                        !item.admin_attachment_path &&
                        item.admin_replies.length === 0
                    ) ||
                  activeThreadGlobal[activeThreadGlobal.length - 1] ||
                  null;
                const resolvedTargetQueryGlobal =
                  (activeReplyQueryId &&
                    activeThreadGlobal.find((item) => item.id === activeReplyQueryId)) ||
                  defaultTargetQueryGlobal;
                const activeAdminHeaderFile = resolvedTargetQueryGlobal
                  ? adminReplyFiles[resolvedTargetQueryGlobal.id] || null
                  : null;
                const activeComposerFile = isSuperAdmin ? activeAdminHeaderFile : studentQueryFile;

                return (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-hidden">
                {/* Header: Back arrow + Attachment Button replacing left title */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('dashboard')}
                      className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer border border-[#E2E8F0]/70 dark:border-[#253066]"
                      aria-label="Back to Dashboard"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <input
                      ref={headerAttachInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        e.target.value = '';
                        void handleSelectDoubtComposerFile(
                          file,
                          isSuperAdmin ? resolvedTargetQueryGlobal?.id : undefined
                        );
                      }}
                    />

                    <EditableButtonControl
                      buttonId="doubt_desk_attachment_btn"
                      section="Doubt Desk"
                      defaultLabel="Attachment (JPG / PNG / PDF)"
                    >
                      {(label) => (
                        <button
                          type="button"
                          disabled={isSuperAdmin && !resolvedTargetQueryGlobal}
                          onClick={() => headerAttachInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Paperclip className="w-4 h-4 text-[#7C3AED]" />
                          <span>{label}</span>
                        </button>
                      )}
                    </EditableButtonControl>

                    {activeComposerFile && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#7C3AED]/12 border border-[#7C3AED]/30 text-[11.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] max-w-[240px]">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{activeComposerFile.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (isSuperAdmin && resolvedTargetQueryGlobal) {
                              setAdminReplyFiles((prev) => ({
                                ...prev,
                                [resolvedTargetQueryGlobal.id]: null,
                              }));
                            } else {
                              setStudentQueryFile(null);
                            }
                          }}
                          aria-label="Remove selected attachment"
                          className="p-0.5 rounded hover:bg-[#7C3AED]/20 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {queryFeedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-[12px] font-medium border shrink-0 ${
                      queryFeedback.type === 'error'
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {queryFeedback.text}
                  </div>
                )}

                {isAdmin && !isSuperAdmin ? (
                  <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                    Student queries are visible only to Super Admin (Nayan).
                  </div>
                ) : isSuperAdmin ? (
                  (() => {
                    const groupedByStudent = groupedByStudentGlobal;
                    const allThreadStudentIds = allThreadIdsGlobal;
                    const filteredStudentIds = filteredIdsGlobal;
                    const activeThreadStudentId = activeThreadStudentIdGlobal;
                    const activeThread = activeThreadGlobal;
                    const activeStudentProfile = activeThreadStudentId
                      ? studentNameMap.get(activeThreadStudentId)
                      : undefined;
                    const resolvedTargetQuery = resolvedTargetQueryGlobal;

                    if (queriesLoading) {
                      return (
                        <div className="py-10 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                          Loading student chats...
                        </div>
                      );
                    }

                    if (allThreadStudentIds.length === 0) {
                      return (
                        <div className="rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300 shadow-[0_10px_25px_-12px_rgba(15,23,42,0.18)]">
                          No student messages received yet.
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 flex-1 min-h-0">
                        {/* Left Side: Students & Latest Messages */}
                        <div className="md:col-span-5 lg:col-span-4 flex flex-col min-h-[240px] md:min-h-0 rounded-2xl bg-gradient-to-b from-[#F8FAFC] to-[#EEF2F7] dark:from-[#161F4D] dark:to-[#0F173B] border border-[#E2E8F0] dark:border-[#2B3775] shadow-[0_14px_30px_-14px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_16px_32px_-14px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
                          <div className="p-3 border-b border-[#E2E8F0] dark:border-[#27336D] space-y-2 shrink-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">
                                Students ({allThreadStudentIds.length})
                              </span>
                              {unrepliedQueriesCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold shadow-sm">
                                  {unrepliedQueriesCount} Pending
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={querySearch}
                                onChange={(e) => setQuerySearch(e.target.value)}
                                placeholder="Search student or message..."
                                className="w-full h-8.5 pl-8 pr-3 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] text-[#0F172A] dark:text-white shadow-inner"
                              />
                            </div>
                          </div>

                          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
                            {filteredStudentIds.length === 0 ? (
                              <div className="py-6 text-center text-[12px] text-[#64748B] dark:text-slate-300">
                                No matching student chats.
                              </div>
                            ) : (
                              filteredStudentIds.map((sid) => {
                                const list = groupedByStudent.get(sid) || [];
                                const chronological = sortStudentQueriesChronological(list);
                                const latestItem = chronological[chronological.length - 1];
                                const sProfile = studentNameMap.get(sid);
                                const pendingCount = list.filter(
                                  (item) =>
                                    !item.admin_reply.trim() &&
                                    !item.admin_attachment_path &&
                                    item.admin_replies.length === 0
                                ).length;
                                const isSelected = sid === activeThreadStudentId;
                                const studentInitials = (sProfile?.full_name || 'S')
                                  .split(/\s+/)
                                  .slice(0, 2)
                                  .map((p) => p[0]?.toUpperCase() || '')
                                  .join('');

                                return (
                                  <button
                                    key={sid}
                                    type="button"
                                    onClick={() => {
                                      setSelectedQueryStudentId(sid);
                                      setActiveReplyQueryId(null);
                                    }}
                                    className={`w-full rounded-xl p-2.5 text-left border transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-white dark:bg-[#1E2A63] border-[#7C3AED] shadow-[0_10px_22px_-10px_rgba(124,58,237,0.45),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_10px_22px_-10px_rgba(124,58,237,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] -translate-y-[1px]'
                                        : 'bg-white/80 dark:bg-[#11183C]/85 border-[#E2E8F0] dark:border-[#253066] shadow-[0_4px_12px_-6px_rgba(15,23,42,0.15)] hover:border-[#7C3AED]/50'
                                    }`}
                                  >
                                    <div className="flex items-start gap-2.5">
                                      <div
                                        className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-[11.5px] font-bold text-white shadow-[0_6px_12px_-4px_rgba(124,58,237,0.55)]"
                                        style={{
                                          background:
                                            'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                                        }}
                                      >
                                        {studentInitials || 'ST'}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                                            {sProfile?.full_name || 'Student'}
                                          </span>
                                          {pendingCount > 0 && (
                                            <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[9.5px] font-bold shrink-0">
                                              {pendingCount} New
                                            </span>
                                          )}
                                        </div>
                                        {(sProfile?.division || sProfile?.roll_no) && (
                                          <div className="text-[10.5px] font-medium text-[#7C3AED] dark:text-[#C4B5FD] truncate">
                                            {[
                                              sProfile?.division ? `Div ${sProfile.division}` : '',
                                              sProfile?.roll_no
                                                ? `Roll ${sProfile.roll_no}`
                                                : '',
                                            ]
                                              .filter(Boolean)
                                              .join(' • ')}
                                          </div>
                                        )}
                                        <p className="text-[11.5px] text-[#475569] dark:text-slate-300 truncate mt-0.5">
                                          {latestItem?.message ||
                                            (latestItem?.student_attachment_name
                                              ? `Attachment: ${latestItem.student_attachment_name}`
                                              : 'No messages')}
                                        </p>
                                      </div>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Right Side: Selected Student Full Chat & Replies */}
                        <div className="md:col-span-7 lg:col-span-8 flex flex-col min-h-[380px] md:min-h-0 rounded-2xl bg-gradient-to-b from-[#F8FAFC] via-[#F1F5F9] to-[#EAEFF6] dark:from-[#151E4A] dark:via-[#11183C] dark:to-[#0C1230] border border-[#E2E8F0] dark:border-[#2B3775] shadow-[0_18px_36px_-16px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[0_18px_36px_-14px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
                          {/* Chat Header */}
                          <div className="px-4 py-3 bg-white/90 dark:bg-[#161F4D]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#27336D] flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-[12px] font-bold text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.55)]"
                                style={{
                                  background:
                                    'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                                }}
                              >
                                {(activeStudentProfile?.full_name || 'S')
                                  .split(/\s+/)
                                  .slice(0, 2)
                                  .map((p) => p[0]?.toUpperCase() || '')
                                  .join('') || 'ST'}
                              </div>
                              <div className="min-w-0">
                                <div className="text-[14px] font-bold text-[#0F172A] dark:text-white truncate">
                                  {activeStudentProfile?.full_name || 'Student'}
                                </div>
                                <div className="text-[11px] text-[#64748B] dark:text-slate-300 truncate">
                                  {[
                                    activeStudentProfile?.division
                                      ? `Div ${activeStudentProfile.division}`
                                      : '',
                                    activeStudentProfile?.roll_no
                                      ? `Roll ${activeStudentProfile.roll_no}`
                                      : '',
                                    activeStudentProfile?.email || '',
                                  ]
                                    .filter(Boolean)
                                    .join(' • ') || `${activeThread.length} message(s)`}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#C4B5FD] text-[11px] font-bold shrink-0">
                              {activeThread.length}{' '}
                              {activeThread.length === 1 ? 'Message' : 'Messages'}
                            </span>
                          </div>

                          {/* Chronological 2-Side Chat Bubbles */}
                          <div
                            ref={adminChatScrollRef}
                            className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3.5"
                          >
                            {activeThread.map((q) => {
                              const adminRepliesToRender =
                                q.admin_replies.length > 0
                                  ? q.admin_replies
                                  : q.admin_reply.trim() || q.admin_attachment_path
                                  ? [
                                      {
                                        id: `fallback-${q.id}`,
                                        text: q.admin_reply,
                                        created_at: q.replied_at || q.created_at,
                                        attachment_path: q.admin_attachment_path,
                                        attachment_name: q.admin_attachment_name,
                                        attachment_type: q.admin_attachment_type,
                                        attachment_bucket: q.admin_attachment_bucket,
                                      },
                                    ]
                                  : [];
                              const hasReply = adminRepliesToRender.length > 0;
                              const isTarget = resolvedTargetQuery?.id === q.id;
                              const studentAttKey = q.student_attachment_path
                                ? `${q.student_attachment_bucket || ''}::${q.student_attachment_path}`
                                : '';
                              const studentImgUrl = studentAttKey
                                ? doubtAttachmentUrls[studentAttKey]
                                : '';
                              return (
                                <div key={q.id} className="space-y-2.5">
                                  {/* Student Message (Left Side) */}
                                  <div className="flex justify-start">
                                    <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-tl-md bg-white/95 dark:bg-[#182256] border border-[#E2E8F0] dark:border-[#2E3B7D] px-3.5 py-2.5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_12px_24px_-12px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] space-y-1.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[11px] font-bold text-[#0F172A] dark:text-white">
                                            {activeStudentProfile?.full_name || 'Student'}
                                          </span>
                                          {q.subject && q.subject !== 'General' && (
                                            <span className="px-2 py-0.5 rounded-full bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#C4B5FD] text-[10px] font-bold">
                                              {q.subject}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      {q.message && (
                                        <p className="text-[13px] leading-relaxed text-[#0F172A] dark:text-white whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                          {q.message}
                                        </p>
                                      )}
                                      {q.student_attachment_path && (
                                        <div className="pt-1">
                                          {q.student_attachment_type === 'image' ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleOpenDoubtAttachment(
                                                  q.student_attachment_path!,
                                                  q.student_attachment_name || 'Student Image',
                                                  'image',
                                                  q.student_attachment_bucket
                                                )
                                              }
                                              onContextMenu={(e) => e.preventDefault()}
                                              className="block rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#2E3B7D] cursor-pointer"
                                            >
                                              {studentImgUrl ? (
                                                <img
                                                  src={studentImgUrl}
                                                  alt={q.student_attachment_name || 'Student attachment'}
                                                  draggable={false}
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="max-h-48 max-w-[240px] object-cover select-none"
                                                />
                                              ) : (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                                                  <Eye className="w-3.5 h-3.5" />
                                                  <span>
                                                    View Image: {q.student_attachment_name || 'Image'}
                                                  </span>
                                                </span>
                                              )}
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleOpenDoubtAttachment(
                                                  q.student_attachment_path!,
                                                  q.student_attachment_name || 'Student Document.pdf',
                                                  'pdf',
                                                  q.student_attachment_bucket
                                                )
                                              }
                                              onContextMenu={(e) => e.preventDefault()}
                                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                                            >
                                              <FileText className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                                              <span className="truncate max-w-[200px]">
                                                {q.student_attachment_name || 'Attachment.pdf'}
                                              </span>
                                              <Eye className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-0.5">
                                        {!hasReply && (
                                          <EditableButtonControl
                                            buttonId="doubt_desk_add_attachment"
                                            section="Doubt Desk"
                                            defaultLabel="Add Attachment"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingDoubtAttachment({
                                                    queryId: q.id,
                                                    file: null,
                                                  })
                                                }
                                                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline cursor-pointer"
                                              >
                                                <Plus className="w-3 h-3" />
                                                <span>{label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        )}
                                        <EditableButtonControl
                                          buttonId={isTarget ? 'doubt_desk_replying_below' : 'doubt_desk_reply'}
                                          section="Doubt Desk"
                                          defaultLabel={isTarget ? 'Replying Below' : 'Reply'}
                                        >
                                          {(label) => (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setActiveReplyQueryId(q.id);
                                                window.setTimeout(
                                                  () => adminReplyInputRef.current?.focus(),
                                                  20
                                                );
                                              }}
                                              className={`text-[10.5px] font-bold cursor-pointer transition-colors ${
                                                isTarget
                                                  ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                                                  : 'text-[#64748B] dark:text-slate-300 hover:text-[#7C3AED]'
                                              }`}
                                            >
                                              {label}
                                            </button>
                                          )}
                                        </EditableButtonControl>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Nayan's Replies (Right Side — Permanent Sequential Bubbles, No Delete) */}
                                  {adminRepliesToRender.map((rep) => {
                                    const repAttKey = rep.attachment_path
                                      ? `${rep.attachment_bucket || ''}::${rep.attachment_path}`
                                      : '';
                                    const repImgUrl = repAttKey ? doubtAttachmentUrls[repAttKey] : '';
                                    const isAddingToThisReply =
                                      editingDoubtAttachment?.queryId === q.id &&
                                      editingDoubtAttachment.replyId === rep.id;

                                    return (
                                      <div key={rep.id} className="flex justify-end">
                                        <div
                                          className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-tr-md px-3.5 py-2.5 text-white border border-white/25 shadow-[0_12px_26px_-10px_rgba(124,58,237,0.6),inset_0_1px_0_rgba(255,255,255,0.3)] space-y-1.5"
                                          style={{
                                            background:
                                              'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                                          }}
                                        >
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-[11px] font-bold text-white/95">
                                              Nayan (You)
                                            </span>
                                            {!rep.attachment_path && !isAddingToThisReply && (
                                              <EditableButtonControl
                                                buttonId="doubt_desk_add_attachment"
                                                section="Doubt Desk"
                                                defaultLabel="Add Attachment"
                                                pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
                                              >
                                                {(label) => (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setEditingDoubtAttachment({
                                                        queryId: q.id,
                                                        replyId: rep.id,
                                                        file: null,
                                                      })
                                                    }
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white cursor-pointer"
                                                  >
                                                    <Plus className="w-2.5 h-2.5" />
                                                    <span>{label}</span>
                                                  </button>
                                                )}
                                              </EditableButtonControl>
                                            )}
                                          </div>

                                          {isAddingToThisReply && editingDoubtAttachment ? (
                                            <div className="rounded-xl bg-black/25 p-2.5 space-y-2">
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold text-white cursor-pointer">
                                                  <Paperclip className="w-3 h-3" />
                                                  <span>
                                                    {editingDoubtAttachment.file
                                                      ? editingDoubtAttachment.file.name
                                                      : 'Choose JPG / PNG / PDF'}
                                                  </span>
                                                  <input
                                                    type="file"
                                                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                                                    className="sr-only"
                                                    onChange={async (e) => {
                                                      const f = e.target.files?.[0] || null;
                                                      e.target.value = '';
                                                      if (!f) return;
                                                      const check = await validateDoubtAttachmentFile(f);
                                                      if (!check.valid) {
                                                        setQueryFeedback({
                                                          type: 'error',
                                                          text:
                                                            check.error ||
                                                            'Only JPG, PNG images and PDF files are allowed.',
                                                        });
                                                        return;
                                                      }
                                                      setEditingDoubtAttachment((prev) =>
                                                        prev ? { ...prev, file: f } : prev
                                                      );
                                                    }}
                                                  />
                                                </label>
                                              </div>
                                              <div className="flex items-center justify-end gap-1.5">
                                                <EditableButtonControl
                                                  buttonId="doubt_desk_attachment_cancel"
                                                  section="Doubt Desk"
                                                  defaultLabel="Cancel"
                                                  pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
                                                >
                                                  {(label) => (
                                                    <button
                                                      type="button"
                                                      onClick={() => setEditingDoubtAttachment(null)}
                                                      className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white cursor-pointer"
                                                    >
                                                      {label}
                                                    </button>
                                                  )}
                                                </EditableButtonControl>
                                                <EditableButtonControl
                                                  buttonId="doubt_desk_attachment_save"
                                                  section="Doubt Desk"
                                                  defaultLabel="Save"
                                                  pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
                                                >
                                                  {(label) => (
                                                    <button
                                                      type="button"
                                                      disabled={savingDoubtAttachment || !editingDoubtAttachment.file}
                                                      onClick={() => void handleSaveDoubtAttachmentEdit(q)}
                                                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                                    >
                                                      <Check className="w-3 h-3" />
                                                      <span>{savingDoubtAttachment ? 'Saving...' : label}</span>
                                                    </button>
                                                  )}
                                                </EditableButtonControl>
                                              </div>
                                            </div>
                                          ) : null}

                                          {rep.text && (
                                            <p className="text-[13px] leading-relaxed text-white whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                              {rep.text}
                                            </p>
                                          )}

                                          {rep.attachment_path && (
                                            <div className="pt-1">
                                              {rep.attachment_type === 'image' ? (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    void handleOpenDoubtAttachment(
                                                      rep.attachment_path!,
                                                      rep.attachment_name || 'Reply Image',
                                                      'image',
                                                      rep.attachment_bucket
                                                    )
                                                  }
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="block rounded-xl overflow-hidden border border-white/30 cursor-pointer"
                                                >
                                                  {repImgUrl ? (
                                                    <img
                                                      src={repImgUrl}
                                                      alt={rep.attachment_name || 'Reply attachment'}
                                                      draggable={false}
                                                      onContextMenu={(e) => e.preventDefault()}
                                                      className="max-h-48 max-w-[240px] object-cover select-none"
                                                    />
                                                  ) : (
                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold text-white">
                                                      <Eye className="w-3.5 h-3.5" />
                                                      <span>
                                                        View Image: {rep.attachment_name || 'Image'}
                                                      </span>
                                                    </span>
                                                  )}
                                                </button>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    void handleOpenDoubtAttachment(
                                                      rep.attachment_path!,
                                                      rep.attachment_name || 'Reply Document.pdf',
                                                      'pdf',
                                                      rep.attachment_bucket
                                                    )
                                                  }
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-[11.5px] font-semibold text-white hover:bg-white/25 cursor-pointer"
                                                >
                                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                                  <span className="truncate max-w-[200px]">
                                                    {rep.attachment_name || 'Attachment.pdf'}
                                                  </span>
                                                  <Eye className="w-3.5 h-3.5 shrink-0" />
                                                </button>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}

                                  {/* Add Attachment inline form when triggered from unanswered Student Bubble */}
                                  {editingDoubtAttachment?.queryId === q.id &&
                                    !editingDoubtAttachment.replyId && (
                                      <div className="flex justify-end">
                                        <div
                                          className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-tr-md px-3.5 py-2.5 text-white border border-white/25 shadow-[0_12px_26px_-10px_rgba(124,58,237,0.6),inset_0_1px_0_rgba(255,255,255,0.3)] space-y-2"
                                          style={{
                                            background:
                                              'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                                          }}
                                        >
                                          <span className="text-[11px] font-bold text-white/95 block">
                                            Nayan (You)
                                          </span>
                                          <div className="rounded-xl bg-black/25 p-2.5 space-y-2">
                                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold text-white cursor-pointer">
                                              <Paperclip className="w-3 h-3" />
                                              <span>
                                                {editingDoubtAttachment.file
                                                  ? editingDoubtAttachment.file.name
                                                  : 'Choose JPG / PNG / PDF'}
                                              </span>
                                              <input
                                                type="file"
                                                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                                                className="sr-only"
                                                onChange={async (e) => {
                                                  const f = e.target.files?.[0] || null;
                                                  e.target.value = '';
                                                  if (!f) return;
                                                  const check = await validateDoubtAttachmentFile(f);
                                                  if (!check.valid) {
                                                    setQueryFeedback({
                                                      type: 'error',
                                                      text:
                                                        check.error ||
                                                        'Only JPG, PNG images and PDF files are allowed.',
                                                    });
                                                    return;
                                                  }
                                                  setEditingDoubtAttachment((prev) =>
                                                    prev ? { ...prev, file: f } : prev
                                                  );
                                                }}
                                              />
                                            </label>
                                            <div className="flex items-center justify-end gap-1.5">
                                              <EditableButtonControl
                                                buttonId="doubt_desk_attachment_cancel"
                                                section="Doubt Desk"
                                                defaultLabel="Cancel"
                                                pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
                                              >
                                                {(label) => (
                                                  <button
                                                    type="button"
                                                    onClick={() => setEditingDoubtAttachment(null)}
                                                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white cursor-pointer"
                                                  >
                                                    {label}
                                                  </button>
                                                )}
                                              </EditableButtonControl>
                                              <EditableButtonControl
                                                buttonId="doubt_desk_attachment_save"
                                                section="Doubt Desk"
                                                defaultLabel="Save"
                                                pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
                                              >
                                                {(label) => (
                                                  <button
                                                    type="button"
                                                    disabled={savingDoubtAttachment || !editingDoubtAttachment.file}
                                                    onClick={() => void handleSaveDoubtAttachmentEdit(q)}
                                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                                  >
                                                    <Check className="w-3 h-3" />
                                                    <span>{savingDoubtAttachment ? 'Saving...' : label}</span>
                                                  </button>
                                                )}
                                              </EditableButtonControl>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Bottom Reply Composer */}
                          {resolvedTargetQuery && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSendAdminReply(
                                  resolvedTargetQuery.id,
                                  activeThreadStudentId || resolvedTargetQuery.student_id
                                );
                              }}
                              className="p-3 bg-white/95 dark:bg-[#161F4D]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#27336D] space-y-2 shrink-0"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-[#64748B] dark:text-slate-300 truncate">
                                  Replying to:{' '}
                                  <strong className="text-[#0F172A] dark:text-white">
                                    "{resolvedTargetQuery.message || resolvedTargetQuery.student_attachment_name || 'Attachment'}"
                                  </strong>
                                </span>
                                {activeReplyQueryId && (
                                  <EditableButtonControl
                                    buttonId="doubt_desk_reply_reset"
                                    section="Doubt Desk"
                                    defaultLabel="Reset"
                                  >
                                    {(label) => (
                                      <button
                                        type="button"
                                        onClick={() => setActiveReplyQueryId(null)}
                                        className="text-[11px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] shrink-0 cursor-pointer hover:underline"
                                      >
                                        {label}
                                      </button>
                                    )}
                                  </EditableButtonControl>
                                )}
                              </div>
                              <div className="flex items-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => headerAttachInputRef.current?.click()}
                                  title="Attach JPG, PNG, or PDF"
                                  className="h-10 px-3 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] hover:border-[#7C3AED] cursor-pointer shrink-0 flex items-center justify-center"
                                >
                                  <Paperclip className="w-4 h-4" />
                                </button>
                                <textarea
                                  ref={adminReplyInputRef}
                                  rows={1}
                                  value={adminReplyInputs[resolvedTargetQuery.id] ?? ''}
                                  onChange={(e) =>
                                    setAdminReplyInputs((prev) => ({
                                      ...prev,
                                      [resolvedTargetQuery.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      void handleSendAdminReply(
                                        resolvedTargetQuery.id,
                                        activeThreadStudentId || resolvedTargetQuery.student_id
                                      );
                                    }
                                  }}
                                  placeholder={`Reply to ${activeStudentProfile?.full_name || 'student'}...`}
                                  className="flex-1 min-h-[40px] max-h-28 px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] leading-snug text-[#0F172A] dark:text-white shadow-inner resize-none overflow-y-auto"
                                />
                                <EditableButtonControl
                                  buttonId="doubt_desk_admin_send"
                                  section="Doubt Desk"
                                  defaultLabel="Send"
                                >
                                  {(label) => (
                                    <button
                                      type="submit"
                                      disabled={replySubmittingId === resolvedTargetQuery.id}
                                      className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-[13px] font-bold text-white cursor-pointer disabled:opacity-60 shadow-[0_10px_20px_-8px_rgba(124,58,237,0.65)] active:translate-y-[1px] transition-transform shrink-0"
                                      style={{
                                        background:
                                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                      }}
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>
                                        {replySubmittingId === resolvedTargetQuery.id
                                          ? 'Sending...'
                                          : label}
                                      </span>
                                    </button>
                                  )}
                                </EditableButtonControl>
                              </div>
                            </form>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  (() => {
                    const studentChronological = sortStudentQueriesChronological(privateQueries);

                    return (
                      <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-gradient-to-b from-[#F8FAFC] via-[#F1F5F9] to-[#EAEFF6] dark:from-[#151E4A] dark:via-[#11183C] dark:to-[#0C1230] border border-[#E2E8F0] dark:border-[#2B3775] shadow-[0_18px_36px_-16px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_18px_36px_-14px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
                        {/* Chat Top Bar with Nayan */}
                        <div className="px-4 py-3 bg-white/90 dark:bg-[#161F4D]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#27336D] flex items-center justify-between gap-2 shrink-0">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-[13px] font-bold text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.55)]"
                              style={{
                                background:
                                  'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                              }}
                            >
                              NS
                            </div>
                            <div className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                              Nayan
                            </div>
                          </div>
                        </div>

                        {/* Student WhatsApp-Style Chat Thread */}
                        <div
                          ref={studentChatScrollRef}
                          className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3.5"
                        >
                          {queriesLoading ? (
                            <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                              Loading your messages...
                            </div>
                          ) : studentChronological.length === 0 ? (
                            <div className="rounded-2xl bg-white/80 dark:bg-[#161F4D]/80 border border-[#E2E8F0] dark:border-[#253066] py-10 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300 shadow-[0_8px_20px_-12px_rgba(15,23,42,0.18)]">
                              No messages yet. Send your first message to Nayan below.
                            </div>
                          ) : (
                            studentChronological.map((q) => {
                              const status = getStudentQueryStatus(q);
                              const adminRepliesToRender =
                                q.admin_replies.length > 0
                                  ? q.admin_replies
                                  : q.admin_reply.trim() || q.admin_attachment_path
                                  ? [
                                      {
                                        id: `fallback-${q.id}`,
                                        text: q.admin_reply,
                                        created_at: q.replied_at || q.created_at,
                                        attachment_path: q.admin_attachment_path,
                                        attachment_name: q.admin_attachment_name,
                                        attachment_type: q.admin_attachment_type,
                                        attachment_bucket: q.admin_attachment_bucket,
                                      },
                                    ]
                                  : [];
                              const studentAttKey = q.student_attachment_path
                                ? `${q.student_attachment_bucket || ''}::${q.student_attachment_path}`
                                : '';
                              const studentImgUrl = studentAttKey
                                ? doubtAttachmentUrls[studentAttKey]
                                : '';
                              return (
                                <div key={q.id} className="space-y-2.5">
                                  {/* Student's Own Message (Right Side) */}
                                  <div className="flex justify-end">
                                    <div
                                      className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-md px-3.5 py-2.5 text-white border border-white/25 shadow-[0_12px_26px_-10px_rgba(124,58,237,0.6),inset_0_1px_0_rgba(255,255,255,0.3)] space-y-1.5"
                                      style={{
                                        background:
                                          'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
                                      }}
                                    >
                                      {q.subject && q.subject !== 'General' && (
                                        <span className="inline-block px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold">
                                          {q.subject}
                                        </span>
                                      )}
                                      {q.message && (
                                        <p className="text-[13px] leading-relaxed text-white whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                          {q.message}
                                        </p>
                                      )}
                                      {q.student_attachment_path && (
                                        <div className="pt-0.5">
                                          {q.student_attachment_type === 'image' ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleOpenDoubtAttachment(
                                                  q.student_attachment_path!,
                                                  q.student_attachment_name || 'Your Image',
                                                  'image',
                                                  q.student_attachment_bucket
                                                )
                                              }
                                              onContextMenu={(e) => e.preventDefault()}
                                              className="block rounded-xl overflow-hidden border border-white/30 cursor-pointer"
                                            >
                                              {studentImgUrl ? (
                                                <img
                                                  src={studentImgUrl}
                                                  alt={q.student_attachment_name || 'Your attachment'}
                                                  draggable={false}
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="max-h-48 max-w-[240px] object-cover select-none"
                                                />
                                              ) : (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold text-white">
                                                  <Eye className="w-3.5 h-3.5" />
                                                  <span>
                                                    View Image: {q.student_attachment_name || 'Image'}
                                                  </span>
                                                </span>
                                              )}
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleOpenDoubtAttachment(
                                                  q.student_attachment_path!,
                                                  q.student_attachment_name || 'Document.pdf',
                                                  'pdf',
                                                  q.student_attachment_bucket
                                                )
                                              }
                                              onContextMenu={(e) => e.preventDefault()}
                                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-[11.5px] font-semibold text-white hover:bg-white/25 cursor-pointer"
                                            >
                                              <FileText className="w-3.5 h-3.5 shrink-0" />
                                              <span className="truncate max-w-[200px]">
                                                {q.student_attachment_name || 'Attachment.pdf'}
                                              </span>
                                              <Eye className="w-3.5 h-3.5 shrink-0" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      <div className="flex items-center justify-end gap-2 text-[10px] text-white/80">
                                        <span className="font-semibold">{status}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Nayan's Replies (Left Side — Permanent Sequential Bubbles) */}
                                  {adminRepliesToRender.map((rep, repIdx) => {
                                    const repAttKey = rep.attachment_path
                                      ? `${rep.attachment_bucket || ''}::${rep.attachment_path}`
                                      : '';
                                    const repImgUrl = repAttKey ? doubtAttachmentUrls[repAttKey] : '';
                                    const isLastReply = repIdx === adminRepliesToRender.length - 1;
                                    return (
                                      <div key={rep.id} className="flex justify-start">
                                        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tl-md bg-white/95 dark:bg-[#182256] border border-[#E2E8F0] dark:border-[#2E3B7D] px-3.5 py-2.5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_12px_24px_-12px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] space-y-1.5">
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-[11px] font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                                              Nayan
                                            </span>
                                            {isLastReply && !q.reply_seen_at && (
                                              <EditableButtonControl
                                                buttonId="doubt_desk_mark_read"
                                                section="Doubt Desk"
                                                defaultLabel="Mark Read"
                                              >
                                                {(label) => (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleDismissReplyNotification(q.id)
                                                    }
                                                    className="text-[10.5px] font-bold text-[#7C3AED] hover:underline cursor-pointer"
                                                  >
                                                    {label}
                                                  </button>
                                                )}
                                              </EditableButtonControl>
                                            )}
                                          </div>
                                          {rep.text && (
                                            <p className="text-[13px] leading-relaxed text-[#0F172A] dark:text-white whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                              {rep.text}
                                            </p>
                                          )}
                                          {rep.attachment_path && (
                                            <div className="pt-0.5">
                                              {rep.attachment_type === 'image' ? (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    void handleOpenDoubtAttachment(
                                                      rep.attachment_path!,
                                                      rep.attachment_name || 'Nayan Image',
                                                      'image',
                                                      rep.attachment_bucket
                                                    )
                                                  }
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="block rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#2E3B7D] cursor-pointer"
                                                >
                                                  {repImgUrl ? (
                                                    <img
                                                      src={repImgUrl}
                                                      alt={rep.attachment_name || 'Reply attachment'}
                                                      draggable={false}
                                                      onContextMenu={(e) => e.preventDefault()}
                                                      className="max-h-48 max-w-[240px] object-cover select-none"
                                                    />
                                                  ) : (
                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                                                      <Eye className="w-3.5 h-3.5" />
                                                      <span>
                                                        View Image: {rep.attachment_name || 'Image'}
                                                      </span>
                                                    </span>
                                                  )}
                                                </button>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    void handleOpenDoubtAttachment(
                                                      rep.attachment_path!,
                                                      rep.attachment_name || 'Reply Document.pdf',
                                                      'pdf',
                                                      rep.attachment_bucket
                                                    )
                                                  }
                                                  onContextMenu={(e) => e.preventDefault()}
                                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
                                                >
                                                  <FileText className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                                                  <span className="truncate max-w-[200px]">
                                                    {rep.attachment_name || 'Attachment.pdf'}
                                                  </span>
                                                  <Eye className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                                                </button>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Student Bottom Composer */}
                        <form
                          onSubmit={handleSubmitQuery}
                          className="p-3 bg-white/95 dark:bg-[#161F4D]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#27336D] shrink-0"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                            <input
                              type="text"
                              value={querySubjectInput}
                              onChange={(e) => setQuerySubjectInput(e.target.value)}
                              placeholder="Topic (Optional)"
                              className="sm:col-span-3 h-10 px-3 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white shadow-inner"
                            />
                            <div className="sm:col-span-9 flex items-end gap-2">
                              <button
                                type="button"
                                onClick={() => headerAttachInputRef.current?.click()}
                                title="Attach JPG, PNG, or PDF"
                                className="h-10 px-3 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD] hover:border-[#7C3AED] cursor-pointer shrink-0 flex items-center justify-center"
                              >
                                <Paperclip className="w-4 h-4" />
                              </button>
                              <textarea
                                ref={studentQueryInputRef}
                                rows={1}
                                value={queryInput}
                                onChange={(e) => setQueryInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void handleSubmitQuery(e as unknown as FormEvent);
                                  }
                                }}
                                placeholder="Type your message to Nayan..."
                                className="flex-1 min-h-[40px] max-h-28 px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] leading-snug text-[#0F172A] dark:text-white shadow-inner resize-none overflow-y-auto"
                              />
                              <EditableButtonControl
                                buttonId="doubt_desk_student_send"
                                section="Doubt Desk"
                                defaultLabel="Send"
                              >
                                {(label) => (
                                  <button
                                    type="submit"
                                    disabled={querySending}
                                    className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-[13px] font-bold text-white cursor-pointer disabled:opacity-60 shadow-[0_10px_20px_-8px_rgba(124,58,237,0.65)] active:translate-y-[1px] transition-transform shrink-0"
                                    style={{
                                      background:
                                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                    }}
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{querySending ? 'Sending...' : label}</span>
                                  </button>
                                )}
                              </EditableButtonControl>
                            </div>
                          </div>
                        </form>
                      </div>
                    );
                  })()
                )}
              </section>
                );
              })()
            ) : activeTab === 'meeting' ? (
              <Suspense
                fallback={
                  <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-6 flex items-center justify-center text-sm text-slate-500">
                    Loading {meetingSettings.tabName}...
                  </section>
                }
              >
                <MeetingSection
                  isAdmin={isAdmin}
                  userId={String(isAdmin ? admin?.id || '' : student?.id || '')}
                  userName={
                    isAdmin
                      ? admin?.name || 'Teacher / Admin'
                      : student?.full_name || student?.email || 'Student'
                  }
                  userEmail={isAdmin ? admin?.email || '' : student?.email || ''}
                  settings={meetingSettings}
                  onSettingsChanged={setMeetingSettings}
                  onBack={() => handleSelectNav('dashboard')}
                />
              </Suspense>
            ) : activeTab === 'holidays' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('dashboard')}
                    className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                    aria-label="Back to Dashboard"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                    Holiday List
                  </h2>
                </div>

                {isAdmin && (
                  <form
                    onSubmit={handleSubmitHoliday}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                  >
                    <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                      {editingHolidayId ? 'Edit Holiday' : 'Add Holiday'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={holidayDateInput}
                        onChange={(e) => setHolidayDateInput(e.target.value)}
                        placeholder="Date (e.g. 25.12.2026)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                      />
                      <input
                        type="text"
                        value={holidayDayInput}
                        onChange={(e) => setHolidayDayInput(e.target.value)}
                        placeholder="Day (e.g. Friday)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                      />
                      <input
                        type="text"
                        value={holidayNameInput}
                        onChange={(e) => setHolidayNameInput(e.target.value)}
                        placeholder="Holiday Name"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <EditableButtonControl
                        buttonId={editingHolidayId ? 'holidays_update_holiday' : 'holidays_add_holiday'}
                        section="Holidays"
                        defaultLabel={editingHolidayId ? 'Update Holiday' : 'Add Holiday'}
                      >
                        {(label) => (
                          <button
                            type="submit"
                            disabled={holidaySubmitting}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            style={{
                              background:
                                'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {holidaySubmitting ? 'Saving...' : label}
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                      {editingHolidayId && (
                        <EditableButtonControl
                          buttonId="holidays_cancel_edit"
                          section="Holidays"
                          defaultLabel="Cancel"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={handleCancelEditHoliday}
                              className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                            >
                              {label}
                            </button>
                          )}
                        </EditableButtonControl>
                      )}
                      {holidayFeedback && (
                        <span
                          className={`text-[12px] font-medium ${
                            holidayFeedback.type === 'error'
                              ? 'text-red-600 dark:text-red-300'
                              : 'text-emerald-600 dark:text-emerald-300'
                          }`}
                        >
                          {holidayFeedback.text}
                        </span>
                      )}
                    </div>
                  </form>
                )}

                {!isAdmin && !isApprovedStudent ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    Only approved students can view the Holiday List.
                  </p>
                ) : (
                  <>
                    {holidaysLoading ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading holidays...
                      </p>
                    ) : holidays.length === 0 ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        No holidays added yet.
                      </p>
                    ) : (
                      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#253066] overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#253066] text-[12px] font-bold text-[#0F172A] dark:text-white">
                              <th className="px-3.5 py-2.5 whitespace-nowrap">
                                Date
                              </th>
                              <th className="px-3.5 py-2.5 whitespace-nowrap">
                                Day
                              </th>
                              <th className="px-3.5 py-2.5">Holiday Name</th>
                              {isAdmin && (
                                <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                  Actions
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#253066] text-[13px]">
                            {holidays.map((item) => {
                              const isWithdrawn = Boolean(item.is_withdrawn || item.status === 'withdrawn');
                              return (
                                <tr
                                  key={item.id}
                                  className={`bg-white dark:bg-[#11183C] hover:bg-[#F5F7FA]/70 dark:hover:bg-[#161F4D]/60 transition-colors ${
                                    isWithdrawn ? 'opacity-65' : ''
                                  }`}
                                >
                                  <td className="px-3.5 py-2.5 font-semibold text-[#0F172A] dark:text-white whitespace-nowrap tabular-nums">
                                    {item.date}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-[#475569] dark:text-slate-300 whitespace-nowrap">
                                    {item.day}
                                  </td>
                                  <td className="px-3.5 py-2.5 font-bold text-[#0F172A] dark:text-white">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className={isWithdrawn ? 'line-through' : ''}>
                                        {item.holiday_name}
                                      </span>
                                      {isAdmin && isWithdrawn && (
                                        <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300">
                                          Withdrawn
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  {isAdmin && (
                                    <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleStartEditHoliday(item)
                                          }
                                          className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                                          aria-label="Edit holiday"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        {isWithdrawn ? (
                                          <EditableButtonControl
                                            buttonId="holidays_restore"
                                            section="Holidays"
                                            defaultLabel="Restore"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={restoringHolidayId === item.id}
                                                onClick={() => handleRestoreHoliday(item.id)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                                                aria-label={label}
                                              >
                                                <RotateCcw className="w-3 h-3" />
                                                <span>
                                                  {restoringHolidayId === item.id ? 'Restoring...' : label}
                                                </span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        ) : (
                                          <EditableButtonControl
                                            buttonId="holidays_withdraw"
                                            section="Holidays"
                                            defaultLabel="Withdraw"
                                          >
                                            {(label) => (
                                              <button
                                                type="button"
                                                disabled={deletingHolidayId === item.id}
                                                onClick={() =>
                                                  setConfirmWithdrawHoliday(item)
                                                }
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                                                aria-label={label}
                                              >
                                                <span>{label}</span>
                                              </button>
                                            )}
                                          </EditableButtonControl>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </section>
            ) : activeTab === 'rules' ? (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('dashboard')}
                    className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                    aria-label="Back to Dashboard"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                    Rules &amp; Regulations
                  </h2>
                </div>

                {isAdmin && (
                  <form
                    onSubmit={handleSubmitRule}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                  >
                    <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                      {editingRuleId ? 'Edit Rule' : 'Add New Rule'}
                    </div>
                    <input
                      type="text"
                      value={ruleTitle}
                      onChange={(e) => setRuleTitle(e.target.value)}
                      placeholder="Rule title"
                      className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                    />
                    <RichTextEditor
                      value={ruleContent}
                      onChange={setRuleContent}
                      placeholder="Rule content / details"
                      minRows={2}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <EditableButtonControl
                        buttonId={editingRuleId ? 'rules_update_rule' : 'rules_add_rule'}
                        section="Rules & Regulations"
                        defaultLabel={editingRuleId ? 'Update Rule' : 'Add Rule'}
                      >
                        {(label) => (
                          <button
                            type="submit"
                            disabled={ruleSubmitting}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            style={{
                              background:
                                'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {ruleSubmitting ? 'Saving...' : label}
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                      {editingRuleId && (
                        <EditableButtonControl
                          buttonId="rules_cancel_edit"
                          section="Rules & Regulations"
                          defaultLabel="Cancel"
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={handleCancelEditRule}
                              className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                            >
                              {label}
                            </button>
                          )}
                        </EditableButtonControl>
                      )}
                      {ruleFeedback && (
                        <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                          {ruleFeedback}
                        </span>
                      )}
                    </div>
                  </form>
                )}

                {rulesLoading ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    Loading rules...
                  </p>
                ) : rulesError || rules.length === 0 ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    No Rules Added Yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {rules.map((rule, idx) => (
                      <div
                        key={rule.id}
                        className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
                            {idx + 1}. {rule.title}
                          </div>
                          {rule.description && (
                            <RichTextDisplay
                              value={rule.description}
                              className="mt-1 text-[12.5px] text-[#64748B] dark:text-slate-300 leading-relaxed"
                            />
                          )}
                        </div>
                        {isAdmin && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditRule(rule)}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                              aria-label="Edit rule"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingRuleId === rule.id}
                              onClick={() => handleDeleteRule(rule.id)}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-50"
                              aria-label="Delete rule"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : activeTab === 'license' ? (
              isAdmin ? (
                <Suspense fallback={<DashboardSubViewFallback />}>
                  <AdminLicensePanel
                    onBackToDashboard={() => handleSelectNav('dashboard')}
                    onSyncStudentStatus={() => {
                      void fetchAllStudents().then((r) => {
                        if (r.ok) setAllStudents(r.students);
                      });
                      void fetchBlockedStudents().then((b) => {
                        setBlockedStudentsStore(b.store);
                      });
                    }}
                  />
                </Suspense>
              ) : (
                <section className="flex-1 min-h-0 rounded-2xl bg-[#050914] border border-blue-950/60 p-4 xl:p-5 flex flex-col overflow-y-auto">
                  <div className="text-xs font-medium text-slate-400 shrink-0">
                    FYJC Study Hub / License
                  </div>
                  <div className="flex-1 flex items-center justify-center">
                    {studentLicenseLoading ? (
                      <div className="w-7 h-7 rounded-full border-3 border-blue-400 border-t-transparent animate-spin" />
                    ) : (
                      <LicenseTab student={effectiveStudentLicense} />
                    )}
                  </div>
                </section>
              )
            ) : (
              <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 flex flex-col justify-between gap-2.5 overflow-y-auto">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('dashboard')}
                      className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                      aria-label="Back to Dashboard"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white">
                      My Profile
                    </h2>
                  </div>

                  {student && isProfileSaved && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Profile Saved &amp; Locked</span>
                    </span>
                  )}
                </div>

                {student && (
                  <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
                    {/* Admin-Controlled Red / Orange Bold Instruction Box (Student View-Only, No Copy/Select) */}
                    {!profileInstructionConfig.isDeleted &&
                      profileInstructionConfig.isPublished &&
                      stripRichText(profileInstructionConfig.text).length > 0 && (
                        <div
                          role="note"
                          aria-label="Important Profile Instruction"
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onCopy={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onCut={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDragStart={(e) => e.preventDefault()}
                          style={{
                            WebkitUserSelect: 'none',
                            userSelect: 'none',
                            WebkitTouchCallout: 'none',
                          }}
                          className="rounded-xl bg-red-50 dark:bg-red-950/35 border-2 border-[#EA580C]/70 dark:border-[#F97316]/60 px-3.5 py-2.5 text-[12px] xl:text-[12.5px] font-bold text-[#B91C1C] dark:text-[#FDBA74] leading-snug flex items-start gap-2.5 shrink-0 student-pdf-protected select-none"
                        >
                          <AlertTriangle className="w-4 h-4 text-[#DC2626] dark:text-[#FB923C] shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <RichTextDisplay value={profileInstructionConfig.text} />
                          </div>
                        </div>
                      )}

                    {/* Mandatory 5-Field Profile Form */}
                    <form
                      onSubmit={handleSaveProfileDetails}
                      noValidate
                      className="flex-1 min-h-0 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 xl:p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* 1. Student Name */}
                        <div onClick={handleLockedProfileAttempt}>
                          <label
                            htmlFor="profile-student-name"
                            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200 mb-1"
                          >
                            Student Name <span className="text-[#EF4444]">*</span>
                          </label>
                          <input
                            id="profile-student-name"
                            type="text"
                            required
                            value={editFirstName}
                            onChange={(e) => {
                              if (isProfileSaved) {
                                handleLockedProfileAttempt();
                                return;
                              }
                              setEditFirstName(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            readOnly={isProfileSaved || profileSaving}
                            aria-readonly={isProfileSaved}
                            placeholder="Enter student name"
                            className={`w-full h-9 px-3 rounded-lg border text-[13px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                              isProfileSaved
                                ? 'bg-slate-200/80 dark:bg-[#0D1333] border-[#CBD5E1] dark:border-[#232D61] text-[#64748B] dark:text-slate-400 cursor-not-allowed'
                                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                            }`}
                          />
                        </div>

                        {/* 2. Student Surname */}
                        <div onClick={handleLockedProfileAttempt}>
                          <label
                            htmlFor="profile-student-surname"
                            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200 mb-1"
                          >
                            Student Surname <span className="text-[#EF4444]">*</span>
                          </label>
                          <input
                            id="profile-student-surname"
                            type="text"
                            required
                            value={editSurname}
                            onChange={(e) => {
                              if (isProfileSaved) {
                                handleLockedProfileAttempt();
                                return;
                              }
                              setEditSurname(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            readOnly={isProfileSaved || profileSaving}
                            aria-readonly={isProfileSaved}
                            placeholder="Enter student surname"
                            className={`w-full h-9 px-3 rounded-lg border text-[13px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                              isProfileSaved
                                ? 'bg-slate-200/80 dark:bg-[#0D1333] border-[#CBD5E1] dark:border-[#232D61] text-[#64748B] dark:text-slate-400 cursor-not-allowed'
                                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                            }`}
                          />
                        </div>

                        {/* 3. Division */}
                        <div onClick={handleLockedProfileAttempt}>
                          <label
                            htmlFor="profile-division"
                            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200 mb-1"
                          >
                            Division <span className="text-[#EF4444]">*</span>
                          </label>
                          <select
                            id="profile-division"
                            required
                            value={editDivision}
                            onChange={(e) => {
                              if (isProfileSaved) {
                                handleLockedProfileAttempt();
                                return;
                              }
                              setEditDivision(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            disabled={isProfileSaved || profileSaving}
                            aria-readonly={isProfileSaved}
                            className={`w-full h-9 px-3 rounded-lg border text-[13px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                              isProfileSaved
                                ? 'bg-slate-200/80 dark:bg-[#0D1333] border-[#CBD5E1] dark:border-[#232D61] text-[#64748B] dark:text-slate-400 cursor-not-allowed'
                                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                            }`}
                          >
                            <option value="">Select Division</option>
                            {PROFILE_DIVISIONS.map((div) => (
                              <option key={div} value={div}>
                                {div}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* 4. Roll Number */}
                        <div onClick={handleLockedProfileAttempt}>
                          <label
                            htmlFor="profile-roll-number"
                            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200 mb-1"
                          >
                            Roll Number <span className="text-[#EF4444]">*</span>
                          </label>
                          <input
                            id="profile-roll-number"
                            type="text"
                            required
                            value={editRollNo}
                            onChange={(e) => {
                              if (isProfileSaved) {
                                handleLockedProfileAttempt();
                                return;
                              }
                              setEditRollNo(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            readOnly={isProfileSaved || profileSaving}
                            aria-readonly={isProfileSaved}
                            placeholder="Enter Roll Number"
                            className={`w-full h-9 px-3 rounded-lg border text-[13px] tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                              isProfileSaved
                                ? 'bg-slate-200/80 dark:bg-[#0D1333] border-[#CBD5E1] dark:border-[#232D61] text-[#64748B] dark:text-slate-400 cursor-not-allowed'
                                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                            }`}
                          />
                        </div>

                        {/* 5. Mobile Number */}
                        <div onClick={handleLockedProfileAttempt}>
                          <label
                            htmlFor="profile-phone-number"
                            className="block text-[12px] font-bold text-[#0F172A] dark:text-slate-200 mb-1"
                          >
                            Mobile Number <span className="text-[#EF4444]">*</span>
                          </label>
                          <input
                            id="profile-phone-number"
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            required
                            value={editPhone}
                            onChange={(e) => {
                              if (isProfileSaved) {
                                handleLockedProfileAttempt();
                                return;
                              }
                              setEditPhone(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            readOnly={isProfileSaved || profileSaving}
                            aria-readonly={isProfileSaved}
                            placeholder="Enter 10 Digit Mobile Number"
                            className={`w-full h-9 px-3 rounded-lg border text-[13px] tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                              isProfileSaved
                                ? 'bg-slate-200/80 dark:bg-[#0D1333] border-[#CBD5E1] dark:border-[#232D61] text-[#64748B] dark:text-slate-400 cursor-not-allowed'
                                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white'
                            }`}
                          />
                        </div>
                      </div>

                      {profileError && (
                        <div
                          role="alert"
                          className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[12px] font-bold text-red-700 dark:text-red-300"
                        >
                          {profileError}
                        </div>
                      )}

                      {/* Save Button & One-Time Save Lock Status */}
                      <div className="flex flex-col gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#253066]">
                        {!isProfileSaved ? (
                          <div className="flex items-center justify-end">
                            <EditableButtonControl
                              buttonId="profile_save"
                              section="My Profile"
                              defaultLabel="Save"
                            >
                              {(label) => (
                                <button
                                  type="submit"
                                  disabled={profileSaving}
                                  className="px-6 py-2 rounded-full text-[13px] font-bold text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-[0_6px_16px_rgba(124,58,237,0.3)] hover:brightness-105 transition-all"
                                  style={{
                                    background:
                                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                  }}
                                >
                                  {profileSaving ? 'Saving...' : label}
                                </button>
                              )}
                            </EditableButtonControl>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200">
                              Your Profile Is Already Saved. You Cannot Change It Again. For Any Correction, Please Contact Admin.
                            </p>
                            <div onClick={handleLockedProfileAttempt} className="shrink-0">
                              <EditableButtonControl
                                buttonId="profile_save"
                                section="My Profile"
                                defaultLabel="Save"
                              >
                                {(label) => (
                                  <button
                                    type="button"
                                    disabled
                                    className="px-5 py-2 rounded-full text-[12.5px] font-bold text-white bg-slate-400 dark:bg-slate-700 opacity-60 cursor-not-allowed"
                                  >
                                    {label}
                                  </button>
                                )}
                              </EditableButtonControl>
                            </div>
                          </div>
                        )}
                      </div>
                    </form>

                    {/* Account License Status Card (My Profile) */}
                    <div
                      aria-label="Account License Status"
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 select-none"
                    >
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-[#7C3AED] shrink-0" />
                        <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">
                          License Status:
                        </span>
                        {effectiveStudentLicense.status === 'ACTIVATED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[11.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                            <Check className="w-3 h-3 stroke-[2.75]" />
                            <span>Activated</span>
                          </span>
                        ) : effectiveStudentLicense.status === 'DEACTIVATED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 border border-red-300 dark:border-red-700 text-[11.5px] font-extrabold text-red-700 dark:text-red-300">
                            Deactivated
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11.5px] font-extrabold text-amber-800 dark:text-amber-300">
                            Awaiting
                          </span>
                        )}
                      </div>

                      {effectiveStudentLicense.status === 'ACTIVATED' && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                          <span className="font-semibold text-[#64748B] dark:text-slate-300 tabular-nums">
                            Valid till {effectiveStudentLicense.validTill || DEFAULT_LICENSE_VALID_TILL}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isAdmin && admin && (
                  <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto">
                    <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2 shrink-0">
                      <div className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                        {admin.name}
                      </div>
                      <div className="text-[13px] text-[#64748B] dark:text-slate-300">
                        {admin.email}
                      </div>
                      <div className="inline-block px-2.5 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD] text-[11.5px] font-bold">
                        {isSuperAdmin ? 'Super Admin' : 'Admin'}
                      </div>
                    </div>

                    <Suspense fallback={<DashboardSubViewFallback />}>
                      <AdminProfileInstructionEditor
                        config={profileInstructionConfig}
                        isAdmin={isAdmin}
                        onConfigChange={setProfileInstructionConfig}
                      />
                    </Suspense>

                    <EditableButtonControl
                      buttonId="profile_manage_rules"
                      section="My Profile"
                      defaultLabel="Manage Rules & Regulations"
                    >
                      {(label) => (
                        <button
                          type="button"
                          onClick={() => handleSelectNav('rules')}
                          className="self-start inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-bold text-white cursor-pointer shrink-0"
                          style={{
                            background:
                              'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                          }}
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>{label}</span>
                        </button>
                      )}
                    </EditableButtonControl>
                  </div>
                )}
              </section>
            )}
        </div>
      </div>

      {/* Instant Student Live Announcement Popup */}
      {liveAnnouncementPopup && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New Announcement"
            className="popup-3d-glass fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => handleNavigateFromAnnouncement(liveAnnouncementPopup)}
                className="flex items-center gap-2.5 text-left cursor-pointer flex-1 min-w-0"
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md"
                  style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  <Megaphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                    New Announcement
                  </div>
                  <div className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD] truncate">
                    {liveAnnouncementPopup.section_name || 'Study Hub Update'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setLiveAnnouncementPopup(null)}
                aria-label="Dismiss announcement popup"
                className="p-1 rounded-lg bg-white/70 dark:bg-white/10 text-[#64748B] dark:text-slate-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {liveAnnouncementPopup.title &&
              liveAnnouncementPopup.title !== liveAnnouncementPopup.message && (
                <div className="text-[12px] font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
                  {liveAnnouncementPopup.title}
                </div>
              )}
            <RichTextDisplay
              value={liveAnnouncementPopup.message}
              className="text-[12.5px] font-medium text-[#0F172A] dark:text-slate-100 line-clamp-3"
            />
            {liveAnnouncementPopup.attachment_path && (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {liveAnnouncementPopup.attachment_name || 'Attachment included'}
                </span>
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-0.5">
              <EditableButtonControl
                buttonId="popup_announcement_dismiss"
                section="Popups"
                defaultLabel="Dismiss"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setLiveAnnouncementPopup(null)}
                    className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-white/75 dark:bg-white/10 border border-[#E2E8F0] dark:border-white/15 text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="popup_announcement_view"
                section="Popups"
                defaultLabel="View"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => handleNavigateFromAnnouncement(liveAnnouncementPopup)}
                    className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer shadow-md"
                    style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        )}

      {/* Private Reply Popup Notification ("Admin Replied to Your Query") */}
      {unseenReplyQuery && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin Replied to Your Query"
          className="popup-3d-glass fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' }}
              >
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                  Admin Replied to Your Query
                </div>
                <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
                  From Nayan (Super Admin)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDismissReplyNotification(unseenReplyQuery.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg bg-white/70 dark:bg-white/10 text-[#64748B] dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[12.5px] text-[#0F172A] dark:text-slate-100 line-clamp-2">
            {unseenReplyQuery.admin_reply}
          </p>
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <EditableButtonControl
              buttonId="popup_reply_dismiss"
              section="Popups"
              defaultLabel="Dismiss"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => handleDismissReplyNotification(unseenReplyQuery.id)}
                  className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-white/75 dark:bg-white/10 border border-[#E2E8F0] dark:border-white/15 text-[#0F172A] dark:text-white cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="popup_reply_view"
              section="Popups"
              defaultLabel="View Reply"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => handleOpenReplyNotification(unseenReplyQuery.id)}
                  className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer shadow-md"
                  style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      )}

      {/* Super Admin Instant Student Query Popup Notification */}
      {unseenAdminQuery && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Student Query"
          className="popup-3d-glass fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' }}
              >
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                  New Student Query
                </div>
                <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
                  From {studentNameMap.get(unseenAdminQuery.student_id)?.full_name || 'Student'}
                  {unseenAdminQuery.subject ? ` • ${unseenAdminQuery.subject}` : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDismissAdminQueryNotification(unseenAdminQuery.id, false)}
              aria-label="Dismiss student query notification"
              className="p-1 rounded-lg bg-white/70 dark:bg-white/10 text-[#64748B] dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[12.5px] text-[#0F172A] dark:text-slate-100 line-clamp-2">
            {unseenAdminQuery.message}
          </p>
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <EditableButtonControl
              buttonId="popup_admin_query_dismiss"
              section="Popups"
              defaultLabel="Dismiss"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => handleDismissAdminQueryNotification(unseenAdminQuery.id, false)}
                  className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-white/75 dark:bg-white/10 border border-[#E2E8F0] dark:border-white/15 text-[#0F172A] dark:text-white cursor-pointer"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
            <EditableButtonControl
              buttonId="popup_admin_query_view"
              section="Popups"
              defaultLabel="View Query"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => handleOpenAdminQueryNotification(unseenAdminQuery)}
                  className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer shadow-md"
                  style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      )}

      {/* Holiday Withdraw Confirmation Popup */}
      {confirmWithdrawHoliday && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Are You Sure You Want To Withdraw This Holiday?"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-3.5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  Are You Sure You Want To Withdraw This Holiday?
                </h3>
                <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                  {confirmWithdrawHoliday.holiday_name} ({confirmWithdrawHoliday.date}) will be hidden from students and can be restored anytime.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId="modal_holiday_withdraw_cancel"
                section="Holidays"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={deletingHolidayId === confirmWithdrawHoliday.id}
                    onClick={() => setConfirmWithdrawHoliday(null)}
                    className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="modal_holiday_withdraw_confirm"
                section="Holidays"
                defaultLabel="Withdraw"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={deletingHolidayId === confirmWithdrawHoliday.id}
                    onClick={async () => {
                      const target = confirmWithdrawHoliday;
                      await handleWithdrawHoliday(target.id);
                      setConfirmWithdrawHoliday(null);
                    }}
                    className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white bg-amber-600 hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                  >
                    {deletingHolidayId === confirmWithdrawHoliday.id ? 'Withdrawing...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Publish Universal Confirmation Modal */}
      {pendingPublish && (
        <Suspense fallback={null}>
          <UniversalPublishModal
            open={Boolean(pendingPublish)}
            preview={pendingPublish?.preview || null}
            defaultAnnouncementMessage={pendingPublish?.defaultMessage || ''}
            onPublishWithAnnouncement={(msg) => executePendingPublish(msg)}
            onPublishWithoutAnnouncement={() => executePendingPublish()}
            onSaveAsDraft={
              pendingPublish?.kind === 'from_draft'
                ? undefined
                : (msg) => executeSavePendingAsDraft(msg)
            }
            onClose={() => setPendingPublish(null)}
          />
        </Suspense>
      )}

      {/* In-App Hub File / PDF Viewer Modal (95% Viewport + Fallback, Zero New Tab) */}
      {viewingHubFile && (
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
            title={viewingHubFile.title}
            url={viewingHubFile.url}
            fileName={viewingHubFile.fileName}
            isAdmin={isAdmin}
            onRetryUrl={viewingHubFile.onRetryUrl}
            onDownload={isAdmin ? viewingHubFile.onDownload : undefined}
            onClose={() => setViewingHubFile(null)}
          />
        </Suspense>
      )}

      {/* In-App Protected Video Player Modal (Stream-only, View-only for Students) */}
      {viewingHubVideo && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 text-white text-sm font-semibold">
              Loading video player...
            </div>
          }
        >
          <VideoPlayerModal
            item={viewingHubVideo.item}
            isAdmin={isAdmin}
            localFile={viewingHubVideo.localFile}
            onDownload={isAdmin ? viewingHubVideo.onDownload : undefined}
            onClose={() => setViewingHubVideo(null)}
          />
        </Suspense>
      )}

      {/* Doubt Desk Protected Image Viewer Modal */}
      {viewingDoubtImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={viewingDoubtImage.title}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm p-3 sm:p-5 select-none"
        >
          <div className="flex items-center justify-between gap-3 text-white pb-3 shrink-0">
            <span className="text-[14px] font-bold truncate">
              {viewingDoubtImage.title}
            </span>
            <button
              type="button"
              onClick={() => setViewingDoubtImage(null)}
              aria-label="Close image preview"
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div
            onClick={() => setViewingDoubtImage(null)}
            className="flex-1 min-h-0 flex items-center justify-center overflow-auto overscroll-contain touch-scroll-smooth"
          >
            {isAdmin ? (
              <img
                src={viewingDoubtImage.url}
                alt={viewingDoubtImage.title}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.preventDefault()}
                className="max-w-full max-h-full rounded-xl object-contain shadow-2xl select-none"
              />
            ) : (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center max-w-full max-h-full"
              >
                <ProtectedCanvasImage
                  sourceUrl={viewingDoubtImage.url}
                  alt={viewingDoubtImage.title}
                  className="max-w-full max-h-[82vh] rounded-xl shadow-2xl"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Edit EVS Project PDF Title / File Modal */}
      {isAdmin && editingEvsFileItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit EVS Project PDF"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveEvsFileEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                Edit EVS Project Title / Link / PDF
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingEvsFileItem(null);
                  setEditEvsFileLink('');
                  setEditEvsNewFile(null);
                }}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Title (Project / Exam Name & Marks)
              </label>
              <input
                type="text"
                value={editEvsFileTitle}
                onChange={(e) => setEditEvsFileTitle(e.target.value)}
                placeholder="e.g. EVS Project Topics, 50 Marks Guideline"
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Link URL (Optional)
              </label>
              <input
                type="url"
                value={editEvsFileLink}
                onChange={(e) => setEditEvsFileLink(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#0F172A] dark:text-slate-200">
                Replace PDF / Video / File (Optional)
              </label>
              <label className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#7C3AED] shrink-0" />
                <span className="truncate">
                  {editEvsNewFile ? editEvsNewFile.name : 'Keep existing file or choose new file'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,image/*,video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,.pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.m4v,.mkv,.avi"
                  onChange={(e) => setEditEvsNewFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
              {savingEvsFileEdit && evsUploadStatus && (
                <div className="text-[11.5px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  {evsUploadStatus.label} ({Math.max(0, Math.min(100, evsUploadStatus.percent))}%)
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId="modal_evs_edit_cancel"
                section="EVS Project"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEvsFileItem(null);
                      setEditEvsFileLink('');
                      setEditEvsNewFile(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="modal_evs_edit_save"
                section="EVS Project"
                defaultLabel="Save"
              >
                {(label) => (
                  <button
                    type="submit"
                    disabled={savingEvsFileEdit}
                    className="px-4 py-2 rounded-lg text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {savingEvsFileEdit ? 'Saving...' : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </form>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(confirmEvsDeleteItem)}
        message="Are you sure?"
        itemLabel={confirmEvsDeleteItem?.display_title || confirmEvsDeleteItem?.title}
        confirmText="Yes"
        cancelText="No"
        loading={Boolean(confirmEvsDeleteItem && deletingEvsId === confirmEvsDeleteItem.id)}
        onConfirm={handleConfirmDeleteEvsItem}
        onCancel={() => {
          if (!deletingEvsId) setConfirmEvsDeleteItem(null);
        }}
      />
      {/* Please Complete Your Profile Popup Modal */}
      {!isAdmin &&
        student &&
        !isProfileCompleted &&
        completeProfilePopupOpen &&
        activeTab !== 'profile' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Please Complete Your Profile"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          >
            <div
              onClick={() => {
                setCompleteProfilePopupOpen(false);
                handleSelectNav('profile');
              }}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-6 space-y-5 text-center cursor-pointer"
            >
              <h3 className="text-[18px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                Please Complete Your Profile
              </h3>
              <EditableButtonControl
                buttonId="modal_complete_profile"
                section="Popups"
                defaultLabel="Complete Profile"
                wrapperClassName="w-full flex items-center gap-1.5"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCompleteProfilePopupOpen(false);
                      handleSelectNav('profile');
                    }}
                    className="w-full flex-1 py-2.5 rounded-full text-[13.5px] font-bold text-white cursor-pointer hover:brightness-105 shadow-[0_8px_20px_rgba(124,58,237,0.35)]"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        )}

      {/* Admin Block / Unblock Student Confirmation Modal */}
      {confirmBlockAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            confirmBlockAction.mode === 'block'
              ? 'Confirm Block Student'
              : 'Confirm Unblock Student'
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  confirmBlockAction.mode === 'block'
                    ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {confirmBlockAction.mode === 'block' ? (
                  <ShieldBan className="w-4 h-4" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  {confirmBlockAction.mode === 'block'
                    ? 'Block Student Account?'
                    : 'Unblock Student Account?'}
                </h3>
                <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-300 leading-relaxed">
                  {confirmBlockAction.mode === 'block'
                    ? `Are you sure you want to Block ${
                        [
                          confirmBlockAction.student.first_name,
                          confirmBlockAction.student.surname,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                        confirmBlockAction.student.full_name ||
                        confirmBlockAction.student.email
                      }? Blocked student will not be able to access content.`
                    : `Are you sure you want to Unblock ${
                        [
                          confirmBlockAction.student.first_name,
                          confirmBlockAction.student.surname,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                        confirmBlockAction.student.full_name ||
                        confirmBlockAction.student.email
                      }?`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId="modal_block_cancel"
                section="Manage Students"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={
                      blockingStudentId ===
                      String(confirmBlockAction.student.id ?? confirmBlockAction.student.email)
                    }
                    onClick={() => setConfirmBlockAction(null)}
                    className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId={
                  confirmBlockAction.mode === 'block'
                    ? 'modal_block_confirm'
                    : 'modal_unblock_confirm'
                }
                section="Manage Students"
                defaultLabel={confirmBlockAction.mode === 'block' ? 'Yes, Block' : 'Yes, Unblock'}
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={
                      blockingStudentId ===
                      String(confirmBlockAction.student.id ?? confirmBlockAction.student.email)
                    }
                    onClick={() => {
                      if (confirmBlockAction.mode === 'block') {
                        void handleBlockStudent(confirmBlockAction.student);
                      } else {
                        void handleUnblockStudent(confirmBlockAction.student);
                      }
                    }}
                    className={`px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-50 ${
                      confirmBlockAction.mode === 'block'
                        ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                        : 'bg-[#16A34A] hover:bg-[#15803D]'
                    }`}
                  >
                    {blockingStudentId ===
                    String(confirmBlockAction.student.id ?? confirmBlockAction.student.email)
                      ? 'Please wait...'
                      : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Admin Delete Student Confirmation Modal */}
      {confirmDeleteStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Delete Student"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  Delete Student Account?
                </h3>
                <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                  Are you sure you want to delete{' '}
                  <span className="font-bold text-[#0F172A] dark:text-white">
                    {confirmDeleteStudent.full_name || confirmDeleteStudent.email}
                  </span>
                  ? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <EditableButtonControl
                buttonId="modal_delete_student_cancel"
                section="Manage Students"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={deletingKey === String(confirmDeleteStudent.id ?? confirmDeleteStudent.email)}
                    onClick={() => setConfirmDeleteStudent(null)}
                    className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="modal_delete_student_confirm"
                section="Manage Students"
                defaultLabel="Delete"
              >
                {(label) => (
                  <button
                    type="button"
                    disabled={deletingKey === String(confirmDeleteStudent.id ?? confirmDeleteStudent.email)}
                    onClick={() => handleDeleteStudent(confirmDeleteStudent)}
                    className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer disabled:opacity-50"
                  >
                    {deletingKey === String(confirmDeleteStudent.id ?? confirmDeleteStudent.email)
                      ? 'Deleting...'
                      : label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}

      {/* Profile Saved Success Popup */}
      {profileSuccessModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save and Secured"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-[15.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                Save and Secured
              </h3>
              <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                Your details are now permanently saved and locked.
              </p>
            </div>
            <EditableButtonControl
              buttonId="modal_profile_saved_ok"
              section="Popups"
              defaultLabel="OK"
              wrapperClassName="w-full flex items-center gap-1.5"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    setProfileSuccessModalOpen(false);
                    setActiveTab('dashboard');
                  }}
                  className="w-full flex-1 py-2 rounded-full text-[13px] font-bold text-white cursor-pointer hover:brightness-105"
                  style={{
                    background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      )}

      {/* Student Profile Approved Announcement Popup */}
      {!isAdmin && isApprovedStudent && profileApprovedPopupOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Profile Approved!"
          className="popup-3d-glass fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border-emerald-400/60 dark:border-emerald-500/50 p-4 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md"
              style={{ background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)' }}
            >
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                Profile Approved!
              </div>
              <p className="text-[12.5px] font-medium text-[#475569] dark:text-slate-200 mt-0.5">
                Your access has been successfully activated
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <EditableButtonControl
              buttonId="popup_profile_approved_ok"
              section="Popups"
              defaultLabel="OK"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && profileApprovedStorageKey) {
                      try {
                        window.localStorage.setItem(profileApprovedStorageKey, '1');
                      } catch {
                        // ignore storage errors
                      }
                    }
                    setProfileApprovedPopupOpen(false);
                  }}
                  className="px-4 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer shadow-md"
                  style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)' }}
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      )}

      {/* Admin Live Result Update Notification Toast */}
      {isAdmin && liveResultNotifPopup && activeTab !== 'my_result' && (
        <div
          role="status"
          aria-live="polite"
          className="popup-3d-glass fixed bottom-4 right-4 z-50 max-w-sm w-[calc(100vw-2rem)] rounded-2xl border-amber-400/70 dark:border-amber-400/50 p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 shadow-sm">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  Marks Updated Notification
                </p>
                <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-white leading-snug mt-0.5">
                  {liveResultNotifPopup.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss result notification"
              onClick={() => {
                const target = liveResultNotifPopup;
                setLiveResultNotifPopup(null);
                if (target) void markResultNotificationsReadOnServer(null, target.id);
              }}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-300">
              {liveResultNotifPopup.updatedAt}
            </span>
            <EditableButtonControl
              buttonId="popup_result_view"
              section="Popups"
              defaultLabel="View in My Result"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    const target = liveResultNotifPopup;
                    setLiveResultNotifPopup(null);
                    if (target) void markResultNotificationsReadOnServer(null, target.id);
                    handleSelectNav('my_result');
                  }}
                  className="px-3 py-1 rounded-lg bg-[#0A1633] text-white text-[11.5px] font-bold hover:bg-[#132554] cursor-pointer shadow-sm"
                >
                  {label}
                </button>
              )}
            </EditableButtonControl>
          </div>
        </div>
      )}

      {/* Full-Screen MSBSHSE IT Online Exam Simulator Overlay */}
      {boardExamFlow && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#dce4f0] text-slate-900 min-h-[100dvh]">
          {boardExamSubmitError && (
            <div className="bg-red-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between">
              <span>{boardExamSubmitError}</span>
              <EditableButtonControl
                buttonId="exam_error_dismiss"
                section="Examination"
                defaultLabel="Dismiss"
                pencilClassName="inline-flex items-center justify-center w-5 h-5 rounded-md border border-white/40 bg-white/15 text-white hover:bg-white/30 transition cursor-pointer shrink-0"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setBoardExamSubmitError(null)}
                    className="underline cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          )}

          <ExamOverlayErrorBoundary
            onRetry={() => void handleStartBoardExam(boardExamFlow.paper)}
            onExit={() => setBoardExamFlow(null)}
          >
            {boardExamFlow.step === 'preparing' && (
              <div className="min-h-[100dvh] bg-gradient-to-br from-[#0078d7] via-[#005a9e] to-[#003a70] flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-xl bg-white border-2 border-[#7f9db9] shadow-2xl p-6 text-center space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-full border-4 border-[#0a368a] border-t-transparent animate-spin" />
                  <h2 className="text-base font-bold text-slate-900">
                    Starting Test...
                  </h2>
                  <p className="text-xs font-medium text-slate-600">
                    Preparing {boardExamFlow.paper.title || 'your IT Online Test'}. Please wait a moment...
                  </p>
                </div>
              </div>
            )}

            {boardExamFlow.step === 'error' && (
              <div className="min-h-[100dvh] bg-[#dce4f0] flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-xl bg-white border-2 border-[#7f9db9] shadow-2xl p-6 text-center space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">
                    Unable to Start Test
                  </h2>
                  <p className="text-sm text-slate-600">
                    {boardExamFlow.errorMessage ||
                      'Something went wrong while preparing the test. Please tap Retry.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleStartBoardExam(boardExamFlow.paper)}
                      className="px-5 py-2 rounded-lg bg-[#0a368a] hover:bg-[#082c70] text-white text-sm font-bold cursor-pointer"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardExamFlow(null)}
                      className="px-5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </div>
              </div>
            )}

            {boardExamFlow.step === 'login' && (
              <ExamLoginScreen
                paper={boardExamFlow.paper}
                autoSeatNo={examAutoSeatNo}
                studentName={examStudentName}
                onVerifyInvigilatorCode={async (code) => {
                  const { verifyItExamInvigilatorRemote } = await import('../lib/itExamPortal');
                  return verifyItExamInvigilatorRemote(boardExamFlow.paper.paperId, code);
                }}
                onLoginSuccess={(session) => {
                  const saved = getSavedProgress(
                    boardExamFlow.paper.paperId,
                    session.seatNo
                  );
                  setBoardExamFlow((prev) =>
                    prev
                      ? {
                          ...prev,
                          step: 'instructions',
                          session: {
                            ...session,
                            division: student?.division || session.division || '-',
                          },
                          progress: saved,
                        }
                      : null
                  );
                }}
                onExit={() => setBoardExamFlow(null)}
              />
            )}

            {boardExamFlow.step === 'instructions' && boardExamFlow.session && (
              <ExamInstructionsScreen
                paper={boardExamFlow.paper}
                session={boardExamFlow.session}
                savedProgress={boardExamFlow.progress}
                onStartExam={() =>
                  setBoardExamFlow((prev) =>
                    prev ? { ...prev, step: 'active' } : null
                  )
                }
                onBackToLogin={() => setBoardExamFlow(null)}
              />
            )}

            {boardExamFlow.step === 'active' && boardExamFlow.session && (
              <ExamInterface
                paper={boardExamFlow.paper}
                session={boardExamFlow.session}
                studentName={examStudentName}
                initialProgress={boardExamFlow.progress}
                onVerifyFinishPassword={async (pwd) => {
                  const { verifyItExamFinishRemote } = await import('../lib/itExamPortal');
                  return verifyItExamFinishRemote(boardExamFlow.paper.paperId, pwd);
                }}
                onSubmitExamToServer={async (answers, timeTakenSeconds) => {
                  const activePaper = boardExamFlow.paper;
                  const activeSession = boardExamFlow.session;
                  if (!activeSession) {
                    throw new Error('Exam session not active.');
                  }
                  setBoardExamSubmitError(null);
                  const studentIdStr = student?.id != null ? String(student.id) : undefined;
                  const studentDivision = (student?.division || activeSession.division || '-').trim() || '-';

                  const headers: Record<string, string> = {
                    'Content-Type': 'application/json',
                  };
                  if (supabase) {
                    try {
                      const { data: sesData } = await supabase.auth.getSession();
                      if (sesData?.session?.access_token) {
                        headers.Authorization = `Bearer ${sesData.session.access_token}`;
                      }
                    } catch {
                      // continue without header
                    }
                  }

                  const res = await fetch('/api/student/submissions', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                      paperId: activePaper.paperId,
                      seatNo: activeSession.seatNo,
                      studentId: studentIdStr,
                      studentName: examStudentName,
                      division: studentDivision,
                      rollNumber: examRollDigits,
                      stream: activeSession.stream,
                      answers,
                      timeTakenSeconds,
                    }),
                  }).catch(() => null);

                  let evaluatedResult: ExamAttemptResult | null = null;
                  let savedByRpc = false;
                  if (res) {
                    const ct = (res.headers.get('content-type') || '').toLowerCase();
                    if (res.status === 409 && ct.includes('application/json')) {
                      const data = (await res.json()) as {
                        error?: string;
                        alreadyAttempted?: boolean;
                        existingResult?: ExamAttemptResult;
                      };
                      const msg = data.error || 'You have already attempted this test.';
                      setBoardExamSubmitError(msg);
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
                      }
                      if (data.existingResult) {
                        setBoardExamFlow((prev) =>
                          prev
                            ? {
                                ...prev,
                                step: 'result',
                                result: data.existingResult || null,
                                protectedView: true,
                                noticeMessage: msg,
                              }
                            : null
                        );
                      }
                      throw new Error(msg);
                    }
                    if (res.ok && ct.includes('application/json')) {
                      const data = (await res.json()) as { result?: ExamAttemptResult };
                      if (data.result) evaluatedResult = data.result;
                    }
                  }

                  const {
                    hasPaperAnswerKeys,
                    submitItExamViaSupabaseRpc,
                    syncSubmissionToSupabase,
                  } = await import('../lib/itExamPortal');

                  let rpcErrorMsg: string | null = null;
                  if (!evaluatedResult) {
                    const rpcOutcome = await submitItExamViaSupabaseRpc({
                      paperId: activePaper.paperId,
                      seatNo: activeSession.seatNo,
                      studentName: examStudentName,
                      division: studentDivision,
                      rollNumber: examRollDigits,
                      stream: activeSession.stream,
                      answers,
                      timeTakenSeconds,
                    });
                    if (rpcOutcome.ok) {
                      evaluatedResult = rpcOutcome.result;
                      savedByRpc = true;
                    } else if (rpcOutcome.alreadyAttempted) {
                      const msg = 'You have already attempted this test.';
                      setBoardExamSubmitError(msg);
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
                      }
                      throw new Error(msg);
                    } else {
                      rpcErrorMsg = rpcOutcome.error;
                    }
                  }

                  if (!evaluatedResult) {
                    if (!hasPaperAnswerKeys(activePaper)) {
                      const msg =
                        rpcErrorMsg ||
                        'Unable to evaluate exam right now. Please ensure latest Supabase SQL migration is applied and try again.';
                      setBoardExamSubmitError(msg);
                      throw new Error(msg);
                    }
                    const { evaluateExamSubmission } = await import('../utils/examEvaluator');
                    evaluatedResult = evaluateExamSubmission(
                      activePaper,
                      answers,
                      activeSession.seatNo,
                      activeSession.stream,
                      timeTakenSeconds,
                      {
                        studentId: studentIdStr,
                        studentName: examStudentName,
                        division: studentDivision,
                        rollNumber: examRollDigits,
                        batch: `${activePaper.batchPrefix || 'B1'} (${examStudentName})`,
                      }
                    );
                  }

                  if (!savedByRpc) {
                    await syncSubmissionToSupabase(
                      evaluatedResult,
                      studentIdStr,
                      studentDivision
                    );
                  }
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('fyjc-exam-papers-updated'));
                  }
                  return evaluatedResult;
                }}
                onFinishExam={(result) =>
                  setBoardExamFlow((prev) =>
                    prev
                      ? {
                          ...prev,
                          step: 'result',
                          result,
                          protectedView: false,
                          noticeMessage: null,
                        }
                      : null
                  )
                }
              />
            )}

            {boardExamFlow.step === 'result' && boardExamFlow.result && (
              <ExamResultScreen
                paper={boardExamFlow.paper}
                result={boardExamFlow.result}
                protectedView={Boolean(boardExamFlow.protectedView)}
                noticeMessage={boardExamFlow.noticeMessage}
                onBackToDashboard={() => setBoardExamFlow(null)}
              />
            )}
          </ExamOverlayErrorBoundary>
        </div>
      )}
      {/* Admin-Only Edit Menu & Tabs Modal */}
      {isAdmin && menuEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Menu & Tabs"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 flex flex-col gap-3.5 max-h-[88vh]">
            <div className="flex items-start justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  Edit Menu & Tabs
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-300 mt-0.5">
                  Add new tabs, rename any tab, drag or use arrows to reorder, and toggle visibility for students.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuEditorOpen(false)}
                aria-label="Close Edit Menu & Tabs"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#64748B] dark:text-slate-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Admin-Only Add New Tab Bar */}
            <form
              onSubmit={handleAddDraftCustomTab}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={newCustomTabName}
                onChange={(e) => setNewCustomTabName(e.target.value)}
                placeholder="New tab name (e.g. Notices, Practical)"
                className="flex-1 h-9 px-3 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
              />
              <EditableButtonControl
                buttonId="modal_menu_add_tab"
                section="Sidebar Menu"
                defaultLabel="Add Tab"
              >
                {(label) => (
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 h-9 px-3.5 rounded-xl text-[12px] font-bold text-white shrink-0 cursor-pointer hover:brightness-105"
                    style={{
                      background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>
            </form>

            {menuFeedback && (
              <div
                className={`rounded-xl px-3 py-2 text-[12px] font-medium border shrink-0 ${
                  menuFeedback.type === 'error'
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {menuFeedback.text}
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
              {draftMenuOrder.map((tabId, index) => {
                const Icon = getDraftTabIcon(tabId);
                const label = getDraftTabLabel(tabId);
                const isCustom = isCustomMenuId(tabId);
                const isEditingRow = editingMenuTabId === tabId;
                const isHidden = draftHiddenIds.includes(tabId);
                const isDragging = draggedMenuId === tabId;
                const isDragTarget = dragOverMenuId === tabId && draggedMenuId !== tabId;
                return (
                  <div
                    key={tabId}
                    draggable={!isEditingRow}
                    onDragStart={() => {
                      if (isEditingRow) return;
                      setDraggedMenuId(tabId);
                      setDragOverMenuId(tabId);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverMenuId !== tabId) {
                        setDragOverMenuId(tabId);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropDraftMenu(tabId);
                    }}
                    onDragEnd={() => {
                      setDraggedMenuId(null);
                      setDragOverMenuId(null);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-all select-none ${
                      isEditingRow ? '' : 'cursor-grab active:cursor-grabbing'
                    } ${
                      isDragTarget
                        ? 'border-[#7C3AED] bg-purple-50 dark:bg-[#7C3AED]/20 shadow-sm'
                        : isDragging
                        ? 'opacity-50 border-dashed border-[#7C3AED] bg-[#F5F7FA] dark:bg-[#161F4D]'
                        : isHidden
                        ? 'bg-slate-100/80 dark:bg-[#0D1333] border-[#E2E8F0] dark:border-[#232D61] opacity-70'
                        : 'bg-[#F5F7FA] dark:bg-[#161F4D] border-[#E2E8F0] dark:border-[#253066]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <GripVertical className="w-4 h-4 text-[#94A3B8] dark:text-slate-400 shrink-0" />
                      <Icon className="w-4 h-4 text-[#7C3AED] dark:text-[#C4B5FD] shrink-0" />
                      {isEditingRow ? (
                        <div className="flex items-center gap-1 flex-1 min-w-0">
                          <input
                            type="text"
                            value={editingMenuTabLabel}
                            onChange={(e) => setEditingMenuTabLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCommitRenameDraftTab();
                              } else if (e.key === 'Escape') {
                                setEditingMenuTabId(null);
                                setEditingMenuTabLabel('');
                              }
                            }}
                            autoFocus
                            className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#7C3AED] text-[12.5px] font-semibold text-[#0F172A] dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={handleCommitRenameDraftTab}
                            aria-label="Confirm tab name"
                            className="p-1 rounded-lg bg-emerald-600 text-white cursor-pointer shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMenuTabId(null);
                              setEditingMenuTabLabel('');
                            }}
                            aria-label="Cancel rename"
                            className="p-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`text-[13px] font-bold truncate ${
                            isHidden
                              ? 'line-through text-[#64748B] dark:text-slate-400'
                              : 'text-[#0F172A] dark:text-white'
                          }`}
                        >
                          {label}
                        </span>
                      )}
                    </div>

                    {!isEditingRow && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartRenameDraftTab(tabId)}
                          aria-label={`Rename ${label}`}
                          title="Edit Tab Name"
                          className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveDraftMenu(tabId, -1)}
                          aria-label={`Move ${label} up`}
                          title="Move Up"
                          className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === draftMenuOrder.length - 1}
                          onClick={() => handleMoveDraftMenu(tabId, 1)}
                          aria-label={`Move ${label} down`}
                          title="Move Down"
                          className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:text-[#7C3AED] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <EditableButtonControl
                          buttonId={isHidden ? 'modal_menu_hidden' : 'modal_menu_shown'}
                          section="Sidebar Menu"
                          defaultLabel={isHidden ? 'Hidden' : 'Shown'}
                        >
                          {(label) => (
                            <button
                              type="button"
                              onClick={() => handleToggleDraftMenuHidden(tabId)}
                              aria-label={isHidden ? `Show ${label}` : `Hide ${label}`}
                              title={isHidden ? 'Click to Show' : 'Click to Hide'}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                isHidden
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isHidden ? (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>{label}</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>{label}</span>
                                </>
                              )}
                            </button>
                          )}
                        </EditableButtonControl>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomDraftTab(tabId)}
                            aria-label={`Delete ${label}`}
                            title="Delete Custom Tab"
                            className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#253066] shrink-0">
              <EditableButtonControl
                buttonId="modal_menu_reset_default"
                section="Sidebar Menu"
                defaultLabel="Reset Default"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={handleResetDraftMenu}
                    disabled={menuSaving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                )}
              </EditableButtonControl>

              <div className="flex items-center gap-2">
                <EditableButtonControl
                  buttonId="modal_menu_cancel"
                  section="Sidebar Menu"
                  defaultLabel="Cancel"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={() => setMenuEditorOpen(false)}
                      disabled={menuSaving}
                      className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      {label}
                    </button>
                  )}
                </EditableButtonControl>
                <EditableButtonControl
                  buttonId="modal_menu_save"
                  section="Sidebar Menu"
                  defaultLabel="Save Menu"
                >
                  {(label) => (
                    <button
                      type="button"
                      onClick={handleSaveMenuOrder}
                      disabled={menuSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{menuSaving ? 'Saving...' : label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </div>
            </div>
          </div>
        </div>
      )}

      {isAdmin && profileInstructionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Student Profile Important Instruction"
          className="fixed inset-0 z-[9992] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl">
            <Suspense fallback={<DashboardSubViewFallback />}>
              <AdminProfileInstructionEditor
                config={profileInstructionConfig}
                isAdmin={isAdmin}
                onConfigChange={setProfileInstructionConfig}
                onClose={() => setProfileInstructionModalOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 z-[9995] flex items-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-2.5 text-[12.5px] font-bold shadow-[0_12px_28px_rgba(16,185,129,0.35)] border border-emerald-400/50"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
