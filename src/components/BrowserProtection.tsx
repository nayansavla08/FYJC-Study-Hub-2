import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { reportSecurityAlert } from '../lib/securityAlerts';

interface BrowserProtectionProps {
  enabled?: boolean;
}

const WARNING_COOLDOWN_MS = 1500;
const WARNING_VISIBLE_MS = 2800;
const BLOCKED_ACTION_MESSAGE = 'This action is not allowed.';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  return (
    target.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]'
    ) !== null
  );
}

export default function BrowserProtection({
  enabled = true,
}: BrowserProtectionProps) {
  const [warningText, setWarningText] = useState<string | null>(null);
  const lastShownAtRef = useRef<number>(0);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setWarningText(null);
      return;
    }

    const showThrottledWarning = (message = BLOCKED_ACTION_MESSAGE) => {
      const now = Date.now();
      if (now - lastShownAtRef.current < WARNING_COOLDOWN_MS) {
        return;
      }
      lastShownAtRef.current = now;
      setWarningText(message);

      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setWarningText(null);
        hideTimerRef.current = null;
      }, WARNING_VISIBLE_MS);
    };

    document.body.classList.add('student-copy-shield');

    const isEditableActiveOrTarget = (target: EventTarget | null) =>
      isEditableElement(target) || isEditableElement(document.activeElement);

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableActiveOrTarget(e.target)) {
        return;
      }
      e.preventDefault();
      showThrottledWarning(BLOCKED_ACTION_MESSAGE);
      reportSecurityAlert({
        eventType: 'context_menu',
        severity: 'low',
        details: 'Right-click context menu blocked',
      });
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableActiveOrTarget(e.target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      showThrottledWarning(BLOCKED_ACTION_MESSAGE);
      reportSecurityAlert({
        eventType: 'copy_attempt',
        severity: 'low',
        details: `${e.type === 'cut' ? 'Cut' : 'Copy'} attempt blocked`,
      });
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableActiveOrTarget(e.target)) {
        return;
      }
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const rawKey = typeof e.key === 'string' ? e.key : '';
      const key = rawKey.toLowerCase();
      const code = typeof e.code === 'string' ? e.code : '';
      const isF12 = rawKey === 'F12' || code === 'F12';
      const hasModifier = e.ctrlKey || e.metaKey;

      // PrintScreen & macOS Cmd+Shift+3/4/5 screenshot chords
      const isPrintScreenKey = rawKey === 'PrintScreen' || code === 'PrintScreen';
      const isMacScreenshotChord =
        e.metaKey && e.shiftKey && !e.altKey && (key === '3' || key === '4' || key === '5');
      // Windows Snipping Tool shortcut hint (Win+Shift+S best-effort)
      const isWinSnipChord =
        e.metaKey && e.shiftKey && !e.altKey && key === 's';

      // DevTools & View Source: F12, Ctrl+Shift+I/J/C/K/S, Ctrl+U (+ macOS Cmd+Option+I/J/C/K/U, Cmd+U)
      const isInspectShortcut =
        isF12 ||
        (e.ctrlKey &&
          e.shiftKey &&
          !e.altKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 's')) ||
        (e.metaKey &&
          e.altKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 'u')) ||
        (e.ctrlKey && !e.shiftKey && !e.altKey && key === 'u') ||
        (e.metaKey && !e.shiftKey && key === 'u');

      // Save / Save As & Print: Ctrl+S, Ctrl+P (+ macOS Cmd+S, Cmd+P)
      const isSaveShortcut = hasModifier && !e.altKey && key === 's';
      const isPrintShortcut = hasModifier && !e.altKey && key === 'p';

      // Copy / Cut / Select All outside editable fields
      const isCopyOrSelectShortcut =
        hasModifier &&
        !e.altKey &&
        !e.shiftKey &&
        (key === 'c' || key === 'x' || key === 'a') &&
        !isEditableActiveOrTarget(e.target);

      if (isPrintScreenKey) {
        e.preventDefault();
        e.stopPropagation();
        showThrottledWarning(BLOCKED_ACTION_MESSAGE);
        reportSecurityAlert({
          eventType: 'print_screen',
          severity: 'high',
          details: 'PrintScreen key pressed',
        });
        return;
      }

      if (isMacScreenshotChord || isWinSnipChord) {
        showThrottledWarning(BLOCKED_ACTION_MESSAGE);
        reportSecurityAlert({
          eventType: 'screenshot_shortcut',
          severity: 'high',
          details: isMacScreenshotChord
            ? `macOS screenshot shortcut (Cmd+Shift+${key})`
            : 'Screen snip shortcut (Win/Cmd+Shift+S)',
        });
        return;
      }

      if (
        !isInspectShortcut &&
        !isSaveShortcut &&
        !isPrintShortcut &&
        !isCopyOrSelectShortcut
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      showThrottledWarning(BLOCKED_ACTION_MESSAGE);

      if (isInspectShortcut) {
        reportSecurityAlert({
          eventType: 'devtools_shortcut',
          severity: 'medium',
          details: `Inspect/DevTools shortcut (${rawKey || key})`,
        });
      } else if (isPrintShortcut) {
        reportSecurityAlert({
          eventType: 'print_attempt',
          severity: 'medium',
          details: 'Print shortcut (Ctrl/Cmd+P) blocked',
        });
      } else if (isSaveShortcut) {
        reportSecurityAlert({
          eventType: 'save_shortcut',
          severity: 'medium',
          details: 'Save shortcut (Ctrl/Cmd+S) blocked',
        });
      } else if (key === 'c' || key === 'x') {
        reportSecurityAlert({
          eventType: 'copy_attempt',
          severity: 'low',
          details: `Keyboard ${key === 'x' ? 'cut' : 'copy'} blocked`,
        });
      }
    };

    const handleBeforePrint = () => {
      reportSecurityAlert({
        eventType: 'print_attempt',
        severity: 'high',
        details: 'Browser print dialog triggered',
      });
    };

    // Silently monitor tab/app switches (NO warning shown to student)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        reportSecurityAlert({
          eventType: 'tab_switch',
          severity: 'low',
          details: 'Switched away from portal tab or minimized app',
        });
      }
    };

    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleCopyOrCut, true);
    document.addEventListener('cut', handleCopyOrCut, true);
    document.addEventListener('dragstart', handleDragStart, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.body.classList.remove('student-copy-shield');
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleCopyOrCut, true);
      document.removeEventListener('cut', handleCopyOrCut, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [enabled]);

  if (!enabled || !warningText) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] max-w-md w-[calc(100%-2rem)] pointer-events-auto"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900/95 text-white border border-slate-700 shadow-xl text-xs sm:text-[13px] font-medium backdrop-blur-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{warningText}</span>
        </div>
        <button
          type="button"
          onClick={() => setWarningText(null)}
          aria-label="Dismiss security notice"
          className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
