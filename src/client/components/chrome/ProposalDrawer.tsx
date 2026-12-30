import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Maximize2,
  Sparkles,
  X,
} from "lucide-react";
import { getRoleLensMeta } from "../../../shared/boardLint.js";
import {
  computeProposalVisualDiff,
  extractProposalFrameSummaries,
  summarizePatchOp,
  type DiffStatus,
  type ProposalVisualDiffResult,
} from "../../../shared/proposalDiff.js";
import type { BoardDocument, FrameNode } from "../../../shared/schema.js";
import { VisualPrCompareModal } from "./VisualPrCompareModal.js";
import { VisualSubCanvas } from "./VisualSubCanvas.js";

export interface ProposalImpact {
  addedFrames: number;
  addedNodes: number;
  addedEdges: number;
  updatedNodes: number;
  updatedEdges?: number;
  movedOrReparentedNodes: number;
  deletedNodes: number;
  deletedEdges: number;
  tidiedFrames: number;
  affectedFrameIds: string[];
}

export interface ProposalItem {
  id: string;
  boardId: string;
  actor: string;
  summary: string;
  baseVersion: number;
  stale: boolean;
  status: "pending" | "applied" | "rejected";
  ops: unknown[];
  impact: ProposalImpact;
  rejectReason: string | null;
  appliedVersion: number | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface ProposalDrawerProps {
  boardId: string;
  doc: BoardDocument;
  currentVersion: number;
  frames: FrameNode[];
  initialProposalId?: string | null;
  activePreviewId: string | null;
  activePreviewDiff?: ProposalVisualDiffResult | null;
  excludedOpIndices: ReadonlySet<number>;
  refreshKey: number;
  readOnly: boolean;
  isDirty: boolean;
  onFocusFrame: (frameId: string) => void;
  onPreviewProposal: (proposal: ProposalItem | null) => void;
  onToggleOpIndex: (opIdx: number) => void;
  onFlushBeforeApply: () => Promise<boolean>;
  onApplied: () => Promise<void>;
  onPendingCountChange: (count: number) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function deltaPills(imp: ProposalImpact): Array<{ label: string; cls: string }> {
  const pills: Array<{ label: string; cls: string }> = [];
  if (imp.addedFrames) pills.push({ label: `+${imp.addedFrames} frame${imp.addedFrames > 1 ? "s" : ""}`, cls: "is-add" });
  if (imp.addedNodes) pills.push({ label: `+${imp.addedNodes} node${imp.addedNodes > 1 ? "s" : ""}`, cls: "is-add" });
  if (imp.addedEdges) pills.push({ label: `+${imp.addedEdges} edge${imp.addedEdges > 1 ? "s" : ""}`, cls: "is-add" });
  if (imp.updatedNodes) pills.push({ label: `~${imp.updatedNodes} edited`, cls: "is-edit" });
  if (imp.updatedEdges) pills.push({ label: `~${imp.updatedEdges} edge${imp.updatedEdges > 1 ? "s" : ""}`, cls: "is-edit" });
  if (imp.movedOrReparentedNodes) pills.push({ label: `~${imp.movedOrReparentedNodes} moved`, cls: "is-edit" });
  if (imp.deletedNodes) pills.push({ label: `−${imp.deletedNodes} node${imp.deletedNodes > 1 ? "s" : ""}`, cls: "is-del" });
  if (imp.deletedEdges) pills.push({ label: `−${imp.deletedEdges} edge${imp.deletedEdges > 1 ? "s" : ""}`, cls: "is-del" });
  return pills;
}

/**
 * Picture-first Agent Visual PR Review Drawer (astrolab-workflow-ui):
 * - Real human Frame titles (never raw `frame_xxxx` IDs).
 * - Embedded live SVG picture thumbnail + 1-click full-screen Before/After Compare Modal.
 * - Clean compact summary, color-coded impact chips, tucked Reject reason & collapsed ops.
 */
export function ProposalDrawer({
  boardId,
  doc,
  currentVersion,
  initialProposalId,
  activePreviewId,
  activePreviewDiff,
  excludedOpIndices,
  refreshKey,
  readOnly,
  isDirty,
  onFocusFrame,
  onPreviewProposal,
  onToggleOpIndex,
  onFlushBeforeApply,
  onApplied,
  onPendingCountChange,
  onNotify,
  onClose,
}: ProposalDrawerProps) {
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedOpsId, setExpandedOpsId] = useState<string | null>(null);
  const [expandedSummaryId, setExpandedSummaryId] = useState<string | null>(null);
  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [rawJsonId, setRawJsonId] = useState<string | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [compareState, setCompareState] = useState<{
    proposalId: string;
    initialFrameId?: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoOpenedRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/proposals`);
      if (!res.ok) throw new Error(`Failed to load proposals (${res.status})`);
      const data = (await res.json()) as { proposals: ProposalItem[] };
      const sorted = [...data.proposals].sort((a, b) => {
        if (a.status !== b.status) {
          if (a.status === "pending") return -1;
          if (b.status === "pending") return 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
      setProposals(sorted);
      onPendingCountChange(sorted.filter((p) => p.status === "pending").length);

      if (initialProposalId && !autoOpenedRef.current) {
        const match = sorted.find((p) => p.id === initialProposalId);
        if (match) {
          autoOpenedRef.current = true;
          if (match.status === "pending" && !match.stale) {
            onPreviewProposal(match);
          }
          if (match.impact.affectedFrameIds[0]) {
            onFocusFrame(match.impact.affectedFrameIds[0]);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load proposals.");
    } finally {
      setLoading(false);
    }
  }, [boardId, initialProposalId, onFocusFrame, onPendingCountChange, onPreviewProposal]);

  useEffect(() => {
    void load();
  }, [load, currentVersion, refreshKey]);

  // Compute live visual diffs for non-stale pending proposals (reusing canvas diff when active).
  const diffsByProposalId = useMemo(() => {
    const map = new Map<string, ProposalVisualDiffResult>();
    for (const p of proposals) {
      if (p.status !== "pending" || p.stale) continue;
      if (activePreviewId === p.id && activePreviewDiff) {
        map.set(p.id, activePreviewDiff);
      } else if (compareState?.proposalId === p.id || map.size < 3) {
        map.set(
          p.id,
          computeProposalVisualDiff(doc, p.ops, {
            excludedOpIndices: activePreviewId === p.id ? excludedOpIndices : undefined,
          }),
        );
      }
    }
    return map;
  }, [activePreviewDiff, activePreviewId, compareState?.proposalId, doc, excludedOpIndices, proposals]);

  const handleApply = async (p: ProposalItem) => {
    setBusyId(p.id);
    setError(null);
    try {
      if (isDirty) {
        const ok = await onFlushBeforeApply();
        if (!ok) {
          throw new Error("Could not save unsaved local changes before applying proposal.");
        }
      }
      const res = await fetch(
        `/api/boards/${encodeURIComponent(boardId)}/proposals/${encodeURIComponent(p.id)}/apply`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ expectedVersion: currentVersion }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        version?: number;
      };
      if (res.status === 409) {
        await load();
        throw new Error(body.message || "Board version changed (409). Refreshed proposals.");
      }
      if (!res.ok) {
        throw new Error(body.message || `Apply failed (${res.status})`);
      }
      if (activePreviewId === p.id) onPreviewProposal(null);
      setCompareState(null);
      await onApplied();
      onNotify(`Applied ${p.actor}'s proposal as v${body.version ?? currentVersion + 1}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Apply failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (p: ProposalItem, reasonOverride?: string) => {
    setBusyId(p.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/boards/${encodeURIComponent(boardId)}/proposals/${encodeURIComponent(p.id)}/reject`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: reasonOverride ?? (rejectDrafts[p.id] || undefined) }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        throw new Error(body.message || `Reject failed (${res.status})`);
      }
      if (activePreviewId === p.id) onPreviewProposal(null);
      setRejectOpenId(null);
      setCompareState(null);
      onNotify(`Rejected proposal ${p.id}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reject failed.");
    } finally {
      setBusyId(null);
    }
  };

  const downloadOps = (p: ProposalItem) => {
    const blob = new Blob([JSON.stringify(p, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `proposal-${p.id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pendingCount = proposals.filter((p) => p.status === "pending").length;
  const compareProposal = compareState
    ? proposals.find((p) => p.id === compareState.proposalId) ?? null
    : null;
  const compareDiff = compareProposal ? diffsByProposalId.get(compareProposal.id) ?? null : null;

  return (
    <div className="drawer-section" data-testid="proposal-drawer">
      <div className="panel-header">
        <span>Visual PRs ({pendingCount})</span>
        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Collapse sidebar">
            ×
          </button>
        </div>
      </div>

      <div className="prop-legend-bar" aria-label="Change colors">
        <span className="pr-legend-item"><span className="pr-dot is-added" />Add</span>
        <span className="pr-legend-item"><span className="pr-dot is-modified" />Edit</span>
        <span className="pr-legend-item"><span className="pr-dot is-deleted" />Remove</span>
        <span style={{ marginLeft: "auto", color: "#64748B" }}>v{currentVersion} live</span>
      </div>

      <div className="drawer-scroll">
        {error && <div className="alert alert-error" style={{ padding: 8, fontSize: 12 }}>{error}</div>}
        {loading ? (
          <div className="drawer-empty">Loading proposals…</div>
        ) : proposals.length === 0 ? (
          <div className="drawer-empty">
            No proposals yet. Submit via <code>frameboard-mcp</code> (<code>propose_patch</code>).
          </div>
        ) : (
          proposals.map((p) => {
            const isOpsOpen = expandedOpsId === p.id;
            const isSummaryOpen = expandedSummaryId === p.id;
            const isRejectOpen = rejectOpenId === p.id;
            const isPreviewing = activePreviewId === p.id;
            const showRawJson = rawJsonId === p.id;
            const diffInfo = diffsByProposalId.get(p.id) ?? null;
            const frameSummaries = extractProposalFrameSummaries(
              doc,
              diffInfo,
              p.ops,
              p.impact.affectedFrameIds,
            );
            const firstFrame = frameSummaries[0];
            const visibleFrames = frameSummaries.slice(0, 3);
            const hiddenFramesCount = Math.max(0, frameSummaries.length - visibleFrames.length);
            const pills = deltaPills(p.impact);
            const nodeStatusById = new Map<string, DiffStatus>();
            const edgeStatusById = new Map<string, DiffStatus>();
            if (diffInfo?.ok) {
              for (const [id, entry] of diffInfo.nodeDiffsById) nodeStatusById.set(id, entry.status);
              for (const [id, entry] of diffInfo.edgeDiffsById) edgeStatusById.set(id, entry.status);
            }
            const opSummaries = isOpsOpen ? p.ops.map((o, idx) => summarizePatchOp(o, idx)) : [];

            return (
              <div
                key={p.id}
                className={`prop-card-v2 status-${p.status} ${p.stale ? "is-stale" : ""} ${isPreviewing ? "is-previewing" : ""}`}
                data-testid={`proposal-card-${p.id}`}
              >
                {/* Header */}
                <div className="prop-card-top">
                  <span className="prop-actor">{p.actor}</span>
                  <span className="prop-ver-tag">Base v{p.baseVersion}</span>
                  <span className="prop-badge">
                    {p.stale ? "STALE" : isPreviewing ? "PREVIEW" : p.status.toUpperCase()}
                  </span>
                </div>

                {/* Compact summary (2-line clamp by default) */}
                <button
                  type="button"
                  className={`prop-summary-btn ${isSummaryOpen ? "expanded" : ""}`}
                  onClick={() => setExpandedSummaryId(isSummaryOpen ? null : p.id)}
                  title={isSummaryOpen ? "Collapse summary" : "Click to read full summary"}
                >
                  {p.summary}
                </button>

                {/* Color-coded delta pills + quality score */}
                <div className="prop-delta-pills">
                  {pills.map((pill) => (
                    <span key={pill.label} className={`prop-pill ${pill.cls}`}>
                      {pill.label}
                    </span>
                  ))}
                  {diffInfo?.ok && (
                    <span className="prop-pill is-depth">
                      <Sparkles size={10} />
                      {getRoleLensMeta(diffInfo.lintAfter.summary.lens).shortBadge}{" "}
                      {diffInfo.lintBefore.summary.depthScore}%→{diffInfo.lintAfter.summary.depthScore}%
                    </span>
                  )}
                </div>

                {p.stale && (
                  <div className="prop-stale-note" data-testid={`proposal-stale-${p.id}`}>
                    <AlertTriangle size={12} />
                    <span>
                      Targets <code>v{p.baseVersion}</code> (board is <code>v{currentVersion}</code>). Ask agent to re-propose or reject.
                    </span>
                  </div>
                )}

                {/* Embedded Live SVG Picture Preview Thumbnail */}
                {p.status === "pending" && !p.stale && diffInfo?.ok && firstFrame && (
                  <button
                    type="button"
                    className="prop-thumb-btn"
                    onClick={() =>
                      setCompareState({ proposalId: p.id, initialFrameId: null })
                    }
                    title="Open Before vs. After Picture Compare"
                    data-testid={`proposal-thumb-${p.id}`}
                  >
                    <VisualSubCanvas
                      nodes={firstFrame.compositeNodes}
                      edges={firstFrame.compositeEdges}
                      height={128}
                      nodeStatusById={nodeStatusById}
                      edgeStatusById={edgeStatusById}
                      testId={`prop-thumb-svg-${p.id}`}
                      emptyHint={firstFrame.title}
                    />
                    <span className="prop-thumb-overlay">
                      <Maximize2 size={11} />
                      <span>
                        Compare {frameSummaries.length > 1 ? `All ${frameSummaries.length} Frames` : "Before / After"}
                      </span>
                    </span>
                  </button>
                )}

                {/* Clean human Frame titles (max 3 + overflow) */}
                {visibleFrames.length > 0 && (
                  <div className="prop-frames-v2">
                    {visibleFrames.map((fn) => (
                      <button
                        key={fn.id}
                        type="button"
                        className="prop-frame-chip-v2"
                        title={fn.title}
                        onClick={() => {
                          if (diffInfo?.ok && !p.stale) {
                            setCompareState({ proposalId: p.id, initialFrameId: fn.id });
                          } else {
                            onFocusFrame(fn.id);
                          }
                        }}
                      >
                        <span className={`pr-dot is-${fn.status}`} />
                        <span className="prop-frame-chip-text">{fn.title}</span>
                      </button>
                    ))}
                    {hiddenFramesCount > 0 && (
                      <button
                        type="button"
                        className="prop-frame-more"
                        onClick={() => {
                          if (diffInfo?.ok && !p.stale) {
                            setCompareState({ proposalId: p.id, initialFrameId: null });
                          }
                        }}
                      >
                        +{hiddenFramesCount} more frame{hiddenFramesCount > 1 ? "s" : ""}…
                      </button>
                    )}
                  </div>
                )}

                {/* Primary Picture Actions */}
                {p.status === "pending" && !p.stale && diffInfo?.ok && (
                  <div className="prop-action-stack">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ width: "100%", justifyContent: "center", gap: 5 }}
                      onClick={() =>
                        setCompareState({ proposalId: p.id, initialFrameId: null })
                      }
                      data-testid={`proposal-compare-${p.id}`}
                    >
                      <Maximize2 size={13} />
                      <span>Compare Pictures ({frameSummaries.length})</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ width: "100%", justifyContent: "center", gap: 5 }}
                      onClick={() => onPreviewProposal(isPreviewing ? null : p)}
                      data-testid={`proposal-preview-${p.id}`}
                    >
                      {isPreviewing ? <EyeOff size={13} /> : <Eye size={13} />}
                      <span>{isPreviewing ? "Exit Canvas Preview" : "Preview on Live Canvas"}</span>
                    </button>
                  </div>
                )}

                {/* Decision Row (Apply / tucked Reject) */}
                {p.status === "pending" && !readOnly && (
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                    {isRejectOpen && (
                      <input
                        autoFocus
                        className="text-input"
                        style={{ padding: "4px 8px", fontSize: 12 }}
                        placeholder="Optional rejection reason…"
                        value={rejectDrafts[p.id] || ""}
                        onChange={(e) =>
                          setRejectDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                      />
                    )}
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, justifyContent: "center" }}
                        disabled={p.stale || busyId !== null}
                        onClick={() => void handleApply(p)}
                        data-testid={`proposal-apply-${p.id}`}
                      >
                        <Check size={13} />
                        <span>Apply (v{currentVersion}→v{currentVersion + 1})</span>
                      </button>
                      {isRejectOpen ? (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId !== null}
                          onClick={() => void handleReject(p)}
                          data-testid={`proposal-reject-${p.id}`}
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId !== null}
                          onClick={() => setRejectOpenId(p.id)}
                          data-testid={`proposal-reject-${p.id}`}
                        >
                          <X size={13} /> Reject
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Collapsed Technical Details Footer */}
                <div className="prop-tech-foot">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "0 4px", fontSize: 11.5, color: "#64748B", gap: 3 }}
                    onClick={() => setExpandedOpsId(isOpsOpen ? null : p.id)}
                    data-testid={`proposal-ops-toggle-${p.id}`}
                  >
                    {isOpsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    <span>Technical details ({p.ops.length} ops)</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "0 5px", color: "#64748B" }}
                    onClick={() => downloadOps(p)}
                    title="Download proposal JSON"
                  >
                    <Download size={12} />
                  </button>
                </div>

                {isOpsOpen && (
                  <div className="prop-ops-list">
                    {opSummaries.map((item) => {
                      const excluded = isPreviewing && excludedOpIndices.has(item.index);
                      return (
                        <label
                          key={item.index}
                          className={`prop-op-row ${excluded ? "excluded" : ""}`}
                        >
                          {isPreviewing && (
                            <input
                              type="checkbox"
                              checked={!excluded}
                              onChange={() => onToggleOpIndex(item.index)}
                            />
                          )}
                          <span className="prop-op-num">#{item.index + 1}</span>
                          <span className="prop-op-text">{item.summary}</span>
                        </label>
                      );
                    })}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ alignSelf: "flex-start", fontSize: 11, padding: "0 4px" }}
                      onClick={() => setRawJsonId(showRawJson ? null : p.id)}
                    >
                      {showRawJson ? "Hide raw JSON" : "Show raw JSON"}
                    </button>
                    {showRawJson && (
                      <pre className="prop-ops-json">{JSON.stringify(p.ops, null, 2)}</pre>
                    )}
                  </div>
                )}

                {p.status === "applied" && p.appliedVersion && (
                  <div className="prop-resolved-note">
                    Applied as <code>v{p.appliedVersion}</code> (backup in History).
                  </div>
                )}
                {p.status === "rejected" && (
                  <div className="prop-resolved-note">
                    Rejected{p.rejectReason ? `: ${p.rejectReason}` : "."}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {compareProposal && compareDiff?.ok && (
        <VisualPrCompareModal
          proposal={compareProposal}
          currentVersion={currentVersion}
          diff={compareDiff}
          frameSummaries={extractProposalFrameSummaries(
            doc,
            compareDiff,
            compareProposal.ops,
            compareProposal.impact.affectedFrameIds,
          )}
          initialFrameId={compareState?.initialFrameId}
          readOnly={readOnly}
          busy={busyId !== null}
          isPreviewingOnCanvas={activePreviewId === compareProposal.id}
          onApply={() => void handleApply(compareProposal)}
          onReject={(reason) => void handleReject(compareProposal, reason)}
          onToggleCanvasPreview={() =>
            onPreviewProposal(
              activePreviewId === compareProposal.id ? null : compareProposal,
            )
          }
          onFocusFrameOnCanvas={onFocusFrame}
          onClose={() => setCompareState(null)}
        />
      )}
    </div>
  );
}
