const STYLE_ATTR = "data-aixray-highlight-style";
const MARK_CLASS = "aixray-citation-mark";
const PULSE_CLASS = "aixray-citation-pulse";

const HIGHLIGHT_CSS = `
  .${MARK_CLASS} {
    background: rgba(250, 204, 21, 0.58) !important;
    color: #0f172a !important;
    border-radius: 4px !important;
    padding: 1px 3px !important;
    box-shadow: 0 0 0 2px #14b8a6 !important;
    transition: background 300ms ease, box-shadow 300ms ease !important;
  }

  .${PULSE_CLASS} {
    animation: aixray-citation-pulse 1.15s ease-out 4 !important;
  }

  @keyframes aixray-citation-pulse {
    0% {
      box-shadow: 0 0 0 2px #14b8a6, 0 0 0 0 rgba(20, 184, 166, 0.65);
    }
    70% {
      box-shadow: 0 0 0 2px #14b8a6, 0 0 0 11px rgba(20, 184, 166, 0);
    }
    100% {
      box-shadow: 0 0 0 2px #14b8a6, 0 0 0 0 rgba(20, 184, 166, 0);
    }
  }
`;

let pulseTimer: number | null = null;
let cleanupTimer: number | null = null;

function ensureStyle(): void {
  if (document.querySelector(`style[${STYLE_ATTR}="true"]`)) return;
  const style = document.createElement("style");
  style.setAttribute(STYLE_ATTR, "true");
  style.textContent = HIGHLIGHT_CSS;
  (document.head ?? document.documentElement).appendChild(style);
}

export function clearCitationHighlight(): void {
  if (pulseTimer) {
    window.clearTimeout(pulseTimer);
    pulseTimer = null;
  }
  if (cleanupTimer) {
    window.clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }

  const marks = Array.from(document.querySelectorAll(`mark.${MARK_CLASS}`));
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  }
}

interface TextCharRef {
  node: Text;
  offset: number;
}

interface TextMap {
  normalized: string;
  refs: TextCharRef[];
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      "script, style, noscript, textarea, input, select, [data-aixray-host], [hidden]",
    )
  ) {
    return true;
  }
  return false;
}

function buildNormalizedTextMap(): TextMap {
  const body = document.body;
  if (!body) return { normalized: "", refs: [] };

  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const chars: string[] = [];
  const refs: TextCharRef[] = [];
  let lastWasSpace = true;

  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    if (!shouldSkipElement(textNode.parentElement)) {
      const value = textNode.nodeValue ?? "";
      for (let i = 0; i < value.length; i++) {
        const rawChar = value[i];
        if (/\s/.test(rawChar)) {
          if (!lastWasSpace) {
            chars.push(" ");
            refs.push({ node: textNode, offset: i });
            lastWasSpace = true;
          }
        } else {
          chars.push(rawChar.toLowerCase());
          refs.push({ node: textNode, offset: i });
          lastWasSpace = false;
        }
      }
      if (!lastWasSpace) {
        const parent = textNode.parentElement;
        if (
          parent &&
          /^(P|DIV|LI|TD|TH|H[1-6]|BR|SECTION|ARTICLE|BLOCKQUOTE)$/.test(
            parent.tagName,
          )
        ) {
          chars.push(" ");
          refs.push({ node: textNode, offset: value.length });
          lastWasSpace = true;
        }
      }
    }
    current = walker.nextNode();
  }

  return { normalized: chars.join(""), refs };
}

function normalizeQuery(input: string): string {
  return input
    .trim()
    .replace(/^[«"'“„.…]+/, "")
    .replace(/[»"'”".…]+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function findQuoteRange(
  normalizedText: string,
  quote: string,
): { start: number; end: number } | null {
  const exact = quote.replace(/\s+/g, " ").toLowerCase().trim();
  if (exact.length >= 3) {
    const idx = normalizedText.indexOf(exact);
    if (idx !== -1) {
      return { start: idx, end: idx + exact.length };
    }
  }

  const cleaned = normalizeQuery(quote);
  if (cleaned.length >= 3) {
    const idx = normalizedText.indexOf(cleaned);
    if (idx !== -1) {
      return { start: idx, end: idx + cleaned.length };
    }
  }

  const words = cleaned.split(" ").filter((w) => w.length >= 2);
  if (words.length >= 5) {
    const prefix = words.slice(0, 6).join(" ");
    const idx = normalizedText.indexOf(prefix);
    if (idx !== -1) {
      return { start: idx, end: idx + prefix.length };
    }
  }

  return null;
}

export function highlightQuoteOnPage(quote: string): {
  ok: boolean;
  matchedText?: string;
} {
  ensureStyle();
  clearCitationHighlight();

  const rawQuote = quote.trim();
  if (rawQuote.length < 3) return { ok: false };

  const map = buildNormalizedTextMap();
  const found = findQuoteRange(map.normalized, rawQuote);
  if (!found || found.end <= found.start) {
    return { ok: false };
  }

  const startRef = map.refs[found.start];
  const endRef = map.refs[found.end - 1];
  if (!startRef || !endRef) return { ok: false };

  // Collect per-node slices from start to end
  const segments = new Map<Text, { start: number; end: number }>();
  for (let i = found.start; i < found.end; i++) {
    const ref = map.refs[i];
    if (!ref) continue;
    const prev = segments.get(ref.node);
    const charEnd = Math.min((ref.node.nodeValue ?? "").length, ref.offset + 1);
    if (!prev) {
      segments.set(ref.node, { start: ref.offset, end: charEnd });
    } else {
      prev.start = Math.min(prev.start, ref.offset);
      prev.end = Math.max(prev.end, charEnd);
    }
  }

  const createdMarks: HTMLElement[] = [];
  const entries = Array.from(segments.entries());

  // Wrap in reverse order to avoid shifting offsets within same parent
  for (let i = entries.length - 1; i >= 0; i--) {
    const [node, seg] = entries[i];
    const value = node.nodeValue ?? "";
    if (seg.end <= seg.start || seg.start >= value.length) continue;

    const range = document.createRange();
    range.setStart(node, seg.start);
    range.setEnd(node, Math.min(value.length, seg.end));

    const mark = document.createElement("mark");
    mark.className = `${MARK_CLASS} ${PULSE_CLASS}`;
    try {
      range.surroundContents(mark);
      createdMarks.unshift(mark);
    } catch {
      // Skip partial node failure safely
    }
  }

  if (createdMarks.length === 0) {
    return { ok: false };
  }

  createdMarks[0].scrollIntoView({ behavior: "smooth", block: "center" });

  pulseTimer = window.setTimeout(() => {
    for (const mark of createdMarks) {
      mark.classList.remove(PULSE_CLASS);
    }
    pulseTimer = null;
  }, 5200);

  cleanupTimer = window.setTimeout(() => {
    clearCitationHighlight();
  }, 11000);

  return {
    ok: true,
    matchedText: createdMarks.map((m) => m.textContent ?? "").join(" ").trim(),
  };
}
