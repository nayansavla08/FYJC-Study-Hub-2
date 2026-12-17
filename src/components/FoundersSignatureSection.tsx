import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Fingerprint,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  FOUNDER_COLOR_PRESETS,
  FOUNDER_FONT_SIZE_OPTIONS,
  FOUNDER_FONT_STYLE_OPTIONS,
  createFounderBlockId,
  fetchFoundersSignature,
  getDefaultFoundersSignatureConfig,
  readLocalFoundersSignature,
  sanitizeHexColor,
  saveFoundersSignature,
  subscribeFoundersSignature,
  type FounderBlockStyle,
  type FounderFontSize,
  type FounderFontStyle,
  type FounderSignatureBlock,
  type FounderTextAlign,
  type FoundersSignatureConfig,
} from '../lib/foundersSignature';
import { EditableButtonControl } from './EditableButtonLabel';

interface FoundersSignatureSectionProps {
  isAdmin: boolean;
}

function getFontFamilyClass(fontStyle: FounderFontStyle): string {
  switch (fontStyle) {
    case 'display':
      return 'font-display';
    case 'serif':
      return 'exam-serif-title';
    case 'signature':
      return 'font-signature';
    case 'mono':
      return 'font-mono-tabular';
    case 'sans':
    default:
      return 'font-sans';
  }
}

function getResponsiveBlockSizeClass(
  kind: FounderSignatureBlock['kind'],
  size: FounderFontSize,
  compactScale: boolean
): string {
  if (kind === 'heading' || kind === 'closing') {
    if (compactScale) {
      switch (size) {
        case 'sm':
          return 'text-[clamp(11px,1.2vw,13.5px)] leading-snug tracking-wide';
        case 'lg':
          return 'text-[clamp(13.5px,1.6vw,17.5px)] leading-snug tracking-wide';
        case 'md':
        default:
          return 'text-[clamp(12px,1.4vw,15.5px)] leading-snug tracking-wide';
      }
    }
    switch (size) {
      case 'sm':
        return 'text-[clamp(12px,1.35vw,14.5px)] leading-snug tracking-wide';
      case 'lg':
        return 'text-[clamp(15px,2vw,20px)] leading-snug tracking-wide';
      case 'md':
      default:
        return 'text-[clamp(13.5px,1.7vw,17.5px)] leading-snug tracking-wide';
    }
  }

  if (compactScale) {
    switch (size) {
      case 'sm':
        return 'text-[clamp(11px,1.2vw,13px)] leading-snug sm:leading-relaxed';
      case 'lg':
        return 'text-[clamp(13px,1.55vw,16.5px)] leading-snug sm:leading-relaxed';
      case 'md':
      default:
        return 'text-[clamp(12px,1.35vw,14.5px)] leading-snug sm:leading-relaxed';
    }
  }

  switch (size) {
    case 'sm':
      return 'text-[clamp(12px,1.35vw,14px)] leading-relaxed';
    case 'lg':
      return 'text-[clamp(14px,1.85vw,18.5px)] leading-relaxed';
    case 'md':
    default:
      return 'text-[clamp(13px,1.55vw,15.5px)] leading-relaxed';
  }
}

function getSubtitleSizeClass(size: FounderFontSize, compactScale: boolean): string {
  if (compactScale) {
    switch (size) {
      case 'sm':
        return 'text-[clamp(10.5px,1.1vw,12px)]';
      case 'lg':
        return 'text-[clamp(12px,1.4vw,15px)]';
      case 'md':
      default:
        return 'text-[clamp(11.5px,1.25vw,13.5px)]';
    }
  }
  switch (size) {
    case 'sm':
      return 'text-[clamp(11px,1.2vw,13px)]';
    case 'lg':
      return 'text-[clamp(13px,1.55vw,16px)]';
    case 'md':
    default:
      return 'text-[clamp(12px,1.35vw,14px)]';
  }
}

