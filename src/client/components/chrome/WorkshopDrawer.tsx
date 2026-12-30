import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  ThumbsUp,
  Timer,
} from "lucide-react";
import type {
  BoardDocument,
  BoardNode,
  CommentThread,
  TimerState,
  VotingSession,
} from "../../../shared/schema.js";
import { generateId } from "../nodes/registry.js";

export type WorkshopSubTab = "comments" | "voting" | "timer";

interface WorkshopDrawerProps {
  doc: BoardDocument;
  subTab: WorkshopSubTab;
  readOnly?: boolean;
  onSubTabChange: (tab: WorkshopSubTab) => void;
  selectedNodeId: string | null;
  timer: TimerState | null;
  remainingMs: number;
  onCommit: (nextDoc: BoardDocument) => void;
  onJumpToNode: (nodeId: string) => void;
  onTimerAction: (action: "start" | "pause" | "reset", durationMs?: number) => Promise<void>;
  onClose: () => void;
}

function getNodeTitle(n: BoardNode): string {
  if (n.kind === "sticky") return n.data.text.slice(0, 32) || "Sticky";
  return (n.data as { title?: string }).title || n.kind;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function WorkshopDrawer({
  doc,
  subTab,
  readOnly = false,
  onSubTabChange: setSubTab,
  selectedNodeId,
  timer,
  remainingMs,
  onCommit,
  onJumpToNode,
  onTimerAction,
  onClose,
}: WorkshopDrawerProps) {
  const [author, setAuthor] = useState("Santapong");
  const [commentText, setCommentText] = useState("");
  const [pinToSelected, setPinToSelected] = useState(true);
  const [voterName, setVoterName] = useState("Santapong");

  const comments: CommentThread[] = doc.comments ?? [];
  const voting: VotingSession = doc.voting ?? {
    active: false,
    maxVotesPerPerson: 3,
    votesByVoter: {},
  };

  const addComment = () => {
    const text = commentText.trim();
    const who = author.trim() || "Member";
    if (!text) return;
    const item: CommentThread = {
      id: generateId("cmt"),
      targetId: pinToSelected && selectedNodeId ? selectedNodeId : undefined,
      author: who,
      text,
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    onCommit({ ...doc, comments: [item, ...comments] });
    setCommentText("");
  };

  const toggleResolve = (cid: string) => {
    onCommit({
      ...doc,
      comments: comments.map((c) =>
        c.id === cid ? { ...c, resolved: !c.resolved } : c,
      ),
    });
  };

  const deleteComment = (cid: string) => {
    onCommit({
      ...doc,
      comments: comments.filter((c) => c.id !== cid),
    });
  };

  const myVotes = voting.votesByVoter[voterName.trim() || "Member"] ?? [];
  const voteCounts = new Map<string, number>();
  for (const list of Object.values(voting.votesByVoter)) {
    for (const tid of list) {
      voteCounts.set(tid, (voteCounts.get(tid) ?? 0) + 1);
    }
  }

  const toggleVoteTarget = (targetId: string) => {
    const voter = voterName.trim() || "Member";
    const current = voting.votesByVoter[voter] ?? [];
    if (current.length >= voting.maxVotesPerPerson) return;
    onCommit({
      ...doc,
      voting: {
        ...voting,
        votesByVoter: {
          ...voting.votesByVoter,
          [voter]: [...current, targetId],
        },
      },
    });
  };

  const unvoteTarget = (targetId: string) => {
    const voter = voterName.trim() || "Member";
    const current = voting.votesByVoter[voter] ?? [];
    const idx = current.indexOf(targetId);
    if (idx === -1) return;
    const next = [...current];
    next.splice(idx, 1);
    onCommit({
      ...doc,
      voting: {
        ...voting,
        votesByVoter: { ...voting.votesByVoter, [voter]: next },
      },
    });
  };

  const votableNodes = doc.nodes.filter(
    (n) => n.kind === "card" || n.kind === "sticky" || n.kind === "frame",
  );

  return (
    <div className="drawer-section">
      <div className="panel-header">
        <span>Workshop</span>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title="Collapse sidebar"
        >
          ×
        </button>
      </div>

      <div className="subtab-row">
        <button
          type="button"
          className={`subtab-btn ${subTab === "comments" ? "active" : ""}`}
          onClick={() => setSubTab("comments")}
        >
          <MessageSquare size={12} /> Comments
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === "voting" ? "active" : ""}`}
          onClick={() => setSubTab("voting")}
        >
          <ThumbsUp size={12} /> Vote
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === "timer" ? "active" : ""}`}
          onClick={() => setSubTab("timer")}
        >
          <Timer size={12} /> Timer
        </button>
      </div>

      <div className="drawer-scroll">
        {subTab === "comments" && (
          <>
            {!readOnly && (
              <>
                <input
                  className="mini-input"
                  placeholder="Your name"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                />
                <textarea
                  className="mini-input"
                  style={{ minHeight: 56, resize: "vertical" }}
                  placeholder="Add a pinned comment (TH/EN)..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                />
                {selectedNodeId && (
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--ink-secondary)" }}>
                    <input
                      type="checkbox"
                      checked={pinToSelected}
                      onChange={(e) => setPinToSelected(e.target.checked)}
                    />
                    Pin to selected item
                  </label>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={addComment}>
                  Post comment
                </button>
              </>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              {comments.length === 0 ? (
                <div className="drawer-empty">No comments yet.</div>
              ) : (
                comments.map((c) => {
                  const targetNode = c.targetId
                    ? doc.nodes.find((n) => n.id === c.targetId)
                    : undefined;
                  return (
                    <div
                      key={c.id}
                      className={`rev-item ${c.resolved ? "is-resolved" : ""}`}
                      style={{ opacity: c.resolved ? 0.65 : 1 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: 11.5 }}>{c.author}</strong>
                        {!readOnly && (
                          <div style={{ display: "flex", gap: 4 }}>
                            <button
                              type="button"
                              className="mini-icon-btn"
                              onClick={() => toggleResolve(c.id)}
                              title={c.resolved ? "Reopen" : "Resolve"}
                            >
                              {c.resolved ? (
                                <CheckCircle2 size={13} color="#059669" />
                              ) : (
                                <Circle size={13} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="mini-icon-btn danger"
                              onClick={() => deleteComment(c.id)}
                              title="Delete"
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: 12, lineHeight: 1.45, marginTop: 4 }}>
                        {c.text}
                      </div>
                      {targetNode && (
                        <button
                          type="button"
                          className="prop-frame-chip"
                          style={{ marginTop: 6 }}
                          onClick={() => onJumpToNode(targetNode.id)}
                        >
                          ↳ {getNodeTitle(targetNode)}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {subTab === "voting" && (
          <>
            {!readOnly && (
              <>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${voting.active ? "btn-danger" : "btn-primary"}`}
                    style={{ flex: 1 }}
                    onClick={() =>
                      onCommit({
                        ...doc,
                        voting: { ...voting, active: !voting.active },
                      })
                    }
                  >
                    {voting.active ? "End Voting" : "Start Voting"}
                  </button>
                  <select
                    className="mini-input"
                    style={{ flex: "0 0 70px" }}
                    value={voting.maxVotesPerPerson}
                    onChange={(e) =>
                      onCommit({
                        ...doc,
                        voting: { ...voting, maxVotesPerPerson: Number(e.target.value) },
                      })
                    }
                  >
                    {[1, 3, 5, 10].map((m) => (
                      <option key={m} value={m}>
                        {m} dots
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  className="mini-input"
                  placeholder="Voter name"
                  value={voterName}
                  onChange={(e) => setVoterName(e.target.value)}
                />
                <div className="drawer-hint">
                  Your votes: <strong>{myVotes.length}/{voting.maxVotesPerPerson}</strong>
                </div>
              </>
            )}

            {votableNodes.map((n) => {
              const total = voteCounts.get(n.id) ?? 0;
              const mine = myVotes.filter((v) => v === n.id).length;
              return (
                <div key={n.id} className="rev-item" style={{ padding: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 0, justifyContent: "flex-start", overflow: "hidden", textOverflow: "ellipsis" }}
                      onClick={() => onJumpToNode(n.id)}
                    >
                      {getNodeTitle(n)}
                    </button>
                    <span className="fb-tag">{total} votes</span>
                  </div>
                  {!readOnly && voting.active && (
                    <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                        disabled={myVotes.length >= voting.maxVotesPerPerson}
                        onClick={() => toggleVoteTarget(n.id)}
                      >
                        +1 Vote
                      </button>
                      {mine > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => unvoteTarget(n.id)}
                        >
                          −1 ({mine})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {subTab === "timer" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="timer-display" data-testid="workshop-timer-display">
              {formatClock(remainingMs)}
            </div>
            <div className="drawer-hint">
              Server-synced UTC countdown (<code>endsAt</code>). Reloading tabs stays in sync.
            </div>
            {!readOnly && (
              <>
                <div style={{ display: "flex", gap: 6 }}>
                  {[5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className="btn btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => void onTimerAction("reset", mins * 60 * 1000)}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {timer?.running ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => void onTimerAction("pause")}
                    >
                      <Pause size={13} /> Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => void onTimerAction("start")}
                      data-testid="timer-start-btn"
                    >
                      <Play size={13} /> Start
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void onTimerAction("reset", timer?.durationMs ?? 300000)}
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
