import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, GitBranch, GitMerge, Plus, X } from "lucide-react";
import type { ConflictResolutionChoice, MergePreviewResult } from "../../../shared/branchMerge.js";

interface BranchItem {
  name: string;
  isMain: boolean;
  version: number;
  baseVersion: number;
  createdBy: string;
  updatedAt: string;
  nodeCount: number;
}

interface BranchModalProps {
  boardId: string;
  activeBranch: string;
  readOnly?: boolean;
  onSwitchBranch: (branchName: string) => void;
  onMerged: (targetBranch: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function BranchModal({
  boardId,
  activeBranch,
  readOnly = false,
  onSwitchBranch,
  onMerged,
  onNotify,
  onClose,
}: BranchModalProps) {
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [newName, setNewName] = useState("");
  const [sourceBranch, setSourceBranch] = useState(activeBranch === "main" ? "" : activeBranch);
  const [targetBranch, setTargetBranch] = useState("main");
  const [preview, setPreview] = useState<MergePreviewResult | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, ConflictResolutionChoice>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/branches`);
    if (!res.ok) return;
    const data = (await res.json()) as { branches: BranchItem[] };
    setBranches(data.branches ?? []);
    if (data.branches.length > 1) {
      const nonMain = data.branches.find((b) => b.name !== "main");
      if (nonMain) setSourceBranch((cur) => cur || nonMain.name);
    }
  }, [boardId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/branches`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: trimmed, fromBranch: activeBranch }),
      });
      const body = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(body.message || "Could not create branch.");
      setNewName("");
      onNotify(`Created branch "${trimmed}" from "${activeBranch}"`);
      await load();
      onSwitchBranch(trimmed);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewMerge = async () => {
    if (!sourceBranch || sourceBranch === targetBranch) {
      setErr("Pick two different branches to merge.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/branches/merge-preview`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceBranch, targetBranch, resolutions }),
      });
      const body = (await res.json()) as MergePreviewResult & { message?: string };
      if (!res.ok) throw new Error(body.message || "Preview failed.");
      setPreview(body);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyMerge = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/branches/merge`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceBranch, targetBranch, resolutions }),
      });
      const body = (await res.json()) as { message?: string; version?: number; preview?: MergePreviewResult };
      if (res.status === 409 && body.preview) {
        setPreview(body.preview);
        setErr(body.message || "Resolve conflicts before merging.");
        return;
      }
      if (!res.ok) throw new Error(body.message || "Merge failed.");
      onNotify(`Merged "${sourceBranch}" into "${targetBranch}" (v${body.version})`);
      await onMerged(targetBranch);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyForAgent = async () => {
    if (!preview) return;
    try {
      await navigator.clipboard.writeText(preview.agentPrompt);
      onNotify("Copied conflict report for AI agent");
    } catch {
      setErr("Clipboard permission denied. Copy manually from the conflict list.");
    }
  };

  const allResolved =
    preview !== null &&
    (preview.conflicts.length === 0
      ? preview.clean
      : preview.conflicts.every((c) => resolutions[c.id] === "ours" || resolutions[c.id] === "theirs"));

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="branch-modal">
      <div className="modal-card" style={{ width: 600, maxWidth: "calc(100vw - 24px)" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 14 }}>
            <GitBranch size={15} /> Board Branches &amp; 3-Way Semantic Merge
          </span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {err && <div className="conflict-banner" style={{ margin: "8px 0" }}>{err}</div>}

        {!readOnly && (
          <div className="prop-group" style={{ marginTop: 10 }}>
            <span className="prop-label">Create branch from <code>{activeBranch}</code></span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="text-input"
                placeholder="develop, feat/human-x, agent/codex-y"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                data-testid="new-branch-input"
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={busy || !newName.trim()}
                onClick={() => void handleCreate()}
                data-testid="create-branch-btn"
              >
                <Plus size={13} /> Fork
              </button>
            </div>
          </div>
        )}

        <div className="prop-group" style={{ marginTop: 12 }}>
          <span className="prop-label">Branches ({branches.length})</span>
          <div className="branch-list">
            {branches.map((b) => {
              const isActive = b.name === activeBranch;
              return (
                <div key={b.name} className={`branch-row ${isActive ? "active" : ""}`}>
                  <div style={{ fontSize: 12.5 }}>
                    <code style={{ fontWeight: 700 }}>{b.name}</code>{" "}
                    <span style={{ color: "var(--ink-muted)", fontSize: 11 }}>
                      v{b.version} · {b.nodeCount} items · by {b.createdBy}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${isActive ? "" : "btn-primary"}`}
                    disabled={isActive}
                    onClick={() => {
                      onSwitchBranch(b.name);
                      onClose();
                    }}
                  >
                    {isActive ? "Active" : "Switch"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {!readOnly && (
        <div className="prop-group" style={{ marginTop: 14, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
          <span className="prop-label">3-Way Semantic Merge</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="text-input"
              style={{ flex: 1, minWidth: 140 }}
              value={sourceBranch}
              onChange={(e) => { setSourceBranch(e.target.value); setPreview(null); setResolutions({}); }}
            >
              <option value="">Source branch…</option>
              {branches.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
            </select>
            <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>→</span>
            <select
              className="text-input"
              style={{ flex: 1, minWidth: 140 }}
              value={targetBranch}
              onChange={(e) => { setTargetBranch(e.target.value); setPreview(null); setResolutions({}); }}
            >
              {branches.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy || !sourceBranch || sourceBranch === targetBranch}
              onClick={() => void handlePreviewMerge()}
              data-testid="preview-merge-btn"
            >
              Preview
            </button>
          </div>

          {preview && (
            <div className="merge-preview-box" data-testid="merge-preview-box">
              {preview.conflicts.length === 0 && preview.clean ? (
                <div style={{ fontSize: 12.5, color: "#047857", display: "flex", alignItems: "center", gap: 6 }}>
                  <Check size={14} /> Clean 3-way merge! Auto-merged <strong>{preview.autoMergedCount}</strong> item(s).
                </div>
              ) : preview.conflicts.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "#DC2626", display: "flex", alignItems: "center", gap: 6 }}>
                  <AlertTriangle size={14} /> {preview.validationError || "Merge failed schema validation."}
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "#B45309", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <AlertTriangle size={14} /> {preview.conflicts.length} semantic conflict(s) · {preview.autoMergedCount} auto-merged
                    </span>
                    <button type="button" className="btn btn-sm" onClick={copyForAgent}>
                      <Copy size={12} /> Copy for AI Agent
                    </button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto" }}>
                    {preview.conflicts.map((c) => {
                      const picked = resolutions[c.id];
                      return (
                        <div key={c.id} className="conflict-item">
                          <div style={{ fontSize: 12, fontWeight: 600 }}>
                            {c.label} <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>({c.fields.join(", ")})</span>
                          </div>
                          <div className="conflict-sides">
                            <button
                              type="button"
                              className={`conflict-side-btn ${picked === "ours" ? "active" : ""}`}
                              onClick={() => setResolutions((r) => ({ ...r, [c.id]: "ours" }))}
                            >
                              <strong>Ours ({targetBranch}):</strong> {c.oursSummary}
                            </button>
                            <button
                              type="button"
                              className={`conflict-side-btn ${picked === "theirs" ? "active" : ""}`}
                              onClick={() => setResolutions((r) => ({ ...r, [c.id]: "theirs" }))}
                            >
                              <strong>Theirs ({sourceBranch}):</strong> {c.theirsSummary}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={busy || !allResolved}
                  onClick={() => void handleApplyMerge()}
                  data-testid="apply-merge-btn"
                >
                  <GitMerge size={13} /> Apply Merge into {targetBranch}
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
