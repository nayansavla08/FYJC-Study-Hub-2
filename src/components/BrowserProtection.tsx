import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface BrowserProtectionProps {
  enabled?: boolean;
}

const WARNING_COOLDOWN_MS = 5000;
const WARNING_VISIBLE_MS = 3500;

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

    const showThrottledWarning = (message: string) => {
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
      showThrottledWarning('Right-click inspection is disabled on this portal.');
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableActiveOrTarget(e.target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      showThrottledWarning('Copying portal content is disabled.');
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
      const isF12 = rawKey === 'F12' || e.code === 'F12';
      const hasModifier = e.ctrlKey || e.metaKey;

      // DevTools & View Source: F12, Ctrl+Shift+I/J/C, Ctrl+U (+ macOS Cmd+Option+I/J/C, Cmd+U)
      const isInspectShortcut =
        isF12 ||
        (e.ctrlKey && e.shiftKey && !e.altKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (e.ctrlKey && !e.shiftKey && !e.altKey && key === 'u') ||
        (e.metaKey && !e.shiftKey && key === 'u');

      // Save / Save As & Print: Ctrl+S, Ctrl+P (+ macOS Cmd+S, Cmd+P)
      const isSaveShortcut = hasModifier && !e.altKey && key === 's';
      const isPrintShortcut =
        (hasModifier && !e.altKey && key === 'p') || rawKey === 'PrintScreen';

      // Copy / Cut / Select All outside editable fields
      const isCopyOrSelectShortcut =
        hasModifier &&
        !e.altKey &&
        !e.shiftKey &&
        (key === 'c' || key === 'x' || key === 'a') &&
        !isEditableActiveOrTarget(e.target);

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

      if (isSaveShortcut) {
        showThrottledWarning('Saving portal pages is disabled.');
      } else if (isPrintShortcut) {
        showThrottledWarning('Printing portal pages is disabled.');
      } else if (isCopyOrSelectShortcut) {
        showThrottledWarning('Copying portal content is disabled.');
      } else {
        showThrottledWarning(
          'Developer inspection shortcuts are disabled on this portal.'
        );
      }
    };

    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleCopyOrCut, true);
    document.addEventListener('cut', handleCopyOrCut, true);
    document.addEventListener('dragstart', handleDragStart, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.body.classList.remove('student-copy-shield');
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleCopyOrCut, true);
      document.removeEventListener('cut', handleCopyOrCut, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      window.removeEventListener('keydown', handleKeyDown, true);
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
