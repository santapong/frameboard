import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { BoardNode } from "../../../shared/schema.js";

interface SearchModalProps {
  nodes: BoardNode[];
  onSelect: (nodeId: string) => void;
  onClose: () => void;
}

function getSearchText(n: BoardNode): { title: string; snippet: string } {
  switch (n.kind) {
    case "sticky":
      return { title: n.data.text || "(empty sticky)", snippet: `sticky · ${n.data.tone}` };
    case "card":
      return { title: n.data.title, snippet: n.data.body.slice(0, 60) };
    case "checklist":
      return {
        title: n.data.title,
        snippet: n.data.items.map((i) => i.text).join(" · ").slice(0, 80),
      };
    case "kanban":
      return {
        title: n.data.title,
        snippet: n.data.columns.flatMap((c) => c.items.map((i) => i.title)).join(" · ").slice(0, 80),
      };
    case "table":
      return {
        title: n.data.title,
        snippet: [...n.data.headers, ...n.data.rows.flat()].join(" ").slice(0, 80),
      };
    case "doc.markdown":
      return { title: n.data.title, snippet: n.data.markdown.slice(0, 80) };
    case "frame":
      return {
        title: n.data.title,
        snippet: n.data.description?.trim() ? n.data.description.slice(0, 80) : "frame",
      };
    case "section":
      return {
        title: n.data.label || "Section",
        snippet: [n.data.provider, n.data.subtitle, ...(n.data.items ?? [])].filter(Boolean).join(" · ").slice(0, 80) || "section",
      };
    case "emoji":
      return {
        title: `${n.data.emoji} ${n.data.label ?? ""}`.trim() || "Emoji",
        snippet: "emoji",
      };
    case "media":
      return {
        title: n.data.caption || n.data.alt || "Media",
        snippet: n.data.mimeType || "media",
      };
    case "code":
      return {
        title: n.data.title || "Code",
        snippet: `${n.data.language} · ${n.data.code.slice(0, 60)}`,
      };
    case "callout":
      return {
        title: n.data.title || "Callout",
        snippet: n.data.body.slice(0, 80),
      };
    case "timeline":
      return {
        title: n.data.title || "Timeline",
        snippet: n.data.milestones.map((m) => m.title).join(" · ").slice(0, 80),
      };
    case "html.widget":
      return {
        title: n.data.title || "Interactive HTML",
        snippet: n.data.description || `Preset: ${n.data.preset ?? "custom"}`,
      };
    case "adr.card":
      return {
        title: `${n.data.adrNumber}: ${n.data.title}`,
        snippet: `${n.data.status} · ${n.data.decision || n.data.context}`.slice(0, 90),
      };
    case "evidence.card":
      return {
        title: n.data.title,
        snippet: [n.data.claimKind, n.data.gate, n.data.metricLabel, n.data.source].filter(Boolean).join(" · ").slice(0, 90),
      };
    case "er.entity":
      return {
        title: n.data.schemaName ? `${n.data.schemaName}.${n.data.title}` : n.data.title,
        snippet: n.data.columns.map((c) => c.name).join(", ").slice(0, 90),
      };
    case "diagram.sequence":
      return {
        title: n.data.title,
        snippet: [...n.data.participants.map((p) => p.name), ...n.data.messages.map((m) => m.label)].join(" · ").slice(0, 90),
      };
    case "diagram.state":
      return {
        title: n.data.title,
        snippet: [...n.data.states.map((s) => s.label), ...n.data.transitions.map((t) => t.event)].join(" · ").slice(0, 90),
      };
    case "animation.shot":
      return {
        title: `${n.data.shotCode}: ${n.data.title}`,
        snippet: [n.data.status, `${n.data.durationSec}s`, n.data.cameraCue, n.data.actionCue].filter(Boolean).join(" · ").slice(0, 90),
      };
    default: {
      const d = n.data as { title?: unknown; subtitle?: unknown; body?: unknown };
      const snip = [d.subtitle, d.body]
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .join(" · ")
        .slice(0, 90);
      return {
        title: String(d.title ?? n.id),
        snippet: snip || n.kind,
      };
    }
  }
}

export function SearchModal({ nodes, onSelect, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes
      .map((n) => ({ node: n, ...getSearchText(n) }))
      .filter((item) =>
        !q
          ? true
          : item.title.toLowerCase().includes(q) ||
            item.snippet.toLowerCase().includes(q) ||
            item.node.kind.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [nodes, query]);

  return (
    <div
      className="search-backdrop"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="search-modal" onClick={(e) => e.stopPropagation()} data-testid="search-modal">
        <div className="search-input-row">
          <Search size={16} color="#64748B" />
          <input
            ref={inputRef}
            className="search-input"
            placeholder="Jump to frame, card, sticky, Thai or English text..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && !e.nativeEvent.isComposing && matches[0]) {
                onSelect(matches[0].node.id);
                onClose();
              }
            }}
          />
          <span className="fb-tag">Esc</span>
        </div>
        <div className="search-results">
          {matches.length === 0 ? (
            <div className="drawer-empty">No matching items.</div>
          ) : (
            matches.map((m) => (
              <button
                key={m.node.id}
                type="button"
                className="search-result-item"
                onClick={() => {
                  onSelect(m.node.id);
                  onClose();
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{m.title}</strong>
                  <span className="fb-tag">{m.node.kind}</span>
                </div>
                {m.snippet && (
                  <div style={{ fontSize: 11.5, color: "var(--ink-muted)", marginTop: 2 }}>
                    {m.snippet}
                  </div>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
