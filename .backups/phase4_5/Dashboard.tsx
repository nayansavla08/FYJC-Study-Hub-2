import { useState, useEffect, useMemo, type FormEvent } from 'react';
import {
  Home,
  BookOpen,
  Bell,
  Newspaper,
  GraduationCap,
  MessageSquare,
  User,
  Trophy,
  LogOut,
  Search,
  ChevronDown,
  Moon,
  Sun,
  ArrowRight,
  Calculator,
  TrendingUp,
  Briefcase,
  Users,
  Laptop,
  Activity,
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
} from 'lucide-react';
import SubjectDetailView from './SubjectDetailView';
import {
  fetchHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  subscribeHolidays,
  matchesHolidayMonth,
  MONTH_OPTIONS,
  type HolidayRecord,
  type HolidayType,
} from '../lib/holidays';
import {
  fetchApprovedAnnouncements,
  fetchAllAnnouncements,
  createPendingAnnouncement,
  approveAnnouncement,
  rejectAnnouncement,
  revokeAnnouncement,
  updateAnnouncementMessage,
  subscribeAnnouncements,
  type AnnouncementRecord,
} from '../lib/announcements';
import {
  type StudentProfile,
  type AdminProfile,
  type RuleRegulation,
  calculateProgressPercent,
  getStoredCompletedChapterIds,
  syncStudentActivity,
  updateStudentProfileDetails,
  fetchRulesRegulations,
  subscribeRulesRegulations,
  createRuleRegulation,
  updateRuleRegulation,
  deleteRuleRegulation,
  fetchAllStudents,
  subscribeAllStudents,
  deleteStudentRecord,
} from '../lib/supabase';
import {
  SUBJECTS,
  INSIDER_NEWS_ITEM,
  type SubjectItem,
} from '../data/studyData';

type NavTab =
  | 'dashboard'
  | 'subjects'
  | 'holidays'
  | 'announcements'
  | 'news'
  | 'svv'
  | 'queries'
  | 'rules'
  | 'profile';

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

function SubjectIcon({
  iconKey,
  darkText = false,
}: {
  iconKey: SubjectItem['iconKey'];
  darkText?: boolean;
}) {
  const colorClass = darkText ? 'text-[#0F172A]' : 'text-white';
  switch (iconKey) {
    case 'bookkeeping':
      return <Calculator className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'economics':
      return <TrendingUp className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'ocm':
      return <Briefcase className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'sp':
      return <Users className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'mathematics':
      return (
        <span
          className={`text-[17px] xl:text-[19px] font-bold leading-none ${colorClass}`}
          aria-hidden="true"
        >
          &Sigma;
        </span>
      );
    case 'english':
      return <BookOpen className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'it':
      return <Laptop className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
    case 'pe':
      return <Activity className={`w-4 h-4 xl:w-5 xl:h-5 ${colorClass}`} />;
  }
}

