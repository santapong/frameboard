import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";

interface RevisionSummary {
  id: string;
  boardId: string;
  version: number;
  source: string;
  summary: string;
  frameCount: number;
  nodeCount: number;
  createdAt: string;
}

interface HistoryDrawerProps {
  boardId: string;
  currentVersion: number;
  readOnly?: boolean;
  onRestored: () => Promise<void>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function HistoryDrawer({
  boardId,
  currentVersion,
  readOnly = false,
  onRestored,
  onNotify,
  onClose,
}: HistoryDrawerProps) {
  const [revisions, setRevisions] = useState<RevisionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/revisions`);
      if (!res.ok) throw new Error(`Could not load history (${res.status})`);
      const data = (await res.json()) as { revisions: RevisionSummary[] };
      setRevisions(data.revisions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history.");
    } finally {
      setLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    void load();
  }, [load, currentVersion]);

  const handleRestore = async (rev: RevisionSummary) => {
    setBusyId(rev.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/boards/${encodeURIComponent(boardId)}/revisions/${encodeURIComponent(rev.id)}/restore`,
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
      if (!res.ok) {
        throw new Error(body.message || `Restore failed (${res.status})`);
      }
      await onRestored();
      onNotify(`Restored v${rev.version} as v${body.version ?? currentVersion + 1}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="drawer-section">
      <div className="panel-header">
        <span>History ({revisions.length})</span>
        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Collapse sidebar">
            ×
          </button>
        </div>
      </div>
      <div className="drawer-scroll">
        <p className="drawer-hint">
          Retains last 30 manual/patch snapshots plus all <code>pre-apply</code> &amp;{" "}
          <code>pre-restore</code> backups.
        </p>
        {error && <div className="alert alert-error" style={{ padding: 8, fontSize: 12 }}>{error}</div>}
        {loading ? (
          <div className="drawer-empty">Loading snapshots...</div>
        ) : revisions.length === 0 ? (
          <div className="drawer-empty">
            No saved snapshots yet. Edits and AI proposal applies automatically record snapshots here.
          </div>
        ) : (
          revisions.map((rev) => (
            <div key={rev.id} className="rev-item" data-testid={`rev-item-${rev.id}`}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <span className="rev-version">v{rev.version}</span>
                <span className={`rev-source ${rev.source.startsWith("pre-") ? "is-protected" : ""}`}>
                  {rev.source}
                </span>
              </div>
              <div className="rev-summary">{rev.summary}</div>
              <div className="rev-meta">
                <span>
                  {rev.frameCount}f · {rev.nodeCount} items
                </span>
                <span>{new Date(rev.createdAt).toLocaleTimeString()}</span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: "100%", marginTop: 6 }}
                  disabled={busyId !== null}
                  onClick={() => void handleRestore(rev)}
                >
                  <RotateCcw size={12} />
                  <span>{busyId === rev.id ? "Restoring..." : `Restore v${rev.version}`}</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
