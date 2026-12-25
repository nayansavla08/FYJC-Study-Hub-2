import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConnectionQuality,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalTrackPublication,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Hand,
  Lock,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import SecurityWatermark from '../SecurityWatermark';
import {
  acceptAllJoinRequests,
  decideJoinRequest,
  deletePrivateMessage,
  endMeetingApi,
  fetchActiveParticipantCount,
  fetchMeetingHostId,
  fetchMeetingJoinToken,
  fetchMeetingServerConfig,
  fetchParticipants,
  fetchPendingJoinRequests,
  fetchPrivateMessages,
  fetchRaiseHandQueue,
  formatElapsedTimer,
  isStudentApprovedForMeeting,
  kickMeetingStudent,
  leaveMeetingApi,
  logMeetingAudit,
  MAX_MEETING_DURATION_MINUTES,
  MAX_MEETING_PARTICIPANTS,
  MEETING_WARNING_SECONDS,
  PARTICIPANT_WARNING_THRESHOLD,
  playAdminChime,
  sanitizePlainText,
  sendMeetingControl,
  sendPrivateMessage,
  setStudentRaiseHand,
  startMeetingRecordingApi,
  stopMeetingRecordingApi,
  subscribeJoinRequestsRealtime,
  subscribeMeetingRoomRealtime,
  subscribeMeetingSecurityAlerts,
  subscribePrivateMessagesRealtime,
  updateOwnParticipantMedia,
  type JoinRequestRecord,
  type MeetingAuditLogRecord,
  type MeetingParticipantRecord,
  type MeetingRecord,
  type PrivateMeetingMessage,
  type RaiseHandRecord,
} from '../../lib/meetings';
import { heartbeatActiveDeviceSession } from '../../lib/activeSession';
import { supabase } from '../../lib/supabase';

interface LiveMeetingRoomProps {
  meeting: MeetingRecord;
  role: 'admin' | 'student';
  userId: string;
  userName: string;
  userEmail: string;
  onExit: (reason?: string) => void;
}

type SidePanelTab = 'chat' | 'participants' | 'lobby' | 'hands';

function formatJoinTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export default function LiveMeetingRoom({
  meeting: initialMeeting,
  role,
  userId,
  userName,
  userEmail,
  onExit,
}: LiveMeetingRoomProps) {
  const isAdmin = role === 'admin';

  const [meeting, setMeeting] = useState<MeetingRecord>(initialMeeting);
  const [micOn, setMicOn] = useState(isAdmin);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [chatOpenMobile, setChatOpenMobile] = useState(false);
  const [sideTab, setSideTab] = useState<SidePanelTab>('chat');
  const [adminChatMode, setAdminChatMode] = useState<'queries' | 'announcements'>('queries');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [privateMessages, setPrivateMessages] = useState<PrivateMeetingMessage[]>([]);
  const [unreadByStudent, setUnreadByStudent] = useState<Record<string, number>>({});
  const [chatConnStatus, setChatConnStatus] = useState<'connected' | 'reconnecting'>('connected');
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const hostIdRef = useRef<string | null>(initialMeeting.createdBy || null);
  const seenPrivateMsgIdsRef = useRef<Set<string>>(new Set());

  // Admin-only state
  const [participants, setParticipants] = useState<MeetingParticipantRecord[]>([]);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<JoinRequestRecord[]>([]);
  const [raiseHands, setRaiseHands] = useState<RaiseHandRecord[]>([]);
  const [securityAlerts, setSecurityAlerts] = useState<MeetingAuditLogRecord[]>([]);
  const [adminToast, setAdminToast] = useState<string | null>(null);
  const [waitingNotice, setWaitingNotice] = useState<string | null>(null);
  const [recordingActive, setRecordingActive] = useState(initialMeeting.isRecording);
  const [recordingSecs, setRecordingSecs] = useState(0);
  const [recordingSaving, setRecordingSaving] = useState(false);
  const [egressConfigured, setEgressConfigured] = useState(false);
  const [networkQuality, setNetworkQuality] = useState<'good' | 'low' | 'offline'>('good');
  const [connectionLabel, setConnectionLabel] = useState<string>('Connecting...');
  const [livekitActive, setLivekitActive] = useState(false);
  const [participantCount, setParticipantCount] = useState(1);
  const [remoteLivekitCount, setRemoteLivekitCount] = useState(0);

  // Live countdown timer (60 minutes max)
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const startedAtMs = useMemo(() => {
    const t = meeting.startedAt ? Date.parse(meeting.startedAt) : Date.now();
    return Number.isFinite(t) ? t : Date.now();
  }, [meeting.startedAt]);
  const maxDurationSecs = MAX_MEETING_DURATION_MINUTES * 60;
  const timeLeftSecs = Math.max(0, maxDurationSecs - elapsedSecs);
  const showFiveMinWarning = timeLeftSecs > 0 && timeLeftSecs <= MEETING_WARNING_SECONDS;

  // Media refs
  const mainStageVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioContainerRef = useRef<HTMLDivElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const livekitRoomRef = useRef<Room | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const prevLobbyIdsRef = useRef<Set<string>>(new Set());
  const prevHandIdsRef = useRef<Set<string>>(new Set());
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const exitGuardRef = useRef(false);
  const autoEndGuardRef = useRef(false);
  const [hasMainStageStream, setHasMainStageStream] = useState(false);
  const [remoteStageName, setRemoteStageName] = useState<string>('');
  const [remoteMicStates, setRemoteMicStates] = useState<Record<string, boolean>>({});
  const [remoteCamStates, setRemoteCamStates] = useState<Record<string, boolean>>({});

  const showToast = useCallback((msg: string) => {
    setAdminToast(msg);
    window.setTimeout(() => {
      setAdminToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Tick live timer & auto-end at 60 minutes complete
  useEffect(() => {
    const update = () => {
      const nextElapsed = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
      setElapsedSecs(nextElapsed);
      if (nextElapsed >= maxDurationSecs && !autoEndGuardRef.current && !exitGuardRef.current) {
        autoEndGuardRef.current = true;
        exitGuardRef.current = true;
        if (isAdmin) {
          if (recordingActive && egressConfigured) {
            void stopMeetingRecordingApi(meeting.id).catch(() => undefined);
          }
          void endMeetingApi(meeting.id).finally(() => {
            onExit('Meeting ended - 60 minutes completed');
          });
        } else {
          onExit('Meeting ended - 60 minutes completed');
        }
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs, maxDurationSecs, isAdmin, meeting.id, onExit, recordingActive, egressConfigured]);

  // Scroll chat to newest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [privateMessages.length, selectedStudentId, adminChatMode]);

  // Security shield for Students (right-click, copy, PrintScreen, screenshot alert)
  useEffect(() => {
    if (isAdmin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'PrintScreen' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['s', '3', '4', '5'].includes(e.key.toLowerCase())) ||
        ((e.ctrlKey || e.metaKey) && ['p', 's'].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        void logMeetingAudit(meeting.id, 'security_print_screen', { key: e.key });
      }
    };
    const onBlur = () => {
      void logMeetingAudit(meeting.id, 'security_tab_blur');
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
    };
  }, [isAdmin, meeting.id]);

  // Helper to attach remote tracks onto main stage or audio container
  const attachRemoteTrack = useCallback(
    (track: RemoteTrack, participant: RemoteParticipant) => {
      if (track.kind === Track.Kind.Audio) {
        const el = track.attach();
        el.autoplay = true;
        el.dataset.participant = participant.identity;
        remoteAudioContainerRef.current?.appendChild(el);
        return;
      }

      if (track.kind === Track.Kind.Video) {
        let pRole = 'student';
        try {
          const meta = JSON.parse(participant.metadata || '{}') as { role?: string };
          if (meta.role === 'admin') pRole = 'admin';
        } catch {
          // ignore
        }

        // Student main TV stage ALWAYS prioritizes Teacher/Admin (never shows other students!)
        if (!isAdmin && pRole !== 'admin') {
          return;
        }
        if (mainStageVideoRef.current) {
          track.attach(mainStageVideoRef.current);
          setHasMainStageStream(true);
          setRemoteStageName(participant.name || (pRole === 'admin' ? 'Teacher / Admin' : 'Speaker'));
        }
      }
    },
    [isAdmin]
  );

  // Acquire local 1080p HD stream fallback (used when LiveKit keys are not yet configured)
  const startLocalPreviewFallback = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920, min: 640 },
          height: { ideal: 1080, min: 360 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      });
      localStreamRef.current = stream;
      // Apply initial mic state
      stream.getAudioTracks().forEach((t) => {
        t.enabled = isAdmin;
      });
      if (isAdmin && mainStageVideoRef.current) {
        mainStageVideoRef.current.srcObject = stream;
        setHasMainStageStream(true);
        setRemoteStageName(userName);
      }
      if (selfVideoRef.current) {
        selfVideoRef.current.srcObject = stream;
      }
      setConnectionLabel(isAdmin ? 'Live (HD Preview)' : 'Connected (HD Preview)');
      setNetworkQuality('good');
    } catch {
      setConnectionLabel('Camera/Mic Permission Needed');
      setNetworkQuality('low');
    }
  }, [isAdmin, userName]);

  // Connect to LiveKit Cloud 1080p HD WebRTC (with adaptive 1080p -> 720p -> 480p)
  useEffect(() => {
    let active = true;

    let retryTimer: number | null = null;

    async function initConnection() {
      if (isAdmin) {
        void fetchMeetingServerConfig().then((cfg) => {
          if (active && cfg.ok && cfg.data) {
            setEgressConfigured(Boolean(cfg.data.egressConfigured));
          }
        });
      }

      const tokenRes = await fetchMeetingJoinToken(meeting.id);
      if (!active) return;
      if (!tokenRes.ok || !tokenRes.data) {
        if (!isAdmin) {
          // Only exit immediately on explicit rejection/kick
          if (tokenRes.status === 403) {
            const errLow = (tokenRes.error || '').toLowerCase();
            if (errLow.includes('declined') || errLow.includes('not approved') || errLow.includes('rejected')) {
              onExit('Admin declined your request');
              return;
            }
            if (errLow.includes('removed')) {
              onExit('You were removed from the meeting by Admin.');
              return;
            }
          }

          if (tokenRes.status === 409 || tokenRes.status === 400) {
            const errLow = (tokenRes.error || '').toLowerCase();
            if (
              errLow.includes('another device') ||
              errLow.includes('already in this meeting') ||
              errLow.includes('complete your profile')
            ) {
              exitGuardRef.current = true;
              onExit(tokenRes.error || 'Access blocked for security reasons.');
              return;
            }
            if (errLow.includes('60 minutes') || errLow.includes('ended')) {
              onExit('Meeting ended - 60 minutes completed');
              return;
            }
            if (errLow.includes('150') || errLow.includes('full')) {
              onExit(`Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`);
              return;
            }
          }

          // Check if API route is unreachable on static hosting for an already-accepted student
          const isApiUnreachable =
            !tokenRes.status || tokenRes.status === 404 || tokenRes.status >= 502;
          if (isApiUnreachable) {
            const approved = await isStudentApprovedForMeeting(meeting.id, userId);
            if (!active) return;
            if (approved) {
              setWaitingNotice(null);
              setLivekitActive(false);
              await startLocalPreviewFallback();
              return;
            }
          }

          // NEVER show "Request failed." — show waiting message and retry automatically
          setWaitingNotice('Waiting for Admin approval...');
          setConnectionLabel('Waiting for Admin approval...');
          retryTimer = window.setTimeout(() => {
            if (active) void initConnection();
          }, 2500);
          return;
        }
        await startLocalPreviewFallback();
        return;
      }

      setWaitingNotice(null);

      if (!tokenRes.data.livekitConfigured || !tokenRes.data.livekitUrl || !tokenRes.data.token) {
        setLivekitActive(false);
        await startLocalPreviewFallback();
        return;
      }

      try {
        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
          videoCaptureDefaults: {
            resolution: VideoPresets.h1080.resolution,
          },
          audioCaptureDefaults: {
            noiseSuppression: true,
            echoCancellation: true,
            autoGainControl: true,
          },
          publishDefaults: {
            videoCodec: 'vp9',
            simulcast: true,
            videoEncoding: {
              maxBitrate: 3_000_000,
              maxFramerate: 30,
            },
            videoSimulcastLayers: [VideoPresets.h720, VideoPresets.h540],
          },
        });

        livekitRoomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub: RemoteTrackPublication, participant: RemoteParticipant) => {
          attachRemoteTrack(track, participant);
        });

        room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
          track.detach();
        });

        room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
          if (participant.isLocal) {
            if (quality === ConnectionQuality.Lost || quality === ConnectionQuality.Poor) {
              setNetworkQuality('low');
            } else {
              setNetworkQuality('good');
            }
          }
        });

        room.on(RoomEvent.ParticipantConnected, () => {
          setRemoteLivekitCount(room.remoteParticipants.size);
        });

        room.on(RoomEvent.ParticipantDisconnected, (participant) => {
          setRemoteLivekitCount(room.remoteParticipants.size);
          setRemoteMicStates((prev) => {
            const next = { ...prev };
            delete next[participant.identity];
            return next;
          });
          setRemoteCamStates((prev) => {
            const next = { ...prev };
            delete next[participant.identity];
            return next;
          });
        });

        room.on(RoomEvent.TrackMuted, (pub, participant) => {
          if (pub.kind === Track.Kind.Audio) {
            setRemoteMicStates((prev) => ({ ...prev, [participant.identity]: true }));
          } else if (pub.kind === Track.Kind.Video) {
            setRemoteCamStates((prev) => ({ ...prev, [participant.identity]: true }));
          }
        });

        room.on(RoomEvent.TrackUnmuted, (pub, participant) => {
          if (pub.kind === Track.Kind.Audio) {
            setRemoteMicStates((prev) => ({ ...prev, [participant.identity]: false }));
          } else if (pub.kind === Track.Kind.Video) {
            setRemoteCamStates((prev) => ({ ...prev, [participant.identity]: false }));
          }
        });

        room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
          try {
            const data = JSON.parse(new TextDecoder().decode(payload)) as {
              type?: string;
              targetUserId?: string | null;
              message?: Record<string, unknown>;
            };
            if (data.type === 'private_message' && data.message) {
              const incoming = data.message;
              const incId = String(incoming.id || '');
              const senderId = String(incoming.sender_id || incoming.senderId || '');
              const receiverId =
                typeof incoming.receiver_id === 'string'
                  ? incoming.receiver_id
                  : typeof incoming.receiverId === 'string'
                  ? incoming.receiverId
                  : null;
              const isAnn = incoming.is_announcement === true || incoming.isAnnouncement === true;
              // Privacy guard: students ONLY accept announcements or messages where they are sender/receiver
              if (!isAdmin && !isAnn && senderId !== userId && receiverId !== userId) {
                return;
              }
              if (incId) {
                const parsed: PrivateMeetingMessage = {
                  id: incId,
                  meetingId: String(incoming.meeting_id || incoming.meetingId || meeting.id),
                  senderId,
                  receiverId,
                  senderName: String(incoming.sender_name || incoming.senderName || 'User'),
                  senderRole:
                    incoming.sender_role === 'super_admin' || incoming.senderRole === 'super_admin'
                      ? 'super_admin'
                      : incoming.sender_role === 'admin' || incoming.senderRole === 'admin'
                      ? 'admin'
                      : 'student',
                  isAnnouncement: isAnn,
                  message: String(incoming.message ?? incoming.content ?? ''),
                  timestamp: String(incoming.timestamp || new Date().toISOString()),
                  localStatus: 'sent',
                };
                setPrivateMessages((prev) =>
                  prev.some((m) => m.id === parsed.id || (m.clientTempId && m.clientTempId === parsed.id))
                    ? prev
                    : [...prev, parsed]
                );
              }
              return;
            }
            if (data.type === 'announcement' && data.message) {
              const incoming = data.message;
              const incId = String(incoming.id || '');
              if (incId) {
                const parsed: PrivateMeetingMessage = {
                  id: incId,
                  meetingId: String(incoming.meeting_id || incoming.meetingId || meeting.id),
                  senderId: String(incoming.sender_id || incoming.senderId || ''),
                  receiverId: null,
                  senderName: String(incoming.sender_name || incoming.senderName || 'Admin'),
                  senderRole:
                    incoming.sender_role === 'super_admin' || incoming.senderRole === 'super_admin'
                      ? 'super_admin'
                      : 'admin',
                  isAnnouncement: true,
                  message: String(incoming.message ?? incoming.content ?? ''),
                  timestamp: String(incoming.timestamp || new Date().toISOString()),
                  localStatus: 'sent',
                };
                setPrivateMessages((prev) =>
                  prev.some((m) => m.id === parsed.id) ? prev : [...prev, parsed]
                );
              }
              return;
            }
            if (isAdmin) return;
            if (data.type === 'mute_all' || (data.type === 'mute_one' && data.targetUserId === userId)) {
              void room.localParticipant.setMicrophoneEnabled(false);
              setMicOn(false);
              showToast('Your microphone was muted by Admin.');
            }
            if (data.type === 'video_off_all' || (data.type === 'video_off_one' && data.targetUserId === userId)) {
              void room.localParticipant.setCameraEnabled(false);
              setCamOn(false);
              showToast('Your camera was turned off by Admin.');
            }
            if (data.type === 'allow_speak' && data.targetUserId === userId) {
              showToast('Admin allowed you to speak.');
            }
          } catch {
            // ignore invalid data packet
          }
        });

        room.on(RoomEvent.Disconnected, () => {
          if (!exitGuardRef.current) {
            setNetworkQuality('offline');
            setConnectionLabel('Disconnected');
          }
        });

        await room.connect(tokenRes.data.livekitUrl, tokenRes.data.token);
        if (!active) {
          await room.disconnect();
          return;
        }

        // Publish local 1080p HD video & noise-cancelled audio
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(isAdmin);

        const localCamPub = room.localParticipant.getTrackPublication(
          Track.Source.Camera
        ) as LocalTrackPublication | undefined;
        if (localCamPub?.track) {
          if (isAdmin && mainStageVideoRef.current) {
            localCamPub.track.attach(mainStageVideoRef.current);
            setHasMainStageStream(true);
            setRemoteStageName(userName);
          }
          if (selfVideoRef.current) {
            localCamPub.track.attach(selfVideoRef.current);
          }
        }

        // Attach already-published remote tracks
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((pub) => {
            if (pub.track) {
              attachRemoteTrack(pub.track as RemoteTrack, participant);
            }
          });
        });

        setRemoteLivekitCount(room.remoteParticipants.size);
        setLivekitActive(true);
        setConnectionLabel('1080p HD Live');
        setNetworkQuality('good');
      } catch {
        setLivekitActive(false);
        await startLocalPreviewFallback();
      }
    }

    void initConnection();

    return () => {
      active = false;
      exitGuardRef.current = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (livekitRoomRef.current) {
        void livekitRoomRef.current.disconnect();
        livekitRoomRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meeting.id]);

  // Refresh Realtime data for Meeting, Chat, Participants (Admin only), Raise Hand (Admin only)
  const refreshMeeting = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from('meetings')
      .select('status, chat_disabled, is_recording, started_at, ended_at')
      .eq('id', meeting.id)
      .maybeSingle();
    if (!data) return;
    const row = data as {
      status?: string;
      chat_disabled?: boolean;
      is_recording?: boolean;
      started_at?: string | null;
    };
    if (row.status === 'ended' && !exitGuardRef.current) {
      exitGuardRef.current = true;
      onExit(
        autoEndGuardRef.current
          ? 'Meeting ended - 60 minutes completed'
          : 'Meeting has been ended by Admin.'
      );
      return;
    }
    setMeeting((prev) => ({
      ...prev,
      status: (row.status as MeetingRecord['status']) || prev.status,
      chatDisabled: Boolean(row.chat_disabled),
      isRecording: Boolean(row.is_recording),
      startedAt: row.started_at || prev.startedAt,
    }));
  }, [meeting.id, onExit]);

  const refreshParticipantCount = useCallback(async () => {
    const count = await fetchActiveParticipantCount(meeting.id);
    setParticipantCount(count);
  }, [meeting.id]);

  const mergeIncomingPrivateMessage = useCallback(
    (incoming: PrivateMeetingMessage) => {
      // Defense-in-depth student privacy filter
      if (
        !isAdmin &&
        !incoming.isAnnouncement &&
        incoming.senderId !== userId &&
        incoming.receiverId !== userId
      ) {
        return;
      }
      const isNew = !seenPrivateMsgIdsRef.current.has(incoming.id);
      seenPrivateMsgIdsRef.current.add(incoming.id);
      setPrivateMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === incoming.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...incoming, localStatus: 'sent' };
          return next;
        }
        // Replace matching optimistic message if same sender/text within 15s
        const optIdx = prev.findIndex(
          (m) =>
            m.clientTempId &&
            m.senderId === incoming.senderId &&
            m.message === incoming.message &&
            m.isAnnouncement === incoming.isAnnouncement
        );
        if (optIdx >= 0) {
          const next = [...prev];
          next[optIdx] = { ...incoming, localStatus: 'sent' };
          return next;
        }
        return [...prev, { ...incoming, localStatus: 'sent' }];
      });
      if (isAdmin && isNew && incoming.senderRole === 'student' && !incoming.isAnnouncement) {
        playAdminChime('join');
        if (selectedStudentId !== incoming.senderId || adminChatMode !== 'queries' || sideTab !== 'chat') {
          setUnreadByStudent((prev) => ({
            ...prev,
            [incoming.senderId]: (prev[incoming.senderId] || 0) + 1,
          }));
        }
      }
    },
    [isAdmin, userId, selectedStudentId, adminChatMode, sideTab]
  );

  const refreshChat = useCallback(async () => {
    const res = await fetchPrivateMessages(meeting.id, userId, isAdmin);
    if (!res.ok) return;
    for (const m of res.messages) {
      seenPrivateMsgIdsRef.current.add(m.id);
    }
    setPrivateMessages((prev) => {
      // Preserve any failed/sending/retrying optimistic messages while refreshing persisted ones
      const pendingLocal = prev.filter(
        (m) => m.localStatus === 'sending' || m.localStatus === 'retrying' || m.localStatus === 'failed'
      );
      const mergedMap = new Map<string, PrivateMeetingMessage>();
      for (const m of res.messages) mergedMap.set(m.id, m);
      for (const p of pendingLocal) {
        const dupPersisted = res.messages.some(
          (m) => m.senderId === p.senderId && m.message === p.message && m.isAnnouncement === p.isAnnouncement
        );
        if (!dupPersisted) mergedMap.set(p.id, p);
      }
      return Array.from(mergedMap.values()).sort((a, b) =>
        (a.timestamp || '').localeCompare(b.timestamp || '')
      );
    });
  }, [meeting.id, userId, isAdmin]);

  const refreshAdminQueues = useCallback(async () => {
    if (!isAdmin) return;
    const [pList, jrList, hList, count] = await Promise.all([
      fetchParticipants(meeting.id),
      fetchPendingJoinRequests(meeting.id),
      fetchRaiseHandQueue(meeting.id),
      fetchActiveParticipantCount(meeting.id),
    ]);
    setParticipants(pList);
    setPendingJoinRequests(jrList);
    setRaiseHands(hList);
    setParticipantCount(count);

    // Chime immediately for EVERY fresh pending join request row ID (including retries after Decline!)
    for (const req of jrList) {
      if (!prevLobbyIdsRef.current.has(req.id)) {
        playAdminChime('join');
      }
    }
    prevLobbyIdsRef.current = new Set(jrList.map((r) => r.id));

    // Chime & toast for new Raise Hand requests
    const raisedNow = hList.filter((h) => h.status === 'raised');
    for (const h of raisedNow) {
      if (!prevHandIdsRef.current.has(h.userId)) {
        playAdminChime('hand');
        showToast(`${h.studentName} raised hand`);
      }
    }
    prevHandIdsRef.current = new Set(raisedNow.map((h) => h.userId));
  }, [isAdmin, meeting.id, showToast]);

  const checkOwnStudentStatus = useCallback(async () => {
    if (isAdmin || !supabase) return;
    const { data } = await supabase
      .from('meeting_participants')
      .select('status, mic_muted, video_off, can_speak')
      .eq('meeting_id', meeting.id)
      .eq('user_id', userId)
      .maybeSingle();
    if (!data) return;
    const row = data as {
      status?: string;
      mic_muted?: boolean;
      video_off?: boolean;
      can_speak?: boolean;
    };
    if (row.status === 'kicked' && !exitGuardRef.current) {
      exitGuardRef.current = true;
      onExit('You were removed from the meeting by Admin.');
      return;
    }
    if (row.status === 'rejected' && !exitGuardRef.current) {
      exitGuardRef.current = true;
      onExit('Admin declined your request');
      return;
    }
    if (row.mic_muted === true && micOn && !row.can_speak) {
      setMicOn(false);
      if (livekitRoomRef.current) void livekitRoomRef.current.localParticipant.setMicrophoneEnabled(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = false));
    }
    if (row.video_off === true && camOn) {
      setCamOn(false);
      if (livekitRoomRef.current) void livekitRoomRef.current.localParticipant.setCameraEnabled(false);
      localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = false));
    }
  }, [isAdmin, meeting.id, userId, micOn, camOn, onExit]);

  useEffect(() => {
    void refreshChat();
    void refreshParticipantCount();
    if (!isAdmin) {
      void fetchMeetingHostId(meeting.id, meeting.createdBy).then((hid) => {
        if (hid) hostIdRef.current = hid;
      });
    }
    if (isAdmin) void refreshAdminQueues();

    const unsub = subscribeMeetingRoomRealtime(meeting.id, {
      onMeetingChange: () => void refreshMeeting(),
      onParticipantsChange: () => {
        void refreshParticipantCount();
        if (isAdmin) void refreshAdminQueues();
        else void checkOwnStudentStatus();
      },
      onRaiseHandChange: () => {
        if (isAdmin) void refreshAdminQueues();
      },
    });
    const unsubPrivateChat = subscribePrivateMessagesRealtime(meeting.id, {
      onUpsert: (msg) => mergeIncomingPrivateMessage(msg),
      onDelete: (msgId) => setPrivateMessages((prev) => prev.filter((m) => m.id !== msgId)),
      onStatusChange: (st) => {
        setChatConnStatus(st);
        if (st === 'connected') void refreshChat();
      },
    });
    const unsubJr = isAdmin
      ? subscribeJoinRequestsRealtime(meeting.id, () => void refreshAdminQueues())
      : () => {};
    const unsubSec = isAdmin
      ? subscribeMeetingSecurityAlerts(meeting.id, (alert) => {
          playAdminChime('hand');
          setSecurityAlerts((prev) =>
            prev.some((a) => a.id === alert.id) ? prev : [alert, ...prev].slice(0, 5)
          );
        })
      : () => {};
    const adminPoll = isAdmin
      ? window.setInterval(() => {
          if (document.visibilityState === 'visible') void refreshAdminQueues();
        }, 15_000)
      : window.setInterval(() => {
          if (document.visibilityState === 'visible') void refreshParticipantCount();
        }, 20_000);

    // Keep Student's single-device lock active while inside live room
    if (!isAdmin) {
      void heartbeatActiveDeviceSession(meeting.id);
    }
    const heartbeatTimer = !isAdmin
      ? window.setInterval(() => void heartbeatActiveDeviceSession(meeting.id), 90_000)
      : null;

    return () => {
      unsub();
      unsubPrivateChat();
      unsubJr();
      unsubSec();
      window.clearInterval(adminPoll);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
    };
  }, [
    meeting.id,
    meeting.createdBy,
    isAdmin,
    refreshMeeting,
    refreshChat,
    mergeIncomingPrivateMessage,
    refreshAdminQueues,
    refreshParticipantCount,
    checkOwnStudentStatus,
  ]);

  // Toggle Own Mic
  const handleToggleMic = async () => {
    const next = !micOn;
    setMicOn(next);
    if (livekitRoomRef.current) {
      await livekitRoomRef.current.localParticipant.setMicrophoneEnabled(next).catch(() => undefined);
    }
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    if (!isAdmin) {
      void updateOwnParticipantMedia(meeting.id, userId, { micMuted: !next });
    }
  };

  // Toggle Own Camera
  const handleToggleCam = async () => {
    const next = !camOn;
    setCamOn(next);
    if (livekitRoomRef.current) {
      await livekitRoomRef.current.localParticipant.setCameraEnabled(next).catch(() => undefined);
    }
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    if (!isAdmin) {
      void updateOwnParticipantMedia(meeting.id, userId, { videoOff: !next });
    }
  };

  // Student Raise / Lower Hand
  const handleToggleHand = async () => {
    if (isAdmin) return;
    const next = !handRaised;
    setHandRaised(next);
    await setStudentRaiseHand(meeting.id, userId, userName, next ? 'raised' : 'lowered');
  };

  // Push message over LiveKit Data Channel ONLY to authorized recipients (instant backup channel)
  const publishTargetedLivekitMessage = useCallback(
    (msg: PrivateMeetingMessage) => {
      const room = livekitRoomRef.current;
      if (!room || !room.localParticipant) return;
      try {
        const packet = new TextEncoder().encode(
          JSON.stringify({
            type: msg.isAnnouncement ? 'announcement' : 'private_message',
            message: {
              id: msg.id,
              meeting_id: msg.meetingId,
              sender_id: msg.senderId,
              receiver_id: msg.receiverId,
              sender_name: msg.senderName,
              sender_role: msg.senderRole,
              is_announcement: msg.isAnnouncement,
              message: msg.message,
              timestamp: msg.timestamp,
            },
          })
        );
        if (msg.isAnnouncement) {
          void room.localParticipant.publishData(packet, { reliable: true }).catch(() => undefined);
          return;
        }
        // Private message: ONLY send to intended Admin host OR specific target student!
        const targets: string[] = [];
        if (isAdmin && msg.receiverId) {
          targets.push(msg.receiverId);
        } else if (!isAdmin) {
          if (hostIdRef.current) targets.push(hostIdRef.current);
          room.remoteParticipants.forEach((p) => {
            try {
              const meta = JSON.parse(p.metadata || '{}') as { role?: string };
              if (meta.role === 'admin' && !targets.includes(p.identity)) {
                targets.push(p.identity);
              }
            } catch {
              // skip
            }
          });
        }
        if (targets.length > 0) {
          void room.localParticipant
            .publishData(packet, { reliable: true, destinationIdentities: targets })
            .catch(() => undefined);
        }
      } catch {
        // Ignore transient data-channel errors; Supabase Realtime handles delivery
      }
    },
    [isAdmin]
  );

  // Instant optimistic send with 3x automatic background retry (no stuck "Waiting for server connection")
  const deliverPrivateMessageWithRetry = useCallback(
    async (draft: PrivateMeetingMessage) => {
      const retryDelays = [600, 1200, 2000];
      let deliveredViaDb = false;

      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        if (attempt > 0) {
          setPrivateMessages((prev) =>
            prev.map((m) => (m.id === draft.id ? { ...m, localStatus: 'retrying' } : m))
          );
          await new Promise<void>((resolve) => window.setTimeout(resolve, retryDelays[attempt - 1]));
        }

        const res = await sendPrivateMessage({
          meetingId: draft.meetingId,
          senderId: draft.senderId,
          senderName: draft.senderName,
          senderRole: draft.senderRole,
          receiverId: draft.receiverId,
          isAnnouncement: draft.isAnnouncement,
          message: draft.message,
          meetingCreatedBy: meeting.createdBy,
        });

        if (res.ok && res.saved) {
          deliveredViaDb = true;
          seenPrivateMsgIdsRef.current.add(res.saved.id);
          setPrivateMessages((prev) =>
            prev.map((m) =>
              m.id === draft.id ? { ...res.saved!, localStatus: 'sent' } : m
            )
          );
          publishTargetedLivekitMessage(res.saved);
          break;
        }

        // If migration 061 table isn't created yet, deliver immediately over targeted LiveKit Data Channel
        if (res.schemaMissing && livekitRoomRef.current) {
          publishTargetedLivekitMessage(draft);
          setPrivateMessages((prev) =>
            prev.map((m) => (m.id === draft.id ? { ...m, localStatus: 'sent' } : m))
          );
          deliveredViaDb = true;
          break;
        }
      }

      if (!deliveredViaDb) {
        setPrivateMessages((prev) =>
          prev.map((m) => (m.id === draft.id ? { ...m, localStatus: 'failed' } : m))
        );
      }
    },
    [meeting.createdBy, publishTargetedLivekitMessage]
  );

  // Send sanitized Private Query (Student -> Admin) or Private Reply / Announcement (Admin)
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizePlainText(chatInput, 1000);
    if (!clean) return;
    if (!isAdmin && meeting.chatDisabled) {
      setChatError('Chat is currently disabled by Admin.');
      return;
    }
    if (isAdmin && adminChatMode === 'queries' && !selectedStudentId) {
      setChatError('Select a student to reply privately.');
      return;
    }

    setChatError(null);
    setChatInput('');

    const isAnnouncement = isAdmin && adminChatMode === 'announcements';
    const receiverId = isAdmin
      ? isAnnouncement
        ? null
        : selectedStudentId
      : hostIdRef.current || meeting.createdBy || null;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: PrivateMeetingMessage = {
      id: tempId,
      clientTempId: tempId,
      meetingId: meeting.id,
      senderId: userId,
      receiverId,
      senderName: userName,
      senderRole: isAdmin ? 'admin' : 'student',
      isAnnouncement,
      message: clean,
      timestamp: new Date().toISOString(),
      localStatus: 'sending',
    };

    // Instant UI update — zero typing/sending lag!
    setPrivateMessages((prev) => [...prev, optimisticMsg]);
    publishTargetedLivekitMessage(optimisticMsg);
    void deliverPrivateMessageWithRetry(optimisticMsg);
  };

  // Admin: Start / Stop server-side LiveKit Cloud Egress recording (no browser MediaRecorder)
  const handleToggleRecording = async () => {
    if (!isAdmin || recordingSaving) return;

    if (!egressConfigured) {
      showToast('Recording will be enabled after Egress setup.');
      return;
    }

    if (recordingActive) {
      setRecordingSaving(true);
      const res = await stopMeetingRecordingApi(meeting.id);
      setRecordingSaving(false);
      if (!res.ok) {
        showToast(res.error || 'Unable to stop server recording.');
        return;
      }
      setRecordingActive(false);
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      showToast('Server recording stopped and saved.');
      return;
    }

    setRecordingSaving(true);
    const title = `${meeting.title} - ${new Date().toLocaleDateString('en-IN')}`;
    const res = await startMeetingRecordingApi(meeting.id, title);
    setRecordingSaving(false);
    if (!res.ok) {
      if (res.status === 503) {
        setEgressConfigured(false);
        showToast('Recording will be enabled after Egress setup.');
        return;
      }
      showToast(res.error || 'Recording will be enabled after Egress setup.');
      return;
    }

    setRecordingActive(true);
    setRecordingSecs(0);
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = window.setInterval(() => {
      setRecordingSecs((s) => s + 1);
    }, 1000);
    showToast('Cloud Egress recording started (Admin only).');
  };

  // Leave Meeting
  const handleLeave = async () => {
    if (exitGuardRef.current) return;
    exitGuardRef.current = true;
    await leaveMeetingApi(meeting.id);
    onExit();
  };

  // Admin: End Meeting for All
  const handleEndForAll = async () => {
    if (!isAdmin) return;
    if (recordingActive && egressConfigured) {
      await stopMeetingRecordingApi(meeting.id).catch(() => undefined);
    }
    exitGuardRef.current = true;
    await endMeetingApi(meeting.id);
    onExit('Meeting ended for all participants.');
  };

  const blockStudentEvent = (e: React.SyntheticEvent) => {
    if (isAdmin) return;
    e.preventDefault();
    void logMeetingAudit(meeting.id, 'security_right_click', { source: 'live_meeting_room' });
  };

  const activeList = participants.filter((p) => p.status === 'approved' || p.status === 'joined');
  const displayParticipantCount = Math.min(
    MAX_MEETING_PARTICIPANTS,
    Math.max(participantCount, isAdmin ? 1 + activeList.length : 1, livekitActive ? 1 + remoteLivekitCount : 1)
  );
  const showAlmostFullWarning = isAdmin && displayParticipantCount >= PARTICIPANT_WARNING_THRESHOLD;
  const raisedList = raiseHands.filter((h) => h.status === 'raised');
  const nextPendingRequest = pendingJoinRequests[0] || null;

  const renderSidePanelContent = () => (
    <div className="flex flex-col h-full min-h-0">
      {/* Side Panel Tabs — Admin gets Chat / People / Lobby / Hands; Student gets Chat ONLY */}
      <div className="flex items-center gap-1 p-1.5 border-b border-slate-800/90 shrink-0 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSideTab('chat')}
          className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            sideTab === 'chat' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Chat</span>
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setSideTab('participants')}
              className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sideTab === 'participants'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="tabular-nums">{activeList.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSideTab('lobby')}
              className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sideTab === 'lobby'
                  ? 'bg-amber-600 text-white'
                  : pendingJoinRequests.length > 0
                  ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Pending Join Requests"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span className="tabular-nums">{pendingJoinRequests.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSideTab('hands')}
              className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sideTab === 'hands' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="tabular-nums">{raisedList.length}</span>
            </button>
          </>
        )}
      </div>

      {/* Private Chat View — Student <-> Admin ONLY + Admin Announcements */}
      {sideTab === 'chat' && (() => {
        const announcements = privateMessages.filter((m) => m.isAnnouncement);
        const privateOnly = privateMessages.filter((m) => !m.isAnnouncement);

        // Build Admin inbox list of students who messaged + active participants
        const studentThreadsMap = new Map<
          string,
          { studentId: string; studentName: string; lastMsg: string; lastTs: string; count: number }
        >();
        if (isAdmin) {
          for (const m of privateOnly) {
            const stuId = m.senderRole === 'student' ? m.senderId : m.receiverId || '';
            if (!stuId) continue;
            const prev = studentThreadsMap.get(stuId);
            const stuName =
              m.senderRole === 'student'
                ? m.senderName
                : prev?.studentName ||
                  participants.find((p) => p.userId === stuId)?.studentName ||
                  'Student';
            studentThreadsMap.set(stuId, {
              studentId: stuId,
              studentName: stuName,
              lastMsg: m.message,
              lastTs: m.timestamp,
              count: (prev?.count || 0) + 1,
            });
          }
          // Also list joined students so Admin can initiate a private reply
          for (const p of activeList) {
            if (!studentThreadsMap.has(p.userId)) {
              studentThreadsMap.set(p.userId, {
                studentId: p.userId,
                studentName: p.studentName,
                lastMsg: '',
                lastTs: '',
                count: 0,
              });
            }
          }
        }
        const studentThreads = Array.from(studentThreadsMap.values()).sort((a, b) =>
          (b.lastTs || '').localeCompare(a.lastTs || '')
        );
        const activeThreadMessages = isAdmin
          ? adminChatMode === 'announcements'
            ? announcements
            : selectedStudentId
            ? privateOnly.filter(
                (m) => m.senderId === selectedStudentId || m.receiverId === selectedStudentId
              )
            : []
          : privateMessages.filter(
              (m) => m.isAnnouncement || m.senderId === userId || m.receiverId === userId
            );
        const activeThreadStudent = selectedStudentId
          ? studentThreadsMap.get(selectedStudentId)
          : null;

        const totalUnread = Object.values(unreadByStudent).reduce((acc, n) => acc + n, 0);

        return (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Admin Sub-tabs: Private Queries / Announcements */}
            {isAdmin ? (
              <div className="px-2.5 py-2 border-b border-slate-800/80 space-y-2 shrink-0">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAdminChatMode('queries')}
                    className={`h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      adminChatMode === 'queries'
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    <span>Private Queries</span>
                    {totalUnread > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                        {totalUnread}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminChatMode('announcements')}
                    className={`h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      adminChatMode === 'announcements'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Megaphone className="w-3 h-3" />
                    <span>Announcements</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    {chatConnStatus === 'reconnecting'
                      ? 'Reconnecting chat...'
                      : meeting.chatDisabled
                      ? 'Student chat disabled'
                      : 'Private Student -> Admin'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void sendMeetingControl(meeting.id, {
                        action: 'toggle_chat',
                        chatDisabled: !meeting.chatDisabled,
                      }).then(() => void refreshMeeting())
                    }
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {meeting.chatDisabled ? 'Enable Chat' : 'Disable Chat'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-3 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-sky-300 font-medium">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Private to Admin / Host only</span>
                </span>
                {chatConnStatus === 'reconnecting' && (
                  <span className="text-amber-300">Reconnecting...</span>
                )}
              </div>
            )}

            {/* Admin Queries Student Picker List */}
            {isAdmin && adminChatMode === 'queries' && !selectedStudentId ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
                {studentThreads.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    No private student queries yet.
                  </p>
                ) : (
                  studentThreads.map((t) => {
                    const unread = unreadByStudent[t.studentId] || 0;
                    return (
                      <button
                        key={t.studentId}
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(t.studentId);
                          setUnreadByStudent((prev) => {
                            if (!prev[t.studentId]) return prev;
                            const next = { ...prev };
                            delete next[t.studentId];
                            return next;
                          });
                        }}
                        className="w-full text-left rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-800 p-2.5 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {t.studentName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {unread > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                                {unread}
                              </span>
                            )}
                            {t.lastTs && (
                              <span className="text-[10px] text-slate-500 tabular-nums">
                                {formatJoinTime(t.lastTs)}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-[12px] text-slate-400 truncate mt-0.5">
                          {t.lastMsg || 'Start a private reply...'}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                {isAdmin && adminChatMode === 'queries' && activeThreadStudent && (
                  <div className="px-3 py-1.5 border-b border-slate-800/80 bg-slate-900/60 flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedStudentId(null)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
                      aria-label="Back to queries list"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {activeThreadStudent.studentName}
                      </div>
                      <div className="text-[10px] text-sky-400">Private reply only to this student</div>
                    </div>
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2.5">
                  {activeThreadMessages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">
                      {isAdmin
                        ? adminChatMode === 'announcements'
                          ? 'Post an announcement visible to all students.'
                          : 'No messages in this private thread yet.'
                        : 'Ask your doubt privately — only Admin sees your message.'}
                    </p>
                  ) : (
                    activeThreadMessages.map((msg) => {
                      const isOwn = msg.senderId === userId;
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-lg border px-3 py-2 ${
                            msg.isAnnouncement
                              ? 'bg-amber-950/35 border-amber-500/40'
                              : isOwn
                              ? 'bg-sky-950/50 border-sky-700/50'
                              : 'bg-slate-900/90 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-1.5 text-xs">
                              {msg.isAnnouncement && (
                                <Megaphone className="w-3 h-3 text-amber-400 shrink-0" />
                              )}
                              <span
                                className={`font-semibold truncate ${
                                  msg.isAnnouncement
                                    ? 'text-amber-300'
                                    : msg.senderRole === 'student'
                                    ? 'text-slate-200'
                                    : 'text-sky-400'
                                }`}
                              >
                                {msg.isAnnouncement ? 'Announcement' : msg.senderName}
                              </span>
                              <span className="text-slate-500 tabular-nums shrink-0 text-[10px]">
                                {formatJoinTime(msg.timestamp)}
                              </span>
                            </div>
                            {isAdmin && !msg.clientTempId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void deletePrivateMessage(meeting.id, msg.id).then((ok) => {
                                    if (ok) {
                                      setPrivateMessages((prev) =>
                                        prev.filter((m) => m.id !== msg.id)
                                      );
                                    }
                                  })
                                }
                                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                                title="Delete message"
                                aria-label="Delete message"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <p className="text-[13px] text-slate-100 mt-1 break-words whitespace-pre-wrap">
                            {msg.message}
                          </p>
                          {msg.localStatus === 'retrying' && (
                            <p className="text-[10px] text-amber-300 mt-1">Retrying...</p>
                          )}
                          {msg.localStatus === 'failed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPrivateMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id ? { ...m, localStatus: 'retrying' } : m
                                  )
                                );
                                void deliverPrivateMessageWithRetry(msg);
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Failed to send - Tap to retry</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="p-2.5 border-t border-slate-800/90 flex flex-col gap-1.5 shrink-0"
                >
                  {chatError && <p className="text-[11px] text-rose-400">{chatError}</p>}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value.slice(0, 1000))}
                      disabled={!isAdmin && meeting.chatDisabled}
                      placeholder={
                        !isAdmin && meeting.chatDisabled
                          ? 'Chat disabled by Admin'
                          : isAdmin
                          ? adminChatMode === 'announcements'
                            ? 'Broadcast announcement to all...'
                            : `Reply privately to ${activeThreadStudent?.studentName || 'student'}...`
                          : 'Message Admin privately...'
                      }
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500 disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={(!isAdmin && meeting.chatDisabled) || !chatInput.trim()}
                      className="h-10 w-10 rounded-lg bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        );
      })()}

      {/* Admin: Active Participants List */}
      {isAdmin && sideTab === 'participants' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void sendMeetingControl(meeting.id, { action: 'mute_all' })}
              className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              Mute All
            </button>
            <button
              type="button"
              onClick={() => void sendMeetingControl(meeting.id, { action: 'video_off_all' })}
              className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              All Video Off
            </button>
          </div>
          {activeList.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">No students joined yet.</p>
          ) : (
            activeList.map((p) => {
              const isMuted = remoteMicStates[p.userId] ?? p.micMuted;
              const isCamOff = remoteCamStates[p.userId] ?? p.videoOff;
              return (
                <div
                  key={p.id}
                  className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {p.studentName}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        Joined {formatJoinTime(p.joinedAt || p.approvedAt)} ·{' '}
                        {isMuted ? 'Muted' : 'Mic On'} · {isCamOff ? 'Cam Off' : 'Cam On'}
                      </div>
                      {p.deviceInfo && (
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {p.deviceInfo}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void sendMeetingControl(meeting.id, {
                          action: p.canSpeak ? 'disallow_speak' : 'allow_speak',
                          targetUserId: p.userId,
                        }).then(() => void refreshAdminQueues())
                      }
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                    >
                      {p.canSpeak ? 'Revoke Speak' : 'Allow Speak'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void sendMeetingControl(meeting.id, {
                          action: 'mute_one',
                          targetUserId: p.userId,
                        }).then(() => void refreshAdminQueues())
                      }
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                    >
                      Mute
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void sendMeetingControl(meeting.id, {
                          action: 'video_off_one',
                          targetUserId: p.userId,
                        }).then(() => void refreshAdminQueues())
                      }
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                    >
                      Video Off
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void kickMeetingStudent(meeting.id, p.userId).then(() =>
                          void refreshAdminQueues()
                        )
                      }
                      className="px-2 py-1 rounded bg-rose-900/70 hover:bg-rose-800 text-[11px] text-rose-100 cursor-pointer inline-flex items-center gap-1"
                    >
                      <UserMinus className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Admin: Pending Join Requests Queue (Accept All / Accept / Decline) */}
      {isAdmin && sideTab === 'lobby' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {pendingJoinRequests.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void acceptAllJoinRequests(
                  meeting.id,
                  pendingJoinRequests,
                  displayParticipantCount
                ).then((res) => {
                  if (res.skippedFull > 0) {
                    showToast(
                      `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`
                    );
                  } else {
                    showToast(`Accepted ${res.accepted} student(s).`);
                  }
                  void refreshAdminQueues();
                })
              }
              className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Accept All ({pendingJoinRequests.length})</span>
            </button>
          )}
          {pendingJoinRequests.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              No pending join requests right now.
            </p>
          ) : (
            pendingJoinRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-lg bg-slate-900 border border-amber-500/40 p-3 space-y-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{req.studentName}</div>
                  {req.studentEmail && (
                    <div className="text-xs text-slate-400 truncate">{req.studentEmail}</div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void decideJoinRequest(
                        meeting.id,
                        req.studentId,
                        'accepted',
                        {
                          name: req.studentName,
                          email: req.studentEmail,
                        },
                        req.id
                      ).then((res) => {
                        if (!res.ok) {
                          showToast(
                            res.error ||
                              `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`
                          );
                        } else {
                          showToast(`${req.studentName} joined the class.`);
                        }
                        void refreshAdminQueues();
                      })
                    }
                    className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void decideJoinRequest(
                        meeting.id,
                        req.studentId,
                        'rejected',
                        {
                          name: req.studentName,
                          email: req.studentEmail,
                        },
                        req.id
                      ).then(() => {
                        showToast(`Declined ${req.studentName}.`);
                        void refreshAdminQueues();
                      })
                    }
                    className="flex-1 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Admin: Raise Hand Queue */}
      {isAdmin && sideTab === 'hands' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {raisedList.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">No raised hands right now.</p>
          ) : (
            raisedList.map((h) => (
              <div
                key={h.id}
                className="rounded-lg bg-slate-900 border border-emerald-500/40 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white truncate">{h.studentName}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatJoinTime(h.raisedAt)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void sendMeetingControl(meeting.id, {
                        action: 'allow_speak',
                        targetUserId: h.userId,
                      }).then(() => void refreshAdminQueues())
                    }
                    className="flex-1 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Allow to Speak
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void sendMeetingControl(meeting.id, {
                        action: 'lower_hand',
                        targetUserId: h.userId,
                      }).then(() => void refreshAdminQueues())
                    }
                    className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Lower Hand
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[90] h-[100dvh] w-[100vw] overflow-hidden bg-[#060912] text-slate-100 flex flex-col select-none"
      onContextMenu={blockStudentEvent}
      onCopy={blockStudentEvent}
      onDragStart={blockStudentEvent}
    >
      {/* Hidden container for WebRTC remote audio elements */}
      <div ref={remoteAudioContainerRef} className="hidden" aria-hidden="true" />

      {/* TOP BAR — Single row, non-wrapping, no scroll */}
      <header className="h-14 shrink-0 px-3 sm:px-5 border-b border-slate-800/90 bg-[#0A0F1E] flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex items-center gap-2 sm:gap-3">
          <Radio className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm">
            <h1 className="font-semibold text-white truncate max-w-[110px] sm:max-w-[200px] lg:max-w-[280px]">
              {meeting.title}
            </h1>
            <span className="hidden md:inline text-slate-600" aria-hidden="true">·</span>
            <span className="hidden md:inline text-slate-300 truncate max-w-[130px]">
              {meeting.subject}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap shrink-0 font-semibold ${
                timeLeftSecs <= 60
                  ? 'text-rose-400'
                  : timeLeftSecs <= MEETING_WARNING_SECONDS
                  ? 'text-amber-300'
                  : 'text-sky-400'
              }`}
              title={`Max duration ${MAX_MEETING_DURATION_MINUTES} minutes`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Time Left: {formatElapsedTimer(timeLeftSecs)}</span>
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
            <span
              className={`hidden sm:inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap shrink-0 font-medium ${
                showAlmostFullWarning ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>
                Participants: {displayParticipantCount} / {MAX_MEETING_PARTICIPANTS}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Network Quality Indicator — ADMIN ONLY */}
          {isAdmin && (
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 px-2 py-1 rounded-md ${
                networkQuality === 'good'
                  ? 'text-emerald-400 bg-emerald-950/50'
                  : networkQuality === 'low'
                  ? 'text-amber-300 bg-amber-950/50'
                  : 'text-rose-300 bg-rose-950/50'
              }`}
              title={connectionLabel}
            >
              {networkQuality === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : (
                <Wifi className="w-3.5 h-3.5" />
              )}
              <span>
                {networkQuality === 'good'
                  ? 'Good'
                  : networkQuality === 'low'
                  ? 'Low'
                  : 'Offline'}
              </span>
            </span>
          )}

          {isAdmin && recordingActive && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 tabular-nums whitespace-nowrap shrink-0">
              <Square className="w-3 h-3 fill-rose-500 text-rose-500" />
              <span>REC {formatElapsedTimer(recordingSecs)}</span>
            </span>
          )}

          <button
            type="button"
            onClick={isAdmin ? handleEndForAll : handleLeave}
            className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>{isAdmin ? 'End for All' : 'Leave'}</span>
          </button>
        </div>
      </header>

      {/* 5-minute ending warning (Admin + Students) & 140/150 almost full warning (Admin) */}
      {(showFiveMinWarning || showAlmostFullWarning) && (
        <div className="shrink-0 px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/40 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-semibold text-amber-200">
          {showFiveMinWarning && (
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Meeting will end in 5 minutes</span>
            </span>
          )}
          {showAlmostFullWarning && (
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                Almost full - {displayParticipantCount} / {MAX_MEETING_PARTICIPANTS}
              </span>
            </span>
          )}
        </div>
      )}

      {/* Admin Immediate Join Request Popup — Accept / Decline right inside the live meeting */}
      {isAdmin && nextPendingRequest && (
        <div
          role="alertdialog"
          aria-live="assertive"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[96] w-[min(94vw,460px)] rounded-xl bg-slate-900 border border-amber-400/70 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white truncate">
              {nextPendingRequest.studentName} wants to join
            </div>
            <div className="text-xs text-amber-300 tabular-nums">
              {pendingJoinRequests.length > 1
                ? `+${pendingJoinRequests.length - 1} more waiting`
                : 'Live join request'}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void decideJoinRequest(
                  meeting.id,
                  nextPendingRequest.studentId,
                  'accepted',
                  {
                    name: nextPendingRequest.studentName,
                    email: nextPendingRequest.studentEmail,
                  },
                  nextPendingRequest.id
                ).then((res) => {
                  if (!res.ok) {
                    showToast(
                      res.error ||
                        `Meeting is full - ${MAX_MEETING_PARTICIPANTS} participants limit reached`
                    );
                  } else {
                    showToast(`${nextPendingRequest.studentName} accepted.`);
                  }
                  void refreshAdminQueues();
                })
              }
              className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Accept</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void decideJoinRequest(
                  meeting.id,
                  nextPendingRequest.studentId,
                  'rejected',
                  {
                    name: nextPendingRequest.studentName,
                    email: nextPendingRequest.studentEmail,
                  },
                  nextPendingRequest.id
                ).then(() => {
                  showToast(`${nextPendingRequest.studentName} declined.`);
                  void refreshAdminQueues();
                })
              }
              className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin High-Visibility Security Alert Banner (Account Sharing / Duplicate Entry) */}
      {isAdmin && securityAlerts.length > 0 && (() => {
        const alert = securityAlerts[0];
        const msg =
          typeof alert.details?.message === 'string' && alert.details.message
            ? alert.details.message
            : alert.action === 'account_sharing_detected'
            ? `${alert.actorName || 'Student'} - Possible account sharing detected - Second device login attempt`
            : `${alert.actorName || 'Student'} - Duplicate entry blocked`;
        return (
          <div
            role="alert"
            aria-live="assertive"
            className="shrink-0 px-4 py-2.5 bg-rose-950/90 border-b border-rose-500/70 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-rose-100"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold">{msg}</span>
                {typeof alert.details?.device_info === 'string' && alert.details.device_info && (
                  <span className="hidden sm:inline text-rose-300/90 ml-2 text-xs">
                    ({alert.details.device_info})
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {alert.targetUserId && (
                <button
                  type="button"
                  onClick={() =>
                    void kickMeetingStudent(meeting.id, alert.targetUserId as string).then(
                      (res) => {
                        if (res.ok) {
                          showToast(`${alert.actorName || 'User'} removed from meeting.`);
                          void refreshAdminQueues();
                        } else {
                          showToast(res.error || 'Could not remove user.');
                        }
                        setSecurityAlerts((prev) => prev.filter((a) => a.id !== alert.id));
                      }
                    )
                  }
                  className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>Kick User</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setSecurityAlerts((prev) => prev.filter((a) => a.id !== alert.id))
                }
                className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        );
      })()}

      {/* Admin Notification Toast (Raise hand / Recording status / Action feedback) */}
      {isAdmin && adminToast && !nextPendingRequest && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[95] px-4 py-2 rounded-lg bg-slate-900 border border-sky-500/60 text-xs sm:text-sm font-medium text-white shadow-xl flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{adminToast}</span>
        </div>
      )}

      {/* Student auto-retry waiting overlay (NEVER shows Request failed) */}
      {!isAdmin && waitingNotice && (
        <div
          role="status"
          className="fixed inset-x-0 top-14 bottom-[72px] z-[92] bg-[#060912]/95 flex flex-col items-center justify-center gap-3 px-6 text-center"
        >
          <div className="w-12 h-12 rounded-full border-2 border-sky-500/30 border-t-sky-400 animate-spin" />
          <p className="text-base sm:text-lg font-semibold text-white">{waitingNotice}</p>
          <p className="text-xs sm:text-sm text-slate-400 max-w-sm">
            Connecting automatically as soon as your teacher accepts.
          </p>
        </div>
      )}

      {/* MAIN WORKSPACE — Zero scroll flex grid: 100% mobile / tablet / desktop (75% TV + 25% Side Panel) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT / TOP: TV / LED Stage + Bottom Controls */}
        <div className="flex-1 min-h-0 lg:w-3/4 flex flex-col overflow-hidden">
          {/* TV Stage Container */}
          <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center p-2 sm:p-4 overflow-hidden">
            <div className="relative w-full h-full max-w-full max-h-full aspect-video mx-auto bg-[#0D1321] rounded-xl overflow-hidden border border-slate-800/80 shadow-2xl flex items-center justify-center">
              <video
                ref={mainStageVideoRef}
                autoPlay
                playsInline
                muted={isAdmin}
                disablePictureInPicture
                controlsList="nodownload noplaybackrate noremoteplayback"
                onContextMenu={blockStudentEvent}
                className={`w-full h-full object-contain ${isAdmin ? 'scale-x-[-1]' : ''} ${
                  hasMainStageStream ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {!hasMainStageStream && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800/90 flex items-center justify-center text-sky-400">
                    <Video className="w-8 h-8" />
                  </div>
                  <p className="text-sm sm:text-base font-medium text-slate-200">
                    {isAdmin
                      ? 'Your classroom TV stage is ready'
                      : 'Waiting for Teacher / Admin video stream'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    {livekitActive
                      ? 'Connected in 1080p Full HD with adaptive quality.'
                      : 'Classroom running in local HD preview mode until LiveKit Cloud keys are added.'}
                  </p>
                </div>
              )}

              {/* Teacher / Active Speaker subtle bottom-left label */}
              {remoteStageName && (
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/70 text-xs font-medium text-white backdrop-blur-sm">
                  {remoteStageName}
                </div>
              )}

              {/* Watermark overlay STRICTLY for Students */}
              {!isAdmin && (
                <SecurityWatermark
                  isAdmin={false}
                  tone="dark"
                  studentLabel={`${userName} · ${userEmail}`}
                />
              )}

              {/* Small floating mirrored Self-View (bottom-right) */}
              <div className="absolute bottom-3 right-3 w-24 sm:w-36 lg:w-44 aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-600/80 shadow-lg">
                <video
                  ref={selfVideoRef}
                  autoPlay
                  playsInline
                  muted
                  disablePictureInPicture
                  controlsList="nodownload noplaybackrate noremoteplayback"
                  className={`w-full h-full object-cover scale-x-[-1] ${
                    camOn ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                {!camOn && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                    <VideoOff className="w-5 h-5" />
                  </div>
                )}
                <div className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-medium text-white">
                  You
                </div>
              </div>
            </div>
          </div>

          {/* FIXED BOTTOM CONTROLS BAR */}
          <div className="h-[72px] shrink-0 px-3 sm:px-6 bg-[#0A0F1E] border-t border-slate-800/90 flex items-center justify-center gap-2 sm:gap-3 overflow-x-auto">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                micOn
                  ? 'bg-slate-800 hover:bg-slate-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
              title={micOn ? 'Mute microphone' : 'Unmute microphone'}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{micOn ? 'Mute' : 'Unmute'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleCam}
              className={`h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                camOn
                  ? 'bg-slate-800 hover:bg-slate-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
              title={camOn ? 'Turn off camera' : 'Turn on camera'}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{camOn ? 'Video Off' : 'Video On'}</span>
            </button>

            {!isAdmin && (
              <button
                type="button"
                onClick={handleToggleHand}
                className={`h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  handRaised
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                <Hand className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {handRaised ? 'Lower Hand' : 'Raise Hand'}
                </span>
              </button>
            )}

            {isAdmin && egressConfigured && (
              <button
                type="button"
                onClick={handleToggleRecording}
                disabled={recordingSaving}
                title={
                  recordingActive
                    ? 'Stop cloud recording'
                    : 'Start cloud recording (LiveKit Egress)'
                }
                className={`h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                  recordingActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                <Radio className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {recordingSaving
                    ? 'Updating...'
                    : recordingActive
                    ? 'Stop Rec'
                    : 'Record'}
                </span>
              </button>
            )}

            {/* Mobile / Tablet Drawer Toggle */}
            <button
              type="button"
              onClick={() => setChatOpenMobile(true)}
              className="lg:hidden h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Chat</span>
              {isAdmin && pendingJoinRequests.length + raisedList.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                  {pendingJoinRequests.length + raisedList.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLeave}
              className="h-11 px-3.5 sm:px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-rose-700 text-rose-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>

        {/* RIGHT SIDE PANEL — Desktop (25% width, zero outer scroll) */}
        <aside className="hidden lg:flex lg:w-1/4 lg:min-w-[300px] lg:max-w-[380px] h-full min-h-0 flex-col bg-[#0B1020] border-l border-slate-800/90 overflow-hidden">
          {renderSidePanelContent()}
        </aside>
      </div>

      {/* MOBILE / TABLET SLIDE-OVER DRAWER */}
      {chatOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-[96] bg-black/60 flex justify-end">
          <div className="w-full max-w-sm h-full bg-[#0B1020] border-l border-slate-800 flex flex-col">
            <div className="h-12 px-3 border-b border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-sm font-semibold text-white">
                {isAdmin ? 'Classroom Panel' : 'Private Chat'}
              </span>
              <button
                type="button"
                onClick={() => setChatOpenMobile(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{renderSidePanelContent()}</div>
          </div>
        </div>
      )}
    </div>
  );
}
