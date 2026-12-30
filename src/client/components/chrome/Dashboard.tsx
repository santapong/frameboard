import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CloudOff,
  ExternalLink,
  FolderOpen,
  Frame,
  GitBranch,
  Layers,
  LayoutTemplate,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { BOARD_LENS_IDS, getRoleLensMeta } from "../../../shared/boardLint.js";
import { isAcceptedBoardFilename } from "../../../shared/fileFormat.js";
import type { BoardLens } from "../../../shared/schema.js";
import { buildSampleBoard } from "../../data/sampleBoard.js";

interface BoardGitHubStatus {
  repo: string | null;
  baseBranch: string | null;
  status: "none" | "linked" | "synced" | "failed";
  lastCommitSha: string | null;
  lastPrUrl: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

interface BoardSummary {
  id: string;
  title: string;
  schemaVersion: number;
  version: number;
  frameCount: number;
  nodeCount: number;
  edgeCount?: number;
  branchCount?: number;
  openCommentCount?: number;
  pendingProposalCount?: number;
  frameTitles?: string[];
  tags?: string[];
  group?: string | null;
  lens?: BoardLens;
  depthScore?: number;
  lintWarnings?: number;
  lintRecommendations?: number;
  github?: BoardGitHubStatus;
  updatedAt: string;
}

interface StarterTemplate {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
}

interface BlueprintCardMeta {
  key: string;
  number: string;
  category: string;
  title: string;
  titleTh: string;
  badge: string;
  summary: string;
}

type GroupByMode = "none" | "group" | "tag" | "github";
type GitHubFilter = "all" | "synced" | "linked" | "failed" | "none";
type SortMode = "updated" | "title" | "items";

interface DashboardProps {
  onOpenBoard: (id: string) => void;
  onOpenDocs?: (section?: string) => void;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function safeGitHubUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https:\/\/github\.com\//.test(url) ? url : null;
}

function getGhStatus(board: BoardSummary): BoardGitHubStatus["status"] {
  return board.github?.status ?? "none";
}

function GitHubBadge({ github }: { github?: BoardGitHubStatus }) {
  const status = github?.status ?? "none";
  const prUrl = safeGitHubUrl(github?.lastPrUrl);
  const shortSha = github?.lastCommitSha ? github.lastCommitSha.slice(0, 7) : null;

  if (status === "synced") {
    return (
      <span className="dash-gh-wrap">
        <span
          className="dash-gh-badge synced"
          title={`Synced to ${github?.repo ?? "GitHub"}${github?.lastSyncedAt ? ` (${new Date(github.lastSyncedAt).toLocaleString()})` : ""}`}
        >
          <CheckCircle2 size={11} />
          <span>Synced{shortSha ? ` · ${shortSha}` : ""}</span>
        </span>
        {prUrl && (
          <a
            href={prUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="dash-gh-pr"
            title="Open latest Pull Request"
            onClick={(e) => e.stopPropagation()}
          >
            PR <ExternalLink size={10} />
          </a>
        )}
      </span>
    );
  }
  if (status === "linked") {
    return (
      <span
        className="dash-gh-badge linked"
        title={`Linked to ${github?.repo ?? "GitHub"} (${github?.baseBranch ?? "main"}) — not pushed yet`}
      >
        <Link2 size={11} />
        <span>Linked</span>
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span
        className="dash-gh-badge failed"
        title={github?.lastError || `Last sync to ${github?.repo ?? "GitHub"} failed`}
      >
        <AlertCircle size={11} />
        <span>Sync failed</span>
      </span>
    );
  }
  return (
    <span className="dash-gh-badge none" title="Open board → GitHub & Tokens to link a repository">
      <CloudOff size={11} />
      <span>Not synced</span>
    </span>
  );
}

export function Dashboard({ onOpenBoard, onOpenDocs }: DashboardProps) {
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [templates, setTemplates] = useState<StarterTemplate[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintCardMeta[]>([]);
  const [tplTab, setTplTab] = useState<"starters" | "blueprints">("starters");
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortMode>("updated");
  const [groupBy, setGroupBy] = useState<GroupByMode>("none");
  const [ghFilter, setGhFilter] = useState<GitHubFilter>("all");
  const [lensFilter, setLensFilter] = useState<"all" | BoardLens>("all");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null);
  const [editingTagBoardId, setEditingTagBoardId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [editingGroupBoardId, setEditingGroupBoardId] = useState<string | null>(null);
  const [groupDraft, setGroupDraft] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, tRes] = await Promise.all([
        fetch("/api/boards"),
        fetch("/api/templates"),
      ]);
      if (!bRes.ok) throw new Error(`Failed to list boards (${bRes.status})`);
      const bData = (await bRes.json()) as { boards: BoardSummary[] };
      setBoards(bData.boards);
      if (tRes.ok) {
        const tData = (await tRes.json()) as {
          templates: StarterTemplate[];
          blueprints?: BlueprintCardMeta[];
        };
        setTemplates(tData.templates ?? []);
        setBlueprints(tData.blueprints ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load boards.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const patchMeta = useCallback(
    async (boardId: string, patch: { tags?: string[]; group?: string | null }) => {
      setSavingMetaId(boardId);
      setError(null);
      try {
        const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/meta`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(patch),
        });
        const body = (await res.json()) as {
          tags?: string[];
          group?: string | null;
          version?: number;
          updatedAt?: string;
          message?: string;
        };
        if (!res.ok) throw new Error(body.message || `Metadata update failed (${res.status})`);
        setBoards((prev) =>
          prev.map((b) =>
            b.id === boardId
              ? {
                  ...b,
                  tags: body.tags ?? b.tags ?? [],
                  group: body.group !== undefined ? body.group : b.group ?? null,
                  version: body.version ?? b.version,
                  updatedAt: body.updatedAt ?? b.updatedAt,
                }
              : b,
          ),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update board metadata.");
      } finally {
        setSavingMetaId(null);
      }
    },
    [],
  );

  const handleAddTags = async (board: BoardSummary) => {
    const incoming = tagDraft
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    setEditingTagBoardId(null);
    setTagDraft("");
    if (incoming.length === 0) return;
    const merged = Array.from(new Set([...(board.tags ?? []), ...incoming])).slice(0, 20);
    await patchMeta(board.id, { tags: merged });
  };

  const handleRemoveTag = async (board: BoardSummary, tag: string) => {
    const next = (board.tags ?? []).filter((t) => t !== tag);
    await patchMeta(board.id, { tags: next });
    if (activeTag === tag) {
      const stillExists = boards.some(
        (b) => (b.id === board.id ? next : b.tags ?? []).includes(tag),
      );
      if (!stillExists) setActiveTag(null);
    }
  };

  const handleSaveGroup = async (board: BoardSummary) => {
    const trimmed = groupDraft.trim();
    setEditingGroupBoardId(null);
    setGroupDraft("");
    const current = board.group ?? "";
    if (trimmed === current) return;
    await patchMeta(board.id, { group: trimmed || null });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Please enter a board title.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/boards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const body = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !body.id) {
        throw new Error(body.message || `Create failed (${res.status})`);
      }
      setTitle("");
      onOpenBoard(body.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartTemplate = async (key: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${encodeURIComponent(key)}/import`, {
        method: "POST",
      });
      const body = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !body.id) throw new Error(body.message || "Could not create from template.");
      onOpenBoard(body.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Template import failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSample = async () => {
    setBusy(true);
    setError(null);
    try {
      const sample = buildSampleBoard("temp_sample");
      const res = await fetch("/api/boards/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document: sample }),
      });
      const body = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !body.id) {
        throw new Error(body.message || `Sample create failed (${res.status})`);
      }
      onOpenBoard(body.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create sample board.");
    } finally {
      setBusy(false);
    }
  };

  const importBoardFile = async (file: File) => {
    if (!isAcceptedBoardFilename(file.name)) {
      setError(`Unsupported file "${file.name}". Use *.frameboard.json, *.fboard, or *.json.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`"${file.name}" is not valid JSON.`);
      }
      const res = await fetch("/api/boards/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document: parsed }),
      });
      const body = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !body.id) {
        throw new Error(body.message || `Import failed (${res.status})`);
      }
      onOpenBoard(body.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importBoardFile(file);
  };

  const handleDelete = async (id: string, boardTitle: string) => {
    if (!window.confirm(`Delete board "${boardTitle}"? You can export a backup first if needed.`)) {
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`Could not delete "${boardTitle}"`);
      setBoards((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const overviewStats = useMemo(() => {
    let frames = 0;
    let items = 0;
    let synced = 0;
    let linked = 0;
    let branches = 0;
    let pendingAi = 0;
    let depthSum = 0;
    let totalWarnings = 0;
    for (const b of boards) {
      frames += b.frameCount;
      items += b.nodeCount;
      branches += b.branchCount ?? 0;
      pendingAi += b.pendingProposalCount ?? 0;
      depthSum += b.depthScore ?? 100;
      totalWarnings += b.lintWarnings ?? 0;
      const st = getGhStatus(b);
      if (st === "synced") synced += 1;
      else if (st === "linked") linked += 1;
    }
    const avgDepth = boards.length > 0 ? Math.round(depthSum / boards.length) : 100;
    return { total: boards.length, frames, items, synced, linked, branches, pendingAi, avgDepth, totalWarnings };
  }, [boards]);

  const allGroups = useMemo(() => {
    const set = new Set<string>();
    for (const b of boards) {
      if (b.group) set.add(b.group);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [boards]);

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of boards) {
      for (const t of b.tags ?? []) {
        map.set(t, (map.get(t) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [boards]);

  const visibleBoards = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = boards.filter((b) => {
      if (ghFilter !== "all" && getGhStatus(b) !== ghFilter) return false;
      if (lensFilter !== "all" && (b.lens ?? "engineering") !== lensFilter) return false;
      if (activeTag && !(b.tags ?? []).includes(activeTag)) return false;
      if (!q) return true;
      const haystack = [
        b.title,
        b.id,
        b.group ?? "",
        ...(b.tags ?? []),
        ...(b.frameTitles ?? []),
        b.github?.repo ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
    if (sortBy === "title") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "items") list.sort((a, b) => b.nodeCount - a.nodeCount || a.title.localeCompare(b.title));
    else list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return list;
  }, [boards, query, ghFilter, lensFilter, activeTag, sortBy]);

  const groupedSections = useMemo(() => {
    if (groupBy === "none") {
      return [{ key: "all", label: "", boards: visibleBoards }];
    }
    if (groupBy === "group") {
      const buckets = new Map<string, BoardSummary[]>();
      for (const b of visibleBoards) {
        const key = b.group?.trim() || "Ungrouped";
        const arr = buckets.get(key) ?? [];
        arr.push(b);
        buckets.set(key, arr);
      }
      return Array.from(buckets.entries())
        .sort(([a], [b]) => {
          if (a === "Ungrouped") return 1;
          if (b === "Ungrouped") return -1;
          return a.localeCompare(b);
        })
        .map(([label, list]) => ({ key: `g:${label}`, label, boards: list }));
    }
    if (groupBy === "tag") {
      const buckets = new Map<string, BoardSummary[]>();
      for (const b of visibleBoards) {
        const tags = b.tags ?? [];
        if (tags.length === 0) {
          const arr = buckets.get("Untagged") ?? [];
          arr.push(b);
          buckets.set("Untagged", arr);
        } else {
          for (const t of tags) {
            const label = `#${t}`;
            const arr = buckets.get(label) ?? [];
            arr.push(b);
            buckets.set(label, arr);
          }
        }
      }
      return Array.from(buckets.entries())
        .sort(([a], [b]) => {
          if (a === "Untagged") return 1;
          if (b === "Untagged") return -1;
          return a.localeCompare(b);
        })
        .map(([label, list]) => ({ key: `t:${label}`, label, boards: list }));
    }
    // groupBy === "github"
    const order: Array<{ status: BoardGitHubStatus["status"]; label: string }> = [
      { status: "synced", label: "Synced to GitHub" },
      { status: "linked", label: "Linked (Not Pushed Yet)" },
      { status: "failed", label: "Sync Failed" },
      { status: "none", label: "Not Synced" },
    ];
    return order
      .map(({ status, label }) => ({
        key: `gh:${status}`,
        label,
        boards: visibleBoards.filter((b) => getGhStatus(b) === status),
      }))
      .filter((s) => s.boards.length > 0);
  }, [groupBy, visibleBoards]);

  const hasFilters = Boolean(query.trim() || ghFilter !== "all" || lensFilter !== "all" || activeTag);

  const renderCard = (board: BoardSummary, keyPrefix: string) => {
    const isSaving = savingMetaId === board.id;
    const isEditingGroup = editingGroupBoardId === board.id;
    const isEditingTag = editingTagBoardId === board.id;
    const frames = board.frameTitles ?? [];
    const extraFrames = Math.max(0, board.frameCount - frames.length);
    const repo = board.github?.repo;

    return (
      <article key={`${keyPrefix}:${board.id}`} className="dash-board-card" data-testid={`board-card-${board.id}`}>
        <div className="dash-card-meta-bar">
          {isEditingGroup ? (
            <input
              autoFocus
              list="fb-group-options"
              className="dash-inline-input"
              placeholder="Group name..."
              value={groupDraft}
              onChange={(e) => setGroupDraft(e.target.value)}
              onBlur={() => void handleSaveGroup(board)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSaveGroup(board);
                } else if (e.key === "Escape") {
                  setEditingGroupBoardId(null);
                  setGroupDraft("");
                }
              }}
              aria-label="Board group"
            />
          ) : (
            <button
              type="button"
              className={`dash-group-pill ${board.group ? "has-group" : ""}`}
              disabled={isSaving}
              onClick={(e) => {
                e.stopPropagation();
                setEditingGroupBoardId(board.id);
                setGroupDraft(board.group ?? "");
              }}
              title="Click to assign or change group"
            >
              <FolderOpen size={11} />
              <span>{board.group || "+ Group"}</span>
            </button>
          )}
          <GitHubBadge github={board.github} />
        </div>

        <div className="dash-board-top" onClick={() => onOpenBoard(board.id)}>
          <h2 className="dash-board-title">{board.title}</h2>
          <div className="dash-frame-preview">
            {frames.length > 0
              ? `${frames.join(" · ")}${extraFrames > 0 ? ` +${extraFrames} more` : ""}`
              : board.frameCount > 0
                ? `${board.frameCount} frame${board.frameCount === 1 ? "" : "s"}`
                : "Empty canvas — click to add frames"}
          </div>
          <div className="dash-board-pills">
            {(() => {
              const roleMeta = getRoleLensMeta(board.lens ?? "engineering");
              const score = board.depthScore ?? 100;
              const warns = board.lintWarnings ?? 0;
              const cls = score >= 80 ? "ok" : score >= 50 ? "warn" : "low";
              return (
                <>
                  <span
                    className="dash-lens-badge"
                    style={{
                      color: roleMeta.accentColor,
                      background: `${roleMeta.accentColor}12`,
                      borderColor: `${roleMeta.accentColor}33`,
                    }}
                    title={roleMeta.label}
                    data-testid={`board-lens-${board.id}`}
                  >
                    {roleMeta.roleCode}
                  </span>
                  <span
                    className={`dash-depth-pill ${cls}`}
                    title={`${roleMeta.scoreLabel}: ${score}% · ${warns} warning(s) · ${board.lintRecommendations ?? 0} tip(s)`}
                    data-testid={`board-depth-${board.id}`}
                  >
                    {roleMeta.shortBadge} {score}%{warns > 0 ? ` · ${warns}!` : ""}
                  </span>
                </>
              );
            })()}
            <span className="dash-meta-pill">{board.frameCount} frames</span>
            <span className="dash-meta-pill">{board.nodeCount} items</span>
            <span className="dash-meta-pill">{board.edgeCount ?? 0} edges</span>
            {Boolean(board.branchCount) && (
              <span className="dash-meta-pill branch" title="Local board branches">
                <GitBranch size={10} /> {board.branchCount}
              </span>
            )}
            {Boolean(board.openCommentCount) && (
              <span className="dash-meta-pill comment" title="Open comment threads">
                <MessageSquare size={10} /> {board.openCommentCount}
              </span>
            )}
            <span className="dash-meta-pill">v{board.version}</span>
            {Boolean(board.pendingProposalCount) && (
              <span className="dash-meta-pill warn">
                {board.pendingProposalCount} AI pending
              </span>
            )}
          </div>
        </div>

        <div className="dash-tags-row">
          {(board.tags ?? []).map((tag) => (
            <span key={tag} className="dash-tag-chip">
              <button
                type="button"
                className="dash-tag-filter-btn"
                onClick={() => setActiveTag((cur) => (cur === tag ? null : tag))}
                title={`Filter by #${tag}`}
              >
                #{tag}
              </button>
              <button
                type="button"
                className="dash-tag-remove"
                disabled={isSaving}
                onClick={() => void handleRemoveTag(board, tag)}
                aria-label={`Remove tag ${tag}`}
              >
                <X size={10} />
              </button>
            </span>
          ))}
          {isEditingTag ? (
            <input
              autoFocus
              className="dash-inline-input dash-tag-input"
              placeholder="tag1, tag2"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onBlur={() => void handleAddTags(board)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddTags(board);
                } else if (e.key === "Escape") {
                  setEditingTagBoardId(null);
                  setTagDraft("");
                }
              }}
              aria-label="Add tags"
            />
          ) : (
            <button
              type="button"
              className="dash-tag-add"
              disabled={isSaving}
              onClick={() => {
                setEditingTagBoardId(board.id);
                setTagDraft("");
              }}
              title="Add tag (comma-separated allowed)"
            >
              <Tag size={10} /> + tag
            </button>
          )}
        </div>

