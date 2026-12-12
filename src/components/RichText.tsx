import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  createElement,
  Fragment,
  type ReactNode,
  type ClipboardEvent,
} from 'react';
import {
  Bold,
  Italic,
  Underline,
  AArrowUp,
  AArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Palette,
  RemoveFormatting,
} from 'lucide-react';

const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  'span',
  'p',
  'div',
  'br',
  'ul',
  'ol',
  'li',
]);
const FONT_SIZES_PX = [11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32] as const;

const PRESET_TEXT_COLORS = [
  { label: 'White', value: '#FFFFFF' },
  { label: 'Gold Yellow', value: '#FDE047' },
  { label: 'Cyan', value: '#67E8F9' },
  { label: 'Mint Green', value: '#86EFAC' },
  { label: 'Coral Red', value: '#FCA5A5' },
  { label: 'Lavender', value: '#C4B5FD' },
  { label: 'Orange', value: '#FB923C' },
  { label: 'Dark Navy', value: '#0F172A' },
] as const;

function sanitizeFontSize(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  const pxMatch = trimmed.match(/^(\d+(?:\.\d+)?)px$/);
  if (pxMatch) {
    const num = Math.round(Number(pxMatch[1]));
    if (Number.isFinite(num) && num >= 10 && num <= 36) {
      return `${num}px`;
    }
  }
  const keywordMap: Record<string, string> = {
    'x-small': '11px',
    small: '12px',
    medium: '14px',
    large: '16px',
    'x-large': '18px',
    'xx-large': '20px',
    '-webkit-xxx-large': '22px',
  };
  return keywordMap[trimmed] || null;
}

function sanitizeTextColor(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    return trimmed;
  }
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = Math.min(255, Number(rgbMatch[1]));
    const g = Math.min(255, Number(rgbMatch[2]));
    const b = Math.min(255, Number(rgbMatch[3]));
    return `rgb(${r}, ${g}, ${b})`;
  }
  return null;
}

function sanitizeTextAlign(
  raw: string | null | undefined
): 'left' | 'center' | 'right' | 'justify' | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'left' ||
    normalized === 'center' ||
    normalized === 'right' ||
    normalized === 'justify'
  ) {
    return normalized;
  }
  return null;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeAllowedNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtmlText(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object') {
    return '';
  }

  if (tag === 'br') {
    return '<br>';
  }

  let childrenHtml = '';
  el.childNodes.forEach((child) => {
    childrenHtml += serializeAllowedNode(child);
  });

  if (tag === 'font') {
    const fontStyles: string[] = [];
    const sizeAttr = el.getAttribute('size');
    const sizeIdx = sizeAttr ? Number(sizeAttr) : NaN;
    const legacySizes: Record<number, string> = {
      1: '11px',
      2: '12px',
      3: '13px',
      4: '15px',
      5: '17px',
      6: '20px',
      7: '22px',
    };
    const px = Number.isFinite(sizeIdx) && legacySizes[sizeIdx] ? legacySizes[sizeIdx] : null;
    if (px) fontStyles.push(`font-size:${px}`);
    const safeColor = sanitizeTextColor(el.getAttribute('color') || el.style?.color || '');
    if (safeColor) fontStyles.push(`color:${safeColor}`);
    return fontStyles.length > 0
      ? `<span style="${fontStyles.join(';')}">${childrenHtml}</span>`
      : childrenHtml;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'span' || tag === 'p' || tag === 'div' || tag === 'li') {
    const styleParts: string[] = [];
    const safeFontSize = el.style?.fontSize ? sanitizeFontSize(el.style.fontSize) : null;
    if (safeFontSize) styleParts.push(`font-size:${safeFontSize}`);
    const safeColor = el.style?.color ? sanitizeTextColor(el.style.color) : null;
    if (safeColor) styleParts.push(`color:${safeColor}`);
    const safeAlign = sanitizeTextAlign(
      el.style?.textAlign || el.getAttribute('align')
    );
    if (safeAlign && tag !== 'span') {
      styleParts.push(`text-align:${safeAlign}`);
    }
    if (el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600) {
      styleParts.push('font-weight:700');
    }
    if (el.style?.fontStyle === 'italic') {
      styleParts.push('font-style:italic');
    }
    if (el.style?.textDecoration?.includes('underline') || el.style?.textDecorationLine?.includes('underline')) {
      styleParts.push('text-decoration:underline');
    }
    if (tag === 'span' && styleParts.length === 0) {
      return childrenHtml;
    }
    const styleAttr = styleParts.length > 0 ? ` style="${styleParts.join(';')}"` : '';
    return `<${tag}${styleAttr}>${childrenHtml}</${tag}>`;
  }

  if (tag === 'ul' || tag === 'ol') {
    const safeAlign = sanitizeTextAlign(el.style?.textAlign || el.getAttribute('align'));
    const styleAttr = safeAlign ? ` style="text-align:${safeAlign}"` : '';
    return `<${tag}${styleAttr}>${childrenHtml}</${tag}>`;
  }

  const normalizedTag = tag === 'strong' ? 'b' : tag === 'em' ? 'i' : tag;
  return `<${normalizedTag}>${childrenHtml}</${normalizedTag}>`;
}

