import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Box,
  Crosshair,
  Database,
  FileText,
  GitBranch,
  Link2,
  Plus,
  StickyNote,
  User,
} from "lucide-react";
import type { BoardNode, NodeKind, PortId } from "../../../shared/schema.js";

interface SmartConnectPopoverProps {
  x: number;
  y: number;
  sourceNode: BoardNode;
  side: PortId;
  dropWorldPos?: { x: number; y: number };
  existingTargets: BoardNode[];
  onCreateConnected: (kind: NodeKind, dropWorldPos?: { x: number; y: number }) => void;
  onConnectExisting: (targetId: string) => void;
  onStartAimWire?: () => void;
  onClose: () => void;
}

const CREATE_OPTIONS: Array<{ kind: NodeKind; label: string; Icon: typeof Box }> = [
  { kind: "uml.service", label: "Service", Icon: Box },
  { kind: "uml.decision", label: "Decision", Icon: GitBranch },
  { kind: "uml.database", label: "Database", Icon: Database },
  { kind: "uml.actor", label: "Actor", Icon: User },
  { kind: "card", label: "Card", Icon: FileText },
  { kind: "sticky", label: "Sticky", Icon: StickyNote },
];

function summarizeNode(n: BoardNode): string {
  switch (n.kind) {
    case "uml.service":
    case "uml.decision":
    case "uml.database":
    case "uml.actor":
    case "card":
    case "checklist":
    case "kanban":
    case "table":
    case "doc.markdown":
    case "code":
    case "callout":
    case "timeline":
    case "html.widget":
    case "evidence.card":
    case "er.entity":
    case "diagram.sequence":
    case "diagram.state":
      return n.data.title;
    case "adr.card":
      return `${n.data.adrNumber}: ${n.data.title}`;
    case "animation.shot":
      return `${n.data.shotCode}: ${n.data.title}`;
    case "section":
      return n.data.label;
    case "sticky":
      return n.data.text.trim().slice(0, 36) || "(empty sticky)";
    case "emoji":
      return `${n.data.emoji} ${n.data.label || "Emoji"}`;
    case "media":
      return n.data.caption || n.data.alt;
    default:
      return n.id;
  }
}

export function SmartConnectPopover({
  x,
  y,
  sourceNode,
  side,
  dropWorldPos,
  existingTargets,
  onCreateConnected,
  onConnectExisting,
  onStartAimWire,
  onClose,
}: SmartConnectPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState({ left: x + 8, top: y + 8 });

  const defaultKind: NodeKind =
    sourceNode.kind === "card"
      ? "card"
      : sourceNode.kind === "sticky"
        ? "sticky"
        : sourceNode.kind === "uml.decision"
          ? "uml.service"
          : sourceNode.kind.startsWith("uml.")
            ? sourceNode.kind
            : "uml.service";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(Math.max(10, x + 8), Math.max(10, window.innerWidth - width - 10));
    const top = Math.min(Math.max(10, y - 16), Math.max(10, window.innerHeight - height - 10));
    setPos({ left, top });
  }, [x, y, query]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  const filteredTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = existingTargets.filter((n) => n.id !== sourceNode.id && n.kind !== "frame");
    if (!q) return list.slice(0, 8);
    return list
      .filter((n) => summarizeNode(n).toLowerCase().includes(q) || n.kind.toLowerCase().includes(q))
      .slice(0, 8);
  }, [existingTargets, query, sourceNode.id]);

  return createPortal(
    <div
      ref={ref}
      className="smart-connect-pop"
      style={{ left: pos.left, top: pos.top }}
      data-testid="smart-connect-popover"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="ctx-header" style={{ padding: "2px 4px 6px" }}>
        Connect from {side} · drag + to wire directly
      </div>

      <button
        type="button"
        className="btn btn-primary btn-sm"
        style={{ width: "100%", justifyContent: "space-between", marginBottom: 6 }}
        onClick={() => {
          onCreateConnected(defaultKind, dropWorldPos);
          onClose();
        }}
        data-testid="smart-quick-add"
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Plus size={13} /> Auto-create {defaultKind.replace("uml.", "")}
        </span>
        <ArrowRight size={13} />
      </button>

      <div className="prop-label" style={{ fontSize: 10, margin: "2px 0 4px" }}>
        Add new connected block
      </div>
      <div className="smart-create-grid">
        {CREATE_OPTIONS.map(({ kind, label, Icon }) => (
          <button
            key={kind}
            type="button"
            className="btn btn-sm"
            style={{ justifyContent: "flex-start", gap: 5, padding: "5px 7px", fontSize: 11.5 }}
            onClick={() => {
              onCreateConnected(kind, dropWorldPos);
              onClose();
            }}
            data-testid={`smart-add-${kind}`}
          >
            <Icon size={12} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="ctx-sep" style={{ margin: "8px 0 6px" }} />
      {onStartAimWire && (
        <button
          type="button"
          className="btn btn-sm"
          style={{ width: "100%", justifyContent: "center", gap: 6, marginBottom: 6 }}
          onClick={() => {
            onStartAimWire();
            onClose();
          }}
          data-testid="smart-aim-wire-btn"
        >
          <Crosshair size={13} /> Click any block to wire
        </button>
      )}
      <div className="prop-label" style={{ fontSize: 10, marginBottom: 4 }}>
        <Link2 size={10} style={{ verticalAlign: "-1px", marginRight: 3 }} />
        Or point to existing block
      </div>
      <input
        type="text"
        className="mini-input"
        placeholder="Search block..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", marginBottom: 4 }}
        autoFocus
      />
      <div className="smart-target-list">
        {filteredTargets.length === 0 ? (
          <div style={{ fontSize: 11, color: "var(--ink-muted)", padding: "4px 6px" }}>
            No matching blocks
          </div>
        ) : (
          filteredTargets.map((t) => (
            <button
              key={t.id}
              type="button"
              className="ctx-item"
              style={{ padding: "5px 7px", fontSize: 12 }}
              onClick={() => {
                onConnectExisting(t.id);
                onClose();
              }}
              data-testid={`smart-connect-${t.id}`}
            >
              <span className="fb-tag" style={{ fontSize: 9.5, padding: "1px 5px" }}>
                {t.kind.replace("uml.", "")}
              </span>
              <span className="ctx-item-label">{summarizeNode(t)}</span>
            </button>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}
