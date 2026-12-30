import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Columns2,
  Eye,
  EyeOff,
  LayoutGrid,
  Layers,
  Sparkles,
  X,
} from "lucide-react";
import { getRoleLensMeta } from "../../../shared/boardLint.js";
import type {
  DiffStatus,
  ProposalFrameSummary,
  ProposalVisualDiffResult,
} from "../../../shared/proposalDiff.js";
import type { ProposalItem } from "./ProposalDrawer.js";
import { VisualSubCanvas } from "./VisualSubCanvas.js";

type CompareMode = "side-by-side" | "overlay" | "grid";

interface VisualPrCompareModalProps {
  proposal: ProposalItem;
  currentVersion: number;
  diff: Extract<ProposalVisualDiffResult, { ok: true }>;
  frameSummaries: ProposalFrameSummary[];
  initialFrameId?: string | null;
  readOnly: boolean;
  busy: boolean;
  isPreviewingOnCanvas: boolean;
  onApply: () => void;
  onReject: (reason?: string) => void;
  onToggleCanvasPreview: () => void;
  onFocusFrameOnCanvas: (frameId: string) => void;
  onClose: () => void;
}

function frameBadgeLabel(status: DiffStatus): string {
  if (status === "added") return "NEW";
  if (status === "deleted") return "REMOVED";
  if (status === "modified") return "EDITED";
  return "SAME";
}

function frameDeltaShort(f: ProposalFrameSummary): string {
  const parts: string[] = [];
  if (f.addedCount) parts.push(`+${f.addedCount}`);
  if (f.modifiedCount) parts.push(`~${f.modifiedCount}`);
  if (f.deletedCount) parts.push(`−${f.deletedCount}`);
  return parts.join(" ") || `${f.afterNodes.length} items`;
}

/**
 * Full-screen Before vs. After Picture Compare Modal for AI Visual PRs.
 * Follows astrolab-workflow-ui: name the real frame objects, align Before/After
 * side by side, show all frames visually in a storyboard grid, and hide raw ops.
 */