export function sanitizeRichTextHtml(raw: string): string {
  if (!raw || typeof window === 'undefined') return raw || '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');
    let out = '';
    doc.body.childNodes.forEach((child) => {
      out += serializeAllowedNode(child);
    });
    const plainCheck = (doc.body.textContent || '').replace(/\u00a0/g, ' ').trim();
    if (!plainCheck) return '';
    return out;
  } catch {
    return escapeHtmlText(trimmed);
  }
}

export function stripRichText(raw?: string | null): string {
  if (!raw) return '';
  if (!/[<>]/.test(raw)) return raw;
  if (typeof window === 'undefined') {
    return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');
    return (doc.body.textContent || '').replace(/\u00a0/g, ' ').trim();
  } catch {
    return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function hasRichHtmlTags(value: string): boolean {
  return /<(b|strong|i|em|u|span|p|div|br|font|ul|ol|li)(\s|>|\/)/i.test(value);
}

function renderSafeNodeToReact(node: Node, key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object') {
    return null;
  }
  if (tag === 'br') {
    return <br key={key} />;
  }

  const children: ReactNode[] = [];
  el.childNodes.forEach((child, idx) => {
    const rendered = renderSafeNodeToReact(child, `${key}-${idx}`);
    if (rendered !== null && rendered !== '') {
      children.push(rendered);
    }
  });

  if (!ALLOWED_TAGS.has(tag)) {
    return <Fragment key={key}>{children}</Fragment>;
  }

  const inlineStyle: Record<string, string> = {};
  const safeFontSize = el.style?.fontSize ? sanitizeFontSize(el.style.fontSize) : null;
  if (safeFontSize) inlineStyle.fontSize = safeFontSize;
  const safeColor = el.style?.color ? sanitizeTextColor(el.style.color) : null;
  if (safeColor) inlineStyle.color = safeColor;
  const safeAlign = sanitizeTextAlign(el.style?.textAlign || el.getAttribute('align'));
  if (safeAlign) inlineStyle.textAlign = safeAlign;
  if (el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600) {
    inlineStyle.fontWeight = '700';
  }
  if (el.style?.fontStyle === 'italic') {
    inlineStyle.fontStyle = 'italic';
  }
  if (
    el.style?.textDecoration?.includes('underline') ||
    el.style?.textDecorationLine?.includes('underline')
  ) {
    inlineStyle.textDecoration = 'underline';
  }

  if (tag === 'b' || tag === 'strong') {
    return createElement('strong', { key, className: 'font-bold', style: inlineStyle }, ...children);
  }
  if (tag === 'i' || tag === 'em') {
    return createElement('em', { key, className: 'italic', style: inlineStyle }, ...children);
  }
  if (tag === 'u') {
    return createElement('u', { key, className: 'underline', style: inlineStyle }, ...children);
  }
  if (tag === 'ul') {
    return createElement('ul', { key, className: 'list-disc list-inside space-y-1 my-1', style: inlineStyle }, ...children);
  }
  if (tag === 'ol') {
    return createElement('ol', { key, className: 'list-decimal list-inside space-y-1 my-1', style: inlineStyle }, ...children);
  }
  if (tag === 'li') {
    return createElement('li', { key, style: Object.keys(inlineStyle).length > 0 ? inlineStyle : undefined }, ...children);
  }
  if (tag === 'p' || tag === 'div') {
    return createElement(
      'div',
      { key, style: Object.keys(inlineStyle).length > 0 ? inlineStyle : undefined },
      children.length > 0 ? children : <br />
    );
  }
  return createElement(
    'span',
    { key, style: Object.keys(inlineStyle).length > 0 ? inlineStyle : undefined },
    ...children
  );
}

export const RichTextDisplay = memo(function RichTextDisplay({
  value,
  className = '',
  inline = false,
}: {
  value: string;
  className?: string;
  inline?: boolean;
}) {
  const parsedNodes = useMemo(() => {
    if (!value) return null;
    if (!hasRichHtmlTags(value) || typeof window === 'undefined') {
      return null;
    }
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(value, 'text/html');
      const result: ReactNode[] = [];
      doc.body.childNodes.forEach((child, idx) => {
        const rendered = renderSafeNodeToReact(child, `rt-${idx}`);
        if (rendered !== null && rendered !== '') {
          result.push(rendered);
        }
      });
      return result;
    } catch {
      return null;
    }
  }, [value]);

  if (!value) return null;

  if (!parsedNodes) {
    return <span className={`whitespace-pre-line ${className}`}>{value}</span>;
  }

  if (inline) {
    return <span className={`inline-block break-words leading-relaxed ${className}`}>{parsedNodes}</span>;
  }

  return <div className={`break-words leading-relaxed ${className}`}>{parsedNodes}</div>;
});