        <div className="dash-board-footer">
          <div className="dash-footer-meta">
            <span className="dash-board-time">{relativeTime(board.updatedAt)}</span>
            {repo && (
              <span className="dash-repo-slug" title={repo}>
                {repo}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => void handleDelete(board.id, board.title)}
              title="Delete board"
            >
              <Trash2 size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onOpenBoard(board.id)}
            >
              Open
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className="dash-shell"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        e.preventDefault();
        setDragOver(false);
        void importBoardFile(file);
      }}
      style={dragOver ? { outline: "2px dashed var(--accent)", outlineOffset: "-12px" } : undefined}
    >
      <datalist id="fb-group-options">
        {allGroups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      <header className="dash-hero">
        <div className="brand-mark">
          <div className="brand-icon">
            <Frame size={18} />
          </div>
          <div>
            <h1 className="brand-title">Frameboard</h1>
            <p className="brand-subtitle">
              Formal frames, cloud architecture &amp; human + AI collaborative boards
            </p>
          </div>
        </div>

        <div className="dash-actions">
          {onOpenDocs && (
            <button
              type="button"
              className="btn"
              onClick={() => onOpenDocs()}
              data-testid="open-docs-btn"
              title="Open Frameboard Docs & System Design Playbook"
            >
              <BookOpen size={14} />
              <span>Docs &amp; Playbook</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".frameboard.json,.fboard,.json,application/json"
            style={{ display: "none" }}
            onChange={(e) => void handleImportFile(e)}
          />
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            title="Import *.frameboard.json, *.fboard, or *.json (or drop onto page)"
          >
            <Upload size={14} />
            <span>Import File</span>
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void handleCreateSample()}
            data-testid="create-sample-btn"
          >
            <Sparkles size={14} />
            <span>Sample (TH/EN)</span>
          </button>
        </div>
      </header>

      <form className="dash-create-bar" onSubmit={(e) => void handleCreate(e)}>
        <input
          className="text-input"
          placeholder="New board title (e.g., System Architecture v1 or ออกแบบระบบ API)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="new-board-title"
          style={{ flex: 1, height: 38 }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy}
          data-testid="create-board-btn"
          style={{ height: 38, padding: "0 16px" }}
        >
          <Plus size={16} />
          <span>New Board</span>
        </button>
      </form>

      {error && (
        <div className="alert alert-error" data-testid="dashboard-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {!loading && boards.length > 0 && (
        <section className="dash-stats-strip" aria-label="Workspace overview" data-testid="dash-stats-strip">
          <div className="dash-stat-card">
            <span className="dash-stat-label">Boards</span>
            <span className="dash-stat-val">{overviewStats.total}</span>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Frames</span>
            <span className="dash-stat-val">{overviewStats.frames}</span>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Components</span>
            <span className="dash-stat-val">{overviewStats.items}</span>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">GitHub Synced</span>
            <span className={`dash-stat-val ${overviewStats.synced > 0 ? "ok" : ""}`}>
              {overviewStats.synced}
              {overviewStats.linked > 0 && (
                <span className="dash-stat-sub"> (+{overviewStats.linked} linked)</span>
              )}
            </span>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Branches</span>
            <span className="dash-stat-val">{overviewStats.branches}</span>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Avg Depth</span>
            <span
              className={`dash-stat-val ${overviewStats.avgDepth >= 80 ? "ok" : overviewStats.avgDepth >= 50 ? "warn" : ""}`}
            >
              {overviewStats.avgDepth}%
            </span>
          </div>
          <div className={`dash-stat-card ${overviewStats.totalWarnings > 0 ? "highlight-warn" : ""}`}>
            <span className="dash-stat-label">Warnings</span>
            <span className={`dash-stat-val ${overviewStats.totalWarnings > 0 ? "warn" : "ok"}`}>
              {overviewStats.totalWarnings}
            </span>
          </div>
          <div className={`dash-stat-card ${overviewStats.pendingAi > 0 ? "highlight-warn" : ""}`}>
            <span className="dash-stat-label">Pending AI</span>
            <span className={`dash-stat-val ${overviewStats.pendingAi > 0 ? "warn" : ""}`}>
              {overviewStats.pendingAi}
            </span>
          </div>
        </section>
      )}

      {(templates.length > 0 || blueprints.length > 0) && (
        <section className="dash-section">
          <div className="dash-section-head">
            <div className="dash-head-left">
              <span className="dash-section-title">
                <LayoutTemplate size={14} /> Templates
              </span>
              <div className="dash-segmented" role="tablist" aria-label="Template catalog">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tplTab === "starters"}
                  className={`dash-seg-btn ${tplTab === "starters" ? "active" : ""}`}
                  onClick={() => setTplTab("starters")}
                  data-testid="tpl-tab-starters"
                >
                  App Starters ({templates.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tplTab === "blueprints"}
                  className={`dash-seg-btn ${tplTab === "blueprints" ? "active" : ""}`}
                  onClick={() => setTplTab("blueprints")}
                  data-testid="tpl-tab-blueprints"
                >
                  System Design Blueprints ({blueprints.length})
                </button>
              </div>
            </div>
            {onOpenDocs && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onOpenDocs("playbook")}
                data-testid="dash-playbook-link"
              >
                Read full playbook <ArrowRight size={12} />
              </button>
            )}
          </div>
          <div className="dash-tpl-grid">
            {tplTab === "starters"
              ? templates.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    className="dash-tpl-card"
                    disabled={busy}
                    onClick={() => void handleStartTemplate(tpl.key)}
                    data-testid={`tpl-${tpl.key}`}
                  >
                    <div className="dash-tpl-top">
                      <span className="dash-tpl-badge">{tpl.badge}</span>
                      <ArrowRight size={13} color="#64748B" />
                    </div>
                    <div className="dash-tpl-title">{tpl.title}</div>
                    <div className="dash-tpl-sub">{tpl.subtitle}</div>
                  </button>
                ))
              : blueprints.map((bp) => (
                  <button
                    key={bp.key}
                    type="button"
                    className="dash-tpl-card is-blueprint"
                    disabled={busy}
                    onClick={() => void handleStartTemplate(bp.key)}
                    data-testid={`tpl-${bp.key}`}
                  >
                    <div className="dash-tpl-top">
                      <span className="dash-tpl-badge is-bp">
                        {bp.number} · {bp.badge}
                      </span>
                      <ArrowRight size={13} color="#2563EB" />
                    </div>
                    <div className="dash-tpl-title">{bp.title}</div>
                    <div className="dash-tpl-sub">{bp.titleTh}</div>
                  </button>
                ))}
          </div>
        </section>
      )}

      <section className="dash-section">
        <div className="dash-section-head">
          <div className="dash-head-left">
            <span className="dash-section-title">
              <Layers size={14} /> Your Boards ({visibleBoards.length}
              {visibleBoards.length !== boards.length ? ` / ${boards.length}` : ""})
            </span>
            <div className="dash-segmented" role="group" aria-label="Group boards by">
              {(
                [
                  ["none", "Flat"],
                  ["group", "Group"],
                  ["tag", "Tag"],
                  ["github", "GitHub"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`dash-seg-btn ${groupBy === mode ? "active" : ""}`}
                  onClick={() => setGroupBy(mode)}
                  data-testid={`group-by-${mode}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="dash-filter-row">
            <div className="dash-search-wrap">
              <Search size={13} color="#94A3B8" />
              <input
                className="dash-search-input"
                placeholder="Search title, tag, group..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="dash-search-input"
              />
            </div>
            <select
              className="text-input"
              style={{ width: 132, height: 32, fontSize: 12 }}
              value={ghFilter}
              onChange={(e) => setGhFilter(e.target.value as GitHubFilter)}
              aria-label="Filter by GitHub sync status"
              data-testid="dash-gh-filter"
            >
              <option value="all">All sync states</option>
              <option value="synced">Synced</option>
              <option value="linked">Linked</option>
              <option value="failed">Sync failed</option>
              <option value="none">Not synced</option>
            </select>
            <select
              className="text-input"
              style={{ width: 124, height: 32, fontSize: 12 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="Sort boards"
            >
              <option value="updated">Recent first</option>
              <option value="title">Name A–Z</option>
              <option value="items">Most items</option>
            </select>
          </div>
        </div>

        {boards.length > 0 && (
          <div className="dash-tag-bar" data-testid="dash-tag-bar">
            <button
              type="button"
              className={`dash-filter-chip ${lensFilter === "all" ? "active" : ""}`}
              onClick={() => setLensFilter("all")}
              data-testid="dash-lens-filter-all"
            >
              All Roles
            </button>
            {BOARD_LENS_IDS.map((id) => {
              const m = getRoleLensMeta(id);
              const count = boards.filter((b) => (b.lens ?? "engineering") === id).length;
              return (
                <button
                  key={id}
                  type="button"
                  className={`dash-filter-chip ${lensFilter === id ? "active" : ""}`}
                  style={
                    lensFilter === id
                      ? { borderColor: m.accentColor, color: m.accentColor, background: `${m.accentColor}12` }
                      : undefined
                  }
                  onClick={() => setLensFilter((cur) => (cur === id ? "all" : id))}
                  title={m.label}
                  data-testid={`dash-lens-filter-${id}`}
                >
                  {m.roleCode} <span className="dash-chip-count">{count}</span>
                </button>
              );
            })}
            {tagCounts.length > 0 && (
              <>
                <span style={{ color: "var(--border-default)", margin: "0 2px" }}>|</span>
                <button
                  type="button"
                  className={`dash-filter-chip ${activeTag === null ? "active" : ""}`}
                  onClick={() => setActiveTag(null)}
                >
                  All tags
                </button>
                {tagCounts.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    className={`dash-filter-chip ${activeTag === tag ? "active" : ""}`}
                    onClick={() => setActiveTag((cur) => (cur === tag ? null : tag))}
                  >
                    #{tag} <span className="dash-chip-count">{count}</span>
                  </button>
                ))}
              </>
            )}
            {hasFilters && (
              <button
                type="button"
                className="dash-clear-filters"
                onClick={() => {
                  setQuery("");
                  setGhFilter("all");
                  setLensFilter("all");
                  setActiveTag(null);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="empty-state">Loading boards...</div>
        ) : visibleBoards.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: "0 0 6px", fontWeight: 600, color: "var(--ink-primary)" }}>
              {hasFilters ? "No matching boards" : "No boards yet"}
            </p>
            <p style={{ margin: 0, fontSize: 13 }}>
              {hasFilters
                ? "Try clearing your search, tag, or GitHub sync filter."
                : "Create a blank board, import a .frameboard.json file, or click a starter template above."}
            </p>
          </div>
        ) : (
          <div className="dash-groups-stack">
            {groupedSections.map((section) => (
              <div key={section.key} className="dash-group-section">
                {section.label && (
                  <div className="dash-group-heading">
                    <span>{section.label}</span>
                    <span className="dash-group-count">{section.boards.length}</span>
                  </div>
                )}
                <div className="dash-board-grid">
                  {section.boards.map((board) => renderCard(board, section.key))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
