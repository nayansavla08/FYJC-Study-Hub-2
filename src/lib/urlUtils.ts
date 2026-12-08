const LINK_MARKER_RE = /\s*<!--FYJC_LINK:([^>]*)-->\s*/g;

export function sanitizeExternalUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function validateExternalUrlInput(raw?: string | null): {
  valid: boolean;
  url: string;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }
  const safe = sanitizeExternalUrl(trimmed);
  if (!safe) {
    return {
      valid: false,
      url: '',
      error: 'Please enter a valid link starting with http:// or https://',
    };
  }
  return { valid: true, url: safe };
}

export function parseContentWithLink(raw?: string | null): {
  content: string;
  linkUrl: string;
} {
  const text = typeof raw === 'string' ? raw : '';
  if (!text) return { content: '', linkUrl: '' };

  let extractedLink = '';
  const cleaned = text
    .replace(LINK_MARKER_RE, (_full, encoded: string) => {
      if (!extractedLink && encoded) {
        try {
          const decoded = decodeURIComponent(encoded.trim());
          const safe = sanitizeExternalUrl(decoded);
          if (safe) extractedLink = safe;
        } catch {
          const safe = sanitizeExternalUrl(encoded.trim());
          if (safe) extractedLink = safe;
        }
      }
      return '\n';
    })
    .trim();

  return {
    content: cleaned,
    linkUrl: extractedLink,
  };
}

export function buildContentWithLink(
  content?: string | null,
  linkUrl?: string | null
): string {
  const stripped = (content || '').replace(LINK_MARKER_RE, '').trim();
  const safeUrl = sanitizeExternalUrl(linkUrl);
  if (!safeUrl) return stripped;
  const marker = `<!--FYJC_LINK:${encodeURIComponent(safeUrl)}-->`;
  return stripped ? `${stripped}\n${marker}` : marker;
}
