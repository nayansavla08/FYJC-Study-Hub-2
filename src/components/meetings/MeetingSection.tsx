import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  ShieldAlert,
  Square,
  Trash2,
  UserMinus,
  Users,
  Video,
  X,
} from 'lucide-react';
import ConfirmDeleteModal from '../ConfirmDeleteModal';
import LiveMeetingRoom from './LiveMeetingRoom';
import SecureRecordingPlayer from './SecureRecordingPlayer';
import {
  acceptAllJoinRequests,
  clampMeetingEndTime,
  computeEffectiveMeetingStatus,
  createMeeting,
  decideJoinRequest,
  deleteMeeting,
  deleteMeetingInstruction,
  deleteRecording,
  downloadAttendanceCsv,
  endMeetingApi,
  fetchActiveParticipantCount,
  fetchAttendanceRecords,
  fetchAuditLogs,
  fetchLockedStudentProfile,
  fetchMeetingInstructions,
  fetchMeetings,
  fetchMeetingSettings,
  fetchOwnLatestJoinRequest,
  fetchParticipants,
  fetchPendingJoinRequests,
  fetchRecordings,
  formatElapsedTimer,
  formatMeetingDate,
  formatMeetingTime,
  getCachedMeetingsSnapshot,
  kickMeetingStudent,
  MAX_MEETING_DURATION_MINUTES,
  MAX_MEETING_PARTICIPANTS,
  playAdminChime,
  saveMeetingInstruction,
  saveMeetingSettings,
  sendStudentJoinRequest,
  startMeetingApi,
  subscribeJoinRequestsRealtime,
  subscribeMeetingRoomRealtime,
  toggleRecordingPublished,
  updateMeeting,
  type AttendanceRecord,
  type JoinRequestRecord,
  type MeetingAuditLogRecord,
  type MeetingInstructionRecord,
  type MeetingParticipantRecord,
  type MeetingRecord,
  type MeetingSettings,
  type ParticipantStatus,
  type RecordingRecord,
} from '../../lib/meetings';
import { PROFILE_INCOMPLETE_ERROR } from '../../lib/activeSession';
import { supabase } from '../../lib/supabase';

interface MeetingSectionProps {
  isAdmin: boolean;
  userId: string;
  userName: string;
  userEmail: string;
  settings: MeetingSettings;
  onSettingsChanged: (next: MeetingSettings) => void;
  onBack: () => void;
}

type AdminSubTab = 'meetings' | 'instructions' | 'stats' | 'recordings' | 'audit';
type StudentSubTab = 'meetings' | 'instructions';

const EMPTY_MEETING_FORM = {
  title: '',
  subject: 'General',
  meetingDate: new Date().toISOString().slice(0, 10),
  startTime: '10:00',
  endTime: '11:00',
  description: '',
};

