import { useEffect, useMemo, useState } from 'react';
import {
  fetchSecuritySettings,
  getCachedSecuritySettings,
  getSecurityAlertStudent,
  subscribeSecurityAlertStudent,
  subscribeSecuritySettings,
  type ActiveSecurityStudentInfo,
} from '../lib/securityAlerts';

interface SecurityWatermarkProps {
  /** Never displays watermark to Admins */
  isAdmin?: boolean;
  /** Surface tone adapts opacity for bright PDFs vs dark video player */
  tone?: 'light' | 'dark';
  /** Optional explicit override for student identity */
  studentLabel?: string;
}

const OFFSET_SLOTS = [
  { x: 0, y: 0 },
  { x: 18, y: 14 },
  { x: -16, y: 18 },
  { x: 14, y: -14 },
];

export default function SecurityWatermark({
  isAdmin = false,
  tone = 'light',
  studentLabel,
}: SecurityWatermarkProps) {
  const [student, setStudent] = useState<ActiveSecurityStudentInfo | null>(() =>
    getSecurityAlertStudent()
  );
  const [enabled, setEnabled] = useState<boolean>(
    () => getCachedSecuritySettings().watermark_enabled
  );
  const [slotIdx, setSlotIdx] = useState(0);
  const [stamp, setStamp] = useState(() =>
    new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  );

  useEffect(() => {
    if (isAdmin) return;
    const unsubStudent = subscribeSecurityAlertStudent(setStudent);
    void fetchSecuritySettings().then((res) => {
      if (res.ok) setEnabled(res.settings.watermark_enabled);
    });
    const unsubSettings = subscribeSecuritySettings((next) => {
      setEnabled(next.watermark_enabled);
    });
    return () => {
      unsubStudent();
      unsubSettings();
    };
  }, [isAdmin]);

  // Gently shift watermark offset every 20s so cropping a static corner can never remove it
  useEffect(() => {
    if (isAdmin || !enabled) return;
    const timer = window.setInterval(() => {
      setSlotIdx((prev) => (prev + 1) % OFFSET_SLOTS.length);
      setStamp(
        new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, enabled]);

  const watermarkLines = useMemo(() => {
    if (studentLabel && studentLabel.trim()) {
      return {
        line1: studentLabel.trim(),
        line2: stamp,
      };
    }
    if (!student) return null;
    const primary = (student.name || 'Student').trim();
    const divLabel = student.division?.trim() ? `Div ${student.division.trim().toUpperCase()}` : '';
    const email = (student.email || student.id || '').trim();
    return {
      line1: divLabel ? `${primary} • ${divLabel}` : primary,
      line2: email ? `${email} • ${stamp}` : stamp,
    };
  }, [studentLabel, student, stamp]);

  if (isAdmin || !enabled || !watermarkLines) return null;

  const offset = OFFSET_SLOTS[slotIdx] || OFFSET_SLOTS[0];
  // Dense 3x8 = 24 diagonal tiles across oversized canvas ensures 8–12+ repeats
  // stay clearly visible on BOTH narrow mobile phones and wide desktops at all scroll positions.
  const cells = Array.from({ length: 24 }, (_, idx) => idx);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-30 overflow-hidden"
    >
      <div
        className="w-[180%] h-[180%] -ml-[40%] -mt-[40%] grid grid-cols-3 gap-y-12 sm:gap-y-16 gap-x-6 sm:gap-x-10 place-items-center transition-transform duration-1000 ease-out"
        style={{
          transform: `rotate(-30deg) translate(${offset.x}px, ${offset.y}px)`,
        }}
      >
        {cells.map((idx) => (
          <div
            key={idx}
            className={`text-center leading-tight whitespace-nowrap px-2 ${
              tone === 'dark'
                ? 'text-white/[0.17]'
                : 'text-slate-900/[0.135] dark:text-white/[0.15]'
            }`}
          >
            <div className="text-[11px] sm:text-[12.5px] font-extrabold tracking-wide">
              {watermarkLines.line1}
            </div>
            <div className="text-[9.5px] sm:text-[10.5px] font-semibold tracking-wide">
              {watermarkLines.line2}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
