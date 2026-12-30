import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  Layers,
  Link2Off,
  Plus,
  X,
} from "lucide-react";
import type {
  BoardNode,
  CardNode,
  ConnectorEdge,
  FrameNode,
  UmlNode,
} from "../../../shared/schema.js";
import { VisualSubCanvas } from "./VisualSubCanvas.js";

interface NodePeekPopoverProps {
  node: UmlNode | CardNode;
  anchorRect: DOMRect;
  frames: FrameNode[];
  allNodes: BoardNode[];
  allEdges: ConnectorEdge[];
  readOnly: boolean;
  effectiveLocked: boolean;
  onClose: () => void;
  onDrillDown: (nodeId: string, targetFrameId: string, focusChildId?: string) => void;
  onCreateDetailFrame: (nodeId: string) => void;
  onLinkFrame: (nodeId: string, targetFrameId: string) => void;
  onUnlinkFrame: (nodeId: string) => void;
}

/**
 * Hybrid Option C — In-Place Visual Sub-Canvas Lens ("Expand Inside").
 * - When linked to a Detail Frame: renders the real internal diagram (nodes + edges)
 *   above a soft backdrop over Frame 00 with ZERO sibling shift and ZERO JSON drift.
 *   Clicking an internal node reveals its spec inline; "Edit Full Frame ↗" opens the full editor.
 * - When unlinked (insideItems / spec only): renders a crisp visual module card grid
 *   with 1-click "+ Create Visual Detail Frame".
 */
