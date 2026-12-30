import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Download,
  Eye,
  FileCode2,
  GitBranch,
  GitPullRequest,
  History,
  Keyboard,
  Layers,
  Play,
  Redo2,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { getRoleLensMeta } from "../../../shared/boardLint.js";
import { toFrameboardFilename } from "../../../shared/fileFormat.js";
import type { BoardLens } from "../../../shared/schema.js";
import type { RemotePeer } from "../../hooks/usePresence.js";
import { PresenceBar } from "./PresenceBar.js";

type MenuId = "file" | "edit" | "view" | "share" | null;

interface DrawioMenubarProps {
  boardId: string;
  boardTitle: string;
  activeBranch: string;
  version: number;
  readOnly: boolean;
  saveCls: string;
  saveText: string;
  canSave: boolean;
  canUndo: boolean;
  canRedo: boolean;
  specMode: boolean;
  pendingProposals: number;
  lintWarnings?: number;
  lintRecommendations?: number;
  depthScore?: number;
  lens?: BoardLens;
  lintOpen?: boolean;
  previewActive?: boolean;
  timerText: string | null;
  peers: RemotePeer[];
  selfPeerId: string;
  onBack: () => void;
  onTitleChange: (title: string) => void;
  onComposing: (composing: boolean) => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSearch: () => void;
  onToggleSpec: () => void;
  onToggleLint?: () => void;
  onPresent: () => void;
  onToggleMiniMap: () => void;
  onOpenShortcuts: () => void;
  onOpenDocs?: (section?: string) => void;
  onOpenHistory: () => void;
  onOpenProposals: () => void;
  onOpenTimer: () => void;
  onOpenBranches: () => void;
  onOpenIntegrations: () => void;
  onCopyShareUrl: (mode: "readonly" | "edit") => void;
  onJumpToPeer: (peer: RemotePeer) => void;
}

/**
 * Compact draw.io-style 2-tier workspace header:
 * - Row 1: Boards · Editable Title · Save Status · Branch Chip | Presence · Save
 * - Row 2: Clean File / Edit / View / Share menus (eliminates 14-button toolbar clutter)
 */