function getSignatureNameSizeClass(size: FounderFontSize, compactScale: boolean): string {
  if (compactScale) {
    switch (size) {
      case 'sm':
        return 'text-[clamp(22px,3vw,28px)]';
      case 'lg':
        return 'text-[clamp(28px,3.8vw,38px)]';
      case 'md':
      default:
        return 'text-[clamp(24px,3.3vw,32px)]';
    }
  }
  switch (size) {
    case 'sm':
      return 'text-[clamp(24px,3.1vw,30px)]';
    case 'lg':
      return 'text-[clamp(30px,4.2vw,42px)]';
    case 'md':
    default:
      return 'text-[clamp(26px,3.6vw,36px)]';
  }
}

function resolveDashboardColorAppearance(
  rawColor: string,
  role: 'heading' | 'closing' | 'paragraph' | 'subtitle' | 'signature'
): { className: string; customHex?: string } {
  const safe = sanitizeHexColor(rawColor, 'auto');
  const lower = safe.toLowerCase();

  // Dashboard default or legacy pure-white text adapts cleanly to Day & Night modes
  if (safe === 'auto' || lower === '#ffffff' || lower === '#fff') {
    if (role === 'heading' || role === 'closing') {
      return { className: 'text-[#B45309] dark:text-[#FFC107]' };
    }
    if (role === 'subtitle') {
      return { className: 'text-[#475569] dark:text-slate-200' };
    }
    return { className: 'text-[#0F172A] dark:text-white' };
  }

  // Ensure legacy bright yellow remains crisp on light Day Mode surfaces
  if (lower === '#ffc107' || lower === '#ffd700') {
    return { className: 'text-[#B45309] dark:text-[#FFC107]' };
  }

  return { className: '', customHex: safe };
}