export function NodePeekPopover({
  node,
  anchorRect,
  frames,
  allNodes,
  allEdges,
  readOnly,
  effectiveLocked,
  onClose,
  onDrillDown,
  onCreateDetailFrame,
  onLinkFrame,
  onUnlinkFrame,
}: NodePeekPopoverProps) {
  const popRef = useRef<HTMLDivElement>(null);
  const [inspectedChildId, setInspectedChildId] = useState<string | null>(null);

  const data = node.data as {
    title: string;
    subtitle?: string;
    body?: string;
    targetFrameId?: string;
    insideItems?: string[];
  };

  const targetFrame = data.targetFrameId
    ? frames.find((f) => f.id === data.targetFrameId)
    : undefined;

  const isLens = Boolean(targetFrame);

  const [pos, setPos] = useState<{ top: number; left: number }>({
    top: Math.max(56, anchorRect.bottom + 8),
    left: Math.max(12, anchorRect.left),
  });

  useLayoutEffect(() => {
    const el = popRef.current;
    const width = el?.offsetWidth ?? (isLens ? 620 : 356);
    const height = el?.offsetHeight ?? (isLens ? 460 : 320);
    const margin = 16;

    if (isLens) {
      const centerX = anchorRect.left + anchorRect.width / 2 - width / 2;
      const centerY = anchorRect.top + anchorRect.height / 2 - height / 2;
      const left = Math.min(Math.max(margin, centerX), Math.max(margin, window.innerWidth - width - margin));
      const top = Math.min(Math.max(58, centerY), Math.max(58, window.innerHeight - height - margin));
      setPos({ top, left });
      return;
    }

    let left = anchorRect.right + 10;
    if (left + width > window.innerWidth - margin) {
      left = anchorRect.left - width - 10;
    }
    if (left < margin) {
      left = Math.min(Math.max(margin, anchorRect.left), Math.max(margin, window.innerWidth - width - margin));
    }
    let top = anchorRect.top;
    if (top + height > window.innerHeight - margin) {
      top = Math.max(54, window.innerHeight - height - margin);
    }
    if (top < 54) top = 54;
    setPos({ top, left });
  }, [anchorRect, isLens, inspectedChildId]);

  useEffect(() => {
    setInspectedChildId(null);
  }, [node.id]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (popRef.current?.contains(e.target as Node)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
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

  const targetChildren = useMemo(
    () =>
      targetFrame
        ? allNodes.filter((n) => n.parentId === targetFrame.id && n.kind !== "frame" && n.kind !== "section")
        : [],
    [allNodes, targetFrame],
  );
  const inspectedChild = useMemo(
    () => (inspectedChildId ? targetChildren.find((c) => c.id === inspectedChildId) ?? null : null),
    [inspectedChildId, targetChildren],
  );

  const svcCount = targetChildren.filter((n) => n.kind === "uml.service").length;
  const dbCount = targetChildren.filter((n) => n.kind === "uml.database").length;
  const adrCount = targetChildren.filter(
    (n) =>
      n.kind === "callout" ||
      n.kind === "doc.markdown" ||
      n.kind === "code" ||
      n.kind === "adr.card" ||
      n.kind === "evidence.card",
  ).length;

  const linkableFrames = frames.filter((f) => f.id !== node.parentId);
  const canEdit = !readOnly && !effectiveLocked;
  const hasBrokenLink = Boolean(data.targetFrameId && !targetFrame);

  const inspectedData = inspectedChild?.data as
    | { title?: string; subtitle?: string; body?: string; text?: string; insideItems?: string[] }
    | undefined;

  return createPortal(
    <>
      {isLens && (
        <div
          className="visual-lens-backdrop"
          onClick={onClose}
          aria-hidden="true"
          data-testid="visual-lens-backdrop"
        />
      )}
      <div
        ref={popRef}
        className={`node-peek-popover nodrag nopan nowheel ${isLens ? "is-visual-lens" : ""}`}
        style={{ top: pos.top, left: pos.left }}
        data-testid="node-peek-popover"
        role="dialog"
        aria-label={`Internals for ${data.title}`}
      >
        <div className="node-peek-head">
          <div style={{ minWidth: 0 }}>
            <div className="node-peek-kind">
              <Layers size={11} />
              <span>
                {node.kind.replace("uml.", "").toUpperCase()} ·{" "}
                {targetFrame
                  ? `EXPANDED VIEW · FRAME ${String(targetFrame.data.order + 1).padStart(2, "0")}`
                  : "INTERNALS"}
              </span>
            </div>
            <div className="node-peek-title" title={data.title}>
              {data.title}
            </div>
            {data.subtitle && <div className="node-peek-sub">{data.subtitle}</div>}
          </div>
          <div className="visual-lens-head-actions">
            {targetFrame && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onDrillDown(node.id, targetFrame.id);
                  onClose();
                }}
                data-testid="peek-zoom-into-btn"
              >
                <ArrowUpRight size={13} /> Edit Full Frame
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              title="Close (Esc)"
              style={{ width: 28, height: 28, flexShrink: 0 }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {targetFrame ? (
          <div className="visual-lens-body" data-testid="peek-target-card">
            <div className="visual-lens-meta-row">
              <div className="node-peek-target-head" style={{ minWidth: 0 }}>
                <span className="fb-frame-num">
                  {String(targetFrame.data.order + 1).padStart(2, "0")}
                </span>
                <span className="node-peek-target-title">{targetFrame.data.title}</span>
              </div>
              <div className="node-peek-counts" style={{ marginLeft: "auto" }}>
                <span>{targetChildren.length} items</span>
                {svcCount > 0 && <span>{svcCount} svc</span>}
                {dbCount > 0 && <span>{dbCount} db</span>}
                {adrCount > 0 && <span>{adrCount} adr</span>}
              </div>
            </div>

            {targetFrame.data.description?.trim() && (
              <div className="node-peek-target-desc">
                {targetFrame.data.description.trim()}
              </div>
            )}

            <VisualSubCanvas
              nodes={targetChildren}
              edges={allEdges}
              height={264}
              interactive
              selectedNodeId={inspectedChildId}
              onSelectNode={(id) =>
                setInspectedChildId((prev) => (prev === id ? null : id))
              }
              testId="visual-sub-canvas"
            />

            {inspectedChild && inspectedData ? (
              <div className="visual-lens-child-strip" data-testid="lens-child-spec-strip">
                <div className="visual-lens-child-strip-head">
                  <div style={{ minWidth: 0 }}>
                    <span className="node-peek-child-kind" style={{ marginRight: 6 }}>
                      {inspectedChild.kind.replace("uml.", "").replace("doc.", "")}
                    </span>
                    <strong style={{ fontSize: 12.5, color: "#0F172A" }}>
                      {inspectedData.title || inspectedData.text?.slice(0, 40) || inspectedChild.id}
                    </strong>
                    {inspectedData.subtitle && (
                      <span style={{ fontSize: 11, color: "#64748B", marginLeft: 8 }}>
                        {inspectedData.subtitle}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onDrillDown(node.id, targetFrame.id, inspectedChild.id);
                      onClose();
                    }}
                    data-testid="lens-focus-child-btn"
                  >
                    Focus in Frame <ChevronRight size={12} />
                  </button>
                </div>
                {inspectedData.insideItems && inspectedData.insideItems.length > 0 && (
                  <div className="node-peek-chips" style={{ marginTop: 6 }}>
                    {inspectedData.insideItems.map((it) => (
                      <span key={it} className="node-peek-chip">
                        {it}
                      </span>
                    ))}
                  </div>
                )}
                {inspectedData.body?.trim() && (
                  <pre className="node-peek-body" style={{ marginTop: 6, maxHeight: 88 }}>
                    {inspectedData.body.trim()}
                  </pre>
                )}
              </div>
            ) : (
              <div className="visual-lens-hint">
                Click any internal component above to inspect its spec inline — Frame 00 stays untouched behind this lens.
              </div>
            )}

            <div className="visual-lens-foot">
              {data.insideItems && data.insideItems.length > 0 && (
                <div className="node-peek-chips" style={{ flex: 1 }}>
                  {data.insideItems.map((item) => (
                    <span key={item} className="node-peek-chip">
                      {item}
                    </span>
                  ))}
                </div>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onUnlinkFrame(node.id)}
                  title="Unlink detail frame"
                  data-testid="peek-unlink-btn"
                  style={{ marginLeft: "auto", flexShrink: 0 }}
                >
                  <Link2Off size={13} /> Unlink
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {data.insideItems && data.insideItems.length > 0 && (
              <div className="node-peek-section">
                <div className="node-peek-label">
                  Inside Components ({data.insideItems.length})
                </div>
                <div className="visual-inside-grid">
                  {data.insideItems.map((item, idx) => (
                    <div key={item} className="visual-inside-card">
                      <span className="visual-inside-idx">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="visual-inside-name">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.body?.trim() && (
              <div className="node-peek-section">
                <div className="node-peek-label">
                  <FileText size={11} /> Specification
                </div>
                <pre className="node-peek-body">{data.body.trim()}</pre>
              </div>
            )}

            <div className="node-peek-section">
              {hasBrokenLink && (
                <div className="node-peek-broken">
                  Broken link: target frame <code>{data.targetFrameId}</code> no longer exists.
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ marginLeft: 6 }}
                      onClick={() => onUnlinkFrame(node.id)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
              {canEdit && (
                <div className="node-peek-link-controls">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={() => {
                      onCreateDetailFrame(node.id);
                      onClose();
                    }}
                    data-testid="peek-create-detail-btn"
                  >
                    <Plus size={13} /> Create Visual Detail Frame
                  </button>
                  {linkableFrames.length > 0 && (
                    <select
                      className="text-input node-peek-select"
                      defaultValue=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        onLinkFrame(node.id, e.target.value);
                      }}
                      data-testid="peek-link-existing-select"
                      aria-label="Link existing detail frame"
                    >
                      <option value="">Link existing frame…</option>
                      {linkableFrames.map((f) => {
                        const t = f.data.title.trim();
                        const lbl = /^(?:Frame\s+)?\d{2}\s/.test(t)
                          ? t
                          : `${String(f.data.order + 1).padStart(2, "0")} · ${t}`;
                        return (
                          <option key={f.id} value={f.id}>
                            {lbl}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}
