import type { ReactNode } from "react";

/**
 * Pure React safe Markdown subset renderer (zero dangerouslySetInnerHTML).
 * - Blocks raw HTML tags completely (rendered as escaped plain text).
 * - Enforces strict URL allowlist (http:, https:, mailto:) blocking javascript:/data:/vbscript:.
 */
export function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  let seq = 0;
  let plainStart = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      out.push(text.slice(plainStart, end));
    }
  };

  while (i < text.length) {
    // Inline code: `...`
    if (text[i] === "`") {
      const close = text.indexOf("`", i + 1);
      if (close !== -1) {
        flushPlain(i);
        out.push(
          <code key={`${keyPrefix}-${seq++}`} className="md-code">
            {text.slice(i + 1, close)}
          </code>,
        );
        i = close + 1;
        plainStart = i;
        continue;
      }
    }

    // Bold: **...**
    if (text[i] === "*" && text[i + 1] === "*") {
      const close = text.indexOf("**", i + 2);
      if (close !== -1) {
        flushPlain(i);
        out.push(
          <strong key={`${keyPrefix}-${seq++}`}>{text.slice(i + 2, close)}</strong>,
        );
        i = close + 2;
        plainStart = i;
        continue;
      }
    }

    // Link: [label](url) with balanced parenthesis matching (so javascript:alert(1) consumes cleanly).
    if (text[i] === "[") {
      const labelClose = text.indexOf("]", i + 1);
      if (labelClose !== -1 && text[labelClose + 1] === "(") {
        let depth = 1;
        let j = labelClose + 2;
        while (j < text.length && depth > 0) {
          if (text[j] === "(") depth += 1;
          else if (text[j] === ")") depth -= 1;
          j += 1;
        }
        if (depth === 0) {
          flushPlain(i);
          const label = text.slice(i + 1, labelClose);
          const rawUrl = text.slice(labelClose + 2, j - 1);
          const href = sanitizeHref(rawUrl);
          const k = `${keyPrefix}-${seq++}`;
          if (href) {
            out.push(
              <a
                key={k}
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                className="md-link"
              >
                {label}
              </a>,
            );
          } else {
            out.push(
              <span key={k} className="md-blocked-link" title="Blocked unsafe link">
                {label}
              </span>,
            );
          }
          i = j;
          plainStart = i;
          continue;
        }
      }
    }

    i += 1;
  }

  flushPlain(text.length);
  return out;
}

export function SafeMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre key={`code-${i}`} className="md-pre">
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const content = renderInline(heading[2], `h-${i}`);
      blocks.push(
        <div
          key={`h-${i}`}
          className={`md-h${level}`}
        >
          {content}
        </div>,
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*]\s+/, "");
        items.push(<li key={`li-${i}`}>{renderInline(text, `li-${i}`)}</li>);
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="md-ul">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, "");
        items.push(<li key={`oli-${i}`}>{renderInline(text, `oli-${i}`)}</li>);
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="md-ol">
          {items}
        </ol>,
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="md-p">
        {renderInline(line, `p-${i}`)}
      </p>,
    );
    i += 1;
  }

  return <div className="md-preview">{blocks}</div>;
}