export function VisualPrCompareModal({
  proposal,
  currentVersion,
  diff,
  frameSummaries,
  initialFrameId,
  readOnly,
  busy,
  isPreviewingOnCanvas,
  onApply,
  onReject,
  onToggleCanvasPreview,
  onFocusFrameOnCanvas,
  onClose,
}: VisualPrCompareModalProps) {
  const defaultMode: CompareMode =
    !initialFrameId && frameSummaries.length > 1 ? "grid" : "side-by-side";
  const [mode, setMode] = useState<CompareMode>(defaultMode);
  const [selectedFrameId, setSelectedFrameId] = useState<string>(
    initialFrameId && frameSummaries.some((f) => f.id === initialFrameId)
      ? initialFrameId
      : frameSummaries[0]?.id ?? "",
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  useEffect(() => {
    setSelectedNodeId(null);
  }, [selectedFrameId, mode]);

  const nodeStatusById = useMemo(() => {
    const m = new Map<string, DiffStatus>();
    for (const [id, entry] of diff.nodeDiffsById) m.set(id, entry.status);
    return m;
  }, [diff]);

  const edgeStatusById = useMemo(() => {
    const m = new Map<string, DiffStatus>();
    for (const [id, entry] of diff.edgeDiffsById) m.set(id, entry.status);
    return m;
  }, [diff]);

  const activeFrame =
    frameSummaries.find((f) => f.id === selectedFrameId) ?? frameSummaries[0];

  const inspectedNode = useMemo(() => {
    if (!selectedNodeId || !activeFrame) return null;
    const node =
      activeFrame.compositeNodes.find((n) => n.id === selectedNodeId) ??
      activeFrame.afterNodes.find((n) => n.id === selectedNodeId) ??
      activeFrame.beforeNodes.find((n) => n.id === selectedNodeId);
    if (!node) return null;
    const entry = diff.nodeDiffsById.get(node.id);
    return { node, entry };
  }, [activeFrame, diff.nodeDiffsById, selectedNodeId]);

  const lensMeta = getRoleLensMeta(diff.lintAfter.summary.lens);

  const inspectedData = inspectedNode?.node.data as
    | { title?: string; subtitle?: string; body?: string; label?: string; text?: string }
    | undefined;

  return createPortal(
    <div
      className="pr-compare-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Visual PR Compare for ${proposal.actor}`}
      data-testid="pr-compare-modal"
    >
      <div className="pr-compare-modal">
        {/* Header */}
        <div className="pr-compare-head">
          <div className="pr-compare-head-info">
            <div className="pr-compare-eyebrow">
              <span>VISUAL PR COMPARE</span>
              <span className="prop-actor">{proposal.actor}</span>
              <span className="pr-compare-ver">
                Base v{proposal.baseVersion} → v{currentVersion + 1}
              </span>
              <span className="pr-compare-depth">
                <Sparkles size={11} />
                {lensMeta.shortBadge} {diff.lintBefore.summary.depthScore}% →{" "}
                <strong>{diff.lintAfter.summary.depthScore}%</strong>
                {diff.lintAfter.summary.warnings > 0
                  ? ` · ${diff.lintAfter.summary.warnings} warn`
                  : " · 0 warn"}
              </span>
            </div>
            <div className="pr-compare-title" title={proposal.summary}>
              {proposal.summary}
            </div>
          </div>

          <div className="pr-compare-head-right">
            <div className="pr-compare-mode-tabs" role="tablist" data-testid="pr-compare-mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "grid"}
                className={mode === "grid" ? "active" : ""}
                onClick={() => setMode("grid")}
                data-testid="pr-mode-grid"
              >
                <LayoutGrid size={13} /> All Frames ({frameSummaries.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "side-by-side"}
                className={mode === "side-by-side" ? "active" : ""}
                onClick={() => setMode("side-by-side")}
                data-testid="pr-mode-sbs"
              >
                <Columns2 size={13} /> Side by Side
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "overlay"}
                className={mode === "overlay" ? "active" : ""}
                onClick={() => setMode("overlay")}
                data-testid="pr-mode-overlay"
              >
                <Layers size={13} /> Overlay Diff
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              title="Close (Esc)"
              data-testid="pr-compare-close"
              style={{ width: 32, height: 32 }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Color Legend */}
        <div className="pr-compare-legend">
          <span className="pr-legend-item">
            <span className="pr-dot is-added" /> Added ({diff.counts.addedNodes} nodes, {diff.counts.addedEdges} edges)
          </span>
          <span className="pr-legend-item">
            <span className="pr-dot is-modified" /> Edited ({diff.counts.modifiedNodes} nodes, {diff.counts.modifiedEdges} edges)
          </span>
          <span className="pr-legend-item">
            <span className="pr-dot is-deleted" /> Removed ({diff.counts.deletedNodes} nodes, {diff.counts.deletedEdges} edges)
          </span>
          <span className="pr-legend-hint">
            {mode === "grid"
              ? "Click any frame picture to compare Before vs. After side by side."
              : "Click any component in the diagram to inspect its exact changes."}
          </span>
        </div>

        {/* Frame Selector Bar (Side-by-Side & Overlay modes) */}
        {mode !== "grid" && frameSummaries.length > 0 && (
          <div className="pr-compare-frame-bar" role="tablist" aria-label="Affected frames">
            {frameSummaries.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={activeFrame?.id === f.id}
                className={`pr-frame-tab ${activeFrame?.id === f.id ? "active" : ""}`}
                onClick={() => setSelectedFrameId(f.id)}
                data-testid={`pr-frame-tab-${f.id}`}
              >
                <span className={`pr-status-pill is-${f.status}`}>
                  {frameBadgeLabel(f.status)}
                </span>
                <span className="pr-frame-tab-title">{f.title}</span>
                <span className="pr-frame-tab-delta">{frameDeltaShort(f)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Stage */}
        <div className="pr-compare-stage">
          {frameSummaries.length === 0 ? (
            <div className="pr-compare-empty">
              No framed diagram changes found in this proposal.
            </div>
          ) : mode === "grid" ? (
            <div className="pr-compare-grid" data-testid="pr-compare-grid">
              {frameSummaries.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="pr-grid-card"
                  onClick={() => {
                    setSelectedFrameId(f.id);
                    setMode("side-by-side");
                  }}
                  data-testid={`pr-grid-card-${f.id}`}
                >
                  <div className="pr-grid-card-head">
                    <span className={`pr-status-pill is-${f.status}`}>
                      {frameBadgeLabel(f.status)}
                    </span>
                    <span className="pr-grid-card-title" title={f.title}>
                      {f.title}
                    </span>
                    <span className="pr-grid-card-delta">{frameDeltaShort(f)}</span>
                  </div>
                  <VisualSubCanvas
                    nodes={f.compositeNodes}
                    edges={f.compositeEdges}
                    height={196}
                    nodeStatusById={nodeStatusById}
                    edgeStatusById={edgeStatusById}
                    testId={`pr-grid-svg-${f.id}`}
                    emptyHint="Frame metadata updated"
                  />
                  <div className="pr-grid-card-foot">
                    <span>{f.afterNodes.length} component{f.afterNodes.length === 1 ? "" : "s"} · {f.afterEdges.length} connection{f.afterEdges.length === 1 ? "" : "s"}</span>
                    <span className="pr-grid-cta">Compare Before / After →</span>
                  </div>
                </button>
              ))}
            </div>
          ) : activeFrame && mode === "side-by-side" ? (
            <>
              <div className="pr-compare-split" data-testid="pr-compare-split">
                <div className="pr-pane">
                  <div className="pr-pane-head">
                    <span className="pr-pane-badge is-before">BEFORE</span>
                    <span>Current Board (v{currentVersion})</span>
                  </div>
                  {activeFrame.status === "added" ? (
                    <div className="pr-compare-empty-before">
                      <div className="pr-empty-before-icon">
                        <Layers size={22} />
                      </div>
                      <strong>New frame — did not exist in v{currentVersion}</strong>
                      <span>
                        “{activeFrame.title}” will be added with {activeFrame.afterNodes.length} component
                        {activeFrame.afterNodes.length === 1 ? "" : "s"} and {activeFrame.afterEdges.length} connection
                        {activeFrame.afterEdges.length === 1 ? "" : "s"}.
                      </span>
                    </div>
                  ) : (
                    <VisualSubCanvas
                      nodes={activeFrame.beforeNodes}
                      edges={activeFrame.beforeEdges}
                      height={320}
                      interactive
                      selectedNodeId={selectedNodeId}
                      onSelectNode={(id) =>
                        setSelectedNodeId((prev) => (prev === id ? null : id))
                      }
                      testId={`pr-sbs-before-${activeFrame.id}`}
                    />
                  )}
                </div>

                <div className="pr-pane is-after">
                  <div className="pr-pane-head">
                    <span className="pr-pane-badge is-after">AFTER</span>
                    <span>Proposed by {proposal.actor}</span>
                    <span className="pr-pane-count">{frameDeltaShort(activeFrame)}</span>
                  </div>
                  {activeFrame.status === "deleted" ? (
                    <div className="pr-compare-empty-before is-removed">
                      <strong>Frame removed in this proposal</strong>
                      <span>“{activeFrame.title}” and its {activeFrame.beforeNodes.length} component(s) will be detached/removed.</span>
                    </div>
                  ) : (
                    <VisualSubCanvas
                      nodes={activeFrame.afterNodes}
                      edges={activeFrame.afterEdges}
                      height={320}
                      interactive
                      selectedNodeId={selectedNodeId}
                      onSelectNode={(id) =>
                        setSelectedNodeId((prev) => (prev === id ? null : id))
                      }
                      nodeStatusById={nodeStatusById}
                      edgeStatusById={edgeStatusById}
                      testId={`pr-sbs-after-${activeFrame.id}`}
                    />
                  )}
                </div>
              </div>
            </>
          ) : activeFrame ? (
            <div className="pr-pane" data-testid="pr-compare-overlay">
              <div className="pr-pane-head">
                <span className="pr-pane-badge is-after">OVERLAY</span>
                <span>{activeFrame.title}</span>
                <span className="pr-pane-count">{frameDeltaShort(activeFrame)}</span>
              </div>
              <VisualSubCanvas
                nodes={activeFrame.compositeNodes}
                edges={activeFrame.compositeEdges}
                height={380}
                interactive
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) =>
                  setSelectedNodeId((prev) => (prev === id ? null : id))
                }
                nodeStatusById={nodeStatusById}
                edgeStatusById={edgeStatusById}
                testId={`pr-overlay-svg-${activeFrame.id}`}
              />
            </div>
          ) : null}

          {/* Interactive Node Diff Strip */}
          {mode !== "grid" && inspectedNode && inspectedData && (
            <div className="pr-compare-node-strip" data-testid="pr-compare-node-strip">
              <div className="pr-node-strip-head">
                <span
                  className={`pr-status-pill is-${inspectedNode.entry?.status ?? "unchanged"}`}
                >
                  {(inspectedNode.entry?.status ?? "unchanged").toUpperCase()}
                </span>
                <span className="node-peek-child-kind">
                  {inspectedNode.node.kind.replace("uml.", "").replace("doc.", "")}
                </span>
                <strong>
                  {inspectedData.title ||
                    inspectedData.label ||
                    inspectedData.text?.slice(0, 48) ||
                    inspectedNode.node.id}
                </strong>
                {inspectedData.subtitle && (
                  <span className="pr-node-strip-sub">{inspectedData.subtitle}</span>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelectedNodeId(null)}
                  style={{ marginLeft: "auto" }}
                >
                  Close
                </button>
              </div>
              {inspectedNode.entry && inspectedNode.entry.fieldChanges.length > 0 ? (
                <div className="pr-field-diff-table">
                  {inspectedNode.entry.fieldChanges.slice(0, 6).map((fc) => (
                    <div key={fc.field} className="pr-field-diff-row">
                      <span className="pr-field-diff-label">{fc.label}</span>
                      <span className="pr-field-diff-before">{fc.before}</span>
                      <span className="pr-field-diff-arrow">→</span>
                      <span className="pr-field-diff-after">{fc.after}</span>
                    </div>
                  ))}
                </div>
              ) : inspectedData.body?.trim() ? (
                <pre className="node-peek-body" style={{ marginTop: 6, maxHeight: 110 }}>
                  {inspectedData.body.trim()}
                </pre>
              ) : null}
            </div>
          )}
        </div>

        {/* Sticky Decision Footer */}
        <div className="pr-compare-foot">
          <div className="pr-compare-foot-left">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onToggleCanvasPreview();
                if (activeFrame) onFocusFrameOnCanvas(activeFrame.id);
                onClose();
              }}
              data-testid="pr-compare-canvas-btn"
            >
              {isPreviewingOnCanvas ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>
                {isPreviewingOnCanvas
                  ? "Exit Live Canvas Preview"
                  : "Preview on Live Canvas"}
              </span>
            </button>
          </div>

          {!readOnly && proposal.status === "pending" && (
            <div className="pr-compare-foot-right">
              {rejectOpen ? (
                <div className="pr-reject-inline">
                  <input
                    autoFocus
                    className="text-input"
                    style={{ padding: "4px 8px", fontSize: 12, width: 210 }}
                    placeholder="Optional rejection reason…"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy}
                    onClick={() => {
                      onReject(rejectReason || undefined);
                      onClose();
                    }}
                  >
                    Confirm Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setRejectOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy}
                  onClick={() => setRejectOpen(true)}
                >
                  <X size={13} /> Reject…
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={proposal.stale || busy}
                onClick={() => {
                  onApply();
                  onClose();
                }}
              >
                <Check size={13} />
                <span>
                  Apply to Board (v{currentVersion} → v{currentVersion + 1})
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