function DashboardSignaturePageContent({
  config,
  readOnlyStudent,
}: {
  config: FoundersSignatureConfig;
  readOnlyStudent: boolean;
}) {
  const visibleBlocks = config.blocks.filter((b) => b.text.trim().length > 0);
  const compactScale =
    visibleBlocks.length > 3 ||
    visibleBlocks.reduce((sum, b) => sum + b.text.length, 0) > 420;
  const subtitleTrimmed = config.founderSubtitle.trim();
  const signatureTrimmed = config.signatureName.trim();

  const subtitleAppearance = resolveDashboardColorAppearance(
    config.subtitleStyle.color,
    'subtitle'
  );
  const signatureAppearance = resolveDashboardColorAppearance(
    config.signatureStyle.color,
    'signature'
  );

  return (
    <div
      className={`w-full flex flex-col justify-between ${
        readOnlyStudent ? 'flex-1 min-h-0 overflow-hidden' : ''
      }`}
    >
      {/* Normal Dashboard Inner Content Panel */}
      <div
        className={`flex flex-col justify-center ${
          readOnlyStudent ? 'flex-1 min-h-0 overflow-hidden py-2 sm:py-3' : 'py-2'
        }`}
      >
        <div
          className={`w-full max-w-3xl mx-auto rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex flex-col justify-center ${
            readOnlyStudent
              ? compactScale
                ? 'px-4 py-3 sm:px-7 sm:py-4 max-h-full overflow-hidden'
                : 'px-4 py-4 sm:px-8 sm:py-6 max-h-full overflow-hidden'
              : 'px-5 py-6 sm:px-8 sm:py-7'
          }`}
        >
          {visibleBlocks.length > 0 ? (
            <div
              className={`mx-auto w-full max-w-xl ${
                compactScale ? 'space-y-2 sm:space-y-2.5' : 'space-y-3 sm:space-y-4'
              }`}
            >
              {visibleBlocks.map((block) => {
                const appearance = resolveDashboardColorAppearance(
                  block.color,
                  block.kind
                );
                return (
                  <p
                    key={block.id}
                    className={`${getFontFamilyClass(
                      block.fontStyle
                    )} ${getResponsiveBlockSizeClass(
                      block.kind,
                      block.fontSize,
                      compactScale
                    )} ${block.isBold ? 'font-bold' : 'font-normal'} ${
                      block.align === 'left' ? 'text-left' : 'text-center'
                    } ${appearance.className} whitespace-pre-line break-words`}
                    style={
                      appearance.customHex
                        ? { color: appearance.customHex }
                        : undefined
                    }
                  >
                    {block.text}
                  </p>
                );
              })}
            </div>
          ) : (
            <p className="py-4 text-center text-sm text-[#64748B] dark:text-slate-400">
              No founder message content added yet.
            </p>
          )}
        </div>
      </div>

      {/* Bottom Signature Section (Normal Dashboard Hairline Divider) */}
      <div
        className={`border-t border-[#E2E8F0] dark:border-[#232D61] flex flex-col shrink-0 ${
          compactScale ? 'pt-2 sm:pt-2.5' : 'pt-2.5 sm:pt-3'
        }`}
      >
        {subtitleTrimmed && (
          <p
            className={`${getFontFamilyClass(
              config.subtitleStyle.fontStyle
            )} ${getSubtitleSizeClass(
              config.subtitleStyle.fontSize,
              compactScale
            )} ${config.subtitleStyle.isBold ? 'font-bold' : 'font-medium'} ${
              config.subtitleStyle.align === 'left'
                ? 'text-left'
                : 'text-center'
            } ${subtitleAppearance.className} whitespace-pre-line break-words`}
            style={
              subtitleAppearance.customHex
                ? { color: subtitleAppearance.customHex }
                : undefined
            }
          >
            {subtitleTrimmed}
          </p>
        )}

        {signatureTrimmed && (
          <p
            className={`${getFontFamilyClass(
              config.signatureStyle.fontStyle
            )} ${getSignatureNameSizeClass(
              config.signatureStyle.fontSize,
              compactScale
            )} ${config.signatureStyle.isBold ? 'font-bold' : 'font-normal'} ${
              config.signatureStyle.align === 'left'
                ? 'text-left'
                : 'text-center'
            } ${signatureAppearance.className} mt-0.5 sm:mt-1 leading-tight whitespace-pre-line break-words`}
            style={
              signatureAppearance.customHex
                ? { color: signatureAppearance.customHex }
                : undefined
            }
          >
            {signatureTrimmed}
          </p>
        )}

        {config.showFingerprintIcon && (
          <div className="mt-1 sm:mt-1.5 flex items-center justify-center">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-[#E2E8F0] dark:border-[#253066] bg-[#F5F7FA] dark:bg-[#161F4D]">
              <Fingerprint className="h-4 w-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function BlockStyleToolbar({
  styleValue,
  onChange,
}: {
  styleValue: FounderBlockStyle;
  onChange: (patch: Partial<FounderBlockStyle>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1.5">
      {/* Font Size: Small / Medium / Large */}
      <div
        className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-white dark:bg-[#10173D] p-0.5"
        role="group"
        aria-label="Font Size"
      >
        {FOUNDER_FONT_SIZE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange({ fontSize: opt.value })}
            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              styleValue.fontSize === opt.value
                ? 'bg-[#7C3AED] text-white'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Bold Toggle */}
      <EditableButtonControl
        buttonId="founders_sig__toolbar_bold"
        section="Founder's Signature"
        defaultLabel="Bold"
      >
        {(label) => (
          <button
            type="button"
            onClick={() => onChange({ isBold: !styleValue.isBold })}
            aria-pressed={styleValue.isBold}
            title="Toggle Bold"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
              styleValue.isBold
                ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                : 'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        )}
      </EditableButtonControl>

      {/* Alignment: Left / Center */}
      <div
        className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-white dark:bg-[#10173D] p-0.5"
        role="group"
        aria-label="Text Alignment"
      >
        {(['left', 'center'] as FounderTextAlign[]).map((alignOpt) => (
          <button
            key={alignOpt}
            type="button"
            onClick={() => onChange({ align: alignOpt })}
            aria-label={alignOpt === 'left' ? 'Left Align' : 'Center Align'}
            title={alignOpt === 'left' ? 'Left Align' : 'Center Align'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              styleValue.align === alignOpt
                ? 'bg-[#7C3AED] text-white'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            {alignOpt === 'left' ? (
              <AlignLeft className="w-3.5 h-3.5" />
            ) : (
              <AlignCenter className="w-3.5 h-3.5" />
            )}
            <span className="capitalize">{alignOpt}</span>
          </button>
        ))}
      </div>

      {/* Font Style */}
      <select
        aria-label="Font Style"
        value={styleValue.fontStyle}
        onChange={(e) =>
          onChange({ fontStyle: e.target.value as FounderFontStyle })
        }
        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11.5px] font-semibold text-[#0F172A] dark:text-white cursor-pointer focus:outline-none focus:border-[#7C3AED]"
      >
        {FOUNDER_FONT_STYLE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Dashboard Colour Presets */}
      <div className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-white dark:bg-[#10173D] px-2 py-1">
        {FOUNDER_COLOR_PRESETS.map((preset) => {
          const isSelected =
            styleValue.color.toLowerCase() === preset.value.toLowerCase();
          if (preset.value === 'auto') {
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChange({ color: 'auto' })}
                title={preset.label}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  isSelected
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-[#F5F7FA] dark:bg-[#161F4D] text-[#475569] dark:text-slate-300'
                }`}
              >
                Auto
              </button>
            );
          }
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => onChange({ color: preset.value })}
              title={preset.label}
              aria-label={`Color ${preset.label}`}
              className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                isSelected
                  ? 'scale-110 ring-2 ring-[#7C3AED] border-slate-900 dark:border-white'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
              style={{ backgroundColor: preset.value }}
            />
          );
        })}
        <input
          type="color"
          aria-label="Custom Colour"
          value={
            styleValue.color === 'auto'
              ? '#0F172A'
              : sanitizeHexColor(styleValue.color, '#0F172A')
          }
          onChange={(e) => onChange({ color: e.target.value })}
          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
        />
      </div>
    </div>
  );
}

export default function FoundersSignatureSection({
  isAdmin,
}: FoundersSignatureSectionProps) {
  const [liveConfig, setLiveConfig] = useState<FoundersSignatureConfig>(() =>
    readLocalFoundersSignature()
  );
  const [draftConfig, setDraftConfig] = useState<FoundersSignatureConfig>(() =>
    readLocalFoundersSignature()
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copyBlockedNotice, setCopyBlockedNotice] = useState(false);
  const copyNoticeTimerRef = useRef<number | null>(null);
  const hasUnsavedDraftRef = useRef(false);

  // Sync live data & realtime updates
  useEffect(() => {
    let active = true;
    const load = async () => {
      const res = await fetchFoundersSignature();
      if (!active) return;
      setLiveConfig(res.config);
      if (!isAdmin || !hasUnsavedDraftRef.current) {
        setDraftConfig(res.config);
      }
      setLoading(false);
    };

    void load();

    const unsub = subscribeFoundersSignature((incoming) => {
      if (incoming) {
        setLiveConfig(incoming);
        if (!isAdmin || !hasUnsavedDraftRef.current) {
          setDraftConfig(incoming);
        }
      } else {
        void load();
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [isAdmin]);

  // Strict Anti-Copy / Read-Only Protection ONLY for Students
  useEffect(() => {
    if (isAdmin) {
      setCopyBlockedNotice(false);
      return;
    }

    const triggerNotice = () => {
      setCopyBlockedNotice(true);
      if (copyNoticeTimerRef.current !== null) {
        window.clearTimeout(copyNoticeTimerRef.current);
      }
      copyNoticeTimerRef.current = window.setTimeout(() => {
        copyNoticeTimerRef.current = null;
        setCopyBlockedNotice(false);
      }, 2600);
    };

    const clearSelection = () => {
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // Ignore selection errors
      }
    };

    const blockCopyEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      clearSelection();
      triggerNotice();
    };

    const blockSelectionEvent = (e: Event) => {
      e.preventDefault();
      clearSelection();
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const lowerKey = (e.key || '').toLowerCase();
      const isModifier = e.ctrlKey || e.metaKey;
      const isBlockedShortcut =
        isModifier &&
        (lowerKey === 'c' ||
          lowerKey === 'x' ||
          lowerKey === 'a' ||
          lowerKey === 'v' ||
          lowerKey === 'p' ||
          lowerKey === 's' ||
          lowerKey === 'u');
      const isPrintScreen =
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        e.keyCode === 44;
      const isScreenshotChord =
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (lowerKey === '3' ||
          lowerKey === '4' ||
          lowerKey === '5' ||
          lowerKey === 's');

      if (isBlockedShortcut || isPrintScreen || isScreenshotChord) {
        e.preventDefault();
        e.stopPropagation();
        clearSelection();
        if (isPrintScreen && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        triggerNotice();
      }
    };

    document.body.classList.add('select-none', 'student-pdf-protected');
    clearSelection();

    document.addEventListener('contextmenu', blockCopyEvent, true);
    document.addEventListener('copy', blockCopyEvent, true);
    document.addEventListener('cut', blockCopyEvent, true);
    document.addEventListener('paste', blockCopyEvent, true);
    document.addEventListener('selectstart', blockSelectionEvent, true);
    document.addEventListener('dragstart', blockSelectionEvent, true);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);

    return () => {
      document.body.classList.remove('select-none', 'student-pdf-protected');
      if (copyNoticeTimerRef.current !== null) {
        window.clearTimeout(copyNoticeTimerRef.current);
        copyNoticeTimerRef.current = null;
      }
      document.removeEventListener('contextmenu', blockCopyEvent, true);
      document.removeEventListener('copy', blockCopyEvent, true);
      document.removeEventListener('cut', blockCopyEvent, true);
      document.removeEventListener('paste', blockCopyEvent, true);
      document.removeEventListener('selectstart', blockSelectionEvent, true);
      document.removeEventListener('dragstart', blockSelectionEvent, true);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
    };
  }, [isAdmin]);

  // =========================================================================
  // STUDENT VIEW: NORMAL DASHBOARD LAYOUT, READ-ONLY, NO CLICKS, ANTI-COPY, ONE SCREEN
  // =========================================================================
  if (!isAdmin) {
    return (
      <section
        aria-label="Founder's Signature"
        onContextMenu={(e) => {
          e.preventDefault();
          setCopyBlockedNotice(true);
        }}
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className="flex-1 min-h-0 h-full rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-3.5 sm:p-5 flex flex-col justify-between overflow-hidden select-none [&_*]:select-none student-pdf-protected cursor-default"
      >
        {/* Standard Normal Dashboard Header (No Clickable Actions / Buttons) */}
        <div className="flex items-center justify-between gap-2.5 pb-2 sm:pb-2.5 border-b border-[#E2E8F0] dark:border-[#232D61] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center shrink-0">
              <Fingerprint className="w-4 h-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
            </div>
            <h2 className="text-[16px] sm:text-[17px] font-bold text-[#0F172A] dark:text-white">
              Founder&apos;s Signature
            </h2>
          </div>

          {copyBlockedNotice && (
            <span
              role="status"
              aria-live="polite"
              className="rounded-lg bg-amber-50 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200"
            >
              Copying is not allowed.
            </span>
          )}
        </div>

        {loading && liveConfig.blocks.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[#64748B] dark:text-slate-300">
            Loading Founder&apos;s Signature...
          </div>
        ) : (
          <DashboardSignaturePageContent
            config={liveConfig}
            readOnlyStudent
          />
        )}
      </section>
    );
  }

  // =========================================================================
  // ADMIN VIEW: FULL EDIT / ADD / DELETE / FONT SIZE / BOLD / ALIGN / SAVE
  // =========================================================================
  const updateDraft = (
    updater: (prev: FoundersSignatureConfig) => FoundersSignatureConfig
  ) => {
    hasUnsavedDraftRef.current = true;
    setSaveFeedback(null);
    setDraftConfig((prev) => updater(prev));
  };

  const handleUpdateBlock = (
    blockId: string,
    patch: Partial<FounderSignatureBlock>
  ) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId ? { ...b, ...patch } : b
      ),
    }));
  };

  const handleMoveBlock = (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    updateDraft((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const handleDeleteBlock = (blockId: string) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));
  };

  const handleAddBlock = () => {
    updateDraft((prev) => ({
      ...prev,
      blocks: [
        ...prev.blocks,
        {
          id: createFounderBlockId(),
          kind: 'paragraph',
          text: '',
          color: 'auto',
          fontStyle: 'sans',
          fontSize: 'md',
          isBold: false,
          align: 'center',
        },
      ],
    }));
  };

  const handleApplyGlobalFontSize = (size: FounderFontSize) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => ({ ...b, fontSize: size })),
      subtitleStyle: { ...prev.subtitleStyle, fontSize: size },
      signatureStyle: { ...prev.signatureStyle, fontSize: size },
    }));
  };

  const handleRestoreDefaults = () => {
    hasUnsavedDraftRef.current = true;
    setSaveFeedback(null);
    setDraftConfig(getDefaultFoundersSignatureConfig());
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveFeedback(null);
    const cleanedDraft: FoundersSignatureConfig = {
      ...draftConfig,
      blocks: draftConfig.blocks.filter((b) => b.text.trim().length > 0),
    };
    const res = await saveFoundersSignature(cleanedDraft);
    setSaving(false);
    setLiveConfig(res.config);
    setDraftConfig(res.config);
    hasUnsavedDraftRef.current = false;

    if (res.ok) {
      setSaveFeedback({
        type: 'success',
        text: "Founder's Signature saved to Supabase and updated live for all Students.",
      });
    } else {
      setSaveFeedback({
        type: 'error',
        text:
          res.error ||
          'Saved locally, but server sync failed. Please check connection and retry.',
      });
    }
  };

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto">
      {/* Top Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#232D61] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5 text-[#7C3AED] dark:text-[#C4B5FD]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white leading-tight">
              Founder&apos;s Signature (Admin Manager)
            </h2>
            <p className="text-[12px] text-[#64748B] dark:text-slate-300 mt-0.5">
              Edit, add, delete, style, and save changes live for all students.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#253066] bg-[#F5F7FA] dark:bg-[#161F4D] px-2 py-1">
            <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-300 mr-1">
              All Sizes:
            </span>
            {FOUNDER_FONT_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleApplyGlobalFontSize(opt.value)}
                className="px-2 py-0.5 rounded text-[11px] font-bold text-[#0F172A] dark:text-white hover:bg-white dark:hover:bg-[#10173D] cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>

          <EditableButtonControl
            buttonId="founders_sig__restore_default"
            section="Founder's Signature"
            defaultLabel="Restore Default TXT"
          >
            {(label) => (
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-bold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId="founders_sig__save_changes"
            section="Founder's Signature"
            defaultLabel="Save Changes"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-extrabold text-white cursor-pointer hover:brightness-105 shadow-sm disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>

      {saveFeedback && (
        <div
          role="status"
          className={`rounded-xl px-3.5 py-2 text-[12.5px] font-semibold border flex items-center gap-2 shrink-0 ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {saveFeedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
          <span>{saveFeedback.text}</span>
        </div>
      )}

      {/* Split Editor (Left) + Live Student Dashboard Preview (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
              Message Paragraphs &amp; Lines ({draftConfig.blocks.length})
            </h3>
            <EditableButtonControl
              buttonId="founders_sig__add_paragraph"
              section="Founder's Signature"
              defaultLabel="Add Paragraph / Line"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={handleAddBlock}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[12px] font-bold text-[#2563EB] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          </div>

          {draftConfig.blocks.length === 0 ? (
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-6 text-center space-y-2">
              <p className="text-[13px] font-semibold text-[#64748B] dark:text-slate-300">
                All paragraphs deleted. Click &quot;Add Paragraph / Line&quot; or &quot;Restore Default TXT&quot;.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {draftConfig.blocks.map((block, idx) => (
                <div
                  key={block.id}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-extrabold text-[#0F172A] dark:text-white">
                        {block.kind === 'heading'
                          ? 'Heading Line'
                          : block.kind === 'closing'
                          ? 'Closing Highlight Line'
                          : `Paragraph / Line ${idx + 1}`}
                      </span>
                      <select
                        aria-label="Block Type"
                        value={block.kind}
                        onChange={(e) =>
                          handleUpdateBlock(block.id, {
                            kind: e.target.value as FounderSignatureBlock['kind'],
                          })
                        }
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#475569] dark:text-slate-300 cursor-pointer"
                      >
                        <option value="heading">Heading Style Scale</option>
                        <option value="paragraph">Paragraph Style Scale</option>
                        <option value="closing">Closing Highlight Scale</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveBlock(idx, -1)}
                        aria-label="Move Up"
                        className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300 hover:text-[#7C3AED] cursor-pointer disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftConfig.blocks.length - 1}
                        onClick={() => handleMoveBlock(idx, 1)}
                        aria-label="Move Down"
                        className="p-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#475569] dark:text-slate-300 hover:text-[#7C3AED] cursor-pointer disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <EditableButtonControl
                        buttonId="founders_sig__delete_paragraph"
                        section="Founder's Signature"
                        defaultLabel="Delete"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() => handleDeleteBlock(block.id)}
                            aria-label="Delete Paragraph"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-bold text-[#EF4444] hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        )}
                      </EditableButtonControl>
                    </div>
                  </div>

                  <textarea
                    rows={Math.min(5, Math.max(2, block.text.split('\n').length + 1))}
                    value={block.text}
                    onChange={(e) =>
                      handleUpdateBlock(block.id, { text: e.target.value })
                    }
                    placeholder="Enter text (supports multi-line line breaks)..."
                    className="w-full rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:border-[#7C3AED] resize-y"
                  />

                  <BlockStyleToolbar
                    styleValue={block}
                    onChange={(patch) => handleUpdateBlock(block.id, patch)}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Signature Footer Controls */}
          <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
                Bottom Signature Section
              </h3>
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.showFingerprintIcon}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      showFingerprintIcon: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-[#7C3AED] focus:ring-[#7C3AED]"
                />
                <span>Show Fingerprint Icon Below Signature</span>
              </label>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#253066]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Founder Subtitle Line
                </label>
                {draftConfig.founderSubtitle && (
                  <EditableButtonControl
                    buttonId="founders_sig__clear_subtitle"
                    section="Founder's Signature"
                    defaultLabel="Clear"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({ ...prev, founderSubtitle: '' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[10.5px] font-bold text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                )}
              </div>
              <input
                type="text"
                value={draftConfig.founderSubtitle}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    founderSubtitle: e.target.value,
                  }))
                }
                placeholder="Leave blank to hide subtitle..."
                className="w-full rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-1.5 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:border-[#7C3AED]"
              />
              <BlockStyleToolbar
                styleValue={draftConfig.subtitleStyle}
                onChange={(patch) =>
                  updateDraft((prev) => ({
                    ...prev,
                    subtitleStyle: { ...prev.subtitleStyle, ...patch },
                  }))
                }
              />
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#253066]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Signature Name
                </label>
                {draftConfig.signatureName && (
                  <EditableButtonControl
                    buttonId="founders_sig__clear_signature"
                    section="Founder's Signature"
                    defaultLabel="Clear"
                  >
                    {(label) => (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({ ...prev, signatureName: '' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[10.5px] font-bold text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    )}
                  </EditableButtonControl>
                )}
              </div>
              <input
                type="text"
                value={draftConfig.signatureName}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    signatureName: e.target.value,
                  }))
                }
                placeholder="Leave blank to hide signature name..."
                className="w-full rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-1.5 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:border-[#7C3AED]"
              />
              <BlockStyleToolbar
                styleValue={draftConfig.signatureStyle}
                onChange={(patch) =>
                  updateDraft((prev) => ({
                    ...prev,
                    signatureStyle: { ...prev.signatureStyle, ...patch },
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* Right: Normal Dashboard Student View Preview */}
        <div className="xl:col-span-5 space-y-2 xl:sticky xl:top-0">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
              Live Student View Preview
            </h3>
            <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
              Normal Dashboard Layout (Read-only)
            </span>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 space-y-2">
            <div className="flex items-center gap-2 pb-2 border-b border-[#E2E8F0] dark:border-[#232D61]">
              <Fingerprint className="w-4 h-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
              <span className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                Founder&apos;s Signature
              </span>
            </div>
            <DashboardSignaturePageContent
              config={draftConfig}
              readOnlyStudent={false}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