export default function MeetingSection({
  isAdmin,
  userId,
  userName,
  userEmail,
  settings,
  onSettingsChanged,
  onBack,
}: MeetingSectionProps) {
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('meetings');
  const [studentSubTab, setStudentSubTab] = useState<StudentSubTab>('meetings');

  const [meetings, setMeetings] = useState<MeetingRecord[]>(
    () => getCachedMeetingsSnapshot() || []
  );
  const [instructions, setInstructions] = useState<MeetingInstructionRecord[]>([]);
  const [recordings, setRecordings] = useState<RecordingRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<MeetingAuditLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(
    () => !(getCachedMeetingsSnapshot()?.length)
  );
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Lazy pagination limits to keep DOM light and scrolling fast
  const [visibleMeetingsCount, setVisibleMeetingsCount] = useState(12);
  const [visibleInstructionsCount, setVisibleInstructionsCount] = useState(15);
  const [visibleAttendanceCount, setVisibleAttendanceCount] = useState(25);
  const [visibleAuditCount, setVisibleAuditCount] = useState(30);
  const adminSubTabRef = useRef<AdminSubTab>(adminSubTab);
  const hasCachedMeetingsRef = useRef<boolean>(Boolean(getCachedMeetingsSnapshot()?.length));
  const auditLoadedRef = useRef(false);
  const realtimeTimerRef = useRef<number | null>(null);

  // Admin Tab Name & Publish Controls
  const [editingTabName, setEditingTabName] = useState(false);
  const [tabNameDraft, setTabNameDraft] = useState(settings.tabName);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Admin Create/Edit Meeting Form
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [meetingForm, setMeetingForm] = useState(EMPTY_MEETING_FORM);
  const [meetingTimeError, setMeetingTimeError] = useState<string | null>(null);
  const [meetingSaving, setMeetingSaving] = useState(false);

  // Admin Instruction Form
  const [showInstForm, setShowInstForm] = useState(false);
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [instMeetingId, setInstMeetingId] = useState<string>('');
  const [instTitle, setInstTitle] = useState('');
  const [instContent, setInstContent] = useState('');
  const [instSaving, setInstSaving] = useState(false);

  // Admin Stats & Lobby selection
  const [selectedStatsMeetingId, setSelectedStatsMeetingId] = useState<string>('');
  const [statsParticipants, setStatsParticipants] = useState<MeetingParticipantRecord[]>([]);
  const [statsParticipantCount, setStatsParticipantCount] = useState<number>(1);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<JoinRequestRecord[]>([]);
  const prevStatsReqIdsRef = useRef<Set<string>>(new Set());

  // Active Room & Student Waiting Lobby
  const [activeRoomMeeting, setActiveRoomMeeting] = useState<MeetingRecord | null>(null);
  const [lobbyMeeting, setLobbyMeeting] = useState<MeetingRecord | null>(null);
  const [lobbyStatus, setLobbyStatus] = useState<ParticipantStatus | null>(null);
  const [lobbyMessage, setLobbyMessage] = useState<string | null>(null);
  const [joiningMeetingId, setJoiningMeetingId] = useState<string | null>(null);
  const activeAttemptRef = useRef<{
    meetingId: string;
    requestId: string | null;
    startedAtMs: number;
  } | null>(null);

  // Own student attendance map (meetingId -> true) — NO counts!
  const [myAttendedIds, setMyAttendedIds] = useState<Set<string>>(new Set());

  // Locked verified student profile (FirstName Surname strictly from Supabase profiles)
  const [lockedProfile, setLockedProfile] = useState<{
    fullName: string;
    complete: boolean;
    loaded: boolean;
  }>({ fullName: '', complete: true, loaded: isAdmin });

  // Recording player & delete modals
  const [playingRecording, setPlayingRecording] = useState<RecordingRecord | null>(null);
  const [confirmDeleteMeeting, setConfirmDeleteMeeting] = useState<MeetingRecord | null>(null);
  const [confirmDeleteInst, setConfirmDeleteInst] = useState<MeetingInstructionRecord | null>(null);
  const [confirmDeleteRec, setConfirmDeleteRec] = useState<RecordingRecord | null>(null);

  useEffect(() => {
    setTabNameDraft(settings.tabName);
  }, [settings.tabName]);

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    adminSubTabRef.current = adminSubTab;
    if (isAdmin && (adminSubTab === 'audit' || adminSubTab === 'stats') && !auditLoadedRef.current) {
      auditLoadedRef.current = true;
      void fetchAuditLogs().then(setAuditLogs);
    }
  }, [adminSubTab, isAdmin]);

  useEffect(() => {
    setVisibleAttendanceCount(25);
  }, [selectedStatsMeetingId]);

  const loadAll = useCallback(
    async (options?: { silent?: boolean; force?: boolean }) => {
      const silent = options?.silent === true;
      const force = options?.force === true;
      if (!silent && !hasCachedMeetingsRef.current) {
        setLoading(true);
      }
      const [setRes, mRes, iRes, rRes, attList] = await Promise.all([
        fetchMeetingSettings({ force }),
        fetchMeetings({ force }),
        fetchMeetingInstructions(null, { force }),
        fetchRecordings(),
        fetchAttendanceRecords(),
      ]);
      if (setRes.schemaMissing || mRes.schemaMissing) {
        setSchemaMissing(true);
      } else {
        setSchemaMissing(false);
      }
      if (setRes.ok) onSettingsChanged(setRes.settings);
      if (mRes.ok) {
        hasCachedMeetingsRef.current = true;
        setMeetings(mRes.meetings);
        setSelectedStatsMeetingId((prev) => prev || mRes.meetings[0]?.id || '');
      }
      if (iRes.ok) setInstructions(iRes.instructions);
      setRecordings(rRes);

      setAttendance(attList);
      if (!isAdmin) {
        setMyAttendedIds(new Set(attList.filter((a) => a.userId === userId).map((a) => a.meetingId)));
      }
      if (isAdmin && (adminSubTabRef.current === 'audit' || adminSubTabRef.current === 'stats')) {
        auditLoadedRef.current = true;
        const logs = await fetchAuditLogs();
        setAuditLogs(logs);
      }
      if (!isAdmin) {
        const lp = await fetchLockedStudentProfile(userId, { force });
        setLockedProfile({ fullName: lp.fullName, complete: lp.complete, loaded: true });
      }
      setLoading(false);
    },
    [isAdmin, onSettingsChanged, userId]
  );

  useEffect(() => {
    void loadAll({ silent: hasCachedMeetingsRef.current });
  }, [loadAll]);

  // Debounced Realtime sync for meetings, instructions, recordings, attendance, audit alerts
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const scheduleRefresh = (kind: 'meetings' | 'instructions' | 'recordings' | 'attendance') => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(() => {
        realtimeTimerRef.current = null;
        if (kind === 'meetings') {
          void fetchMeetings({ force: true }).then((mRes) => {
            if (mRes.ok) {
              hasCachedMeetingsRef.current = true;
              setMeetings(mRes.meetings);
              setSelectedStatsMeetingId((prev) => prev || mRes.meetings[0]?.id || '');
            }
          });
        } else if (kind === 'instructions') {
          void fetchMeetingInstructions(null, { force: true }).then((iRes) => {
            if (iRes.ok) setInstructions(iRes.instructions);
          });
        } else if (kind === 'recordings') {
          void fetchRecordings().then(setRecordings);
        } else {
          void fetchAttendanceRecords().then((attList) => {
            setAttendance(attList);
            if (!isAdmin) {
              setMyAttendedIds(
                new Set(attList.filter((a) => a.userId === userId).map((a) => a.meetingId))
              );
            }
          });
        }
      }, 350);
    };
    const ch = client
      .channel(`meeting-section-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, () =>
        scheduleRefresh('meetings')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'instructions' }, () =>
        scheduleRefresh('instructions')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recordings' }, () =>
        scheduleRefresh('recordings')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () =>
        scheduleRefresh('attendance')
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'meeting_audit_logs' }, () => {
        if (isAdmin && (adminSubTabRef.current === 'audit' || adminSubTabRef.current === 'stats')) {
          void fetchAuditLogs().then(setAuditLogs);
        }
      })
      .subscribe();
    return () => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
      void client.removeChannel(ch);
    };
  }, [isAdmin, userId]);

  // Admin: load live join requests & participants for selected stats meeting
  useEffect(() => {
    if (!isAdmin || !selectedStatsMeetingId) {
      setStatsParticipants([]);
      setStatsParticipantCount(1);
      setPendingJoinRequests([]);
      prevStatsReqIdsRef.current = new Set();
      return;
    }
    const refresh = () => {
      void fetchParticipants(selectedStatsMeetingId).then(setStatsParticipants);
      void fetchActiveParticipantCount(selectedStatsMeetingId).then(setStatsParticipantCount);
      void fetchPendingJoinRequests(selectedStatsMeetingId).then((reqs) => {
        const hasNew = reqs.some((r) => !prevStatsReqIdsRef.current.has(r.id));
        if (hasNew && prevStatsReqIdsRef.current.size >= 0 && reqs.length > 0) {
          playAdminChime('join');
        }
        prevStatsReqIdsRef.current = new Set(reqs.map((r) => r.id));
        setPendingJoinRequests(reqs);
      });
    };
    refresh();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 15_000);
    const unsubRoom = subscribeMeetingRoomRealtime(selectedStatsMeetingId, {
      onParticipantsChange: refresh,
      onAttendanceChange: () => void fetchAttendanceRecords().then(setAttendance),
    });
    const unsubJr = subscribeJoinRequestsRealtime(selectedStatsMeetingId, refresh);
    return () => {
      window.clearInterval(poll);
      unsubRoom();
      unsubJr();
    };
  }, [isAdmin, selectedStatsMeetingId]);

  // Student Waiting Room Realtime Listener (auto enters immediately when Admin accepts; ignores stale declines!)
  useEffect(() => {
    if (isAdmin || !lobbyMeeting) return;
    let active = true;
    const checkStatus = async () => {
      if (!active) return;
      const attempt = activeAttemptRef.current;
      const latest = await fetchOwnLatestJoinRequest(lobbyMeeting.id, userId);
      if (!active) return;

      if (latest?.status === 'accepted') {
        activeAttemptRef.current = null;
        setLobbyStatus('approved');
        setActiveRoomMeeting(lobbyMeeting);
        setLobbyMeeting(null);
        setLobbyMessage(null);
        return;
      }

      if (latest?.status === 'kicked') {
        setLobbyStatus('kicked');
        setLobbyMessage('You were removed from the meeting by Admin');
        return;
      }

      if (latest?.status === 'rejected') {
        // Ignore stale declines from previous attempts so retries are NEVER stuck!
        const matchesCurrentId =
          Boolean(attempt?.requestId) && Boolean(latest.id) && latest.id === attempt?.requestId;
        const latestMs = latest.createdAt ? Date.parse(latest.createdAt) : 0;
        const isAfterAttemptStart =
          attempt?.meetingId === lobbyMeeting.id &&
          Number.isFinite(latestMs) &&
          latestMs >= attempt.startedAtMs - 1500;
        const isCurrentDecline = matchesCurrentId || (!attempt?.requestId && isAfterAttemptStart);

        if (isCurrentDecline) {
          setLobbyStatus('rejected');
          setLobbyMessage('Admin declined your request');
        }
        return;
      }

      // Still pending or syncing — stay in waiting room
      setLobbyStatus((prev) => (prev === 'rejected' || prev === 'kicked' ? prev : 'lobby'));
    };

    void checkStatus();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkStatus();
    }, 10_000);
    const unsubJr = subscribeJoinRequestsRealtime(lobbyMeeting.id, () => void checkStatus());
    const unsubRoom = subscribeMeetingRoomRealtime(lobbyMeeting.id, {
      onParticipantsChange: () => void checkStatus(),
      onMeetingChange: () => {
        void fetchMeetings().then((res) => {
          const updated = res.meetings.find((m) => m.id === lobbyMeeting.id);
          if (updated && updated.status === 'ended') {
            activeAttemptRef.current = null;
            setLobbyMeeting(null);
            setLobbyStatus(null);
            setLobbyMessage(null);
            notify('err', 'This meeting has ended.');
          }
        });
      },
    });
    return () => {
      active = false;
      window.clearInterval(poll);
      unsubJr();
      unsubRoom();
    };
  }, [isAdmin, lobbyMeeting, userId, notify]);

  // Admin handlers
  const handleTogglePublishTab = async () => {
    setSettingsSaving(true);
    const res = await saveMeetingSettings({ isPublished: !settings.isPublished });
    setSettingsSaving(false);
    if (!res.ok || !res.settings) {
      notify('err', res.error || 'Could not update tab visibility.');
      return;
    }
    onSettingsChanged(res.settings);
    notify(
      'ok',
      res.settings.isPublished
        ? `"${res.settings.tabName}" tab is now published to Students.`
        : `"${res.settings.tabName}" tab is now hidden from Students.`
    );
  };

  const handleSaveTabName = async () => {
    const clean = tabNameDraft.trim();
    if (!clean) return;
    setSettingsSaving(true);
    const res = await saveMeetingSettings({ tabName: clean });
    setSettingsSaving(false);
    if (!res.ok || !res.settings) {
      notify('err', res.error || 'Could not update tab name.');
      return;
    }
    onSettingsChanged(res.settings);
    setEditingTabName(false);
    notify('ok', `Tab name updated to "${res.settings.tabName}" for all users.`);
  };

  const handleMeetingTimeChange = (field: 'startTime' | 'endTime', value: string) => {
    setMeetingForm((prev) => {
      const next = { ...prev, [field]: value };
      const check = clampMeetingEndTime(next.startTime, next.endTime);
      if (check.exceeded) {
        setMeetingTimeError('Max meeting time is 60 minutes');
        return { ...next, endTime: check.clampedEndTime };
      }
      if (check.invalid && next.startTime && next.endTime) {
        setMeetingTimeError('End time must be after start time.');
      } else {
        setMeetingTimeError(null);
      }
      return next;
    });
  };

  const handleSubmitMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = clampMeetingEndTime(meetingForm.startTime, meetingForm.endTime);
    if (check.exceeded) {
      setMeetingForm((f) => ({ ...f, endTime: check.clampedEndTime }));
      setMeetingTimeError('Max meeting time is 60 minutes');
      notify('err', 'Max meeting time is 60 minutes');
      return;
    }
    if (check.invalid) {
      setMeetingTimeError('End time must be after start time.');
      notify('err', 'End time must be after start time.');
      return;
    }

    setMeetingTimeError(null);
    setMeetingSaving(true);
    const res = editingMeetingId
      ? await updateMeeting(editingMeetingId, meetingForm)
      : await createMeeting(meetingForm);
    setMeetingSaving(false);
    if (!res.ok) {
      if ((res.error || '').toLowerCase().includes('60 minutes')) {
        const clamped = clampMeetingEndTime(meetingForm.startTime, meetingForm.endTime);
        setMeetingForm((f) => ({ ...f, endTime: clamped.clampedEndTime }));
        setMeetingTimeError('Max meeting time is 60 minutes');
      }
      notify('err', res.error || 'Could not save meeting.');
      return;
    }
    setShowMeetingForm(false);
    setEditingMeetingId(null);
    setMeetingForm(EMPTY_MEETING_FORM);
    notify('ok', editingMeetingId ? 'Meeting updated.' : 'Meeting scheduled.');
    void loadAll({ silent: true, force: true });
  };

  const handleStartMeeting = async (m: MeetingRecord) => {
    const res = await startMeetingApi(m.id);
    if (!res.ok) {
      notify('err', res.error || 'Could not start meeting.');
      return;
    }
    const updated = { ...m, status: 'live' as const, startedAt: new Date().toISOString() };
    setSelectedStatsMeetingId(m.id);
    setActiveRoomMeeting(updated);
    void loadAll({ silent: true, force: true });
  };

  const handleEndMeeting = async (m: MeetingRecord) => {
    const res = await endMeetingApi(m.id);
    if (!res.ok) {
      notify('err', res.error || 'Could not end meeting.');
      return;
    }
    notify('ok', `Meeting "${m.title}" ended for all participants.`);
    void loadAll({ silent: true, force: true });
  };

  const handleStudentRequestJoin = async (m: MeetingRecord) => {
    if (!isAdmin && lockedProfile.loaded && !lockedProfile.complete) {
      notify('err', PROFILE_INCOMPLETE_ERROR);
      return;
    }

    // Always create a fresh join request attempt — NEVER reuse old declined status!
    const startedAtMs = Date.now();
    activeAttemptRef.current = {
      meetingId: m.id,
      requestId: null,
      startedAtMs,
    };

    setJoiningMeetingId(m.id);
    setLobbyMeeting(m);
    setLobbyStatus('lobby');
    setLobbyMessage('Request sent to Admin... Waiting for approval');

    const res = await sendStudentJoinRequest(m.id, {
      id: userId,
      name: lockedProfile.fullName || userName,
      email: userEmail,
    });
    setJoiningMeetingId(null);

    if (res.displayName) {
      setLockedProfile({ fullName: res.displayName, complete: true, loaded: true });
    }

    if (res.status === 'profile_incomplete') {
      activeAttemptRef.current = null;
      setLobbyMeeting(null);
      setLobbyStatus(null);
      setLobbyMessage(null);
      setLockedProfile((prev) => ({ ...prev, complete: false, loaded: true }));
      notify('err', res.message || PROFILE_INCOMPLETE_ERROR);
      return;
    }
    if (res.status === 'second_device' || res.status === 'duplicate') {
      activeAttemptRef.current = null;
      setLobbyMeeting(null);
      setLobbyStatus(null);
      setLobbyMessage(null);
      notify('err', res.message || 'Entry blocked for security reasons.');
      return;
    }
    if (res.status === 'full') {
      activeAttemptRef.current = null;
      setLobbyMeeting(null);
      setLobbyStatus(null);
      setLobbyMessage(null);
      notify('err', res.message || `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`);
      return;
    }
    if (res.status === 'accepted') {
      activeAttemptRef.current = null;
      setLobbyMeeting(null);
      setLobbyStatus('approved');
      setLobbyMessage(null);
      setActiveRoomMeeting(m);
      return;
    }

    activeAttemptRef.current = {
      meetingId: m.id,
      requestId: res.requestId || null,
      startedAtMs: res.createdAt ? Date.parse(res.createdAt) || startedAtMs : startedAtMs,
    };
    setLobbyStatus('lobby');
    setLobbyMessage('Request sent to Admin... Waiting for approval');
  };

  const handleSubmitInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    setInstSaving(true);
    const res = await saveMeetingInstruction({
      id: editingInstId || undefined,
      meetingId: instMeetingId || null,
      title: instTitle,
      content: instContent,
    });
    setInstSaving(false);
    if (!res.ok) {
      notify('err', res.error || 'Could not save instruction.');
      return;
    }
    setShowInstForm(false);
    setEditingInstId(null);
    setInstMeetingId('');
    setInstTitle('');
    setInstContent('');
    notify('ok', editingInstId ? 'Instruction updated.' : 'Instruction added.');
    void loadAll({ silent: true, force: true });
  };

  // Live Stats computation (Admin ONLY)
  const stats = useMemo(() => {
    const totalScheduled = meetings.length;
    const filteredAtt = selectedStatsMeetingId
      ? attendance.filter((a) => a.meetingId === selectedStatsMeetingId)
      : attendance;
    const totalAttended = new Set(filteredAtt.map((a) => a.userId)).size;
    const liveNow = filteredAtt.filter((a) => !a.leftAt).length;
    const leftList = filteredAtt.filter((a) => Boolean(a.leftAt));
    return {
      totalScheduled,
      totalAttended,
      liveNow,
      leftCount: leftList.length,
      totalJoined: filteredAtt.length,
      rows: filteredAtt,
    };
  }, [meetings.length, attendance, selectedStatsMeetingId]);

  const securityAlerts = useMemo(
    () =>
      auditLogs.filter(
        (log) =>
          (log.action === 'account_sharing_detected' || log.action === 'duplicate_entry_blocked') &&
          (!selectedStatsMeetingId || !log.meetingId || log.meetingId === selectedStatsMeetingId)
      ),
    [auditLogs, selectedStatsMeetingId]
  );

  // If currently inside Live Meeting Room (Full-screen TV/LED layout)
  if (activeRoomMeeting) {
    return (
      <LiveMeetingRoom
        meeting={activeRoomMeeting}
        role={isAdmin ? 'admin' : 'student'}
        userId={userId}
        userName={!isAdmin && lockedProfile.fullName ? lockedProfile.fullName : userName}
        userEmail={userEmail}
        onExit={(reason) => {
          setActiveRoomMeeting(null);
          if (reason) notify('err', reason);
          void loadAll({ silent: true, force: true });
        }}
      />
    );
  }

  // If Student is waiting in Lobby
  if (!isAdmin && lobbyMeeting) {
    return (
      <section className="flex-1 min-h-0 rounded-2xl bg-[#0B1120] border border-slate-800 p-6 flex flex-col items-center justify-center text-center gap-4 text-white">
        <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center text-sky-400">
          {lobbyStatus === 'rejected' || lobbyStatus === 'kicked' ? (
            <ShieldAlert className="w-8 h-8 text-rose-400" />
          ) : (
            <Loader2 className="w-8 h-8 animate-spin" />
          )}
        </div>
        <div className="max-w-md space-y-1.5">
          <h2 className="text-xl font-semibold">
            {lobbyStatus === 'rejected'
              ? 'Admin declined your request'
              : lobbyStatus === 'kicked'
              ? 'You were removed from the meeting by Admin'
              : lobbyMessage || 'Request sent to Admin... Waiting for approval'}
          </h2>
          <p className="text-sm text-slate-400">
            {lobbyStatus === 'rejected'
              ? 'You can request to join again or go back to meetings.'
              : `${lobbyMeeting.title} · ${lobbyMeeting.subject}`}
          </p>
          {lobbyStatus !== 'rejected' && lobbyStatus !== 'kicked' && (
            <p className="text-xs text-sky-300/80 pt-1">
              You will join the live video class automatically as soon as Admin accepts.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {lobbyStatus === 'rejected' && (
            <button
              type="button"
              disabled={joiningMeetingId === lobbyMeeting.id}
              onClick={() => void handleStudentRequestJoin(lobbyMeeting)}
              className="h-10 px-5 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Request Again</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              activeAttemptRef.current = null;
              setLobbyMeeting(null);
              setLobbyStatus(null);
              setLobbyMessage(null);
            }}
            className="h-10 px-5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            Back to Meetings
          </button>
        </div>
      </section>
    );
  }

  const activeSubTab = isAdmin ? adminSubTab : studentSubTab;
  const visibleRecordings = isAdmin ? recordings : recordings.filter((r) => r.isPublished);

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto overscroll-contain touch-scroll-smooth">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            {isAdmin && editingTabName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tabNameDraft}
                  onChange={(e) => setTabNameDraft(e.target.value.slice(0, 40))}
                  placeholder="Tab name (e.g. Live Class)"
                  className="h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2E3A78] text-sm font-semibold text-[#0F172A] dark:text-white"
                />
                <button
                  type="button"
                  disabled={settingsSaving}
                  onClick={handleSaveTabName}
                  className="h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTabName(false);
                    setTabNameDraft(settings.tabName);
                  }}
                  className="h-9 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#0F172A] dark:text-white truncate">
                  {settings.tabName}
                </h2>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingTabName(true)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                    title="Edit Tab Name"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAdmin
                ? settings.isPublished
                  ? 'Visible to Students · Live updates enabled'
                  : 'Hidden from Students · Admin Preview only'
                : 'In-website live classroom sessions'}
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={settingsSaving}
              onClick={handleTogglePublishTab}
              className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                settings.isPublished
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
            >
              {settings.isPublished ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Published (Unpublish)</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hidden (Publish to Students)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminSubTab('meetings');
                setEditingMeetingId(null);
                setMeetingForm(EMPTY_MEETING_FORM);
                setMeetingTimeError(null);
                setShowMeetingForm(true);
              }}
              className="h-9 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create Meeting</span>
            </button>
          </div>
        )}
      </div>

      {/* Schema Missing Warning (Admin Only) */}
      {isAdmin && schemaMissing && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          Run <code className="font-mono font-semibold">supabase/migrations/20261223_057_live_meetings_complete.sql</code> in Supabase SQL Editor to activate all meeting tables, RLS policies, private recording storage, and Realtime lobby updates.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg px-3.5 py-2.5 text-xs sm:text-sm font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Sub-Tab Bar */}
      <div className="flex items-center gap-1.5 border-b border-[#E2E8F0] dark:border-[#232D61] pb-2 overflow-x-auto">
        {(isAdmin
          ? ([
              { id: 'meetings', label: 'Meetings', icon: Video },
              { id: 'instructions', label: 'Instructions', icon: FileText },
              { id: 'stats', label: 'Live Stats & Lobby', icon: Users },
              { id: 'recordings', label: 'Recordings', icon: Play },
              { id: 'audit', label: 'Audit Log', icon: History },
            ] as const)
          : ([
              { id: 'meetings', label: 'Meetings', icon: Video },
              { id: 'instructions', label: 'Instructions', icon: FileText },
            ] as const)
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                isAdmin ? setAdminSubTab(tab.id as AdminSubTab) : setStudentSubTab(tab.id as StudentSubTab)
              }
              className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2458]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center text-slate-500 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading meetings...</span>
        </div>
      ) : (
        <>
          {/* MEETINGS TAB */}
          {activeSubTab === 'meetings' && (
            <div className="space-y-4">
              {!isAdmin && lockedProfile.loaded && (
                lockedProfile.complete && lockedProfile.fullName ? (
                  <div className="rounded-xl border border-slate-200 dark:border-[#232D61] bg-[#F8FAFC] dark:bg-[#161F4D] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="flex items-center gap-2 text-[#0F172A] dark:text-slate-100 min-w-0">
                      <Lock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="text-slate-500 dark:text-slate-400">Joining as:</span>
                      <span className="font-semibold truncate">{lockedProfile.fullName}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      Locked from Profile
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium text-rose-800 dark:text-rose-200">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{PROFILE_INCOMPLETE_ERROR}</span>
                  </div>
                )
              )}

              {isAdmin && showMeetingForm && (
                <form
                  onSubmit={handleSubmitMeeting}
                  className="rounded-xl bg-[#F8FAFC] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#283470] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {editingMeetingId ? 'Edit Scheduled Meeting' : 'Schedule New Meeting'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMeetingForm(false);
                        setEditingMeetingId(null);
                      }}
                      className="text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={meetingForm.title}
                      onChange={(e) => setMeetingForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="Meeting Name *"
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      value={meetingForm.subject}
                      onChange={(e) => setMeetingForm((f) => ({ ...f, subject: e.target.value }))}
                      placeholder="Subject *"
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="date"
                      required
                      value={meetingForm.meetingDate}
                      onChange={(e) => setMeetingForm((f) => ({ ...f, meetingDate: e.target.value }))}
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="time"
                      required
                      value={meetingForm.startTime}
                      onChange={(e) => handleMeetingTimeChange('startTime', e.target.value)}
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="time"
                      required
                      value={meetingForm.endTime}
                      onChange={(e) => handleMeetingTimeChange('endTime', e.target.value)}
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Max duration: {MAX_MEETING_DURATION_MINUTES} minutes · Max participants: {MAX_MEETING_PARTICIPANTS}
                    </span>
                    {meetingTimeError && (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {meetingTimeError}
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={meetingForm.description}
                    onChange={(e) => setMeetingForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Description / Agenda (optional)"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowMeetingForm(false);
                        setMeetingTimeError(null);
                      }}
                      className="h-9 px-4 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={meetingSaving}
                      className="h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {meetingSaving ? 'Saving...' : editingMeetingId ? 'Update Meeting' : 'Save Meeting'}
                    </button>
                  </div>
                </form>
              )}

              {meetings.length === 0 ? (
                <div className="py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                  {isAdmin
                    ? 'No meetings scheduled yet. Click "Create Meeting" to schedule your first live session.'
                    : 'No live meetings scheduled right now.'}
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#232D61] border border-[#E2E8F0] dark:border-[#232D61] rounded-xl overflow-hidden">
                  {meetings.slice(0, visibleMeetingsCount).map((m) => {
                    const effectiveStatus = computeEffectiveMeetingStatus(m);
                    const studentAttended = !isAdmin && myAttendedIds.has(m.id);
                    const meetingInst = instructions.filter(
                      (ins) => ins.meetingId === m.id || ins.meetingId === null
                    );

                    return (
                      <div
                        key={m.id}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-[#11183C] cv-auto"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h3 className="text-base font-semibold text-[#0F172A] dark:text-white">
                              {m.title}
                            </h3>
                            <span
                              className={`text-xs font-semibold ${
                                effectiveStatus === 'live'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : effectiveStatus === 'upcoming'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {effectiveStatus === 'live'
                                ? 'Live Now'
                                : effectiveStatus === 'upcoming'
                                ? 'Upcoming'
                                : 'Ended'}
                            </span>
                            {studentAttended && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>You Attended</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{m.subject}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatMeetingDate(m.meetingDate)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatMeetingTime(m.startTime)} – {formatMeetingTime(m.endTime)}
                            </span>
                          </div>

                          {m.description && (
                            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                              {m.description}
                            </p>
                          )}

                          {!isAdmin && meetingInst.length > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Instructions: {meetingInst[0].title} — see the Instructions tab before joining.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isAdmin ? (
                            <>
                              {effectiveStatus !== 'live' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleStartMeeting(m)}
                                  className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Radio className="w-3.5 h-3.5" />
                                  <span>Start Meeting</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setActiveRoomMeeting(m)}
                                    className="h-9 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                  >
                                    <Video className="w-3.5 h-3.5" />
                                    <span>Enter Room</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleEndMeeting(m)}
                                    className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                  >
                                    <Square className="w-3.5 h-3.5" />
                                    <span>End Meeting</span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMeetingId(m.id);
                                  setMeetingForm({
                                    title: m.title,
                                    subject: m.subject,
                                    meetingDate: m.meetingDate,
                                    startTime: m.startTime.slice(0, 5),
                                    endTime: m.endTime.slice(0, 5),
                                    description: m.description,
                                  });
                                  setMeetingTimeError(null);
                                  setShowMeetingForm(true);
                                }}
                                className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-[#1A2458] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                                title="Edit meeting"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMeeting(m)}
                                className="h-9 w-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                                title="Delete meeting"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            effectiveStatus === 'live' && (
                              <button
                                type="button"
                                disabled={
                                  joiningMeetingId === m.id ||
                                  (lockedProfile.loaded && !lockedProfile.complete)
                                }
                                onClick={() => void handleStudentRequestJoin(m)}
                                className="h-10 px-5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                {joiningMeetingId === m.id ? 'Requesting...' : 'Join Meeting'}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {meetings.length > visibleMeetingsCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleMeetingsCount((c) => c + 12)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1A2458] dark:hover:bg-[#243273] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Load More Meetings ({meetings.length - visibleMeetingsCount} more)
                  </button>
                </div>
              )}

              {/* Published Recordings preview section for Students */}
              {!isAdmin && visibleRecordings.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Recorded Classes
                  </h3>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#232D61] border border-[#E2E8F0] dark:border-[#232D61] rounded-xl overflow-hidden">
                    {visibleRecordings.map((rec) => (
                      <div
                        key={rec.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#11183C]"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#0F172A] dark:text-white truncate">
                            {rec.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatElapsedTimer(rec.durationSeconds)} · Stream only
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPlayingRecording(rec)}
                          className="h-9 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Watch</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* INSTRUCTIONS TAB (Admin edits; Student Read-Only) */}
          {activeSubTab === 'instructions' && (
            <div className="space-y-4">
              {isAdmin && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInstId(null);
                      setInstMeetingId('');
                      setInstTitle('');
                      setInstContent('');
                      setShowInstForm(true);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Instruction</span>
                  </button>
                </div>
              )}

              {isAdmin && showInstForm && (
                <form
                  onSubmit={handleSubmitInstruction}
                  className="rounded-xl bg-[#F8FAFC] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#283470] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={instTitle}
                      onChange={(e) => setInstTitle(e.target.value)}
                      placeholder="Instruction Title *"
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    />
                    <select
                      value={instMeetingId}
                      onChange={(e) => setInstMeetingId(e.target.value)}
                      className="h-10 px-3 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                    >
                      <option value="">All Meetings (General)</option>
                      {meetings.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={instContent}
                    onChange={(e) => setInstContent(e.target.value)}
                    placeholder="Write instructions for students before they join..."
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowInstForm(false)}
                      className="h-9 px-4 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={instSaving}
                      className="h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {instSaving ? 'Saving...' : 'Save Instruction'}
                    </button>
                  </div>
                </form>
              )}

              {instructions.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No meeting instructions added yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {instructions.slice(0, visibleInstructionsCount).map((ins) => {
                    const mName = ins.meetingId
                      ? meetings.find((m) => m.id === ins.meetingId)?.title || 'Meeting'
                      : 'General Instructions';
                    return (
                      <div
                        key={ins.id}
                        className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] p-4 bg-white dark:bg-[#11183C] space-y-1.5 cv-auto"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                              {ins.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{mName}</p>
                          </div>
                          {isAdmin && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingInstId(ins.id);
                                  setInstMeetingId(ins.meetingId || '');
                                  setInstTitle(ins.title);
                                  setInstContent(ins.content);
                                  setShowInstForm(true);
                                }}
                                className="p-1.5 rounded-md text-slate-500 hover:text-sky-600 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteInst(ins)}
                                className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap select-text">
                          {ins.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
              {instructions.length > visibleInstructionsCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleInstructionsCount((c) => c + 15)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1A2458] dark:hover:bg-[#243273] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Load More ({instructions.length - visibleInstructionsCount} more)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ADMIN ONLY: LIVE STATS, LOBBY & ATTENDANCE CSV */}
          {isAdmin && activeSubTab === 'stats' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={selectedStatsMeetingId}
                  onChange={(e) => setSelectedStatsMeetingId(e.target.value)}
                  className="h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0E1535] border border-[#CBD5E1] dark:border-[#2A3670] text-sm text-[#0F172A] dark:text-white"
                >
                  {meetings.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({formatMeetingDate(m.meetingDate)})
                    </option>
                  ))}
                </select>

                {selectedStatsMeetingId && (
                  <button
                    type="button"
                    onClick={() => {
                      const m = meetings.find((x) => x.id === selectedStatsMeetingId);
                      void downloadAttendanceCsv(selectedStatsMeetingId, m?.title || 'meeting').then(
                        (res) => {
                          if (!res.ok) notify('err', res.error || 'CSV export failed.');
                        }
                      );
                    }}
                    className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-sky-600 hover:opacity-90 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Attendance CSV</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Total Scheduled', value: stats.totalScheduled },
                  { label: 'Total Attended', value: stats.totalAttended },
                  { label: 'Live Now', value: stats.liveNow },
                  { label: 'Left', value: stats.leftCount },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#232D61] p-4 bg-[#F8FAFC] dark:bg-[#161F4D]"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                    <div className="text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums mt-1">
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pending Join Requests Queue */}
              {pendingJoinRequests.length > 0 && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                      Pending Join Requests ({pendingJoinRequests.length})
                    </h3>
                    {pendingJoinRequests.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          void acceptAllJoinRequests(
                            selectedStatsMeetingId,
                            pendingJoinRequests,
                            statsParticipantCount
                          ).then((res) => {
                            if (res.skippedFull > 0) {
                              notify(
                                'err',
                                `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`
                              );
                            } else {
                              notify('ok', `Accepted ${res.accepted} student(s).`);
                            }
                            void fetchPendingJoinRequests(selectedStatsMeetingId).then(
                              setPendingJoinRequests
                            );
                            void fetchParticipants(selectedStatsMeetingId).then(
                              setStatsParticipants
                            );
                            void fetchActiveParticipantCount(selectedStatsMeetingId).then(
                              setStatsParticipantCount
                            );
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Accept All ({pendingJoinRequests.length})
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {pendingJoinRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#11183C] rounded-lg px-3 py-2 border border-amber-200 dark:border-amber-800/50"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#0F172A] dark:text-white">
                            {req.studentName}
                          </div>
                          {req.studentEmail && (
                            <div className="text-xs text-slate-500">{req.studentEmail}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void decideJoinRequest(
                                req.meetingId,
                                req.studentId,
                                'accepted',
                                {
                                  name: req.studentName,
                                  email: req.studentEmail,
                                },
                                req.id
                              ).then((res) => {
                                if (!res.ok) {
                                  notify(
                                    'err',
                                    res.error ||
                                      `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`
                                  );
                                }
                                void fetchPendingJoinRequests(selectedStatsMeetingId).then(
                                  setPendingJoinRequests
                                );
                                void fetchParticipants(selectedStatsMeetingId).then(
                                  setStatsParticipants
                                );
                                void fetchActiveParticipantCount(selectedStatsMeetingId).then(
                                  setStatsParticipantCount
                                );
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void decideJoinRequest(
                                req.meetingId,
                                req.studentId,
                                'rejected',
                                {
                                  name: req.studentName,
                                  email: req.studentEmail,
                                },
                                req.id
                              ).then(() => {
                                void fetchPendingJoinRequests(selectedStatsMeetingId).then(
                                  setPendingJoinRequests
                                );
                                void fetchParticipants(selectedStatsMeetingId).then(
                                  setStatsParticipants
                                );
                                void fetchActiveParticipantCount(selectedStatsMeetingId).then(
                                  setStatsParticipantCount
                                );
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Security Alerts (Account Sharing / Duplicate Attempts) */}
              {securityAlerts.length > 0 && (
                <div className="rounded-xl border border-rose-400/50 bg-rose-50/70 dark:bg-rose-950/25 p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>Security Alerts ({securityAlerts.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {securityAlerts.slice(0, 10).map((log) => {
                      const alertText =
                        typeof log.details?.message === 'string' && log.details.message
                          ? log.details.message
                          : log.action === 'account_sharing_detected'
                          ? `${log.actorName || 'Student'} - Possible account sharing detected - Second device login attempt`
                          : `${log.actorName || 'Student'} - Duplicate entry blocked`;
                      const canKick = Boolean(selectedStatsMeetingId && log.targetUserId);
                      return (
                        <div
                          key={log.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#11183C] rounded-lg px-3 py-2 border border-rose-200 dark:border-rose-800/60"
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-medium text-rose-900 dark:text-rose-100">
                              {alertText}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {new Date(log.createdAt).toLocaleString('en-IN')}
                              {typeof log.details?.device_info === 'string' && log.details.device_info
                                ? ` · ${log.details.device_info}`
                                : ''}
                            </div>
                          </div>
                          {canKick && (
                            <button
                              type="button"
                              onClick={() =>
                                void kickMeetingStudent(
                                  selectedStatsMeetingId,
                                  log.targetUserId as string
                                ).then((res) => {
                                  if (!res.ok) {
                                    notify('err', res.error || 'Could not remove user.');
                                  } else {
                                    notify('ok', `${log.actorName || 'User'} removed from meeting.`);
                                    void fetchParticipants(selectedStatsMeetingId).then(
                                      setStatsParticipants
                                    );
                                    void fetchAttendanceRecords().then(setAttendance);
                                  }
                                })
                              }
                              className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Kick</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Attendance Table */}
              <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#232D61] rounded-xl">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#F8FAFC] dark:bg-[#161F4D] text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Student</th>
                      <th className="px-3.5 py-2.5 font-semibold">User ID</th>
                      <th className="px-3.5 py-2.5 font-semibold">Device Info</th>
                      <th className="px-3.5 py-2.5 font-semibold">Status</th>
                      <th className="px-3.5 py-2.5 font-semibold">Join Time</th>
                      <th className="px-3.5 py-2.5 font-semibold">Leave Time</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
                    {stats.rows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3.5 py-8 text-center text-slate-500">
                          No attendance records for this meeting yet.
                        </td>
                      </tr>
                    ) : (
                      stats.rows.slice(0, visibleAttendanceCount).map((row) => (
                        <tr key={row.id} className="text-[#0F172A] dark:text-slate-200">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium">{row.studentName}</div>
                            <div className="text-xs text-slate-500">{row.studentEmail}</div>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {row.userId ? row.userId.slice(0, 8) : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-[200px] truncate">
                            {row.deviceInfo || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 capitalize">{row.status}</td>
                          <td className="px-3.5 py-2.5 tabular-nums">
                            {new Date(row.joinedAt).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums">
                            {row.leftAt ? new Date(row.leftAt).toLocaleString('en-IN') : 'Live Now'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums">
                            {formatElapsedTimer(row.durationSeconds)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {stats.rows.length > visibleAttendanceCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleAttendanceCount((c) => c + 25)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1A2458] dark:hover:bg-[#243273] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Show More ({stats.rows.length - visibleAttendanceCount} more)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ADMIN ONLY: RECORDINGS MANAGER */}
          {isAdmin && activeSubTab === 'recordings' && (
            <div className="space-y-3">
              {recordings.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No recordings saved yet. Use the Record button inside a live meeting to save to private Supabase Storage.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#232D61] border border-[#E2E8F0] dark:border-[#232D61] rounded-xl overflow-hidden">
                  {recordings.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#11183C]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                          {rec.title}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatElapsedTimer(rec.durationSeconds)} ·{' '}
                          {(rec.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB ·{' '}
                          {rec.isPublished ? 'Published to Students' : 'Private (Admin Only)'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPlayingRecording(rec)}
                          className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#1A2458] text-xs font-medium text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleRecordingPublished(rec, !rec.isPublished).then(() =>
                              void loadAll({ silent: true, force: true })
                            )
                          }
                          className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            rec.isPublished
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-600 text-white'
                          }`}
                        >
                          {rec.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRec(rec)}
                          className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ADMIN ONLY: AUDIT LOG */}
          {isAdmin && activeSubTab === 'audit' && (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#232D61] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-[#161F4D] text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Time</th>
                      <th className="px-3.5 py-2.5 font-semibold">Actor</th>
                      <th className="px-3.5 py-2.5 font-semibold">Role</th>
                      <th className="px-3.5 py-2.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3.5 py-8 text-center text-slate-500">
                          No audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.slice(0, visibleAuditCount).map((log) => (
                        <tr key={log.id} className="text-[#0F172A] dark:text-slate-200">
                          <td className="px-3.5 py-2 tabular-nums whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3.5 py-2">{log.actorName || 'User'}</td>
                          <td className="px-3.5 py-2 capitalize">{log.actorRole}</td>
                          <td className="px-3.5 py-2 font-mono">{log.action}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {auditLogs.length > visibleAuditCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleAuditCount((c) => c + 30)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1A2458] dark:hover:bg-[#243273] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Show More ({auditLogs.length - visibleAuditCount} more)
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Secure Recording Stream Player */}
      {playingRecording && (
        <SecureRecordingPlayer
          recording={playingRecording}
          isAdmin={isAdmin}
          studentLabel={`${userName} · ${userEmail}`}
          onClose={() => setPlayingRecording(null)}
        />
      )}

      {/* Delete Confirm Modals */}
      {confirmDeleteMeeting && (
        <ConfirmDeleteModal
          open={true}
          title="Delete Meeting"
          message={`Delete "${confirmDeleteMeeting.title}" and its associated session records?`}
          onCancel={() => setConfirmDeleteMeeting(null)}
          onConfirm={() => {
            const target = confirmDeleteMeeting;
            setConfirmDeleteMeeting(null);
            void deleteMeeting(target.id).then(() => void loadAll({ silent: true, force: true }));
          }}
        />
      )}
      {confirmDeleteInst && (
        <ConfirmDeleteModal
          open={true}
          title="Delete Instruction"
          message={`Delete instruction "${confirmDeleteInst.title}"?`}
          onCancel={() => setConfirmDeleteInst(null)}
          onConfirm={() => {
            const target = confirmDeleteInst;
            setConfirmDeleteInst(null);
            void deleteMeetingInstruction(target.id).then(() =>
              void loadAll({ silent: true, force: true })
            );
          }}
        />
      )}
      {confirmDeleteRec && (
        <ConfirmDeleteModal
          open={true}
          title="Delete Recording"
          message={`Permanently delete recording "${confirmDeleteRec.title}"?`}
          onCancel={() => setConfirmDeleteRec(null)}
          onConfirm={() => {
            const target = confirmDeleteRec;
            setConfirmDeleteRec(null);
            void deleteRecording(target).then(() => void loadAll({ silent: true, force: true }));
          }}
        />
      )}
    </section>
  );
}