interface RichTextEditorProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minRows?: number;
  disabled?: boolean;
  className?: string;
}

export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder = 'Write here...',
  minRows = 3,
  disabled = false,
  className = '',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>('');
  const savedRangeRef = useRef<Range | null>(null);
  const [sizeIndex, setSizeIndex] = useState<number>(2); // default 13px
  const [selectedColor, setSelectedColor] = useState<string>('#FFFFFF');
  const [colorPaletteOpen, setColorPaletteOpen] = useState<boolean>(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      if (!value) {
        el.replaceChildren();
      } else if (hasRichHtmlTags(value)) {
        const safeHtml = sanitizeRichTextHtml(value);
        const parser = new DOMParser();
        const doc = parser.parseFromString(safeHtml, 'text/html');
        el.replaceChildren(...Array.from(doc.body.childNodes));
      } else {
        el.textContent = value;
      }
      lastEmittedRef.current = value;
    }
  }, [value]);

  const saveSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelectionOrCaret = (): Range | null => {
    const el = editorRef.current;
    if (!el) return null;
    const sel = window.getSelection();
    if (!sel) return null;
    if (sel.rangeCount > 0) {
      const activeRange = sel.getRangeAt(0);
      if (el.contains(activeRange.commonAncestorContainer)) {
        return activeRange;
      }
    }
    if (
      savedRangeRef.current &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
      return savedRangeRef.current;
    }
    const fallbackRange = document.createRange();
    fallbackRange.selectNodeContents(el);
    fallbackRange.collapse(false);
    sel.removeAllRanges();
    sel.addRange(fallbackRange);
    return fallbackRange;
  };

  const emitNormalized = () => {
    const el = editorRef.current;
    if (!el) return;
    let out = '';
    el.childNodes.forEach((child) => {
      out += serializeAllowedNode(child);
    });
    const plain = (el.textContent || '').replace(/\u00a0/g, ' ').trim();
    const finalValue = plain ? out : '';
    lastEmittedRef.current = finalValue;
    onChange(finalValue);
  };

  const applyCommand = (
    command:
      | 'bold'
      | 'italic'
      | 'underline'
      | 'insertUnorderedList'
      | 'insertOrderedList'
      | 'justifyLeft'
      | 'justifyCenter'
      | 'justifyRight'
      | 'justifyFull'
      | 'removeFormat'
  ) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    restoreSelectionOrCaret();
    try {
      document.execCommand(command, false);
    } catch {
      // ignore unsupported command errors
    }
    saveSelection();
    emitNormalized();
  };

  const applyTextColor = (rawColor: string) => {
    if (disabled) return;
    const safeColor = sanitizeTextColor(rawColor);
    if (!safeColor) return;
    setSelectedColor(safeColor);
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    const range = restoreSelectionOrCaret();
    if (!sel || !range || !el.contains(range.commonAncestorContainer)) return;

    if (range.collapsed) {
      const span = document.createElement('span');
      span.style.color = safeColor;
      span.appendChild(document.createTextNode('\u200b'));
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.setStart(span.firstChild!, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
    } else {
      try {
        document.execCommand('styleWithCSS', false, 'true');
        document.execCommand('foreColor', false, safeColor);
      } catch {
        const fragment = range.extractContents();
        const span = document.createElement('span');
        span.style.color = safeColor;
        span.appendChild(fragment);
        range.insertNode(span);
      }
      saveSelection();
    }
    emitNormalized();
  };

  const applyFontSizePx = (nextIdx: number) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    const clampedIdx = Math.max(0, Math.min(FONT_SIZES_PX.length - 1, nextIdx));
    setSizeIndex(clampedIdx);
    const targetPx = `${FONT_SIZES_PX[clampedIdx]}px`;

    el.focus();
    const sel = window.getSelection();
    const range = restoreSelectionOrCaret();
    if (!sel || !range || !el.contains(range.commonAncestorContainer)) return;

    if (range.collapsed) {
      const span = document.createElement('span');
      span.style.fontSize = targetPx;
      span.appendChild(document.createTextNode('\u200b'));
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.setStart(span.firstChild!, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
    } else {
      const fragment = range.extractContents();
      const span = document.createElement('span');
      span.style.fontSize = targetPx;
      span.appendChild(fragment);
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
    }
    emitNormalized();
  };

  const applyFontSizeDelta = (delta: 1 | -1) => {
    applyFontSizePx(sizeIndex + delta);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (disabled) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    emitNormalized();
  };

  const isEmpty = !stripRichText(value);
  const minHeightPx = Math.max(62, minRows * 24 + 16);

  return (
    <div
      className={`rounded-lg border border-[#E2E8F0] dark:border-[#2A356B] bg-white dark:bg-[#10173D] overflow-hidden focus-within:ring-2 focus-within:ring-[#7C3AED]/40 ${
        disabled ? 'opacity-60 pointer-events-none' : ''
      } ${className}`}
    >
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-[#F5F7FA] dark:bg-[#161F4D] border-b border-[#E2E8F0] dark:border-[#2A356B]">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('bold')}
          title="Bold (Ctrl+B)"
          aria-label="Bold"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('italic')}
          title="Italic (Ctrl+I)"
          aria-label="Italic"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('underline')}
          title="Underline (Ctrl+U)"
          aria-label="Underline"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2A356B] mx-0.5" aria-hidden="true" />
        <select
          aria-label="Font Size"
          title="Font Size"
          value={FONT_SIZES_PX[sizeIndex]}
          onChange={(e) => {
            const px = Number(e.target.value);
            const foundIdx = FONT_SIZES_PX.indexOf(px as (typeof FONT_SIZES_PX)[number]);
            if (foundIdx >= 0) applyFontSizePx(foundIdx);
          }}
          className="h-7 px-1.5 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[11px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
        >
          {FONT_SIZES_PX.map((px) => (
            <option key={px} value={px}>
              {px}px
            </option>
          ))}
        </select>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFontSizeDelta(-1)}
          title="Decrease Font Size"
          aria-label="Decrease Font Size"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFontSizeDelta(1)}
          title="Increase Font Size"
          aria-label="Increase Font Size"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AArrowUp className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2A356B] mx-0.5" aria-hidden="true" />
        {/* Text Color Picker + Quick Swatches */}
        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setColorPaletteOpen((v) => !v)}
            title="Text Color"
            aria-label="Text Color"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span
              className="w-3 h-3 rounded-full border border-slate-400/60"
              style={{ backgroundColor: selectedColor }}
            />
          </button>
          <label
            title="Custom Text Color"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] cursor-pointer overflow-hidden"
          >
            <input
              type="color"
              aria-label="Custom Text Color"
              value={selectedColor.startsWith('#') ? selectedColor : '#FFFFFF'}
              onChange={(e) => applyTextColor(e.target.value)}
              className="w-8 h-8 p-0 border-0 bg-transparent cursor-pointer"
            />
          </label>
          {colorPaletteOpen && (
            <div className="absolute left-0 top-8 z-20 flex items-center gap-1 p-1.5 rounded-lg bg-slate-900 border border-slate-700 shadow-lg">
              {PRESET_TEXT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  aria-label={`Color ${c.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyTextColor(c.value);
                    setColorPaletteOpen(false);
                  }}
                  className="w-5 h-5 rounded-full border border-white/40 hover:scale-110 transition-transform cursor-pointer"
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          )}
        </div>
        <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2A356B] mx-0.5" aria-hidden="true" />
        {/* Alignment Controls */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('justifyLeft')}
          title="Align Left"
          aria-label="Align Left"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('justifyCenter')}
          title="Align Center"
          aria-label="Align Center"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('justifyRight')}
          title="Align Right"
          aria-label="Align Right"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('justifyFull')}
          title="Justify"
          aria-label="Justify"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2A356B] mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('insertUnorderedList')}
          title="Bulleted List"
          aria-label="Bulleted List"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('insertOrderedList')}
          title="Numbered List"
          aria-label="Numbered List"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand('removeFormat')}
          title="Clear Formatting"
          aria-label="Clear Formatting"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#64748B] dark:text-slate-300 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Editable Body */}
      <div className="relative">
        {isEmpty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-2 text-[12.5px] text-[#64748B]/75 dark:text-slate-400 select-none line-clamp-2"
          >
            {placeholder}
          </div>
        )}
        <div
          id={id}
          ref={editorRef}
          contentEditable={!disabled}
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder}
          suppressContentEditableWarning
          onInput={() => {
            saveSelection();
            emitNormalized();
          }}
          onMouseUp={saveSelection}
          onKeyUp={saveSelection}
          onPaste={handlePaste}
          style={{ minHeight: `${minHeightPx}px` }}
          className="w-full px-3 py-2 text-[13px] text-[#0F172A] dark:text-white focus:outline-none break-words leading-relaxed"
        />
      </div>
    </div>
  );
}