export function DrawioMenubar(props: DrawioMenubarProps) {
  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [openMenu]);

  const run = (fn: () => void) => () => {
    setOpenMenu(null);
    fn();
  };

  const dlFilename = toFrameboardFilename(props.boardTitle, "json", props.boardId);

  return (
    <header ref={barRef} className="drawio-header" data-testid="drawio-header">
      <div className="drawio-row-main">
        <div className="drawio-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={props.onBack}
            title="All boards"
            style={{ padding: "4px 7px" }}
          >
            <ArrowLeft size={15} />
          </button>
          <input
            className="board-title-input"
            value={props.boardTitle}
            readOnly={props.readOnly}
            onChange={(e) => {
              if (!props.readOnly) props.onTitleChange(e.target.value);
            }}
            onCompositionStart={() => props.onComposing(true)}
            onCompositionEnd={() => props.onComposing(false)}
            aria-label="Board title"
          />
          {props.readOnly ? (
            <span className="readonly-pill" data-testid="readonly-pill">
              <Eye size={12} /> Read-only
            </span>
          ) : (
            <span className={`status-pill ${props.saveCls}`} data-testid="save-status">
              {props.saveText}
            </span>
          )}
          <button
            type="button"
            className="branch-chip"
            onClick={props.onOpenBranches}
            title="Switch branch, create branch, or run 3-way semantic merge"
            data-testid="branch-chip-btn"
          >
            <GitBranch size={12} />
            <span>{props.activeBranch}</span>
          </button>
          {props.pendingProposals > 0 && (
            <button
              type="button"
              className={`pending-pr-pill ${props.previewActive ? "active" : ""}`}
              onClick={props.onOpenProposals}
              title="Open pending AI proposals (Visual PR Mode)"
              data-testid="pending-proposals-pill"
            >
              <GitPullRequest size={12} />
              <span>{props.pendingProposals} AI PR</span>
            </button>
          )}
          {props.timerText &&
            (props.readOnly ? (
              <span className="timer-pill" title="Shared workshop timer (read-only)">
                {props.timerText}
              </span>
            ) : (
              <button
                type="button"
                className="timer-pill"
                onClick={props.onOpenTimer}
                title="Open shared workshop timer"
              >
                {props.timerText}
              </button>
            ))}
        </div>

        <div className="drawio-right">
          <PresenceBar
            peers={props.peers}
            selfPeerId={props.selfPeerId}
            onJumpToPeer={props.onJumpToPeer}
          />
          {!props.readOnly && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={props.onSave}
              disabled={!props.canSave}
              data-testid="save-btn"
            >
              <Save size={13} />
              <span>Save</span>
            </button>
          )}
        </div>
      </div>

      <nav className="drawio-menubar" aria-label="Board menu">
        <div className="drawio-menu-group">
          <div className="drawio-menu-wrap">
            <button
              type="button"
              className={`drawio-menu-btn ${openMenu === "file" ? "active" : ""}`}
              onClick={() => setOpenMenu((m) => (m === "file" ? null : "file"))}
              data-testid="menu-file-btn"
            >
              File
            </button>
            {openMenu === "file" && (
              <div className="drawio-dropdown" data-testid="menu-file-dropdown">
                <button type="button" className="shape-item-btn" onClick={run(props.onBack)}>
                  <ArrowLeft size={13} /> All Boards
                </button>
                {!props.readOnly && (
                  <button type="button" className="shape-item-btn" onClick={run(props.onSave)}>
                    <Save size={13} /> Save Now <span className="menu-kbd">⌘S</span>
                  </button>
                )}
                <div className="ctx-sep" />
                <button type="button" className="shape-item-btn" onClick={run(props.onOpenBranches)}>
                  <GitBranch size={13} /> Branches &amp; Merge…
                </button>
                {!props.readOnly && (
                  <button
                    type="button"
                    className="shape-item-btn"
                    onClick={run(props.onOpenIntegrations)}
                    data-testid="open-integrations-btn"
                  >
                    <GitPullRequest size={13} /> GitHub Sync, Tokens &amp; Audit…
                  </button>
                )}
                <button type="button" className="shape-item-btn" onClick={run(props.onOpenHistory)}>
                  <History size={13} /> Revision History
                </button>
                <div className="ctx-sep" />
                <a
                  className="shape-item-btn"
                  href={`/api/boards/${encodeURIComponent(props.boardId)}/export.frameboard.json`}
                  download={dlFilename}
                  onClick={() => setOpenMenu(null)}
                >
                  <Download size={13} /> Download .frameboard.json
                </a>
                <a
                  className="shape-item-btn"
                  href={`/api/boards/${encodeURIComponent(props.boardId)}/export.md`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setOpenMenu(null)}
                >
                  <FileCode2 size={13} /> Export Markdown Spec
                </a>
              </div>
            )}
          </div>

          <div className="drawio-menu-wrap">
            <button
              type="button"
              className={`drawio-menu-btn ${openMenu === "edit" ? "active" : ""}`}
              onClick={() => setOpenMenu((m) => (m === "edit" ? null : "edit"))}
              data-testid="menu-edit-btn"
            >
              Edit
            </button>
            {openMenu === "edit" && (
              <div className="drawio-dropdown">
                <button
                  type="button"
                  className="shape-item-btn"
                  disabled={props.readOnly || !props.canUndo}
                  onClick={run(props.onUndo)}
                >
                  <Undo2 size={13} /> Undo <span className="menu-kbd">⌘Z</span>
                </button>
                <button
                  type="button"
                  className="shape-item-btn"
                  disabled={props.readOnly || !props.canRedo}
                  onClick={run(props.onRedo)}
                >
                  <Redo2 size={13} /> Redo <span className="menu-kbd">⌘⇧Z</span>
                </button>
                <div className="ctx-sep" />
                <button type="button" className="shape-item-btn" onClick={run(props.onOpenSearch)}>
                  <Search size={13} /> Search Board… <span className="menu-kbd">⌘K</span>
                </button>
                <button type="button" className="shape-item-btn" onClick={run(props.onOpenProposals)}>
                  <GitPullRequest size={13} /> AI Proposals{" "}
                  {props.pendingProposals > 0 && (
                    <span className="menu-kbd" style={{ color: "#B45309" }}>
                      {props.pendingProposals} pending
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="drawio-menu-wrap">
            <button
              type="button"
              className={`drawio-menu-btn ${openMenu === "view" ? "active" : ""}`}
              onClick={() => setOpenMenu((m) => (m === "view" ? null : "view"))}
              data-testid="menu-view-btn"
            >
              View
            </button>
            {openMenu === "view" && (
              <div className="drawio-dropdown">
                <button type="button" className="shape-item-btn" onClick={run(props.onToggleSpec)}>
                  <BookOpen size={13} /> {props.specMode ? "Back to Canvas" : "Spec View"}
                </button>
                <button type="button" className="shape-item-btn" onClick={run(props.onPresent)}>
                  <Play size={13} /> Present Frames
                </button>
                <button type="button" className="shape-item-btn" onClick={run(props.onToggleMiniMap)}>
                  <Layers size={13} /> Toggle MiniMap
                </button>
                <div className="ctx-sep" />
                <button type="button" className="shape-item-btn" onClick={run(props.onOpenShortcuts)}>
                  <Keyboard size={13} /> Keyboard Shortcuts
                </button>
                {props.onOpenDocs && (
                  <button
                    type="button"
                    className="shape-item-btn"
                    onClick={run(() => props.onOpenDocs?.())}
                  >
                    <BookOpen size={13} /> Docs &amp; System Playbook
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="drawio-menu-wrap">
            <button
              type="button"
              className={`drawio-menu-btn ${openMenu === "share" ? "active" : ""}`}
              onClick={() => setOpenMenu((m) => (m === "share" ? null : "share"))}
              data-testid="share-btn"
            >
              Share
            </button>
            {openMenu === "share" && (
              <div className="drawio-dropdown" data-testid="share-popover">
                <button
                  type="button"
                  className="shape-item-btn"
                  onClick={run(() => props.onCopyShareUrl("readonly"))}
                  data-testid="copy-readonly-link"
                >
                  <Eye size={13} /> Copy Read-Only Link
                </button>
                <button
                  type="button"
                  className="shape-item-btn"
                  onClick={run(() => props.onCopyShareUrl("edit"))}
                  data-testid="copy-edit-link"
                >
                  <Share2 size={13} /> Copy Editable Link
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="drawio-menu-hints">
          {props.onToggleLint && (() => {
            const lensMeta = getRoleLensMeta(props.lens ?? "engineering");
            return (
              <button
                type="button"
                className={`lint-health-btn ${props.lintOpen ? "active" : ""} ${(props.lintWarnings ?? 0) > 0 ? "has-warn" : ""}`}
                onClick={props.onToggleLint}
                title={`${lensMeta.label} — ${lensMeta.panelTitle} (${props.lintWarnings ?? 0} warnings, ${props.lintRecommendations ?? 0} ${lensMeta.statTipsLabel}s)`}
                data-testid="lint-health-btn"
              >
                {(props.lintWarnings ?? 0) > 0 ? (
                  <AlertTriangle size={12} />
                ) : (
                  <ShieldCheck size={12} />
                )}
                <span>{lensMeta.shortBadge} {props.depthScore ?? 100}%</span>
                {(props.lintWarnings ?? 0) > 0 && (
                  <span className="lint-health-count">{props.lintWarnings}</span>
                )}
              </button>
            );
          })()}
          {!props.readOnly && (
            <>
              <button
                type="button"
                className="drawio-mini-icon"
                disabled={!props.canUndo}
                onClick={props.onUndo}
                title="Undo (Ctrl+Z)"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="drawio-mini-icon"
                disabled={!props.canRedo}
                onClick={props.onRedo}
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 size={13} />
              </button>
            </>
          )}
          <button
            type="button"
            className="drawio-mini-icon"
            onClick={props.onOpenSearch}
            title="Search board (Ctrl+K)"
            data-testid="open-search-btn"
          >
            <Search size={13} />
          </button>
          <button
            type="button"
            className="drawio-mini-icon"
            onClick={props.onPresent}
            title="Present frames"
            data-testid="start-present-btn"
          >
            <Play size={13} />
          </button>
          <button
            type="button"
            className="drawio-mini-icon"
            onClick={props.onOpenShortcuts}
            title="Keyboard shortcuts"
          >
            <Keyboard size={13} />
          </button>
          {props.onOpenDocs && (
            <button
              type="button"
              className="drawio-mini-icon"
              onClick={() => props.onOpenDocs?.()}
              title="Docs & System Design Playbook"
              data-testid="canvas-docs-btn"
            >
              <BookOpen size={13} />
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
