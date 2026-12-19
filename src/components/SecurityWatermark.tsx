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
  { x: 24, y: 18 },
  { x: -20, y: 26 },
  { x: 18, y: -18 },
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

  // Gently shift watermark offset every 25s so cropping a static area can't remove it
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
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, enabled]);

  const watermarkText = useMemo(() => {
    if (studentLabel && studentLabel.trim()) return `${studentLabel.trim()} • ${stamp}`;
    if (!student) return '';
    const primary = student.name || 'Student';
    const secondary = student.email || student.id;
    return `${primary} • ${secondary} • ${stamp}`;
  }, [studentLabel, student, stamp]);

  if (isAdmin || !enabled || !watermarkText) return null;

  const offset = OFFSET_SLOTS[slotIdx] || OFFSET_SLOTS[0];
  const cells = Array.from({ length: 12 }, (_, idx) => idx);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden"
    >
      <div
        className="w-[150%] h-[150%] -ml-[25%] -mt-[25%] grid grid-cols-3 gap-y-20 gap-x-8 place-items-center transition-transform duration-1000 ease-out"
        style={{
          transform: `rotate(-24deg) translate(${offset.x}px, ${offset.y}px)`,
        }}
      >
        {cells.map((idx) => (
          <div
            key={idx}
            className={`text-[11px] sm:text-[12px] font-bold tracking-wide whitespace-nowrap px-2 ${
              tone === 'dark'
                ? 'text-white/[0.13]'
                : 'text-slate-900/[0.085] dark:text-white/[0.10]'
            }`}
          >
            {watermarkText}
          </div>
        ))}
      </div>
    </div>
  );
}