export default function Dashboard(props: DashboardProps) {
  const admin: AdminProfile | null =
    props.role === 'admin' &&
    (props.admin.role === 'admin' || props.admin.role === 'super_admin')
      ? props.admin
      : null;
  const isAdmin = Boolean(admin);
  const student: StudentProfile | null = props.role === 'admin' ? null : props.student;
  const onStudentChange = props.role === 'admin' ? undefined : props.onStudentChange;
  const onLogout = props.onLogout;

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerImgError, setBannerImgError] = useState(false);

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
  const [holidaySearch, setHolidaySearch] = useState('');
  const [holidayMonth, setHolidayMonth] = useState('all');
  const [holidayDateInput, setHolidayDateInput] = useState('');
  const [holidayDayInput, setHolidayDayInput] = useState('');
  const [holidayNameInput, setHolidayNameInput] = useState('');
  const [holidayTypeInput, setHolidayTypeInput] =
    useState<HolidayType>('Festival');
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [holidaySubmitting, setHolidaySubmitting] = useState(false);
  const [holidayFeedback, setHolidayFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [deletingHolidayId, setDeletingHolidayId] = useState<string | null>(
    null
  );

  // Live Announcements state (from Supabase 'announcements' table)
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

  // Editable Class & Phone in My Profile
  const [editClass, setEditClass] = useState(student?.class_name || '');
  const [editPhone, setEditPhone] = useState(student?.phone || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Completed chapter IDs tracked per student
  const [completedChapterIds, setCompletedChapterIds] = useState<string[]>(() =>
    student ? getStoredCompletedChapterIds(student.email) : []
  );

  // Queries state for "My Queries" / "Ask Nayan"
  const [queryInput, setQueryInput] = useState('');
  const [queries, setQueries] = useState<Array<{ id: string; text: string; time: string }>>([]);

  useEffect(() => {
    if (student) {
      setCompletedChapterIds(getStoredCompletedChapterIds(student.email));
      setEditClass(student.class_name || '');
      setEditPhone(student.phone || '');
    }
  }, [student?.email, student?.class_name, student?.phone]);

  // Live subscription for rules_regulations table
  useEffect(() => {
    let active = true;
    async function loadRules(showSpinner = false) {
      if (showSpinner && active) setRulesLoading(true);
      const res = await fetchRulesRegulations();
      if (!active) return;
      if (res.ok) {
        setRules(res.rules);
        setRulesError(null);
      } else {
        setRules([]);
        setRulesError(res.error || 'Unable to load rules from Supabase.');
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
  }, []);

  // Live subscription for Super Admin full students list
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function loadStudents(showSpinner = false) {
      if (showSpinner && active) setStudentsLoading(true);
      const res = await fetchAllStudents();
      if (!active) return;
      if (res.ok) {
        setAllStudents(res.students);
        setStudentsError(null);
      } else {
        setAllStudents([]);
        setStudentsError(res.error || 'Unable to load students from Supabase.');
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

  const isApprovedStudent = Boolean(
    student &&
      (student.role || '').toLowerCase() === 'student' &&
      (student.approval_status || '').toLowerCase() === 'approved'
  );

  // Live subscription for Holidays table
  useEffect(() => {
    if (!isAdmin && !isApprovedStudent) {
      setHolidays([]);
      setHolidaysLoading(false);
      return;
    }

    let active = true;
    async function loadHolidays(showSpinner = false) {
      if (showSpinner && active) setHolidaysLoading(true);
      const res = await fetchHolidays();
      if (!active) return;
      if (res.ok) {
        setHolidays(res.holidays);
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
  }, [isAdmin, isApprovedStudent]);

  // Live subscription for Announcements table
  useEffect(() => {
    if (!isAdmin && !isApprovedStudent) {
      setAnnouncements([]);
      setAnnouncementsLoading(false);
      return;
    }

    let active = true;
    async function loadAnnouncements(showSpinner = false) {
      if (showSpinner && active) setAnnouncementsLoading(true);
      const res = isAdmin
        ? await fetchAllAnnouncements()
        : await fetchApprovedAnnouncements();
      if (!active) return;
      if (res.ok) {
        setAnnouncements(res.announcements);
        setPendingDrafts((prev) => {
          const next = { ...prev };
          for (const item of res.announcements) {
            if (item.status === 'pending' && !(item.id in next)) {
              next[item.id] = item.message;
            }
          }
          return next;
        });
      }
      setAnnouncementsLoading(false);
    }

    void loadAnnouncements(true);
    const unsubscribe = subscribeAnnouncements(() => {
      void loadAnnouncements(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isAdmin, isApprovedStudent]);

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
    const catalogTotal = SUBJECTS.reduce((sum, s) => sum + s.chapters.length, 0);
    return student && student.total_chapters > 0
      ? student.total_chapters
      : catalogTotal;
  }, [student]);

  const completedChapters = useMemo(() => {
    if (!student) return 0;
    if (completedChapterIds.length > 0) {
      return completedChapterIds.length;
    }
    return student.completed_chapters;
  }, [completedChapterIds.length, student]);

  const progressPercent = calculateProgressPercent(completedChapters, totalChapters);

  const displayName = isAdmin
    ? admin?.name || 'Super Admin'
    : student?.full_name || 'Student';

  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return isAdmin ? 'Admin' : 'Student';
    return trimmed.split(/\s+/)[0];
  }, [displayName, isAdmin]);

  const avatarInitial = firstName.charAt(0).toUpperCase() || 'S';

  const classLabel = student?.class_name || student?.division || '';
  const divisionDisplay = classLabel
    ? classLabel.toLowerCase().includes('division') ||
      classLabel.toLowerCase().includes('fyjc') ||
      classLabel.toLowerCase().includes('class')
      ? classLabel
      : `${classLabel}`
    : '';

  const topBarSubtitle = isAdmin
    ? admin?.email || 'Super Admin'
    : [
        divisionDisplay || null,
        student?.roll_no
          ? `Roll No. ${student.roll_no}`
          : student?.phone || null,
      ]
        .filter(Boolean)
        .join(' • ') || student?.email || '';

  const streakCount = Math.max(0, student?.streak_count || 0);
  const streakBarPercent =
    streakCount === 0 ? 0 : Math.min(100, Math.max(20, streakCount * 20));

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SUBJECTS;
    return SUBJECTS.filter(
      (subj) =>
        subj.name.toLowerCase().includes(q) ||
        subj.chapters.some((c) => c.title.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allStudents;
    return allStudents.filter(
      (item) =>
        item.full_name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.class_name.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q)
    );
  }, [allStudents, searchQuery]);

  const handleOpenSubject = async (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setActiveTab('subjects');
    setMobileMenuOpen(false);
    if (student && onStudentChange) {
      const updated = await syncStudentActivity(student, {
        completedChapters,
        totalChapters,
        recordStudy: true,
      });
      onStudentChange(updated);
    }
  };

  const handleSelectNav = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab !== 'subjects') {
      setSelectedSubjectId(null);
    }
    setMobileMenuOpen(false);
  };

  const handleSubmitQuery = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    setQueries((prev) => [
      { id: String(Date.now()), text: trimmed, time: 'Just now' },
      ...prev,
    ]);
    setQueryInput('');
  };

  const handleSubmitRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const trimmedTitle = ruleTitle.trim();
    const trimmedContent = ruleContent.trim();
    if (!trimmedTitle) {
      setRuleFeedback('Please enter a rule title.');
      return;
    }

    setRuleSubmitting(true);
    setRuleFeedback(null);

    const res = editingRuleId
      ? await updateRuleRegulation(editingRuleId, {
          title: trimmedTitle,
          content: trimmedContent,
        })
      : await createRuleRegulation({
          title: trimmedTitle,
          content: trimmedContent,
        });

    if (res.ok) {
      setRuleTitle('');
      setRuleContent('');
      setEditingRuleId(null);
      setRuleFeedback(editingRuleId ? 'Rule updated.' : 'Rule added.');
      const refreshed = await fetchRulesRegulations();
      if (refreshed.ok) {
        setRules(refreshed.rules);
        setRulesError(null);
      }
    } else {
      setRuleFeedback(res.error || 'Unable to save rule.');
    }

    setRuleSubmitting(false);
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

  const handleSaveProfileDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!student || !onStudentChange) return;
    setProfileSaving(true);
    setProfileFeedback(null);
    const res = await updateStudentProfileDetails(student, {
      className: editClass,
      phone: editPhone,
    });
    setProfileSaving(false);
    if (res.ok && res.student) {
      onStudentChange(res.student);
      setProfileFeedback('Saved to Supabase.');
    } else {
      setProfileFeedback(res.error || 'Failed to update profile.');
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
    const res = await deleteStudentRecord(target);
    setDeletingKey(null);
    if (res.ok) {
      setAllStudents((prev) =>
        prev.filter((item) => String(item.id ?? item.email) !== key)
      );
    } else {
      setStudentsError(res.error || 'Unable to delete student.');
    }
  };

  const filteredHolidays = useMemo(() => {
    const q = holidaySearch.trim().toLowerCase();
    return holidays.filter((item) => {
      if (!matchesHolidayMonth(item.date, holidayMonth)) return false;
      if (!q) return true;
      return (
        item.holiday_name.toLowerCase().includes(q) ||
        item.date.toLowerCase().includes(q) ||
        item.day.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [holidays, holidaySearch, holidayMonth]);

  const handleSubmitHoliday = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (
      !holidayDateInput.trim() ||
      !holidayDayInput.trim() ||
      !holidayNameInput.trim()
    ) {
      setHolidayFeedback({
        type: 'error',
        text: 'Please enter Date, Day, and Holiday Name.',
      });
      return;
    }

    setHolidaySubmitting(true);
    setHolidayFeedback(null);

    const payload = {
      date: holidayDateInput.trim(),
      day: holidayDayInput.trim(),
      holiday_name: holidayNameInput.trim(),
      type: holidayTypeInput,
    };

    const res = editingHolidayId
      ? await updateHoliday(editingHolidayId, payload)
      : await createHoliday(payload);

    if (res.ok) {
      setHolidayDateInput('');
      setHolidayDayInput('');
      setHolidayNameInput('');
      setHolidayTypeInput('Festival');
      setEditingHolidayId(null);
      setHolidayFeedback({
        type: 'success',
        text: editingHolidayId ? 'Holiday updated.' : 'Holiday added.',
      });
      if (!editingHolidayId) {
        void createPendingAnnouncement({
          section_name: 'Holiday',
          message: 'Holiday List Updated',
        });
      }
      const refreshed = await fetchHolidays();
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
  };

  const handleStartEditHoliday = (item: HolidayRecord) => {
    setEditingHolidayId(item.id);
    setHolidayDateInput(item.date);
    setHolidayDayInput(item.day);
    setHolidayNameInput(item.holiday_name);
    setHolidayTypeInput(item.type);
    setHolidayFeedback(null);
  };

  const handleCancelEditHoliday = () => {
    setEditingHolidayId(null);
    setHolidayDateInput('');
    setHolidayDayInput('');
    setHolidayNameInput('');
    setHolidayTypeInput('Festival');
    setHolidayFeedback(null);
  };

  const handleDeleteHoliday = async (id: string) => {
    if (!isAdmin) return;
    setDeletingHolidayId(id);
    setHolidayFeedback(null);
    const res = await deleteHoliday(id);
    if (res.ok) {
      if (editingHolidayId === id) {
        handleCancelEditHoliday();
      }
      const refreshed = await fetchHolidays();
      if (refreshed.ok) {
        setHolidays(refreshed.holidays);
      }
      setHolidayFeedback({ type: 'success', text: 'Holiday deleted.' });
    } else {
      setHolidayFeedback({
        type: 'error',
        text: res.error || 'Unable to delete holiday.',
      });
    }
    setDeletingHolidayId(null);
  };

  const pendingAnnouncements = useMemo(
    () => announcements.filter((a) => a.status === 'pending'),
    [announcements]
  );

  const approvedAnnouncements = useMemo(
    () => announcements.filter((a) => a.status === 'approved'),
    [announcements]
  );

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
    if (!editedText) {
      setAnnouncementFeedback({
        type: 'error',
        text: 'Please enter an announcement message before approving.',
      });
      return;
    }
    setAnnouncementActionId(item.id);
    setAnnouncementFeedback(null);
    const res = await approveAnnouncement(item.id, editedText);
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

  const handleSaveEditedAnnouncement = async (id: string) => {
    if (!isAdmin) return;
    const trimmed = editAnnouncementText.trim();
    if (!trimmed) {
      setAnnouncementFeedback({
        type: 'error',
        text: 'Announcement line cannot be empty.',
      });
      return;
    }
    setAnnouncementActionId(id);
    setAnnouncementFeedback(null);
    const res = await updateAnnouncementMessage(id, trimmed);
    if (res.ok) {
      setEditingAnnouncementId(null);
      setEditAnnouncementText('');
      setAnnouncementFeedback({
        type: 'success',
        text: 'Announcement line updated.',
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

  const activeSubject = useMemo(
    () => SUBJECTS.find((s) => s.id === selectedSubjectId) || null,
    [selectedSubjectId]
  );

  // SVG progress circle math
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (progressPercent / 100) * ringCircumference;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = isAdmin
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: Home },
        { id: 'subjects', label: 'My Subjects', icon: BookOpen },
        { id: 'holidays', label: 'Holidays', icon: Calendar },
        {
          id: 'announcements',
          label: 'Announcements',
          icon: Bell,
          badge:
            pendingAnnouncements.length > 0
              ? pendingAnnouncements.length
              : undefined,
        },
        { id: 'rules', label: 'Rules & Regulations', icon: ShieldCheck },
      ]
    : [
        { id: 'dashboard', label: 'Dashboard', icon: Home },
        { id: 'subjects', label: 'My Subjects', icon: BookOpen },
        {
          id: 'announcements',
          label: 'Announcements',
          icon: Bell,
          badge:
            approvedAnnouncements.length > 0
              ? approvedAnnouncements.length
              : undefined,
        },
        { id: 'news', label: 'Insider News', icon: Newspaper },
        { id: 'svv', label: 'SVV Login', icon: GraduationCap },
        { id: 'queries', label: 'My Queries', icon: MessageSquare },
        { id: 'profile', label: 'My Profile', icon: User },
      ];

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-3.5 xl:p-4 bg-white dark:bg-[#10173D] text-[#0F172A] dark:text-white border-r border-[#E2E8F0] dark:border-[#232D61]">
      {/* Top Logo */}
      <div>
        <div className="flex items-center justify-between px-1.5 pb-4">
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
        <nav aria-label="Dashboard Navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 xl:py-2.5 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-white shadow-[0_6px_18px_rgba(124,58,237,0.35)]'
                    : 'text-[#0F172A] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-white/10'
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
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      isActive
                        ? 'text-white'
                        : 'text-[#475569] dark:text-slate-300'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Trophy Card + Logout */}
      <div className="space-y-2.5 pt-2">
        {!isAdmin && (
          <div className="rounded-2xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] p-3 text-center">
            <div className="w-8 h-8 mx-auto rounded-full bg-[#FEF3C7] dark:bg-[#F59E0B]/20 flex items-center justify-center mb-1.5">
              <Trophy className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <div className="text-[13px] font-bold text-[#0F172A] dark:text-white tabular-nums">
              {streakCount} Day Streak
            </div>
            <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 mt-0.5">
              Keep going!
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#0B102E] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${streakBarPercent}%`,
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-white/10 transition-colors cursor-pointer border-t border-[#E2E8F0] dark:border-[#232D61] pt-3"
        >
          <LogOut className="w-[17px] h-[17px] text-[#475569] dark:text-slate-300" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full lg:h-screen lg:w-screen lg:overflow-hidden flex bg-[#F5F7FA] dark:bg-[#090E2B] text-[#0F172A] dark:text-white transition-colors">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[225px] xl:w-[244px] h-full shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Collapsible Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[250px] max-w-[80vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-full px-3.5 py-3 lg:px-5 lg:py-3.5 xl:px-6 xl:py-4 gap-3 xl:gap-3.5">
        {/* Top Bar */}
        <header className="h-[46px] xl:h-[52px] shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-[440px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#232D61] text-[#0F172A] dark:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anything..."
                aria-label="Search anything"
                className="w-full h-[38px] xl:h-[42px] pl-10 pr-4 rounded-full bg-white dark:bg-[#131A40] text-[13px] text-[#0F172A] dark:text-white placeholder-[#64748B] dark:placeholder-slate-400 border border-[#E2E8F0] dark:border-[#253066] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            {/* Bell Icon with Dynamic Badge */}
            <button
              type="button"
              onClick={() => handleSelectNav('announcements')}
              aria-label="Announcements"
              className="relative p-2 rounded-full bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {(isAdmin
                ? pendingAnnouncements.length
                : approvedAnnouncements.length) > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {isAdmin
                    ? pendingAnnouncements.length
                    : approvedAnnouncements.length}
                </span>
              )}
            </button>

            {/* Profile Cluster */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 cursor-pointer rounded-full py-1 px-1.5 hover:bg-white/80 dark:hover:bg-white/5 transition-colors"
              >
                <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-full bg-[#2563EB] text-white font-bold text-[14px] flex items-center justify-center shrink-0">
                  {avatarInitial}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-[13px] font-bold text-[#0F172A] dark:text-white whitespace-nowrap">
                    {displayName}
                  </div>
                  <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 whitespace-nowrap tabular-nums">
                    {topBarSubtitle}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-[#64748B] dark:text-slate-300 hidden sm:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#253066] shadow-lg py-1 z-30">
                  {!isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleSelectNav('profile');
                      }}
                      className="w-full text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                    >
                      My Profile
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      handleSelectNav('rules');
                    }}
                    className="w-full text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                  >
                    Rules &amp; Regulations
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3.5 py-2 text-[12.5px] font-semibold text-[#EF4444] hover:bg-[#F5F7FA] dark:hover:bg-white/10"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>

            {/* Dark Mode Toggle (Moon Icon) */}
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#131A40] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-[17px] h-[17px]" />
              ) : (
                <Moon className="w-[17px] h-[17px]" />
              )}
            </button>
          </div>
        </header>

        {/* Body Grid: Main Content + Right Side Panel */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 xl:gap-4">
          {/* Main Content Area */}
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-2 xl:gap-2.5 min-h-0">
            {isAdmin && activeTab === 'dashboard' ? (
              <>
                <div
                  className="relative rounded-2xl overflow-hidden shrink-0 px-4 py-2.5 lg:px-5 lg:py-2.5 xl:py-3 flex items-center justify-between gap-4 text-white shadow-sm"
                  style={{
                    background:
                      'linear-gradient(90deg, #1E1B4B 0%, #3730A3 48%, #6D28D9 100%)',
                  }}
                >
                  <div className="relative z-10 flex-1 min-w-0 pr-2">
                    <h1 className="text-[19px] sm:text-[21px] lg:text-[21px] xl:text-[24px] font-extrabold tracking-tight leading-tight text-white">
                      Hello, <span className="text-[#C4B5FD]">{firstName}!</span>
                    </h1>
                    <p className="mt-0.5 text-[11.5px] xl:text-[13px] font-medium text-indigo-100 leading-snug">
                      Super Admin Portal — Manage all registered students live.
                    </p>
                  </div>
                </div>

                <section
                  aria-label="All Students"
                  className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 flex flex-col gap-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 xl:w-5 xl:h-5 text-[#7C3AED] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Registered Students ({filteredStudents.length})
                      </h2>
                    </div>
                  </div>

                  {studentsError && !studentsError.toLowerCase().includes('permission denied') && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
                      {studentsError}
                    </div>
                  )}

                  <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                    {studentsLoading ? (
                      <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading students from Supabase...
                      </div>
                    ) : filteredStudents.length === 0 ? (
                      <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                        No students found
                      </div>
                    ) : (
                      filteredStudents.map((item) => {
                        const rowKey = String(item.id ?? item.email);
                        const isRemoving = deletingKey === rowKey;
                        return (
                          <div
                            key={rowKey}
                            className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white truncate">
                                {item.full_name}
                              </div>
                              <div className="text-[12px] text-[#64748B] dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                                <span>{item.email}</span>
                                {item.class_name && <span>Class: {item.class_name}</span>}
                                {item.phone && <span>Phone: {item.phone}</span>}
                              </div>
                            </div>
                            {admin?.role === 'super_admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteStudent(item)}
                                disabled={isRemoving}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[12px] font-bold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isRemoving ? 'Removing...' : 'Remove'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </>
            ) : activeTab === 'dashboard' ? (
              <>
                {/* TOP BANNER (Compact -40% height) */}
                <div
                  className="relative rounded-2xl overflow-hidden shrink-0 px-4 py-2.5 lg:px-5 lg:py-2.5 xl:py-3 flex items-center justify-between gap-4 text-white shadow-sm"
                  style={{
                    background:
                      'linear-gradient(90deg, #1E1B4B 0%, #3730A3 48%, #6D28D9 100%)',
                  }}
                >
                  <div className="relative z-10 flex-1 min-w-0 pr-2">
                    <h1 className="text-[19px] sm:text-[21px] lg:text-[21px] xl:text-[24px] font-extrabold tracking-tight leading-tight text-white">
                      Hello,{' '}
                      <span className="text-[#C4B5FD]">{firstName}!</span>{' '}
                      <span aria-hidden="true">&#x1F44B;</span>
                    </h1>
                    <p className="mt-0.5 text-[11.5px] xl:text-[13px] font-medium text-indigo-100 leading-snug">
                      Welcome back to your study hub.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('subjects')}
                      className="mt-2 xl:mt-2.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] xl:text-[12.5px] font-bold text-white shadow-[0_8px_20px_rgba(124,58,237,0.45)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <span>Explore Subjects</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>

                  {/* Right Side of Banner: Graduation Cap on Books + College Building */}
                  <div className="hidden sm:block relative h-[80px] lg:h-[84px] xl:h-[94px] w-[170px] md:w-[195px] lg:w-[210px] xl:w-[265px] shrink-0 rounded-xl overflow-hidden">
                    {!bannerImgError ? (
                      <img
                        src={BANNER_IMAGE}
                        alt="Graduation cap on books and college building"
                        referrerPolicy="no-referrer"
                        onError={() => setBannerImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-indigo-900/60">
                        <GraduationCap className="w-10 h-10 text-white/80" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-[#3730A3] to-transparent"
                    />
                  </div>
                </div>

                {/* YOUR SUBJECTS SECTION - 4x2 Grid */}
                <section
                  aria-label="Your Subjects"
                  className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 flex flex-col justify-between shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center justify-between gap-3 mb-2.5 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 xl:w-5 xl:h-5 text-[#7C3AED] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Your Subjects
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('subjects')}
                      className="inline-flex items-center gap-1 text-[12px] xl:text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 md:grid-rows-2 auto-rows-fr items-stretch gap-3 xl:gap-3.5 flex-1 min-h-0">
                    {filteredSubjects.map((subject) => {
                      const isYellow = subject.id === 'physical-education';
                      return (
                        <button
                          key={subject.id}
                          type="button"
                          onClick={() => handleOpenSubject(subject.id)}
                          className={`group relative h-full w-full rounded-xl px-2.5 py-2.5 xl:px-3 xl:py-3 flex items-center gap-2 xl:gap-2.5 text-left shadow-sm hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer min-h-[72px] ${
                            isYellow ? 'text-[#0F172A]' : 'text-white'
                          }`}
                          style={{ background: subject.gradient }}
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isYellow ? 'bg-black/10' : 'bg-white/20'
                            }`}
                          >
                            <SubjectIcon iconKey={subject.iconKey} darkText={isYellow} />
                          </div>
                          <span
                            className={`text-[11px] xl:text-[12px] font-bold leading-none whitespace-nowrap tracking-tight ${
                              isYellow ? 'text-[#0F172A]' : 'text-white'
                            }`}
                          >
                            {subject.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* LATEST ANNOUNCEMENTS */}
                <section
                  aria-label="Latest Announcements"
                  className="shrink-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Megaphone className="w-4 h-4 xl:w-5 xl:h-5 text-[#F97316] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Latest Announcements
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('announcements')}
                      className="inline-flex items-center gap-1 text-[12px] xl:text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>

                  <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] divide-y divide-[#E2E8F0] dark:divide-[#253066] relative overflow-hidden">
                    {!isApprovedStudent ? (
                      <div className="px-3.5 py-3 text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                        Only approved students can view announcements.
                      </div>
                    ) : approvedAnnouncements.length === 0 ? (
                      <div className="px-3.5 py-3 text-[12.5px] font-medium text-[#64748B] dark:text-slate-300">
                        No announcements yet.
                      </div>
                    ) : (
                      approvedAnnouncements.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center px-3.5 py-2.5"
                        >
                          <span className="text-[12.5px] xl:text-[13px] font-semibold text-[#0F172A] dark:text-white leading-snug break-words">
                            {item.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </>
            ) : activeTab === 'subjects' ? (
              activeSubject ? (
                <SubjectDetailView
                  subject={activeSubject}
                  isAdmin={isAdmin}
                  onBack={() => setSelectedSubjectId(null)}
                  onActivity={() => {
                    if (student && onStudentChange) {
                      void syncStudentActivity(student, {
                        completedChapters,
                        totalChapters,
                        recordStudy: true,
                      }).then(onStudentChange);
                    }
                  }}
                />
              ) : (
                <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3 overflow-y-auto">
                  <div className="flex items-center justify-between">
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
                        Your Subjects
                      </h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    {filteredSubjects.map((subject) => {
                      const isYellow = subject.id === 'physical-education';
                      return (
                        <button
                          key={subject.id}
                          type="button"
                          onClick={() => handleOpenSubject(subject.id)}
                          className={`group rounded-xl px-3 py-4 flex items-center gap-2.5 text-left shadow-sm hover:brightness-105 cursor-pointer ${
                            isYellow ? 'text-[#0F172A]' : 'text-white'
                          }`}
                          style={{ background: subject.gradient }}
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isYellow ? 'bg-black/10' : 'bg-white/20'
                            }`}
                          >
                            <SubjectIcon iconKey={subject.iconKey} darkText={isYellow} />
                          </div>
                          <span
                            className={`text-[11.5px] xl:text-[12.5px] font-bold leading-none whitespace-nowrap tracking-tight ${
                              isYellow ? 'text-[#0F172A]' : 'text-white'
                            }`}
                          >
                            {subject.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )
            ) : activeTab === 'announcements' ? (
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
                    {isAdmin ? 'Pending Announcements' : 'Announcements'}
                  </h2>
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
                              <input
                                type="text"
                                value={pendingDrafts[item.id] ?? item.message}
                                onChange={(e) =>
                                  setPendingDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                placeholder="Type announcement line to show students..."
                                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                              />
                              <div className="flex items-center gap-2">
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
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRejectAnnouncement(item.id)}
                                  className="px-4 py-1.5 rounded-full text-[12px] font-bold bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-60"
                                >
                                  Reject
                                </button>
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
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]">
                                    {item.section_name || 'Announcement'}
                                  </span>
                                  <span
                                    className={`text-[11px] font-bold ${
                                      isRevoked
                                        ? 'text-[#EF4444]'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    {isRevoked ? 'Revoked (Hidden)' : 'Published'}
                                  </span>
                                </div>

                                {isEditingThis ? (
                                  <div className="space-y-2">
                                    <input
                                      type="text"
                                      value={editAnnouncementText}
                                      onChange={(e) =>
                                        setEditAnnouncementText(e.target.value)
                                      }
                                      placeholder="Edit announcement line..."
                                      className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleSaveEditedAnnouncement(item.id)
                                        }
                                        className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                                        style={{
                                          background:
                                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                        }}
                                      >
                                        SAVE
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => {
                                          setEditingAnnouncementId(null);
                                          setEditAnnouncementText('');
                                        }}
                                        className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white cursor-pointer"
                                      >
                                        CANCEL
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white">
                                    {item.message}
                                  </div>
                                )}

                                {!isEditingThis && (
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <button
                                      type="button"
                                      disabled={isBusy || isRevoked}
                                      onClick={() =>
                                        handleRevokeAnnouncement(item.id)
                                      }
                                      className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                    >
                                      REVOKE
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy || !isRevoked}
                                      onClick={() =>
                                        handleApproveAgainAnnouncement(item)
                                      }
                                      className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                      style={{
                                        background:
                                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                                      }}
                                    >
                                      APPROVE AGAIN
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setEditingAnnouncementId(item.id);
                                        setEditAnnouncementText(item.message);
                                      }}
                                      className="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-60"
                                    >
                                      EDIT
                                    </button>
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
                ) : announcementsLoading ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    Loading announcements...
                  </p>
                ) : approvedAnnouncements.length === 0 ? (
                  <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                    No announcements yet.
                  </p>
                ) : (
                  <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] divide-y divide-[#E2E8F0] dark:divide-[#253066]">
                    {approvedAnnouncements.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-3 text-[13.5px] font-semibold text-[#0F172A] dark:text-white"
                      >
                        {item.message}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : activeTab === 'news' ? (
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
                    Insider News
                  </h2>
                </div>
                <div className="flex flex-col sm:flex-row gap-4 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4">
                  <img
                    src={INSIDER_NEWS_ITEM.image}
                    alt={INSIDER_NEWS_ITEM.title}
                    referrerPolicy="no-referrer"
                    className="w-full sm:w-48 h-32 rounded-xl object-cover shrink-0"
                  />
                  <div>
                    <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-white">
                      {INSIDER_NEWS_ITEM.title}
                    </h3>
                    <p className="mt-1 text-[13px] text-[#64748B] dark:text-slate-300">
                      {INSIDER_NEWS_ITEM.subtitle}
                    </p>
                    <div className="mt-3 flex items-center gap-1.5 text-[12px] text-[#64748B] dark:text-slate-300">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{INSIDER_NEWS_ITEM.date}</span>
                    </div>
                  </div>
                </div>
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
                    Student SVV Login
                  </h2>
                </div>
                <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] flex items-center justify-center">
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
                  <a
                    href="https://svv.somaiya.edu"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-bold text-white"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <span>Open Official Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </section>
            ) : activeTab === 'queries' ? (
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
                    Ask Nayan
                  </h2>
                </div>
                <form onSubmit={handleSubmitQuery} className="flex gap-2">
                  <input
                    type="text"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Have a doubt?"
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[13px] text-[#0F172A] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-xl text-[13px] font-bold text-white cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    Ask Nayan
                  </button>
                </form>
                <div className="space-y-2">
                  {queries.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 flex items-center justify-between"
                    >
                      <span className="text-[13px] font-medium text-[#0F172A] dark:text-white">
                        {q.text}
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-slate-300">
                        {q.time}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
                      <select
                        value={holidayTypeInput}
                        onChange={(e) =>
                          setHolidayTypeInput(e.target.value as HolidayType)
                        }
                        aria-label="Holiday Type"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                      >
                        <option value="Festival">Festival</option>
                        <option value="National">National</option>
                        <option value="Vacation">Vacation</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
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
                          {holidaySubmitting
                            ? 'Saving...'
                            : editingHolidayId
                            ? 'Update Holiday'
                            : 'Add Holiday'}
                        </span>
                      </button>
                      {editingHolidayId && (
                        <button
                          type="button"
                          onClick={handleCancelEditHoliday}
                          className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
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
                    {/* Search + Filter by Month */}
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-[#64748B] dark:text-slate-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={holidaySearch}
                          onChange={(e) => setHolidaySearch(e.target.value)}
                          placeholder="Search holiday by name, date, or day..."
                          className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[13px] text-[#0F172A] dark:text-white placeholder-[#64748B] dark:placeholder-slate-400"
                        />
                      </div>
                      <select
                        value={holidayMonth}
                        onChange={(e) => setHolidayMonth(e.target.value)}
                        aria-label="Filter by Month"
                        className="sm:w-44 h-9 px-3 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[13px] font-medium text-[#0F172A] dark:text-white"
                      >
                        {MONTH_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {holidaysLoading ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        Loading holidays...
                      </p>
                    ) : filteredHolidays.length === 0 ? (
                      <p className="text-[13px] text-[#64748B] dark:text-slate-300">
                        No holidays match your search or selected month.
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
                              <th className="px-3.5 py-2.5 whitespace-nowrap">
                                Type
                              </th>
                              {isAdmin && (
                                <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                  Actions
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#253066] text-[13px]">
                            {filteredHolidays.map((item) => (
                              <tr
                                key={item.id}
                                className="bg-white dark:bg-[#11183C] hover:bg-[#F5F7FA]/70 dark:hover:bg-[#161F4D]/60 transition-colors"
                              >
                                <td className="px-3.5 py-2.5 font-semibold text-[#0F172A] dark:text-white whitespace-nowrap tabular-nums">
                                  {item.date}
                                </td>
                                <td className="px-3.5 py-2.5 text-[#475569] dark:text-slate-300 whitespace-nowrap">
                                  {item.day}
                                </td>
                                <td className="px-3.5 py-2.5 font-bold text-[#0F172A] dark:text-white">
                                  {item.holiday_name}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-bold ${
                                      item.type === 'National'
                                        ? 'bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]'
                                        : item.type === 'Vacation'
                                        ? 'bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24]'
                                        : 'bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#C4B5FD]'
                                    }`}
                                  >
                                    {item.type}
                                  </span>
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
                                      <button
                                        type="button"
                                        disabled={deletingHolidayId === item.id}
                                        onClick={() =>
                                          handleDeleteHoliday(item.id)
                                        }
                                        className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-50"
                                        aria-label="Delete holiday"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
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
                    <textarea
                      value={ruleContent}
                      onChange={(e) => setRuleContent(e.target.value)}
                      placeholder="Rule content / details"
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white resize-none"
                    />
                    <div className="flex flex-wrap items-center gap-2">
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
                          {ruleSubmitting
                            ? 'Saving...'
                            : editingRuleId
                            ? 'Update Rule'
                            : 'Add Rule'}
                        </span>
                      </button>
                      {editingRuleId && (
                        <button
                          type="button"
                          onClick={handleCancelEditRule}
                          className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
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
                            <p className="mt-1 text-[12.5px] text-[#64748B] dark:text-slate-300 leading-relaxed">
                              {rule.description}
                            </p>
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
            ) : (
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
                    My Profile
                  </h2>
                </div>
                {student && (
                  <form
                    onSubmit={handleSaveProfileDetails}
                    className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3 text-[13.5px]"
                  >
                    <div>
                      <div className="font-bold text-[16px] text-[#0F172A] dark:text-white">
                        {student.full_name}
                      </div>
                      <div className="text-[#64748B] dark:text-slate-300">
                        {student.email}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 mb-1">
                          Class
                        </label>
                        <input
                          type="text"
                          value={editClass}
                          onChange={(e) => setEditClass(e.target.value)}
                          placeholder="Enter your class"
                          className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300 mb-1">
                          Phone
                        </label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="Enter your phone"
                          className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[13px] text-[#0F172A] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        {profileSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                      {profileFeedback && (
                        <span className="text-[12px] font-medium text-[#64748B] dark:text-slate-300">
                          {profileFeedback}
                        </span>
                      )}
                    </div>
                  </form>
                )}

                <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#7C3AED]" />
                    <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                      Rules &amp; Regulations
                    </h3>
                  </div>
                  {rulesLoading ? (
                    <p className="text-[12.5px] text-[#64748B] dark:text-slate-300">
                      Loading rules...
                    </p>
                  ) : rulesError || rules.length === 0 ? (
                    <p className="text-[12.5px] text-[#64748B] dark:text-slate-300">
                      No Rules Added Yet
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {rules.map((rule, idx) => (
                        <div
                          key={rule.id}
                          className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2"
                        >
                          <div className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">
                            {idx + 1}. {rule.title}
                          </div>
                          {rule.description && (
                            <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-slate-300">
                              {rule.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT SIDE PANEL */}
          <aside className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3 xl:gap-3.5 min-h-0">
            {isAdmin ? (
              <>
                <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] shrink-0">
                  <div className="flex items-center gap-2.5 mb-2">
                    <Users className="w-4 h-4 xl:w-5 xl:h-5 text-[#06B6D4] shrink-0" />
                    <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                      Total Students
                    </h2>
                  </div>
                  <div className="text-[28px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                    {allStudents.length}
                  </div>
                  <div className="text-[11.5px] text-[#64748B] dark:text-slate-300 mt-0.5">
                    Synced live with Supabase
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 xl:w-5 xl:h-5 text-[#7C3AED] shrink-0" />
                      <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                        Rules &amp; Regulations
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectNav('rules')}
                      className="text-[12px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
                    {rulesError || rules.length === 0 ? (
                      <p className="text-[12px] text-[#64748B] dark:text-slate-300">
                        No Rules Added Yet
                      </p>
                    ) : (
                      rules.map((rule, idx) => (
                        <div
                          key={rule.id}
                          className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2"
                        >
                          <div className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">
                            {idx + 1}. {rule.title}
                          </div>
                          {rule.description && (
                            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-300">
                              {rule.description}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* 1. YOUR PROGRESS Card */}
                <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] shrink-0">
                  <div className="flex items-center gap-2.5 mb-3">
                    <TrendingUp className="w-4 h-4 xl:w-5 xl:h-5 text-[#06B6D4] shrink-0" />
                    <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                      Your Progress
                    </h2>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="relative w-[84px] h-[84px] xl:w-[94px] xl:h-[94px] shrink-0">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="9"
                          className="text-[#E2E8F0] dark:text-[#1D2758]"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="url(#progressRingGrad)"
                          strokeWidth="9"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          className="transition-all duration-300"
                        />
                        <defs>
                          <linearGradient id="progressRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#7C3AED" />
                            <stop offset="100%" stopColor="#9333EA" />
                          </linearGradient>
                        </defs>
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[17px] xl:text-[19px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                          {progressPercent}%
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 pl-1">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Star className="w-4 h-4 text-[#FBBF24] fill-[#FBBF24] shrink-0" />
                      </div>
                      <div className="text-[13px] xl:text-[13.5px] font-bold text-[#0F172A] dark:text-white leading-snug">
                        Goal Complete
                      </div>
                      <div className="text-[11.5px] xl:text-[12px] font-medium text-[#64748B] dark:text-slate-300 mt-0.5 leading-snug">
                        Keep it up!
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. QUICK ACCESS Card */}
                <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 xl:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 shrink-0">
                    <Zap className="w-4 h-4 xl:w-5 xl:h-5 text-[#FACC15] fill-[#FACC15] shrink-0" />
                    <h2 className="text-[15px] xl:text-[16px] font-bold text-[#0F172A] dark:text-white leading-tight">
                      Quick Access
                    </h2>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <a
                      href="https://myaccount.somaiya.edu/#/login"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:border-[#7C3AED]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                          <GraduationCap className="w-5 h-5 text-[#0F172A] dark:text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug break-words">
                            Student SVV Login
                          </div>
                          <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 leading-snug mt-0.5 break-words">
                            Open Official Portal
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleSelectNav('queries')}
                      className="w-full rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:border-[#7C3AED]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                          <MessageSquare className="w-5 h-5 text-[#7C3AED]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug break-words">
                            Ask Nayan
                          </div>
                          <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 leading-snug mt-0.5 break-words">
                            Have a doubt?
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#7C3AED] shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectNav('holidays')}
                      className="w-full rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:border-[#7C3AED]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                          <Calendar className="w-5 h-5 text-[#7C3AED]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug break-words">
                            Holiday List
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#7C3AED] shrink-0" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
